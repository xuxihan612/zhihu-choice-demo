/* 腾讯云 SCF 入口（Node 18+，无第三方依赖）。
   只做三件事：把用户输入翻译成条件、代理知乎检索、抽取实时证据。
   排序永远在前端用公开规则本地完成，这里不返回任何分数或排序建议。 */
const { getScenario } = require("./lib/schema");
const { interpret } = require("./lib/interpret");
const { search, UpstreamError } = require("./lib/zhihu");
const { extract } = require("./lib/claims");

const NOTICE = "实时结果由 AI 检索与翻译，未经人工审核；未审核内容不参与推荐分计算。";

const hits = new Map();
let dayKey = "";
let dayCount = 0;

function clientIp(event) {
  const ctx = event.requestContext || {};
  if (ctx.sourceIp) return ctx.sourceIp;
  if (ctx.http && ctx.http.sourceIp) return ctx.http.sourceIp;
  const headers = lowerHeaders(event);
  const forwarded = headers["x-forwarded-for"];
  return (forwarded ? forwarded.split(",")[0] : "unknown").trim();
}

function lowerHeaders(event) {
  const out = {};
  for (const [k, v] of Object.entries(event.headers || {})) out[String(k).toLowerCase()] = v;
  return out;
}

function allowOrigin(origin) {
  const raw = process.env.ALLOWED_ORIGIN || "*.zhihu.com,*.aiworks.site,*.qoder.site,localhost,127.0.0.1";
  const list = raw.split(",").map((x) => x.trim()).filter(Boolean);
  if (!origin) return list.includes("*") ? "*" : list[0] || "";
  for (const rule of list) {
    if (rule === "*") return "*";
    if (rule === origin) return origin;
    if (rule.startsWith("*.")) {
      const suffix = rule.slice(1);
      try {
        const host = new URL(origin).hostname;
        if (host === rule.slice(2) || host.endsWith(suffix)) return origin;
      } catch { /* 非法 Origin 直接拒绝 */ }
    } else if (rule.includes("localhost") || rule.includes("127.0.0.1")) {
      if (origin.includes(rule)) return origin;
    }
  }
  return "";
}

function cors(event) {
  const origin = allowOrigin(lowerHeaders(event).origin);
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Vary"] = "Origin";
    headers["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Max-Age"] = "600";
  }
  return headers;
}

function respond(event, statusCode, payload) {
  return { statusCode, headers: cors(event), body: JSON.stringify(payload), isBase64Encoded: false };
}

function fail(event, status, code, message) {
  return respond(event, status, { ok: false, error: { code, message } });
}

function readBody(event) {
  let raw = event.body || "";
  if (event.isBase64Encoded) raw = Buffer.from(raw, "base64").toString("utf8");
  if (!raw) return {};
  if (raw.length > 4000) {
    const err = new Error("请求体过大");
    err.code = "TOO_LARGE";
    throw err;
  }
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error("请求体不是合法 JSON");
    err.code = "BAD_BODY";
    throw err;
  }
}

function checkQuota(event) {
  const rateLimit = Number(process.env.RATE_LIMIT_PER_MINUTE || 20);
  const dailyLimit = Number(process.env.MAX_DAILY_CALLS || 500);
  const ip = clientIp(event);
  const now = Date.now();
  const bucket = hits.get(ip);
  if (!bucket || now > bucket.resetAt) hits.set(ip, { count: 1, resetAt: now + 60000 });
  else {
    bucket.count += 1;
    if (bucket.count > rateLimit) return { ok: false, reason: "RATE" };
  }

  const today = new Date().toISOString().slice(0, 10);
  if (today !== dayKey) { dayKey = today; dayCount = 0; }
  dayCount += 1;
  if (dayCount > dailyLimit) return { ok: false, reason: "DAILY" };
  return { ok: true };
}

function errorStatus(code) {
  if (code === "BAD_TEXT" || code === "BAD_SCENARIO" || code === "BAD_BODY" || code === "TOO_LARGE") return 400;
  if (code === "NOT_CONFIGURED") return 503;
  if (code === "TIMEOUT") return 504;
  if (code === "QUOTA" || code === "RATE_LIMITED") return 503;
  return 502;
}

function normalizeQueries(raw, scenario) {
  const list = Array.isArray(raw) ? raw : [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    if (typeof item !== "string") continue;
    const q = item.replace(/\s+/g, " ").trim().slice(0, 40);
    if (q.length < 2 || seen.has(q)) continue;
    seen.add(q);
    out.push(q);
    if (out.length >= 3) break;
  }
  return out.length ? out : scenario.defaultQueries.slice(0, 3);
}

async function handleInterpret(event, body) {
  const scenario = getScenario(body.scenario);
  if (!scenario) return fail(event, 400, "BAD_SCENARIO", "未知场景，请传 coffee 或 grad");
  const result = await interpret({ text: body.text, scenario: scenario.id, role: body.model });
  return respond(event, 200, {
    ok: true,
    scenario: scenario.id,
    notice: NOTICE,
    ...result,
    queries: result.queries,
  });
}

async function handleSearch(event, body) {
  const scenario = getScenario(body.scenario);
  if (!scenario) return fail(event, 400, "BAD_SCENARIO", "未知场景，请传 coffee 或 grad");
  const queries = normalizeQueries(body.queries, scenario);
  const { items, errors } = await search(queries);

  /* 一条都没搜到且原因是额度/鉴权/超时，必须报真实错误，不能伪装成“空结果”。 */
  if (!items.length) {
    const fatal = errors.find((e) => ["QUOTA", "AUTH", "NOT_CONFIGURED", "TIMEOUT"].includes(e.code));
    if (fatal) throw new UpstreamError(fatal.code, fatal.message);
  }

  let claims = [];
  let claimsError = "";
  let claimsDropped = 0;
  if (body.claims !== false && items.length) {
    const result = await extract({ scenario: scenario.id, items, role: body.model });
    claims = result.claims;
    claimsDropped = result.dropped || 0;
    if (result.error) claimsError = result.error;
  }

  return respond(event, 200, {
    ok: true,
    scenario: scenario.id,
    notice: NOTICE,
    queries,
    items,
    claims,
    claims_error: claimsError || undefined,
    claims_dropped: claimsDropped || undefined,
    errors,
    degraded: items.length === 0,
  });
}

exports.main_handler = async (event) => {
  if (!event || typeof event !== "object") return { statusCode: 400, body: JSON.stringify({ ok: false }) };

  const method = (event.httpMethod || (event.requestContext && event.requestContext.http && event.requestContext.http.method) || "GET").toUpperCase();
  const rawPath = event.path || (event.requestContext && event.requestContext.http && event.requestContext.http.path) || "/";
  /* 兼容 API 网关带 stage 前缀的路径，例如 /release/interpret。 */
  const path = "/" + (rawPath.split("/").filter(Boolean).pop() || "");

  if (method === "OPTIONS") return { statusCode: 204, headers: cors(event), body: "" };

  if (method === "GET" && path === "/health") {
    return respond(event, 200, {
      ok: true,
      service: "zhihu-choice-lab",
      has_zhihu_secret: Boolean(process.env.ZHIHU_SECRET),
      has_llm_providers: Boolean(process.env.LLM_PROVIDERS_JSON || process.env.ZHIHU_SECRET),
    });
  }

  const isInterpret = path === "/interpret";
  const isSearch = path === "/search";
  if (!isInterpret && !isSearch) return fail(event, 404, "NOT_FOUND", "接口不存在");
  if (method !== "POST") return fail(event, 405, "METHOD_NOT_ALLOWED", "请使用 POST");

  const quota = checkQuota(event);
  if (!quota.ok) {
    return fail(event, 429, "RATE_LIMITED", quota.reason === "DAILY" ? "今日演示额度已用完，请明天再试" : "请求过于频繁，请稍后再试");
  }

  let body;
  try {
    body = readBody(event);
  } catch (err) {
    return fail(event, err.code === "TOO_LARGE" ? 413 : 400, err.code || "BAD_JSON", err.message);
  }

  try {
    return isInterpret ? await handleInterpret(event, body) : await handleSearch(event, body);
  } catch (err) {
    const code = err.code || "INTERNAL";
    const message = err.name === "LLMError" || err.name === "UpstreamError" ? err.message : "服务端处理失败，请稍后再试";
    return fail(event, errorStatus(code), code, message);
  }
};
