/* 知乎开放平台 zhihu_search 的最小封装。
   Access Secret 只从环境变量读取，不写入响应、不写入日志。 */
const ENDPOINT = "https://developer.zhihu.com/api/v1/content/zhihu_search";

class UpstreamError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "UpstreamError";
    this.code = code;
  }
}

function secret() {
  const value = process.env.ZHIHU_SECRET;
  if (!value) throw new UpstreamError("NOT_CONFIGURED", "服务端未配置知乎 Access Secret");
  return value;
}

function cleanText(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function searchOnce(query, { count = 8, timeoutMs = 8000 } = {}) {
  const url = new URL(ENDPOINT);
  url.searchParams.set("Query", query);
  url.searchParams.set("Count", String(Math.max(1, Math.min(10, count))));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(process.env.ZHIHU_TIMEOUT_MS || timeoutMs));
  let response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secret()}`,
        "X-Request-Timestamp": String(Math.floor(Date.now() / 1000)),
        "Content-Type": "application/json",
      },
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === "AbortError") throw new UpstreamError("TIMEOUT", "知乎搜索超时");
    throw new UpstreamError("NETWORK", "无法连接知乎搜索接口");
  } finally {
    clearTimeout(timer);
  }

  const raw = await response.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new UpstreamError("UPSTREAM_BAD_JSON", "知乎搜索返回了无法解析的内容");
  }

  if (data.Code === 30001) throw new UpstreamError("QUOTA", "知乎搜索触发频率或额度限制（30001）");
  if (data.Code === 20001) throw new UpstreamError("AUTH", "知乎搜索鉴权失败（20001）");
  if (data.Code !== 0) {
    throw new UpstreamError("UPSTREAM", `知乎搜索失败（${data.Code || "unknown"}）：${data.Message || "未知错误"}`);
  }
  return data.Data || {};
}

/* 多条 query 串行请求，去重后按 RankingScore 排序；单条失败不拖垮整体。 */
async function search(queries, options = {}) {
  const items = [];
  const errors = [];
  const seen = new Set();

  for (const query of queries) {
    try {
      const data = await searchOnce(query, options);
      const list = Array.isArray(data.Items) ? data.Items : [];
      if (!list.length) {
        errors.push({ query, code: "EMPTY", message: data.EmptyReason || "这条查询没有返回结果" });
      }
      for (const item of list) {
        const url = cleanText(item.Url);
        if (!url || seen.has(url)) continue;
        seen.add(url);
        items.push({
          title: cleanText(item.Title),
          url,
          author: cleanText(item.AuthorName) || "知乎用户",
          votes: Number(item.VoteUpCount) || 0,
          contentType: cleanText(item.ContentType) || "内容",
          authority: cleanText(item.AuthorityLevel) || "",
          snippet: cleanText(item.ContentText).slice(0, 400),
          ranking: Number(item.RankingScore) || 0,
          query,
        });
      }
    } catch (err) {
      errors.push({ query, code: err.code || "UNKNOWN", message: err.message });
      if (err.code === "QUOTA" || err.code === "AUTH" || err.code === "NOT_CONFIGURED") break;
    }
  }

  items.sort((a, b) => b.ranking - a.ranking);
  return { items: items.slice(0, 12), errors };
}

module.exports = { search, searchOnce, UpstreamError, cleanText };
