/* 本地离线测试：不需要真实密钥，全部走 mock fetch。
   覆盖正常、模型幻觉、非法 JSON、超时、30001、空结果、坏请求、限流、CORS。 */
import { createRequire } from "node:module";

process.env.ZHIHU_SECRET = "test-secret-do-not-log";
process.env.RATE_LIMIT_PER_MINUTE = "100";
process.env.LLM_TIMEOUT_MS = "3000";
process.env.ZHIHU_TIMEOUT_MS = "3000";

const require = createRequire(import.meta.url);
const { main_handler } = require("../scf/index.js");

let pass = 0;
let fail = 0;

function check(name, condition, detail = "") {
  if (condition) { pass += 1; console.log(`  PASS  ${name}`); }
  else { fail += 1; console.log(`  FAIL  ${name}${detail ? " -> " + detail : ""}`); }
}

const mock = {
  llm: "",
  llmHang: false,
  zhihu: { Code: 0, Message: "success", Data: { Items: [] } },
  zhihuHang: false,
};

function bodyOf(options) {
  try { return JSON.parse(options.body); } catch { return {}; }
}

function fakeResponse(payload) {
  return {
    ok: payload.Code === undefined ? true : payload.Code === 0,
    status: 200,
    text: async () => JSON.stringify(payload),
    json: async () => payload,
  };
}

global.fetch = async (input, options = {}) => {
  const url = String(input);
  if (url.includes("zhihu_search")) {
    if (mock.zhihuHang) return hang(options.signal);
    return fakeResponse(mock.zhihu);
  }
  if (url.includes("/chat/completions")) {
    if (mock.llmHang) return hang(options.signal);
    return fakeResponse({ choices: [{ message: { content: mock.llm } }] });
  }
  throw new Error("unexpected fetch: " + url);
};

function hang(signal) {
  return new Promise((_, reject) => {
    if (!signal) return;
    signal.addEventListener("abort", () => {
      const err = new Error("aborted");
      err.name = "AbortError";
      reject(err);
    });
  });
}

function event(path, body, { method = "POST", ip = "1.2.3.4", origin } = {}) {
  const headers = {};
  if (origin) headers.origin = origin;
  return {
    httpMethod: method,
    path,
    headers,
    requestContext: { sourceIp: ip },
    body: body === undefined ? null : typeof body === "string" ? body : JSON.stringify(body),
  };
}

function parse(result) {
  return JSON.parse(result.body);
}

/* ---------- 1. health ---------- */
{
  const res = await main_handler(event("/health", undefined, { method: "GET" }));
  const data = parse(res);
  check("health 返回 ok", res.statusCode === 200 && data.ok === true);
  check("health 不泄露密钥", !res.body.includes("test-secret-do-not-log"));
}

/* ---------- 2. interpret 正常 ---------- */
{
  mock.llmHang = false;
  mock.llm = JSON.stringify({
    conditions: { freq: "high", clean: "weekly" },
    evidence: { freq: "每天两杯", clean: "一周洗一次" },
    summary: "每天两杯、愿意每周清洗",
    queries: ["咖啡机 每天两杯", "半自动 清洁 频率"],
  });
  const res = await main_handler(event("/interpret", {
    text: "我一个人住，每天两杯，机器最好一周洗一次，不想研究参数。",
    scenario: "coffee",
    model: "standard",
  }));
  const data = parse(res);
  check("interpret 200", res.statusCode === 200 && data.ok === true);
  check("interpret 保留有逐字证据的条件", data.conditions.freq === "high" && data.conditions.clean === "weekly");
  check("interpret 回传可用查询", Array.isArray(data.queries) && data.queries.length >= 2);
  check("interpret 响应不含密钥", !res.body.includes("test-secret-do-not-log"));
  check("interpret 明确未审核声明", String(data.notice || "").includes("未审核"));
}

/* ---------- 3. interpret 幻觉证据被拦下 ---------- */
{
  mock.llm = JSON.stringify({
    conditions: { freq: "high", play: "play" },
    evidence: { freq: "每天两杯", play: "我喜欢折腾参数" },
    summary: "每天两杯",
    queries: ["咖啡机怎么选"],
  });
  const res = await main_handler(event("/interpret", {
    text: "我一个人住，每天两杯，不想研究参数。",
    scenario: "coffee",
  }));
  const data = parse(res);
  check("幻觉条件被丢弃", data.ok === true && data.conditions.play === undefined);
  check("被丢弃条件进入 dropped", Array.isArray(data.dropped) && data.dropped.some((x) => x.key === "play"));
  check("未提到条件进入 unsupported", data.unsupported.some((x) => x.key === "play"));
}

/* ---------- 4. interpret 非法 JSON ---------- */
{
  mock.llm = "抱歉，我不能按这个格式输出。";
  const res = await main_handler(event("/interpret", { text: "每天两杯", scenario: "coffee" }));
  const data = parse(res);
  check("非法 JSON 返回 502", res.statusCode === 502 && data.error.code === "BAD_JSON");
}

/* ---------- 5. interpret 超时 ---------- */
{
  mock.llmHang = true;
  process.env.LLM_TIMEOUT_MS = "50";
  const res = await main_handler(event("/interpret", { text: "每天两杯", scenario: "coffee" }));
  const data = parse(res);
  check("模型超时返回 504", res.statusCode === 504 && data.error.code === "TIMEOUT");
  mock.llmHang = false;
  process.env.LLM_TIMEOUT_MS = "3000";
}

/* ---------- 6. search 正常 + 主张校验 ---------- */
{
  mock.zhihu = {
    Code: 0,
    Message: "success",
    Data: {
      Items: [
        {
          Title: "用了两年胶囊机的真实感受",
          ContentType: "Answer",
          ContentText: "我每天早上赶时间，胶囊机按一下就好，但单杯成本确实高。",
          Url: "https://www.zhihu.com/answer/1?utm_source=test",
          VoteUpCount: 120,
          AuthorName: "小林",
          AuthorityLevel: "3",
          RankingScore: 0.9,
        },
      ],
    },
  };
  mock.llm = JSON.stringify({
    claims: [
      { option: "胶囊机", polarity: "pro", claim: "赶时间时出杯快", evidence_quote: "胶囊机按一下就好" },
      { option: "胶囊机", polarity: "con", claim: "单杯成本高", evidence_quote: "单杯成本确实高" },
      { option: "胶囊机", polarity: "con", claim: "编造的引用", evidence_quote: "这句话摘要里没有" },
    ],
  });
  const res = await main_handler(event("/search", { scenario: "coffee", queries: ["胶囊机 真实感受"], claims: true }));
  const data = parse(res);
  check("search 200", res.statusCode === 200 && data.ok === true);
  check("search 返回去重后的条目", data.items.length === 1 && data.items[0].author === "小林");
  check("search 丢掉编造的引用", data.claims.length === 2 && data.claims.every((c) => !c.evidence_quote.includes("编造")));
  check("search 主张标记未审核", data.claims.every((c) => c.reviewed === false));
}

/* ---------- 7. search 额度限制 ---------- */
{
  mock.zhihu = { Code: 30001, Message: "rate limit" };
  const res = await main_handler(event("/search", { scenario: "coffee", queries: ["咖啡机"] }));
  const data = parse(res);
  check("30001 映射为 503 QUOTA", res.statusCode === 503 && data.error.code === "QUOTA");
  check("额度错误信息可读", String(data.error.message).includes("30001"));
}

/* ---------- 8. search 空结果不是成功伪装 ---------- */
{
  mock.zhihu = { Code: 0, Message: "success", Data: { Items: [], EmptyReason: "无相关结果" } };
  const res = await main_handler(event("/search", { scenario: "coffee", queries: ["非常冷门的词"], claims: false }));
  const data = parse(res);
  check("空结果 ok 但 degraded", res.statusCode === 200 && data.ok === true && data.degraded === true);
  check("空结果带真实原因", data.errors.some((e) => e.code === "EMPTY"));
}

/* ---------- 9. 坏请求 ---------- */
{
  const badJson = await main_handler(event("/interpret", "{not-json"));
  check("非法 JSON 请求体返回 400", badJson.statusCode === 400 && parse(badJson).error.code === "BAD_BODY");

  const badScenario = await main_handler(event("/interpret", { text: "随便", scenario: "unknown" }));
  check("未知场景返回 400", badScenario.statusCode === 400 && parse(badScenario).error.code === "BAD_SCENARIO");

  const wrongMethod = await main_handler(event("/interpret", undefined, { method: "GET" }));
  check("GET /interpret 返回 405", wrongMethod.statusCode === 405);

  const missing = await main_handler(event("/nope", {}));
  check("未知路径返回 404", missing.statusCode === 404);
}

/* ---------- 10. CORS ---------- */
{
  const okOrigin = await main_handler(event("/interpret", { text: "每天两杯", scenario: "coffee" }, { origin: "https://aiworks.zhihu.com" }));
  check("允许知乎域名跨域", okOrigin.headers["Access-Control-Allow-Origin"] === "https://aiworks.zhihu.com");
  const aiworks = await main_handler(event("/interpret", { text: "每天两杯", scenario: "coffee" }, { origin: "https://kc5qmm2qknl2.aiworks.site" }));
  check("允许 AI Works 域名跨域", aiworks.headers["Access-Control-Allow-Origin"] === "https://kc5qmm2qknl2.aiworks.site");
  const blocked = await main_handler(event("/interpret", { text: "每天两杯", scenario: "coffee" }, { origin: "https://evil.example.com" }));
  check("拒绝陌生域名跨域", !blocked.headers["Access-Control-Allow-Origin"]);
  const preflight = await main_handler(event("/interpret", undefined, { method: "OPTIONS", origin: "http://localhost:8080" }));
  check("OPTIONS 预检返回 204", preflight.statusCode === 204 && preflight.headers["Access-Control-Allow-Origin"] === "http://localhost:8080");
}

/* ---------- 11. 限流 ---------- */
{
  process.env.RATE_LIMIT_PER_MINUTE = "2";
  mock.llm = JSON.stringify({ conditions: { freq: "low" }, evidence: { freq: "一杯" }, summary: "", queries: ["咖啡机"] });
  const ip = "9.9.9.9";
  const a = await main_handler(event("/interpret", { text: "一天一杯", scenario: "coffee" }, { ip }));
  const b = await main_handler(event("/interpret", { text: "一天一杯", scenario: "coffee" }, { ip }));
  const c = await main_handler(event("/interpret", { text: "一天一杯", scenario: "coffee" }, { ip }));
  check("第三次触发限流 429", a.statusCode === 200 && b.statusCode === 200 && c.statusCode === 429);
  process.env.RATE_LIMIT_PER_MINUTE = "100";
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
