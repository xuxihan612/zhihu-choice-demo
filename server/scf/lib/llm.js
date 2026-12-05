/* 角色化模型选择：前端只说 quick / standard / deep，
   具体用哪家模型、哪个地址、哪把密钥，全部由服务端环境变量决定。
   密钥不进前端、不进响应、不进日志。 */

const DEFAULT_PROVIDERS = {
  quick: { base_url: "https://developer.zhihu.com/v1", model: "zhida-fast-1p5", api_key_env: "ZHIHU_SECRET" },
  standard: { base_url: "https://developer.zhihu.com/v1", model: "zhida-thinking-1p5", api_key_env: "ZHIHU_SECRET" },
  deep: { base_url: "https://developer.zhihu.com/v1", model: "zhida-agent", api_key_env: "ZHIHU_SECRET" },
};

class LLMError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "LLMError";
    this.code = code;
  }
}

function providers() {
  const raw = process.env.LLM_PROVIDERS_JSON;
  if (!raw) return DEFAULT_PROVIDERS;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("not an object");
    }
    return { ...DEFAULT_PROVIDERS, ...parsed };
  } catch {
    throw new LLMError("NOT_CONFIGURED", "LLM_PROVIDERS_JSON 不是合法 JSON 对象");
  }
}

function resolve(role) {
  const table = providers();
  const key = table[role] ? role : "standard";
  const provider = table[key] || Object.values(table)[0];
  if (!provider || !provider.base_url || !provider.model) {
    throw new LLMError("NOT_CONFIGURED", "模型提供方配置不完整");
  }
  const envName = provider.api_key_env || (String(provider.base_url).includes("developer.zhihu.com") ? "ZHIHU_SECRET" : "");
  const apiKey = envName ? process.env[envName] : "";
  if (!apiKey) {
    throw new LLMError("NOT_CONFIGURED", `服务端缺少模型密钥环境变量 ${envName || "(未指定)"}`);
  }
  return { ...provider, apiKey, role: key };
}

async function chat({ messages, role = "standard", timeoutMs = 12000 }) {
  const provider = resolve(role);
  const endpoint = String(provider.base_url).replace(/\/+$/, "") + "/chat/completions";

  /* 知乎直答只保证 role/content 的最小语义，系统提示并入用户消息，三档行为一致。 */
  const isZhihu = String(provider.base_url).includes("developer.zhihu.com");
  const finalMessages = isZhihu
    ? [{ role: "user", content: messages.map((m) => `【${m.role}】\n${m.content}`).join("\n\n") }]
    : messages;

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${provider.apiKey}`,
  };
  /* 知乎直答同时校验秒级时间戳，缺了会返回 Authorization failed。 */
  if (String(provider.base_url).includes("developer.zhihu.com")) {
    headers["X-Request-Timestamp"] = String(Math.floor(Date.now() / 1000));
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(process.env.LLM_TIMEOUT_MS || timeoutMs));
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ model: provider.model, messages: finalMessages, stream: false }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === "AbortError") throw new LLMError("TIMEOUT", "模型响应超时");
    throw new LLMError("NETWORK", "无法连接模型服务");
  } finally {
    clearTimeout(timer);
  }

  const raw = await response.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new LLMError("UPSTREAM_BAD_JSON", "模型返回了无法解析的内容");
  }

  if (!response.ok) {
    const message = data && data.error && data.error.message ? data.error.message : `HTTP ${response.status}`;
    throw new LLMError("UPSTREAM", `模型调用失败：${String(message).slice(0, 200)}`);
  }

  const message = data && data.choices && data.choices[0] && data.choices[0].message;
  let content = message && message.content;
  if (Array.isArray(content)) {
    content = content.map((part) => (typeof part === "string" ? part : part && part.text) || "").join("");
  }
  if (!content || typeof content !== "string") throw new LLMError("EMPTY", "模型返回了空内容");
  return { content, model: provider.model, role: provider.role };
}

module.exports = { chat, resolve, providers, LLMError, DEFAULT_PROVIDERS };
