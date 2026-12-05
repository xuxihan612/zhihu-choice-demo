# 自由输入实验页 · 服务端代理

给 `dist/lab.html` 用的无状态函数，部署在腾讯云 SCF（Node.js 18）。它只做三件事：

1. `POST /interpret`：把用户的一句话翻译成场景条件，并用**用户原话的逐字片段**校验每个条件。
2. `POST /search`：代理 `zhihu_search`，返回实时讨论；可选地从摘要里抽取带逐字引用的临时主张。
3. `GET /health`：检查密钥是否配置。

**它不返回任何分数，也不参与排序。** 推荐仍然由 `dist/assets/app.js` 里的公开规则在浏览器本地计算。

## 已部署实例

```
https://1548974950-fbaud4ovir.ap-guangzhou.tencentscf.com
```

广州，函数名 `zhihu-choice-lab`，Node.js 18.15，执行超时 60 秒，公网访问、无鉴权。
`dist/lab.html` 里的 `window.LIVE_API_BASE` 已指向该地址。

实测：`/interpret` 约 4 秒，`/search`（含主张抽取）约 13 秒。
三档模型（zhida-fast / zhida-thinking / zhida-agent）均可用；系统提示会并入用户消息，以适配直答的接口语义。

## 目录

```
server/
  scf/
    index.js          SCF 入口（路由、CORS、限流、错误映射）
    lib/schema.js     两个场景的条件白名单
    lib/zhihu.js      zhihu_search 封装
    lib/llm.js        角色化模型（quick / standard / deep）
    lib/interpret.js  条件翻译 + 逐字校验
    lib/claims.js     实时主张抽取 + 逐字校验
  dev-server.mjs      本地联调：静态页 + 接口同端口
  test/mock-run.mjs   29 项离线测试，不需要真实密钥
```

## 环境变量

| 变量 | 必填 | 说明 |
|---|---|---|
| `ZHIHU_SECRET` | 是 | 知乎开放平台 Access Secret。只放环境变量，不写代码、不写日志、不返回前端 |
| `LLM_PROVIDERS_JSON` | 否 | 角色到模型的映射。不填则默认使用知乎直答的三档模型 |
| `ALLOWED_ORIGIN` | 否 | 允许的跨域来源，逗号分隔，支持 `*.zhihu.com` 这类通配。默认 `*.zhihu.com,*.aiworks.site,*.qoder.site,localhost,127.0.0.1`（已覆盖 AI Works 的 `*.aiworks.site`） |
| `RATE_LIMIT_PER_MINUTE` | 否 | 单实例、单 IP 每分钟上限，默认 20 |
| `MAX_DAILY_CALLS` | 否 | 单实例每日调用上限，默认 500 |
| `LLM_TIMEOUT_MS` | 否 | 模型超时，默认 12000 |
| `ZHIHU_TIMEOUT_MS` | 否 | 知乎检索超时，默认 8000 |

不填 `LLM_PROVIDERS_JSON` 时，`quick / standard / deep` 分别对应 `zhida-fast-1p5 / zhida-thinking-1p5 / zhida-agent`，复用同一把 `ZHIHU_SECRET`。

如果要换成其他 OpenAI 兼容服务，示例（密钥同样只放环境变量）：

```json
{
  "quick": { "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1", "model": "qwen-plus", "api_key_env": "QWEN_KEY" },
  "standard": { "base_url": "https://api.deepseek.com/v1", "model": "deepseek-chat", "api_key_env": "DEEPSEEK_KEY" },
  "deep": { "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1", "model": "qwen-max", "api_key_env": "QWEN_KEY" }
}
```

## 部署步骤（腾讯云 SCF）

1. 控制台新建函数：**Node.js 18**，内存 256MB，超时 20 秒，执行入口 `index.main_handler`。
2. 上传 `server/scf/` 整个目录（含 `lib/` 与 `package.json`）。无第三方依赖，不需要 `npm install`。
3. 在函数配置里添加环境变量：至少 `ZHIHU_SECRET`，按需加 `LLM_PROVIDERS_JSON` 与 `ALLOWED_ORIGIN`。
4. 触发方式选**函数 URL**（推荐，最简单）并开启公网访问；如果用 API 网关，把 `/interpret`、`/search`、`/health` 都转发到同一个函数。
5. 用浏览器打开 `https://<函数地址>/health`，确认返回 `has_zhihu_secret: true`。
6. 修改 `dist/lab.html` 里的这一行，填入函数地址后重新上传前端：
   ```html
   <script>window.LIVE_API_BASE = "https://<函数地址>";</script>
   ```
7. 打开 `lab.html`，点一次示例，确认页面出现「实时解析」而不是「离线兜底」。

## 接口约定

### POST /interpret

请求：`{"text":"...","scenario":"coffee|grad","model":"quick|standard|deep"}`

响应要点：

```json
{
  "ok": true,
  "conditions": { "freq": "high" },
  "evidence": { "freq": "每天两杯" },
  "unsupported": [{ "key": "clean", "label": "清洗意愿", "reason": "原话里没有明确提到，保持你当前的选择" }],
  "dropped": [],
  "summary": "每天两杯",
  "queries": ["咖啡机 每天两杯"],
  "notice": "实时结果由 AI 检索与翻译，未经人工审核；未审核内容不参与推荐分计算。"
}
```

`evidence` 里的每一段都经过「去除空白后仍是你输入的子串」校验。校验不过的条件会进 `dropped`，不会出现在 `conditions` 里。

### POST /search

请求：`{"scenario":"coffee","queries":["..."],"model":"standard","claims":true}`

返回 `items`（去重、按 RankingScore 排序、最多 12 条）与 `claims`（最多 6 条，全部 `reviewed: false`）。每条 claim 的 `evidence_quote` 必须是对应摘要的子串，否则丢弃。

### 状态码

| 状态 | code | 含义 |
|---|---|---|
| 400 | `BAD_BODY` / `BAD_SCENARIO` / `BAD_TEXT` | 请求不合法 |
| 429 | `RATE_LIMITED` | 单 IP 频率或当日额度用尽 |
| 502 | `UPSTREAM` / `BAD_JSON` | 上游失败或模型没有返回合法 JSON |
| 503 | `QUOTA` / `NOT_CONFIGURED` | 知乎 30001、鉴权失败或密钥未配置 |
| 504 | `TIMEOUT` | 上游超时 |

## 本地联调

```powershell
# 28 项离线测试（mock fetch，不需要真实密钥）
node server/test/mock-run.mjs

# 静态页 + 接口同端口
$env:ZHIHU_SECRET="你的 secret"
node server/dev-server.mjs
# 打开 http://localhost:8123/lab.html?api=same
```

`?api=same` 表示接口与页面同源；`?api=https://...` 可临时指向已部署的函数。

## 安全与降级边界

- Access Secret 只在环境变量里；响应和错误信息都不含密钥，日志也不打印。
- CORS 按 `ALLOWED_ORIGIN` 白名单回写；陌生来源不返回 `Access-Control-Allow-Origin`。
- 请求体上限 4KB，用户输入上限 200 字。
- 限流和日额度是**单实例内存计数**。SCF 多实例并发时会按实例数放大，正式对外时建议同时在 API 网关配置限流与日额度。
- 降级策略（与官方提交检查第 7 条对应）：

| 情况 | 服务端 | 前端 |
|---|---|---|
| 模型超时 / 非法 JSON | 504 / 502 | 明确提示原因，退回本地关键词规则 |
| 知乎 30001 / 鉴权失败 | 503 + 真实 code | 条件照常更新，实时区显示真实原因，推荐分不受影响 |
| 检索为空 | 200 + `degraded: true` + `EmptyReason` | 显示「这次没有返回结果」，不伪造条目 |
| 未配置接口 | — | 页面标注「离线兜底」，只用本地词面匹配 |

## 上线前检查

- [ ] `/health` 返回 `has_zhihu_secret: true`
- [ ] `lab.html` 里的 `LIVE_API_BASE` 已指向函数地址
- [ ] 三个模型档位各跑一次；超时与额度错误各演练一次
- [ ] 浏览器网络面板里，请求只打向自己的函数域名，**没有** `Authorization` 头
- [ ] 截图与录屏里不出现密钥、环境变量页面
