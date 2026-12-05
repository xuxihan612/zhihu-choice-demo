/* 把用户的一句话翻译成场景条件。
   模型只负责“翻译”，不参与排序；每个条件还必须带上用户原话里的逐字片段，
   服务端校验不过就丢弃，绝不让模型补猜。 */
const { getScenario } = require("./schema");
const { chat, LLMError } = require("./llm");

const SYSTEM_PROMPT = `你是一个“条件翻译器”，只做一件事：把用户的口语描述翻译成结构化条件。

硬性规则：
1. 只能使用给定条件的给定取值，不得创造新条件或新取值。
2. 只有当用户的原话里出现了能直接支撑该条件的词句时，才填写；靠常识、身份刻板印象、语气推测出来的一律不填。
3. 每个填写的条件必须给出一段“原话证据”，必须是用户输入里连续出现的原文片段，不得改写、不得拼接。找不到原文片段就不要填这个条件。
4. 不要评价哪个选择更好，不要给建议，不要排序。
5. 只输出一个 JSON 对象，不要 Markdown，不要代码块，不要解释。
6. 若某个条件用户没有提到，就不要出现在 conditions 里。

输出格式（严格）：
{"conditions":{"条件键":"取值"},"evidence":{"条件键":"用户原话中的连续片段"},"summary":"一句话复述用户处境","queries":["用于知乎检索的中文短句"]}

queries 给 2 到 4 条，每条不超过 30 个字，要能直接搜到真实经历，而不是搜广告。`;

function buildUserPrompt(scenario, text) {
  const condLines = Object.entries(scenario.conditions)
    .map(([key, def]) => `- ${key}（${def.label}）：${def.values.join(" | ")}`)
    .join("\n");
  return `场景：${scenario.topic}
可用条件：
${condLines}

用户原话：
"""${text}"""

请输出 JSON。`;
}

function norm(value) {
  return String(value == null ? "" : value).replace(/\s+/g, "").toLowerCase();
}

function isVerbatim(quote, text) {
  const q = norm(quote);
  return q.length >= 2 && norm(text).includes(q);
}

function parseJsonLoose(content) {
  let body = String(content || "").trim();
  body = body.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new LLMError("BAD_JSON", "模型没有返回 JSON 对象");
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    throw new LLMError("BAD_JSON", "模型返回的 JSON 无法解析");
  }
}

function normalizeQueries(raw, scenario) {
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const q = item.replace(/\s+/g, " ").trim().slice(0, 40);
    if (q.length < 2 || seen.has(q)) continue;
    seen.add(q);
    out.push(q);
    if (out.length >= 4) break;
  }
  return out.length ? out : scenario.defaultQueries.slice();
}

function verify(parsed, scenario, text) {
  const conditions = {};
  const evidence = {};
  const dropped = [];
  const input = parsed && typeof parsed.conditions === "object" && parsed.conditions ? parsed.conditions : {};
  const quotes = parsed && typeof parsed.evidence === "object" && parsed.evidence ? parsed.evidence : {};

  for (const [key, def] of Object.entries(scenario.conditions)) {
    if (!(key in input)) continue;
    const value = input[key];
    if (!def.values.includes(value)) {
      dropped.push({ key, label: def.label, reason: `模型给出了不存在的取值「${String(value).slice(0, 20)}」，已丢弃` });
      continue;
    }
    const quote = quotes[key];
    if (typeof quote !== "string" || !isVerbatim(quote, text)) {
      dropped.push({ key, label: def.label, reason: "模型给出的条件在你原话里找不到逐字片段，已丢弃" });
      continue;
    }
    conditions[key] = value;
    evidence[key] = quote.trim();
  }

  const unsupported = Object.entries(scenario.conditions)
    .filter(([key]) => !(key in conditions))
    .map(([key, def]) => ({ key, label: def.label, reason: "原话里没有明确提到，保持你当前的选择" }));

  return {
    conditions,
    evidence,
    unsupported,
    dropped,
    summary: typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 120) : "",
    queries: normalizeQueries(parsed.queries, scenario),
  };
}

async function interpret({ text, scenario: scenarioId, role }) {
  const scenario = getScenario(scenarioId);
  if (!scenario) throw new LLMError("BAD_SCENARIO", "未知场景");
  if (typeof text !== "string" || !text.trim()) throw new LLMError("BAD_TEXT", "请先输入你的情况");
  if (text.length > 200) throw new LLMError("BAD_TEXT", "输入请控制在 200 字以内");

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: buildUserPrompt(scenario, text.trim()) },
  ];
  const requestedRole = role || "standard";

  const startedAt = Date.now();
  const first = await chat({ role: requestedRole, messages, timeoutMs: 7000 });
  const firstElapsed = Date.now() - startedAt;
  const parsed = parseJsonLoose(first.content);
  let result = verify(parsed, scenario, text.trim());

  /* 部分模型档位不按结构化格式输出，会返回空条件；仅当第一次很快返回时才用深度档补一次，
     避免两次调用叠加把函数 URL 拖到网关超时。重试结果同样要过逐字校验。 */
  let used = first;
  if (!Object.keys(result.conditions).length && !result.dropped.length && requestedRole !== "deep" && firstElapsed < 3500) {
    try {
      const second = await chat({ role: "deep", messages });
      const retried = verify(parseJsonLoose(second.content), scenario, text.trim());
      if (Object.keys(retried.conditions).length) {
        result = retried;
        used = second;
        result.retried = true;
      }
    } catch {
      /* 重试失败就保留第一次的结果，前端会退回本地规则 */
    }
  }

  return { ...result, model: used.model, role: used.role, requested_role: requestedRole };
}

module.exports = { interpret, verify, parseJsonLoose, isVerbatim, SYSTEM_PROMPT };
