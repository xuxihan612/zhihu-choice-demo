/* 对实时检索结果做一次主张抽取，用于展示“未审核的实时证据”。
   每条主张必须附带摘要中的逐字片段，服务端校验不过就丢弃。 */
const { getScenario } = require("./schema");
const { chat, LLMError } = require("./llm");
const { parseJsonLoose } = require("./interpret");

const SYSTEM_PROMPT = `你从知乎搜索结果摘要中抽取“可核对的主张”。

规则：
1. 只抽取摘要里明确写出的观点，不要补充常识、不要推测作者意图。
2. 每条主张必须给出一段连续出现在对应摘要里的原文片段作为 evidence_quote，不得改写。
3. option 只能是给定选项之一；polarity 只能是 "pro"（支持该选项）或 "con"（反对该选项）。
4. 摘要里没有明确立场的内容不要抽取。
5. 最多 6 条，宁缺毋滥。只输出 JSON，不要 Markdown：
{"claims":[{"id":1,"option":"选项原文","polarity":"pro","claim":"一句话主张","evidence_quote":"摘要原文片段"}]}`;

/* 模型常见的写法差异：省略号截断、标点不同、“胶囊咖啡机”代替“胶囊机”。
   比对时做归一化，但只用于校验，不会改写来源内容。 */
const OPTION_ALIASES = {
  coffee: [[/胶囊/, "胶囊机"], [/半自动/, "半自动咖啡机"]],
  grad: [[/考研|读研|研究生/, "考研读研"], [/工作|就业/, "直接工作"]],
};

function squash(value) {
  return String(value || "")
    .replace(/[\s“”"'‘’「」『』（）()【】\[\]，,。.；;：:、…—–\-]/g, "")
    .toLowerCase();
}

function quoteMatches(quote, snippet) {
  if (String(snippet).includes(quote)) return true;
  const q = squash(quote);
  const s = squash(snippet);
  if (q.length >= 4 && s.includes(q)) return true;
  const parts = quote.split(/…|\.{3}/).map(squash).filter((x) => x.length >= 4);
  return parts.length > 1 && parts.every((p) => s.includes(p));
}

function normalizeOption(option, scenario) {
  if (typeof option !== "string") return null;
  if (scenario.options.includes(option)) return option;
  for (const [pattern, target] of OPTION_ALIASES[scenario.id] || []) {
    if (pattern.test(option) && scenario.options.includes(target)) return target;
  }
  return null;
}

function buildUserPrompt(scenario, items) {
  const blocks = items
    .map((item, i) => `[${i + 1}] ${item.title}\n摘要：${item.snippet}`)
    .join("\n\n");
  return `场景：${scenario.topic}
选项：${scenario.options.join(" | ")}

搜索结果：
${blocks}`;
}

async function extract({ scenario: scenarioId, items, role }) {
  const scenario = getScenario(scenarioId);
  if (!scenario || !Array.isArray(items) || !items.length) return { claims: [] };

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: buildUserPrompt(scenario, items.slice(0, 6)) },
  ];

  function verifyClaims(parsed) {
    const list = Array.isArray(parsed.claims) ? parsed.claims : [];
    const claims = [];
    for (const item of list) {
      if (claims.length >= 6) break;
      if (!item || typeof item !== "object") continue;
      const quote = typeof item.evidence_quote === "string" ? item.evidence_quote.trim() : "";
      if (quote.length < 4) continue;
      const source = items.find((x) => quoteMatches(quote, x.snippet));
      if (!source) continue;
      const option = normalizeOption(item.option, scenario);
      if (!option) continue;
      if (item.polarity !== "pro" && item.polarity !== "con") continue;
      const claim = typeof item.claim === "string" ? item.claim.trim().slice(0, 80) : "";
      if (!claim) continue;
      claims.push({
        claim,
        option,
        polarity: item.polarity,
        evidence_quote: quote.slice(0, 200),
        source_url: source.url,
        source_title: source.title,
        source_author: source.author,
        reviewed: false,
      });
    }
    return { claims, dropped: list.length - claims.length };
  }

  async function attempt(roleName) {
    const { content } = await chat({ role: roleName, messages, timeoutMs: 30000 });
    return verifyClaims(parseJsonLoose(content));
  }

  try {
    /* 主张抽取对结构化输出要求高，直接走深度档，避免先等一次空结果。 */
    return await attempt("deep");
  } catch (err) {
    return { claims: [], error: err.message || "主张抽取失败" };
  }
}

module.exports = { extract, LLMError };
