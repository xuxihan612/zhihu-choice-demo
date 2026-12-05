/* 同一套结构支撑多个决策场景：条件、选项、规则表与默认值都按场景隔离。
   规则 cond 里每个键都命中才算触发；sources 引用 data.js 中的真实来源 id。 */
const COFFEE_CONDS = [
  { key:"freq", label:"每天喝几杯", opts:[["low","一杯或更少"],["high","两杯以上"]] },
  { key:"clean", label:"清洗意愿", opts:[["none","多一分钟都不想"],["daily","愿意每天十分钟"],["weekly","愿意每周大扫除"]] },
  { key:"play", label:"想不想自己控制萃取", opts:[["none","只想喝到就行"],["learn","想学一点"],["play","就想自己折腾"]] },
];
const COFFEE_OPTS = {
  capsule:{ name:"胶囊机", note:"放胶囊，按按钮，一分钟出杯" },
  semi:{ name:"半自动", note:"自己磨粉、布粉、压粉、打奶泡" },
};
const COFFEE_RULES = [
  { id:"c1", opt:"capsule", sign:1, w:2, label:"出杯快、步骤少，早上不占时间",
    cond:{ freq:["low"] }, sources:["coffee-s8","coffee-s7"] },
  { id:"c2", opt:"capsule", sign:1, w:3, label:"清洁相对简单，不用自己处理散粉",
    cond:{ clean:["none"] }, sources:["coffee-s4","coffee-s23"] },
  { id:"c3", opt:"capsule", sign:1, w:2, label:"不想研究参数也能稳定出一杯",
    cond:{ play:["none"] }, sources:["coffee-s4","coffee-s17"] },
  { id:"c4", opt:"capsule", sign:-1, w:3, label:"单杯四到五块，喝得越多越不划算",
    cond:{ freq:["high"] }, sources:["coffee-s8","coffee-s3","coffee-s5"] },
  { id:"c5", opt:"capsule", sign:-1, w:2, label:"烘焙和粉量是厂里定好的，浓淡改不了",
    cond:{ play:["learn","play"] }, sources:["coffee-s5"] },

  { id:"s1r", opt:"semi", sign:1, w:3, label:"研磨、粉量、萃取时间都能自己调",
    cond:{ play:["play"] }, sources:["coffee-s19","coffee-s27"] },
  { id:"s2r", opt:"semi", sign:1, w:1, label:"咖啡豆长期成本可低于胶囊，口感也能自己调",
    cond:{ play:["learn"] }, sources:["coffee-s5","coffee-s19"] },
  { id:"s3r", opt:"semi", sign:1, w:2, label:"喝得多时，咖啡豆的长期耗材成本更可控",
    cond:{ freq:["high"] }, sources:["coffee-s5"] },
  { id:"s4r", opt:"semi", sign:1, w:2, label:"愿意按清单做日常和深度清洁，才能长期保持好用",
    cond:{ clean:["weekly"] }, sources:["coffee-s9","coffee-s26"] },
  { id:"s5r", opt:"semi", sign:1, w:1, label:"日常清洁能带走大部分残垢，外露冲煮头更好冲",
    cond:{ clean:["daily","weekly"] }, sources:["coffee-s9","coffee-s21"] },
  { id:"s8r", opt:"semi", sign:1, w:1, label:"进阶机型支持温度、萃取量或压力细调",
    cond:{ play:["learn","play"] }, sources:["coffee-s25","coffee-s28"] },
  { id:"s6r", opt:"semi", sign:-1, w:4, label:"说明书翻三遍还是盲调，两周塞柜子吃灰",
    cond:{ play:["none"] }, sources:["coffee-s21","coffee-s29"] },
  { id:"s7r", opt:"semi", sign:-1, w:3, label:"每次用完要洗手柄、冲煮头、蒸汽棒，奶垢还要处理",
    cond:{ clean:["none"] }, sources:["coffee-s9","coffee-s26"] },
];

const GRAD_CONDS = [
  { key:"major", label:"本科专业的就业面", opts:[["hard","不好就业（天坑）"],["good","本科就能找到对口工作"]] },
  { key:"money", label:"家里的经济压力", opts:[["tight","需要尽快挣钱养家"],["ok","家里能支撑继续读书"]] },
  { key:"goal", label:"目标岗位的学历门槛", opts:[["needs_master","硬性要求硕士"],["no_need","更看经验与作品"]] },
];
const GRAD_OPTS = {
  grad:{ name:"考研读研", note:"再读两三年，换一个起点" },
  work:{ name:"直接工作", note:"马上有收入，边做边攒经验" },
};
const GRAD_RULES = [
  { id:"g1", opt:"grad", sign:1, w:4, label:"目标岗位把硕士写成硬门槛，本科会被卡在通道外",
    cond:{ goal:["needs_master"] }, sources:["grad-s16","grad-s105","grad-s25"] },
  { id:"g2", opt:"grad", sign:1, w:3, label:"本科专业就业面窄，读研是换赛道的现实路径",
    cond:{ major:["hard"] }, sources:["grad-s122","grad-s137","grad-s127"] },
  { id:"g3", opt:"grad", sign:1, w:1, label:"家里能支撑，脱产备考的机会成本相对可承受",
    cond:{ money:["ok"] }, sources:["grad-s26","grad-s90"] },
  { id:"g4", opt:"grad", sign:-1, w:2, label:"脱产备考没有收入，失利还会留下求职空档",
    cond:{ money:["tight"] }, sources:["grad-s59"] },
  { id:"g5", opt:"grad", sign:-1, w:1, label:"本科已能应聘目标岗位，读研的额外收益要重新算",
    cond:{ major:["good"] }, sources:["grad-s178"] },
  { id:"g6", opt:"grad", sign:-1, w:1, label:"天坑专业读研要做大量实验，出成果仍然看运气",
    cond:{ major:["hard"] }, sources:["grad-s122","grad-s175"] },
  { id:"g7", opt:"grad", sign:-1, w:1, label:"硕士学历也不一定好使，心仪岗位可能还看本科出身",
    cond:{ goal:["needs_master"] }, sources:["grad-s107"] },

  { id:"w1", opt:"work", sign:1, w:3, label:"家里需要尽快有收入，先工作最快缓解压力",
    cond:{ money:["tight"] }, sources:["grad-s55","grad-s32","grad-s134"] },
  { id:"w2", opt:"work", sign:1, w:2, label:"专业本科就能找到对口工作，直接就业问题不大",
    cond:{ major:["good"] }, sources:["grad-s101","grad-s74"] },
  { id:"w3", opt:"work", sign:1, w:2, label:"目标岗位更看实习与作品，经验积累比学历更直接",
    cond:{ goal:["no_need"] }, sources:["grad-s172"] },
  { id:"w4", opt:"work", sign:-1, w:2, label:"本科专业就业低端化，起薪和岗位质量都受限",
    cond:{ major:["hard"] }, sources:["grad-s122","grad-s37"] },
  { id:"w5", opt:"work", sign:-1, w:2, label:"本科考公可报岗位受限，晋升容易被学历卡住",
    cond:{ goal:["needs_master"] }, sources:["grad-s114","grad-s108"] },
];

const SCENARIOS = {
  coffee: {
    id:"coffee", tab:"家用咖啡机", title:"第一台咖啡机怎么选？",
    conditionsTitle:"先对齐你的使用习惯",
    conds:COFFEE_CONDS, opts:COFFEE_OPTS, rules:COFFEE_RULES,
    defaults:{ freq:"low", clean:"none", play:"none" },
    pipelineSourceId:"coffee-s8",
    hint:'试试把「每天喝几杯」改为<b>两杯以上</b>、「清洗意愿」改为<b>愿意每天十分钟</b>——推荐会翻转。',
    otherKindText:"导购软文",
  },
  grad: {
    id:"grad", tab:"考研还是直接工作", title:"本科毕业，考研还是直接工作？",
    conditionsTitle:"先对齐你的真实处境",
    conds:GRAD_CONDS, opts:GRAD_OPTS, rules:GRAD_RULES,
    defaults:{ major:"hard", money:"ok", goal:"needs_master" },
    pipelineSourceId:"grad-s16",
    hint:'试试把「家里的经济压力」改为<b>需要尽快挣钱养家</b>、「目标岗位的学历门槛」改为<b>更看经验与作品</b>——推荐会翻转。',
    otherKindText:"泛泛而谈的观点贴",
  },
};

let activeScenarioId = (window.SCENARIO_DATA && window.DEFAULT_SCENARIO) || "coffee";
let SCEN = SCENARIOS[activeScenarioId];
let CONDS = SCEN.conds, OPTS = SCEN.opts, RULES = SCEN.rules;

const state = { ...SCEN.defaults };
let prev = { ...state }, onlyReal = false, lastSourceButton = null;
let pipelineSourceId = SCEN.pipelineSourceId, pipelineClaimId = null;

const $ = (id) => document.getElementById(id);
let sourceMap = new Map(window.SOURCES.map(s => [s.id, s]));
const src = (id) => sourceMap.get(id);
const visible = (id) => !onlyReal || src(id).kind === "experience";
const hit = (rule, st) => Object.entries(rule.cond).every(([k,v]) => v.includes(st[k]));
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const condDef = (key) => CONDS.find(c => c.key === key);
const condValue = (key, value) => condDef(key)?.opts.find(o => o[0] === value)?.[1] || value || "未说明";
const shorten = (value, max=110) => String(value || "").length > max ? String(value).slice(0, max) + "…" : String(value || "");
const signed = (value) => value > 0 ? "+" + value.toFixed(1) : value.toFixed(1);

function evalOpt(opt, st){
  let score = 0, lines = [];
  for (const r of RULES.filter(x => x.opt === opt && hit(x, st))) {
    const all = r.sources.length;
    const keep = r.sources.filter(visible);
    if (!keep.length) continue;
    const factor = keep.length / all;
    score += r.sign * r.w * factor;
    const keys = Object.keys(r.cond);
    const missing = keep.filter(id => keys.some(k => src(id).known[k] === null)).length;
    const names = keys.map(k => condDef(k).label);
    lines.push({ rule:r, keep, factor, missing, names });
  }
  return { score, lines };
}

function render(){
  const ids = Object.keys(OPTS);
  const [idA, idB] = ids;
  const res = Object.fromEntries(ids.map(id => [id, evalOpt(id, state)]));
  const max = Math.max(0, res[idA].score, res[idB].score);
  const order = res[idA].score >= res[idB].score ? [idA, idB] : [idB, idA];
  const tied = res[idA].score === res[idB].score;
  const winner = tied ? null : order[0];
  $("grid").innerHTML = order.map(key => {
    const o = OPTS[key], r = res[key];
    const pct = max ? Math.round(Math.max(0, r.score) / max * 100) : 0;
    const pos = r.lines.filter(l => l.rule.sign > 0), neg = r.lines.filter(l => l.rule.sign < 0);
    const tagClass = tied ? "tie" : key === winner ? "" : "hide";
    const tagText = tied ? "两条并列，没有单一推荐" : "当前条件更适合";
    return `<div class="card ${tied ? "tie" : key === winner ? "win" : ""}">
      <h2>${o.name}</h2>
      <div class="tag ${tagClass}">${tagText}</div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="score">相对匹配 ${signed(r.score)}</div>
      <div class="sec">适合你的地方</div>
      ${pos.length ? pos.map(line).join("") : '<div class="item"><span class="txt"><em>你选的条件里，没有答主提到它的优势</em></span></div>'}
      <div class="sec">要接受的代价</div>
      ${neg.length ? neg.map(line).join("") : '<div class="item"><span class="txt"><em>没有答主提到与你条件冲突的代价</em></span></div>'}
    </div>`;
  }).join("");

  const currentCase = CONDS.map(c => `${c.label}「${condValue(c.key, state[c.key])}」`).join("、");

  const sameCase = (s) => {
    const stated = Object.entries(s.known).filter(([,v]) => v !== null);
    return stated.length > 0 && stated.every(([k,v]) => v === state[k]);
  };
  const byVotes = (a,b) => b.votes - a.votes;
  const pool = window.SOURCES.filter(s => visible(s.id) && s.leans && sameCase(s));
  let forCap = pool.filter(s => s.leans === idA).sort(byVotes);
  let forSemi = pool.filter(s => s.leans === idB).sort(byVotes);
  const exactConflict = !!(forCap.length && forSemi.length);
  // 没有完全同条件的对立来源时，仍展示真实分歧，但明确标注条件不同或缺失，绝不冒充同条件证据。
  if (!exactConflict) {
    const visibleOpposing = window.SOURCES.filter(s => visible(s.id) && s.leans);
    forCap = visibleOpposing.filter(s => s.leans === idA).sort(byVotes);
    forSemi = visibleOpposing.filter(s => s.leans === idB).sort(byVotes);
  }
  const conflictPool = exactConflict ? pool : [...forCap, ...forSemi];
  renderConflict(forCap, forSemi, exactConflict);

  const used = new Set([
    ...Object.values(res).flatMap(r => r.lines.flatMap(l => l.keep)),
    ...conflictPool.map(s => s.id),
  ]);
  const kinds = Object.keys(window.KIND_LABEL);
  if ($("count")) $("count").textContent = "";

  bindCards();
  renderPipeline();
}

function line(l){
  const r = l.rule;
  const chips = r.sources.map(id => {
    const s = src(id);
    return `<button class="src ${s.kind==="guide"?"guide":""} ${visible(id)?"":"off"}" data-id="${esc(id)}">${esc(s.author || s.title.slice(0,8))} · ${s.votes} 赞</button>`;
  }).join("");
  const matched = Object.entries(r.cond).map(([k,values]) => `${condDef(k).label}是「${condValue(k, state[k])}」`).join("、");
  const note = l.missing ? `<div class="gap">支撑这条的 ${l.keep.length} 位答主里，${l.missing} 位没写清自己的「${l.names.join("、")}」</div>` : "";
  const half = l.factor < 1 ? `<em>（导购或教程已过滤，权重减半）</em>` : "";
  return `<div class="item" data-rule="${esc(r.id)}"><span class="txt">${r.label} ${half}</span><div class="rule-cond">命中：${esc(matched)}</div><div class="srcs">${chips}</div>${note}</div>`;
}

function conditionChips(values){
  return `<div class="condition-list">${CONDS.map(c => {
    const value = values[c.key];
    if (!value) return `<span class="condition-chip">${c.label}：未说明</span>`;
    const cls = value === state[c.key] ? "match" : "different";
    const suffix = value === state[c.key] ? " · 与你一致" : " · 与你不同";
    return `<span class="condition-chip ${cls}">${c.label}：${esc(condValue(c.key, value))}${suffix}</span>`;
  }).join("")}</div>`;
}

function leanClaims(source, lean){
  return source.claims.filter(c => (c.option === lean && c.polarity === "pro") || (c.option !== lean && c.polarity === "con"));
}

/* 留白说明：未说明的条件一律留白，不让模型补猜 */
const BLANK_NOTE = "多数答主没有交代自己的使用条件。我们没有让模型补猜——补上去的是幻觉，不是证据。未说明的项一律留白。";

function conflictSide(lean, sources, exact){
  const name = OPTS[lean].name;
  const body = sources.slice(0,2).map(s => {
    const claims = leanClaims(s, lean).slice(0,2);
    return `<div class="conflict-source">
      <div class="conflict-author"><b>${esc(s.author)}</b><span>${s.votes} 赞同 · ${esc(window.KIND_LABEL[s.kind])}</span></div>
      <div class="source-case"><b>答主已说明条件</b>${conditionChips(s.known)}</div>
      ${claims.map(c => `<div class="conflict-claim">
        <p><strong>${esc(c.claim)}</strong></p>
        ${conditionChips(c.conditions)}
        <div class="claim-cost">${c.cost ? "代价：" + esc(c.cost.text) : "代价：这条主张未记录单独代价"}</div>
        <div class="mini-evidence">原文：“${esc(shorten(c.evidence_quote, 120))}”</div>
        <div class="source-actions"><button class="src ${s.kind==="guide"?"guide":""}" data-id="${esc(s.id)}" data-claim="${esc(c.claim_id)}">查看完整证据</button><a href="${esc(s.url)}" target="_blank" rel="noreferrer">知乎原文</a></div>
      </div>`).join("")}
    </div>`;
  }).join("");
  return `<div class="side ${lean===Object.keys(OPTS)[0]?"cap":"semi"}"><h3>更支持${name}</h3><p class="side-note">${exact ? "以下主张来自当前条件下有明确条件披露的来源。" : "以下为真实相反经验；条件不同或未说明，不作为同条件证据。" + BLANK_NOTE}</p>${body}</div>`;
}

function renderConflict(forCap, forSemi, exact){
  if (!forCap.length || !forSemi.length){
    $("conflict").innerHTML = `<section class="conflict-panel" aria-labelledby="conflictTitle"><div class="section-heading"><h2 id="conflictTitle">相同条件下，为什么答案会相反？</h2></div><div class="conflict-empty">当前筛选范围内暂未找到倾向相反且能核对的来源。</div></section>`;
    return;
  }
  $("conflict").innerHTML = `<section class="conflict-panel" aria-labelledby="conflictTitle">
    <div class="section-heading"><h2 id="conflictTitle">${exact ? "相同条件下，为什么答案会相反？" : "条件不同，经验为什么仍然相反？"}</h2><p>${exact ? "只匹配双方明确说出的条件；未说明的条件不推断。并排核对主张、条件和代价。" : "当前没有完全同条件的对立来源。下面并排展示真实分歧，并逐项标出条件差异与信息缺口，不把不同条件硬凑成同条件证据。"}</p></div>
    <div class="versus">${conflictSide(Object.keys(OPTS)[0], forCap, exact)}${conflictSide(Object.keys(OPTS)[1], forSemi, exact)}</div>
  </section>`;
}

function bindCards(){
  document.querySelectorAll(".src").forEach(b => b.onclick = () => openDrawer(b.dataset.id, b.dataset.claim));
  document.querySelectorAll(".trace").forEach(b => b.onclick = () => showPipeline(b.dataset.id, b.dataset.claim));
}

function claimConditions(values){
  return CONDS.map(c => {
    const v = values[c.key];
    const name = c.opts.find(o => o[0] === v);
    return v ? `<span class="ok">${c.label}：${esc(name ? name[1] : v)}</span>` : `<span class="miss">${c.label}：这条主张未说明</span>`;
  }).join("<br>");
}

function validationSummary(c){
  const v = c.validation;
  const conditionOk = v.condition_support.every(x => x.supported);
  return `程序校验：结构、主证据逐字、条件词面支持${conditionOk ? "通过" : "未通过"}${v.cost_evidence_exact === null ? "；无单独代价证据" : v.cost_evidence_exact ? "；代价证据逐字通过" : "；代价证据未通过"}`;
}

function openDrawer(id, claimId){
  const s = src(id);
  if (!s || !$("drawerBody")) return;
  lastSourceButton = document.activeElement;
  const claims = Array.isArray(s.claims) ? s.claims : [];
  const claimHtml = claims.map(c => `
    <div class="claim ${c.claim_id===claimId?"claim-focus":""}" id="claim-${esc(c.claim_id)}" data-claim-id="${esc(c.claim_id)}">
      <div class="claim-meta">${esc(OPTS[c.option].name)} · ${c.polarity === "pro" ? "支持" : "反对"} · ${esc(window.KIND_LABEL[c.source_type])} · 模型置信度 ${c.confidence.toFixed(2)}</div>
      <p class="claim-text">${esc(c.claim)}</p>
      <div class="condbox">${claimConditions(c.conditions)}</div>
      <p class="claim-evidence">${esc(c.evidence_quote)}</p>
      ${c.cost ? `<div class="claim-meta">代价：${esc(c.cost.text)}</div><p class="claim-evidence">${esc(c.cost.evidence_quote)}</p>` : ""}
      <div class="claim-status">${esc(validationSummary(c))}</div>
      <button class="trace-button trace" data-id="${esc(s.id)}" data-claim="${esc(c.claim_id)}">查看这条主张的 AI 处理链路</button>
    </div>`).join("");
  $("drawerBody").innerHTML = `
    <div class="drawer-head">
      <button class="close" id="closeDrawer" type="button">关闭</button>
      <h4 id="drawerTitle">${esc(s.title)}</h4>
      <div class="kv">${esc(s.author || "匿名")}${s.badge ? "｜" + esc(s.badge) : ""}｜${s.votes} 赞同｜来源类型：${esc(window.KIND_LABEL[s.kind])}</div>
      <a class="original-link" href="${esc(s.url)}" target="_blank" rel="noreferrer">在知乎打开原文</a>
    </div>
    <div class="condbox"><b>该来源已明确的条件</b><br>${claimConditions(s.known)}</div>
    <div class="sec">已审核主张与逐字证据（${claims.length} 条）</div>
    ${claimHtml || '<p class="claim-evidence">该来源暂无可展示的已审核主张。</p>'}`;
  const drawer = $("drawer");
  drawer.inert = false;
  drawer.classList.add("open");
  drawer.scrollTop = 0;
  $("drawerScrim").classList.add("open");
  $("drawerScrim").setAttribute("aria-hidden", "false");
  document.querySelector(".wrap").inert = true;
  document.body.classList.add("drawer-body-open");
  bindCards();
  $("closeDrawer").onclick = closeDrawer;
  $("closeDrawer").focus({preventScroll:true});
  if (claimId) requestAnimationFrame(() => {
    const target = [...drawer.querySelectorAll("[data-claim-id]")].find(el => el.dataset.claimId === claimId);
    const head = drawer.querySelector(".drawer-head");
    if (target && head) {
      const headTop = Math.max(0, head.getBoundingClientRect().top - drawer.getBoundingClientRect().top);
      target.style.scrollMarginTop = `${headTop + head.offsetHeight + 18}px`;
      target.scrollIntoView({block:"start"});
    }
  });
}

function closeDrawer(){
  const drawer = $("drawer");
  if (!drawer.classList.contains("open")) return;
  drawer.classList.remove("open");
  drawer.inert = true;
  $("drawerScrim").classList.remove("open");
  $("drawerScrim").setAttribute("aria-hidden", "true");
  document.querySelector(".wrap").inert = false;
  document.body.classList.remove("drawer-body-open");
  if (lastSourceButton && document.contains(lastSourceButton)) lastSourceButton.focus({preventScroll:true});
}

function renderConds(){
  $("conds").innerHTML = CONDS.map(c => `
    <div class="cond"><h3>${c.label}</h3><div class="pills">
      ${c.opts.map(([v,t]) => `<button class="pill" data-k="${c.key}" data-v="${v}" aria-pressed="${state[c.key]===v}">${t}</button>`).join("")}
    </div></div>`).join("");
  document.querySelectorAll(".pill").forEach(p => p.onclick = () => {
    prev = { ...state };
    state[p.dataset.k] = p.dataset.v;
    document.querySelectorAll(`.pill[data-k="${p.dataset.k}"]`).forEach(x => x.setAttribute("aria-pressed", x.dataset.v === p.dataset.v));
    explainFlip();
    render();
  });
}

function explainFlip(){
  const [optA, optB] = Object.keys(OPTS);
  const margin = (st) => evalOpt(optA, st).score - evalOpt(optB, st).score;
  const now = margin(state), before = margin(prev);
  const winLabel = (value) => value === 0 ? "两种选择并列" : value > 0 ? OPTS[optA].name : OPTS[optB].name;
  const win = winLabel(now), beforeWin = winLabel(before);
  let best = null;
  for (const c of CONDS) {
    if (state[c.key] === prev[c.key]) continue;
    const back = { ...state, [c.key]:prev[c.key] };
    const delta = Math.abs(now - margin(back));
    if (!best || delta > best.delta) best = { key:c.key, label:c.label, delta };
  }
  const tieMessage = "当前两种选择得分相同，没有单一推荐；卡片顺序仅用于稳定展示。";
  const changeMessage = best ? `改动最大的「${best.label}」让两条建议的差距移动了 ${best.delta.toFixed(1)} 分。` : "";
  $("flipText").innerHTML = now === 0
    ? `${tieMessage}${changeMessage}`
    : best
      ? (beforeWin !== win
        ? `推荐从<b>${beforeWin}</b>变为<b>${win}</b>。${changeMessage}`
        : `现在排在前面的是<b>${win}</b>，顺序没有反转。${changeMessage}`)
      : `现在的条件组合下，<b>${win}</b>排在前面。`;
}

function setupPipelineControls(){
  if (!$("pipelineSource") || !$("pipelineClaim")) return;
  $("pipelineSource").innerHTML = window.SOURCES.map(s => `<option value="${esc(s.id)}">${esc(s.author)} · ${esc(shorten(s.title, 30))}</option>`).join("");
  $("pipelineSource").value = pipelineSourceId;
  $("pipelineSource").onchange = (e) => {
    pipelineSourceId = e.target.value;
    setupPipelineClaims();
    renderPipeline();
  };
  $("pipelineClaim").onchange = (e) => { pipelineClaimId = e.target.value; renderPipeline(); };
  setupPipelineClaims();
}

function setupPipelineClaims(){
  if (!$("pipelineClaim")) return;
  const s = src(pipelineSourceId);
  if (!s) return;
  if (!s.claims.some(c => c.claim_id === pipelineClaimId)) pipelineClaimId = s.claims[0]?.claim_id || null;
  $("pipelineClaim").innerHTML = s.claims.map((c,i) => `<option value="${esc(c.claim_id)}">${i+1}. ${esc(shorten(c.claim, 34))}</option>`).join("");
  $("pipelineClaim").value = pipelineClaimId || "";
}

function statusHtml(value, na=false){
  if (na) return '<span class="na">不适用</span>';
  return value ? '<span class="pass">通过</span>' : '<span class="na">未通过</span>';
}

function renderPipeline(){
  if (!$("pipelineFlow")) return;
  const s = src(pipelineSourceId);
  if (!s) return;
  const c = s.claims.find(x => x.claim_id === pipelineClaimId) || s.claims[0];
  if (!c) return;
  const v = c.validation;
  const supportText = v.condition_support.length
    ? v.condition_support.map(x => `${condDef(x.key).label}命中词：${x.matched_terms.join("、")}`).join("；")
    : "这条主张未声明使用条件，不补猜。";
  const activeRules = RULES.filter(r => r.sources.includes(s.id) && hit(r, state));
  const res = Object.fromEntries(Object.keys(OPTS).map(id => [id, evalOpt(id, state)]));
  const scoring = !visible(s.id)
    ? `<p>该来源已被“只看真实使用经验”过滤，不参与当前计分。</p>`
    : activeRules.length
      ? activeRules.map(r => {
          const keep = r.sources.filter(visible);
          const factor = keep.length / r.sources.length;
          const contribution = r.sign * r.w * factor;
          return `<div class="rule-score"><b>${esc(r.label)}</b><br>命中 ${esc(Object.entries(r.cond).map(([k]) => condDef(k).label).join("、"))}；${r.sign>0?"支持":"反对"}${OPTS[r.opt].name}；规则贡献 ${signed(contribution)}</div>`;
        }).join("")
      : `<p>该来源当前没有命中推荐规则；它仍保留在证据库中，供你核对，不强行参与排序。</p>`;
  $("pipelineFlow").innerHTML = `
    <article class="pipe-step">
      <h3><span>1</span>知乎原文</h3>
      <div class="pipe-kv">${esc(s.author)} · ${s.votes} 赞同 · ${esc(window.KIND_LABEL[s.kind])}<br>${esc(s.title)}</div>
      <div class="raw-text">${esc(c.raw_excerpt || c.evidence_quote)}</div>
      <a href="${esc(s.url)}" target="_blank" rel="noreferrer">打开知乎原文核对</a>
    </article>
    <article class="pipe-step">
      <h3><span>2</span>AI 离线抽取</h3>
      <dl class="structured">
        <div><dt>主张</dt><dd>${esc(c.claim)}</dd></div>
        <div><dt>选项与方向</dt><dd>${esc(OPTS[c.option].name)} · ${c.polarity==="pro"?"支持":"反对"}</dd></div>
        <div><dt>使用条件</dt><dd>${CONDS.map(x => `${x.label}：${condValue(x.key,c.conditions[x.key])}`).join("；")}</dd></div>
        <div><dt>代价</dt><dd>${c.cost ? esc(c.cost.text) : "未记录"}</dd></div>
        <div><dt>模型置信度</dt><dd>${c.confidence.toFixed(2)}（仅表示抽取置信度）</dd></div>
      </dl>
    </article>
    <article class="pipe-step">
      <h3><span>3</span>程序校验</h3>
      <ul class="check-list">
        <li><span>固定 JSON Schema</span>${statusHtml(v.schema_valid)}</li>
        <li><span>主证据是原文逐字子串</span>${statusHtml(v.main_evidence_exact)}</li>
        <li><span>代价证据是原文逐字子串</span>${statusHtml(v.cost_evidence_exact, v.cost_evidence_exact===null)}</li>
        <li><span>已声明条件有词面支持</span>${statusHtml(v.condition_support.every(x => x.supported))}</li>
        <li><span>AI 审核状态</span>${statusHtml(v.review_approved)}</li>
      </ul>
      <p class="support-detail">${esc(supportText)}<br>正文指纹：${esc(s.content_sha256.slice(0,16))}…</p>
    </article>
    <article class="pipe-step">
      <h3><span>4</span>确定性重排</h3>
      <div class="pipe-kv">当前条件：${esc(CONDS.map(x => `${x.label}「${condValue(x.key,state[x.key])}」`).join("、"))}</div>
      <div class="score-line">${Object.keys(OPTS).map(id => `<span>${esc(OPTS[id].name)} <b>${signed(res[id].score)}</b></span>`).join("")}</div>
      ${scoring}
      <p class="pipeline-note">同一组条件重复计算，结果一致；页面不调用模型。</p>
    </article>`;
}

function showPipeline(id, claimId){
  if (!src(id)) return;
  closeDrawer();
  pipelineSourceId = id;
  $("pipelineSource").value = id;
  setupPipelineClaims();
  if (claimId) pipelineClaimId = claimId;
  $("pipelineClaim").value = pipelineClaimId || "";
  renderPipeline();
  $("pipeline").scrollIntoView({behavior:"smooth", block:"start"});
  $("pipelineSource").focus({preventScroll:true});
}

if ($("onlyReal")) $("onlyReal").onchange = (e) => { onlyReal = e.target.checked; prev = { ...state }; explainFlip(); render(); };
if ($("drawerScrim")) $("drawerScrim").onclick = closeDrawer;
document.addEventListener("keydown", e => {
  const drawer = $("drawer");
  if (e.key === "Escape") closeDrawer();
  if (e.key === "Tab" && drawer.classList.contains("open")){
    const focusable = [...drawer.querySelectorAll('button,a[href],select,input,[tabindex]:not([tabindex="-1"])')].filter(el => !el.disabled);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length-1];
    if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  }
});

function updateHeader(){
  if ($("title")) $("title").textContent = SCEN.title;
  if ($("conditionsTitle")) $("conditionsTitle").textContent = SCEN.conditionsTitle;
  if ($("onlyRealLabel")) $("onlyRealLabel").textContent = `只看${window.KIND_LABEL.experience || "真实亲历经验"}`;
  const total = window.SOURCES.length;
  const real = window.SOURCES.filter(s => s.kind === "experience").length;
  if ($("qualityNote")) $("qualityNote").innerHTML =
    `${total} 个来源 · ${window.DEMO_STATS.claim_count} 条已审核主张 · <b>${real} 条真实亲历</b>`;
  if ($("statSources")) $("statSources").textContent = total;
  if ($("statSourcesLabel")) $("statSourcesLabel").textContent = SCEN.tab + "来源";
  if ($("statClaims")) $("statClaims").textContent = window.DEMO_STATS.claim_count;
}

function renderScenarioTabs(){
  if (!$("scenarioTabs")) return;
  $("scenarioTabs").innerHTML = Object.values(SCENARIOS).map(s =>
    `<button class="scenario-tab" type="button" role="tab" data-scenario="${esc(s.id)}"` +
    ` aria-selected="${s.id === activeScenarioId}">${esc(s.tab)}</button>`).join("");
  document.querySelectorAll(".scenario-tab").forEach(b => {
    b.onclick = () => applyScenario(b.dataset.scenario);
  });
}

/* 非默认场景的数据按需加载：首次切换时注入 data-<id>.js，加载失败给出明确提示。 */
const scenarioLoads = {};
function loadScenarioData(id){
  if (window.SCENARIO_DATA && window.SCENARIO_DATA[id]) return Promise.resolve();
  if (!window.SCENARIO_FILES || !window.SCENARIO_FILES[id]) return Promise.reject(new Error("unknown scenario"));
  if (!scenarioLoads[id]) {
    scenarioLoads[id] = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = window.SCENARIO_FILES[id].file;
      s.onload = () => (window.SCENARIO_DATA && window.SCENARIO_DATA[id]) ? resolve() : reject(new Error("empty data"));
      s.onerror = () => { delete scenarioLoads[id]; s.remove(); reject(new Error("load failed")); };
      document.head.appendChild(s);
    });
  }
  return scenarioLoads[id];
}

/* 切换场景只换数据与规则表，渲染、校验和过滤逻辑完全复用。 */
function applyScenario(id){
  if (!SCENARIOS[id] || !window.SCENARIO_DATA) return;
  if (!window.SCENARIO_DATA[id]) {
    const tab = document.querySelector(`.scenario-tab[data-scenario="${id}"]`);
    const label = tab ? tab.textContent : "";
    if (tab) { tab.textContent = "加载中…"; tab.disabled = true; }
    loadScenarioData(id).then(() => {
      applyScenario(id);
    }).catch(() => {
      if (tab) { tab.textContent = label + "（加载失败，点击重试）"; tab.disabled = false; }
    });
    return;
  }
  closeDrawer();
  activeScenarioId = id;
  SCEN = SCENARIOS[id];
  CONDS = SCEN.conds; OPTS = SCEN.opts; RULES = SCEN.rules;
  const data = window.SCENARIO_DATA[id];
  window.SOURCES = data.sources;
  window.KIND_LABEL = data.kindLabel;
  window.META = data.meta;
  window.DEMO_STATS = data.stats;
  sourceMap = new Map(data.sources.map(s => [s.id, s]));
  Object.keys(state).forEach(k => { delete state[k]; });
  Object.assign(state, SCEN.defaults);
  prev = { ...state };
  pipelineSourceId = SCEN.pipelineSourceId;
  pipelineClaimId = null;
  renderScenarioTabs();
  updateHeader();
  renderConds();
  explainFlip();
  render();
  setupPipelineControls();
  swapMascot(id);
  document.dispatchEvent(new CustomEvent("scenariochange", { detail: { id } }));
}

/* 场景切换时刘看山换表情，纯装饰，不影响数据与规则。 */
function swapMascot(id){
  const m = $("kanshanMascot");
  if (!m) return;
  const src = id === "grad" ? "assets/kanshan-computer.gif" : "assets/kanshan-wave.gif";
  if (m.getAttribute("src") === src) return;
  m.classList.add("pop");
  setTimeout(() => {
    m.src = src;
    m.classList.remove("pop");
  }, 140);
}

/* how 页：链路场景切换。复用数据懒加载，切换后重建控件与链路。 */
function renderHowScenarioTabs(){
  const box = $("howScenarioTabs");
  if (!box) return;
  box.innerHTML = Object.values(SCENARIOS).map(s =>
    `<button class="scenario-tab" type="button" role="tab" data-scenario="${esc(s.id)}"` +
    ` aria-selected="${s.id === activeScenarioId}">${esc(s.tab)}</button>`).join("");
  document.querySelectorAll("#howScenarioTabs .scenario-tab").forEach(b => {
    b.onclick = () => {
      const id = b.dataset.scenario;
      if (!window.SCENARIO_DATA || !window.SCENARIO_DATA[id]) {
        const label = b.textContent; b.textContent = "加载中…"; b.disabled = true;
        loadScenarioData(id).then(() => { activeScenarioId = id; renderHowScenarioTabs(); initHowScenario(id); })
          .catch(() => { b.textContent = label + "（加载失败，点击重试）"; b.disabled = false; });
        return;
      }
      activeScenarioId = id; renderHowScenarioTabs(); initHowScenario(id);
    };
  });
}
function initHowScenario(id){
  const d = window.SCENARIO_DATA && window.SCENARIO_DATA[id];
  if (!d) return;
  SCEN = SCENARIOS[id];
  window.SOURCES = d.sources; window.KIND_LABEL = d.kindLabel;
  window.META = d.meta; window.DEMO_STATS = d.stats;
  sourceMap = new Map(d.sources.map(x => [x.id, x]));
  pipelineSourceId = SCEN.pipelineSourceId;
  pipelineClaimId = null;
  setupPipelineControls();
  renderPipeline();
}

/* 按页面初始化：首页只展示导航，体验页跑交互，运作页只渲染链路。 */
const PAGE = document.body.dataset.page || "demo";
if ($("foot")) $("foot").innerHTML = "";
function initPage(){
  if (PAGE === "demo") {
    renderScenarioTabs();
    applyScenario(activeScenarioId);
  } else if (PAGE === "how") {
    renderHowScenarioTabs();
    initHowScenario(activeScenarioId);
  }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPage);
else initPage();

/* 自由输入页用：把外部得到的条件写回本地状态，再走同一套重算与解释。
   排序仍然只由这里的公开规则决定，不接受任何外部分数。 */
window.applyConditions = function (partial) {
  const before = { ...state };
  const applied = {}, ignored = [];
  for (const [key, value] of Object.entries(partial || {})) {
    const def = CONDS.find(c => c.key === key);
    if (!def || !def.opts.some(o => o[0] === value)) { ignored.push(key); continue; }
    state[key] = value;
    applied[key] = value;
  }
  prev = before;
  document.querySelectorAll(".pill").forEach(x => x.setAttribute("aria-pressed", String(state[x.dataset.k] === x.dataset.v)));
  explainFlip();
  render();
  Object.keys(applied).forEach(key => {
    document.querySelectorAll(`.pill[data-k="${key}"][aria-pressed="true"]`).forEach(el => {
      el.classList.add("pill-hit");
      setTimeout(() => el.classList.remove("pill-hit"), 950);
    });
  });
  return applied;
};
window.getConditionLabel = (key) => (condDef(key) ? condDef(key).label : key);
window.getConditionValueLabel = (key, value) => condValue(key, value);
window.getScenarioId = () => activeScenarioId;

/* 演示与自检用：程序化切换条件并读取结果 */
window.__demo = {
  set(f, c, p) {
    prev = { ...state };
    Object.assign(state, { freq:f, clean:c, play:p });
    document.querySelectorAll(".pill").forEach(x => x.setAttribute("aria-pressed", state[x.dataset.k] === x.dataset.v));
    explainFlip();
    render();
    return {
      first: document.querySelector(".card h2").innerText,
      tied: [...document.querySelectorAll(".card.tie")].length === 2,
      tieTags: [...document.querySelectorAll(".card.tie .tag")].map(tag => tag.innerText),
      scores: [...document.querySelectorAll(".score")].map(s => s.innerText.replace("相对匹配 ", "")),
      conflict: !!document.querySelector(".conflict-panel .versus"),
      conflictSources: document.querySelectorAll(".conflict-source").length,
      lines: document.querySelectorAll(".item").length,
      explanation: $("flipText").innerText,
      pressed: [...document.querySelectorAll('.pill[aria-pressed="true"]')].map(x => `${x.dataset.k}:${x.dataset.v}`).sort(),
      pipeline: { source:$("pipelineSource").value, claim:$("pipelineClaim").value, steps:document.querySelectorAll(".pipe-step").length },
    };
  },
  inspect() {
    const ids = new Set(window.SOURCES.map(s => s.id));
    const missingRuleSources = RULES.flatMap(r => r.sources).filter(id => !ids.has(id));
    const claims = window.SOURCES.flatMap(s => s.claims || []);
    return {
      sources: window.SOURCES.length,
      claims: claims.length,
      expectedClaims: window.DEMO_STATS.claim_count,
      missingRuleSources,
      completeBacklinks: window.SOURCES.filter(s => /^https:\/\/(www\.zhihu\.com|zhuanlan\.zhihu\.com)\//.test(s.url)).length,
      reviewedClaims: claims.filter(c => c.reviewed === true).length,
      exactMainEvidence: claims.filter(c => c.validation?.main_evidence_exact === true).length,
      exactCostEvidence: claims.filter(c => c.validation?.cost_evidence_exact === true).length,
      supportedConditions: claims.flatMap(c => c.validation?.condition_support || []).filter(x => x.supported === true).length,
      pipelineMode: window.META.pipelineMode,
      modelCalledInBrowser: window.META.modelCalledInBrowser,
      humanDoubleReviewCompleted: window.META.humanDoubleReviewCompleted,
      qualityReportingEligible: window.META.qualityReportingEligible,
      viewport: { width:innerWidth, height:innerHeight },
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  },
};
