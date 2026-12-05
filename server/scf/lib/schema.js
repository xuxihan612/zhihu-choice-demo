/* 服务端只认识这两个场景的条件白名单。
   模型可以说什么都不算数：落库前必须按这里的键和取值逐项校验。 */
const SCENARIOS = {
  coffee: {
    id: "coffee",
    label: "家用咖啡机",
    topic: "第一台家用咖啡机怎么选（胶囊机 vs 半自动）",
    options: ["胶囊机", "半自动咖啡机"],
    conditions: {
      freq: { label: "每天喝几杯", values: ["low", "high"] },
      clean: { label: "清洗意愿", values: ["none", "daily", "weekly"] },
      play: { label: "想不想自己控制萃取", values: ["none", "learn", "play"] },
    },
    defaultQueries: [
      "第一台咖啡机怎么选",
      "胶囊咖啡机和半自动咖啡机区别",
      "半自动咖啡机 清洗 麻烦吗",
    ],
  },
  grad: {
    id: "grad",
    label: "考研还是直接工作",
    topic: "本科毕业，考研还是直接工作",
    options: ["考研读研", "直接工作"],
    conditions: {
      major: { label: "本科专业的就业面", values: ["hard", "good"] },
      money: { label: "家里的经济压力", values: ["tight", "ok"] },
      goal: { label: "目标岗位的学历门槛", values: ["needs_master", "no_need"] },
    },
    defaultQueries: [
      "本科毕业 考研还是工作",
      "天坑专业 考研 值得吗",
      "考研三年 后悔",
    ],
  },
};

function getScenario(id) {
  return SCENARIOS[id] || null;
}

module.exports = { SCENARIOS, getScenario };
