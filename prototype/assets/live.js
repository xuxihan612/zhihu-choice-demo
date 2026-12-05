/* 自由输入实验页：AI 只把一句话翻译成条件并检索实时讨论，
   排序仍然交给 app.js 里的公开规则在本地计算。
   接口不可用时一律显式降级，不伪装成实时结果。 */
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const trim = (v, n) => (String(v || "").length > n ? String(v).slice(0, n) + "…" : String(v || ""));

  const EXAMPLES = {
    coffee: "我一个人住，早上赶时间，每天两杯，机器最好一周洗一次，我也不想研究参数。",
    grad: "我是生化环材的，家里条件一般但还能撑，想去的岗位要求硕士。",
  };
  const PLACEHOLDERS = {
    coffee: "例如：我一个人住，早上赶时间，每天两杯，机器最好一周洗一次，不想研究参数。",
    grad: "例如：我是天坑专业，家里能支撑，但目标岗位更看项目和实习。",
  };

  /* 离线兜底规则内联在脚本里，避免部署包里出现平台不接受的独立 JSON 文件。 */
  const MAPPING = {
    version: "1.0",
    scenarios: {
      coffee: {
        queries: ["第一台咖啡机怎么选", "胶囊咖啡机和半自动咖啡机区别", "半自动咖啡机 清洗 麻烦吗"],
        conds: {
          freq: {
            low: ["一杯", "1杯", "一两杯", "一天一", "每天一", "不怎么喝", "偶尔喝"],
            high: ["两杯", "2杯", "三杯", "好几杯", "一天两", "每天两", "一天三", "离不开咖啡"],
          },
          clean: {
            none: ["不想洗", "懒得洗", "不愿洗", "不想清理", "不想刷", "多一分钟", "怕麻烦"],
            daily: ["每天洗", "每天清", "天天洗", "随手冲", "每次用完都洗"],
            weekly: ["每周洗", "一周洗", "周末洗", "定期清", "大扫除"],
          },
          play: {
            none: ["一键", "按按钮", "只想喝", "不想折腾", "傻瓜", "全自动", "省事"],
            learn: ["想学", "学一点", "入门", "练手", "慢慢学"],
            play: ["自己调", "自己控制", "折腾", "控温", "萃取参数", "玩咖啡", "拉花", "手冲"],
          },
        },
      },
      grad: {
        queries: ["本科毕业 考研还是工作", "天坑专业 考研 值得吗", "考研三年 后悔"],
        conds: {
          major: {
            hard: ["天坑", "不好就业", "难找工作", "就业面窄", "找不到工作", "专业劝退", "对口岗位少", "生化环材"],
            good: ["好就业", "本科就能", "对口工作多", "不愁工作", "就业面广", "好找工作"],
          },
          money: {
            tight: ["没钱", "缺钱", "养家", "经济压力", "供不起", "尽快挣钱", "需要赚钱", "家里困难", "减轻负担"],
            ok: ["家里支持", "能支撑", "不缺钱", "父母支持", "经济允许", "不用我养", "家里条件还行"],
          },
          goal: {
            needs_master: ["要求硕士", "硕士起步", "必须研究生", "只招硕士", "学历门槛", "进高校", "科研岗"],
            no_need: ["看经验", "看作品", "不看学历", "能力为主", "实习经历", "本科也能", "不要求学历", "经验更重要"],
          },
        },
      },
    },
  };
  let busy = false;

  function apiBase() {
    const fromQuery = new URLSearchParams(location.search).get("api");
    const raw = (fromQuery || window.LIVE_API_BASE || "").trim();
    if (!raw) return "";
    if (raw === "same" || raw === "/") return location.origin;
    return raw.replace(/\/+$/, "");
  }

  function scenarioId() {
    return (window.getScenarioId && window.getScenarioId()) || "coffee";
  }

  function label(key, value) {
    if (value === undefined) return (window.getConditionLabel && window.getConditionLabel(key)) || key;
    if (window.getConditionValueLabel) return window.getConditionValueLabel(key, value);
    return value;
  }

  async function fetchJson(path, body, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(apiBase() + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      if (err.name === "AbortError") throw { code: "TIMEOUT", message: `超过 ${Math.round(timeoutMs / 1000)} 秒没有响应` };
      throw { code: "NETWORK", message: "连不上实时接口" };
    } finally {
      clearTimeout(timer);
    }
    let data = null;
    try { data = await response.json(); } catch { /* 下面统一按状态码报错 */ }
    if (!response.ok || !data || data.ok === false) {
      const error = (data && data.error) || {};
      throw { code: error.code || "HTTP_" + response.status, message: error.message || `接口返回 ${response.status}` };
    }
    return data;
  }

  function loadMapping() {
    return MAPPING;
  }

  /* 离线兜底：只做词面匹配，命中词原样作为证据。 */
  async function localMap(text) {
    const data = await loadMapping();
    const sc = data.scenarios[scenarioId()];
    const conditions = {};
    const evidence = {};
    const unsupported = [];
    for (const [key, values] of Object.entries(sc.conds)) {
      let best = null;
      for (const [value, terms] of Object.entries(values)) {
        const hit = terms.filter((t) => text.includes(t));
        if (hit.length && (!best || hit.length > best.hit.length)) best = { value, hit };
      }
      if (best) {
        conditions[key] = best.value;
        evidence[key] = best.hit[0];
      } else {
        unsupported.push({ key, label: label(key), reason: "原话里没有命中可识别的说法，保持你当前的选择" });
      }
    }
    return { conditions, evidence, unsupported, dropped: [], summary: "", queries: sc.queries };
  }

  function status(kind, text) {
    const box = $("liveStatus");
    if (!box) return;
    box.className = "live-status " + kind;
    box.textContent = text;
  }

  function renderInterpret(result, mode, reason) {
    const box = $("liveResult");
    const conds = Object.entries(result.conditions || {});
    const chips = conds.map(([key, value]) => `
      <li class="live-cond">
        <span class="live-cond-key">${esc(label(key))}</span>
        <b>${esc(label(key, value))}</b>
        <span class="live-cond-quote">原话：“${esc(result.evidence && result.evidence[key] || "")}”</span>
        <span class="live-ok">逐字校验通过</span>
      </li>`).join("");
    const unsupported = (result.unsupported || []).map((x) =>
      `<li><span class="live-miss">${esc(x.label)}</span> ${esc(x.reason)}</li>`).join("");
    const dropped = (result.dropped || []).map((x) =>
      `<li><span class="live-miss">${esc(x.label)}</span> ${esc(x.reason)}</li>`).join("");

    box.innerHTML = `
      <div class="live-block">
        <div class="live-block-head">
          <h3>AI 理解到的条件</h3>
          <span class="live-tag ${mode === "offline" ? "warn" : ""}">${mode === "offline" ? "离线兜底" : "实时解析"}</span>
        </div>
        ${reason ? `<p class="live-reason">${esc(reason)}</p>` : ""}
        ${result.summary ? `<p class="live-summary">AI 复述：${esc(result.summary)}</p>` : ""}
        ${conds.length ? `<ul class="live-conds">${chips}</ul>` : '<p class="live-empty">这句话里没有识别出可用条件，下面的推荐保持你当前的选择。</p>'}
        ${unsupported ? `<div class="live-sub"><b>没有提到的条件</b><ul>${unsupported}</ul></div>` : ""}
        ${dropped ? `<div class="live-sub"><b>被程序拦下的条件</b><ul>${dropped}</ul></div>` : ""}
        <p class="live-foot">条件来自你的原话；排序由页面上的公开规则在本地完成，AI 不参与打分。</p>
      </div>`;
  }

  function renderSearch(result) {
    const box = $("liveEvidence");
    const items = result.items || [];
    const claims = result.claims || [];
    const errors = result.errors || [];

    const itemHtml = items.map((item) => `
      <li class="live-item">
        <a href="${esc(item.url)}" target="_blank" rel="noreferrer">${esc(item.title || "（无标题）")}</a>
        <div class="live-item-meta">${esc(item.author)} · ${item.votes} 赞同 · ${esc(item.contentType)} · 来自查询「${esc(item.query)}」</div>
        <p>${esc(trim(item.snippet, 190))}</p>
      </li>`).join("");

    const claimHtml = claims.map((c) => `
      <li class="live-claim">
        <div class="live-claim-head">
          <span class="live-polarity ${c.polarity === "pro" ? "pro" : "con"}">${c.polarity === "pro" ? "支持" : "反对"}${esc(c.option)}</span>
          <span class="live-tag">未审核</span>
        </div>
        <b>${esc(c.claim)}</b>
        <p class="live-quote">摘要原文：“${esc(c.evidence_quote)}”</p>
        <a href="${esc(c.source_url)}" target="_blank" rel="noreferrer">核对来源：${esc(trim(c.source_title, 42))}</a>
      </li>`).join("");

    const errorHtml = errors.map((e) => `<li>「${esc(e.query)}」：${esc(e.message)}</li>`).join("");

    box.innerHTML = `
      <div class="live-block">
        <div class="live-block-head">
          <h3>刚搜到的知乎讨论</h3>
          <span class="live-tag warn">未审核 · 未计入推荐分</span>
        </div>
        <p class="live-reason">这些内容只用来展示“你的问题下此刻还有什么新讨论”，不改变上面的推荐排序；上面的排序仍只使用已审核数据。</p>
        ${errorHtml ? `<div class="live-sub"><b>部分查询没有成功</b><ul>${errorHtml}</ul></div>` : ""}
        ${items.length ? `<ul class="live-items">${itemHtml}</ul>` : '<p class="live-empty">这次检索没有返回结果。可能是查询太窄，或接口额度受限；上面的推荐不受影响。</p>'}
        ${claims.length ? `<div class="live-sub"><b>从摘要里抽到的实时主张（引用已与摘要逐字比对）</b><ul class="live-claims">${claimHtml}</ul></div>` : ""}
        ${result.claims_error ? `<p class="live-reason">实时主张抽取失败（${esc(result.claims_error)}），已跳过，只展示原始检索结果。</p>` : ""}
      </div>`;
  }

  async function run() {
    if (busy) return;
    const text = ($("liveText") && $("liveText").value || "").trim();
    if (!text) {
      status("err", "先写一句你的情况，再点解析。");
      return;
    }
    if (text.length > 200) {
      status("err", "输入请控制在 200 字以内。");
      return;
    }

    busy = true;
    $("liveSubmit").disabled = true;
    $("liveResult").innerHTML = "";
    $("liveEvidence").innerHTML = "";
    const model = ($("liveModel") && $("liveModel").value) || "standard";
    const base = apiBase();

    let result;
    let mode = "live";
    let reason = "";
    if (!base) {
      try {
        result = await localMap(text);
      } catch (err) {
        status("err", `离线规则加载失败：${err.message || "未知错误"}`);
        busy = false;
        $("liveSubmit").disabled = false;
        return;
      }
      mode = "offline";
      reason = "当前页面没有配置实时接口，已改用本地关键词规则；它不做任何推断，只匹配你原话里的词。";
    } else {
      status("work", "正在把你的话翻译成条件…");
      try {
        result = await fetchJson("/interpret", { text, scenario: scenarioId(), model }, 50000);
      } catch (err) {
        try {
          result = await localMap(text);
          mode = "offline";
          reason = `实时解析没有成功（${err.message || err.code}），已改用本地关键词规则；它只匹配你原话里的词。`;
        } catch (e) {
          status("err", `实时解析失败：${err.message || err.code}；离线规则也没能加载。`);
          busy = false;
          $("liveSubmit").disabled = false;
          return;
        }
      }
    }

    const applied = window.applyConditions ? window.applyConditions(result.conditions) : {};
    renderInterpret(result, mode, reason);
    const count = Object.keys(applied || {}).length;
    status("ok", count ? `已按你的原话更新 ${count} 个条件；排序已在本地重算。` : "没有可更新的条件，推荐保持原样。");

    if (!base) {
      busy = false;
      $("liveSubmit").disabled = false;
      return;
    }

    status("work", "正在知乎检索并核对摘要引用，这一步可能需要十几秒…");
    try {
      const found = await fetchJson("/search", { queries: result.queries, scenario: scenarioId(), model, claims: true }, 50000);
      renderSearch(found);
      status("ok", count ? `已更新 ${count} 个条件，并检索到 ${found.items.length} 条实时讨论（未审核、不计分）。` : `已检索到 ${found.items.length} 条实时讨论（未审核、不计分）。`);
    } catch (err) {
      $("liveEvidence").innerHTML = `<div class="live-block"><p class="live-reason">实时检索失败：${esc(err.message || err.code)}。上面的推荐与分数不受影响，仍使用已审核数据。</p></div>`;
      status("err", "条件已更新，但实时检索失败；推荐分未受影响。");
    } finally {
      busy = false;
      $("liveSubmit").disabled = false;
    }
  }

  function resetForScenario() {
    const id = scenarioId();
    if ($("liveText")) $("liveText").placeholder = PLACEHOLDERS[id] || "";
    if ($("liveExample")) $("liveExample").dataset.text = EXAMPLES[id] || "";
    $("liveResult").innerHTML = "";
    $("liveEvidence").innerHTML = "";
    status("idle", "");
  }

  function init() {
    if (!$("liveForm")) return;
    $("liveForm").addEventListener("submit", (e) => { e.preventDefault(); run(); });
    if ($("liveExample")) {
      $("liveExample").addEventListener("click", (e) => {
        e.preventDefault();
        const text = e.currentTarget.dataset.text || "";
        if (!text) return;
        $("liveText").value = text;
        run();
      });
    }
    document.addEventListener("scenariochange", resetForScenario);
    resetForScenario();
    const base = apiBase();
    status("idle", base ? "接口已连接。写下你的情况，AI 只负责翻译和检索。" : "演示模式：未配置实时接口，将使用本地关键词规则（页面会明确标注）。");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
