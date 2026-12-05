# 知乎选哪边

> **2026 知乎黑客松湾区共创季 · 赛道 01「AI × 知识与探索」参赛作品（v1.0.0）**
>
> 在众多互相矛盾、但各自都有道理的知乎回答里，帮用户按自己的实际条件找出合适的选择，每条依据都能直接点回知乎原文核对。

- **在线体验 Demo**：<https://kc5qmm2qknl2.aiworks.site/>
- **知乎 AI Works 项目页**：<https://www.zhihu.com/project/detail/270822>
- **产品说明计划书**：[产品说明计划书.md](产品说明计划书.md)
- **项目演示视频（可直接播放）**：<https://cdn.jsdelivr.net/gh/xuxihan612/zhihu-choice-demo@v1.0.0/demo-video/%E9%A1%B9%E7%9B%AE%E6%BC%94%E7%A4%BA%E8%A7%86%E9%A2%91.mp4>
- **项目演示视频（下载 / 归档）**：[Release v1.0.0](https://github.com/xuxihan612/zhihu-choice-demo/releases/tag/v1.0.0) · 源文件 [demo-video/项目演示视频.mp4](demo-video/%E9%A1%B9%E7%9B%AE%E6%BC%94%E7%A4%BA%E8%A7%86%E9%A2%91.mp4)

> 视频为 116 秒 1080p，录制自线上真实页面。GitHub 文件页不支持直接在线播放，点击上面的 jsDelivr 链接可在浏览器内直接播放并拖动进度。

---

## 这个项目做什么

知乎上讨论“买什么”“怎么选”的问题经常有上百条高赞回答，而且结论彼此相反。多数时候并不是谁说错了，而是每个答主的生活习惯、预算或处境不同，只是正文里没有把前提单独写出来。读者看完几十条长回答，往往更不知道哪一条适用于自己。

「知乎选哪边」针对这个问题做了四件事：

- **按条件重排推荐**：离线把知乎长回答拆成「主张、逐字原文、适用条件、代价」四个字段。用户选好自己的 3 个实际条件后，页面按公开规则在浏览器本地重新算分排序；如果两边条件打平，直接显示「得分并列，没有单一推荐」，不强行给结论。
- **拦下并公开模型的过度推断**：原文没有写明的前提条件一律留白，不让模型自己猜。页面把审核时拦下的真实误判直接展示出来（左边是模型想补的条件，右边是实际入库的结果），附原文链接供随时核对。
- **覆盖两个差异很大的真实场景**：
  - 家用咖啡机（胶囊机 vs 半自动）：**29 个来源 / 92 条已审核主张**
  - 本科毕业选择（考研读研 vs 直接工作）：**182 个来源 / 689 条已审核主张**
  - 合计 **211 个真实知乎来源 / 781 条已审核主张**，每条主张 100% 带逐字原文和知乎原回答链接，支持一键开启「只看真实亲历经验」过滤导购内容。
- **支持自由输入**：在「自由输入」页面（`lab.html`），用户可以直接用一句话描述自己的情况。无状态云函数代理调用知乎直答，把这句话转成对应的条件（每项条件必须在用户原话中找到逐字依据，没提到的留白），同时拉取站内实时讨论单独展示，不混入已审核排序数据。

---

## 系统架构

```text
【离线数据处理 · pipeline/】
zhihu_search / global_search
  ──▶ AI 结构化抽取（固定 JSON Schema）
  ──▶ 程序校验（主证据与代价逐字连续匹配 + 条件词面支持，任一字段不通过即整条隔离）
  ──▶ 两轮独立 AI 审核 + AI 裁决（拦下模型脑补的前提，未说明条件留白）
  ──▶ 导出静态已审核数据（prototype/data.js · prototype/data-grad.js）

【前端展示与排序 · prototype/】
用户勾选条件 / 自由输入解析结果 ──▶ 公开规则引擎（浏览器本地计算，同条件结果一致）
                              ──▶ 推荐卡片 + 冲突并排对照 + 误判拦截展示 + 来源抽屉（回链知乎原文）

【自由输入实时代理 · server/】
lab.html ──▶ 腾讯云 SCF 无状态代理（Node.js 18，密钥仅存于服务端环境变量）
         ├── POST /interpret ：调用知乎直答解析用户条件 + 原话逐字片段校验（实测约 4 秒）
         └── POST /search    ：调用 zhihu_search 检索实时讨论 + 临时主张抽取（实测约 13 秒，标注未审核、不参与排序）
```

---

## 代码结构

```text
zhihu-choice-demo/
├── README.md                       # 项目说明、架构与本地运行指南
├── 产品说明计划书.md                 # 参赛产品说明计划书
├── LICENSE                         # MIT 许可证（源码与文档）
├── demo-video/
│   └── 项目演示视频.mp4             # 项目演示视频（116 秒 1080p）
├── prototype/                      # 纯静态前端源码（原生 HTML / CSS / JS，无框架依赖）
│   ├── index.html                  # 首页：问题说明与场景入口
│   ├── demo.html                   # 核心体验页：双场景条件重排、冲突对照、拦截记录、来源抽屉
│   ├── lab.html                    # 自由输入页：自然语言条件解析与实时知乎检索隔离展示
│   ├── how.html                    # 工作原理页：数据处理与校验步骤说明
│   ├── data.js                     # 首屏默认场景已审核数据（咖啡机，约 172KB）
│   ├── data-grad.js                # 第二场景按需懒加载数据（考研，约 1.1MB）
│   ├── assets/                     # app.js / live.js / style.css / logo.svg / 官方刘看山素材
│   └── data/raw_candidates.json    # 回归测试候选夹具
├── server/                         # 自由输入页服务端代理（腾讯云 SCF · Node.js 18）
│   ├── README.md                   # 部署说明、环境变量与限流/降级机制
│   ├── dev-server.mjs              # 本地联调静态页 + 接口同端口服务
│   ├── scf/                        # 无状态云函数源码（路由、CORS、限流、直答调用与逐字校验）
│   └── test/mock-run.mjs           # 29 项离线代理接口自动化测试
└── pipeline/                       # 离线抽取、程序校验、双轮审核与数据构建脚本（Python 3.12）
    ├── requirements.txt            # 依赖清单（仅 jsonschema）
    ├── prompts/                    # 抽取提示词
    ├── scenarios/                  # 场景配置（coffee.json / grad.json）
    ├── schemas/                    # 固定抽取 Schema（extraction-v1.schema.json）
    ├── src/aiworks_pipeline/       # 抽取、校验、审核、裁决、装配、审计与评估模块
    ├── scripts/                    # 离线处理、多场景数据构建与交付校验脚本
    ├── runs/                       # 已审核导出数据、审计报告与多场景清单
    ├── review/                     # 最终 AI 辅助开发集与复核报告
    └── tests/                      # 34 项 Python 单元测试与回归夹具
```

---

## 本地运行与测试验证

### 1. 运行离线管线单元测试（34 项）

**Windows PowerShell：**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r pipeline/requirements.txt
$env:PYTHONPATH = "pipeline/src"
python -m unittest discover -s pipeline/tests -v
```

**macOS / Linux (Bash)：**

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r pipeline/requirements.txt
PYTHONPATH=pipeline/src python3 -m unittest discover -s pipeline/tests -v
```

### 2. 运行云函数代理离线测试（29 项，无需密钥）

```bash
node server/test/mock-run.mjs
```

### 3. 本地启动前端体验

```bash
python -m http.server 8000 --directory prototype
```

浏览器访问 <http://127.0.0.1:8000/> 即可体验首页、双场景交互页与工作原理页；如需本地联调 `lab.html` 代理接口，详见 [server/README.md](server/README.md)。

---

## 数据口径与说明

- **校验门槛**：所有进入前端的主张都经过固定 Schema 校验、主证据逐字连续匹配、代价证据逐字匹配、非空条件词面支持检查与审核状态检查；任一字段不通过即隔离整条候选记录。
- **实际统计口径**：
  - 咖啡机：29 个来源（15 个进入排序规则，6 个真实亲历来源贡献 22 条亲历主张）、92 条已审核主张（逐字原文 100%、原文写明条件 7.6%、原文写明代价 26.1%）。
  - 考研还是直接工作：182 个来源（21 个进入排序规则，36 个真实亲历来源）、689 条已审核主张（逐字原文 100%、原文写明条件 12.0%、原文写明代价 14.8%）。
  - 条件填充率偏低是因为多数知乎原回答本身没有写明前提条件，本项目按“原文没写就不补猜”的原则留白。
- **审核与分数边界**：当前数据为两轮独立 AI 审核加 AI 裁决生成的 AI 辅助开发集，不等同于真人双人复核（仓库内 `human_double_review_completed` / `test_set_locked` / `quality_reporting_eligible` 均保持 `false`）；页面分数为公开规则计算出的相对匹配分，不是准确率、概率或购买保证。

---

## 安全与版权说明

- **密钥隔离**：`ZHIHU_SECRET`、`.env*` 等凭据不提交到仓库，仅通过服务端环境变量注入，不下发前端、不写入日志。
- **素材授权**：页面使用的刘看山形象来自知乎黑客松官方素材包，仅用于本次赛事展示，并在页面标注来源。
- **许可证**：原创代码与文档采用 [MIT License](LICENSE)。知乎回答正文、作者信息、赞同数和原文链接归原平台及原作者所有，本仓库仅保留回链与抽取记录用于赛事展示与复现。
