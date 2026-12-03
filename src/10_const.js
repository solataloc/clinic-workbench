/* ============================================================
   10_const.js · 常量 / 枚举 / 导航契约
   本文件是「26 项导航」的唯一定义源：12 / 7 / 7
   三台共用同一套渲染器，靠这里的白名单分流
   ============================================================ */
(function () {
  'use strict';
  var V = (window.__V9 = window.__V9 || {});

  /* ---------- 生命周期（唯一真源，P1–P8） ---------- */
  V.LC8 = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'];
  V.LC_ST7 = {
    P1: '待咨询', P2: '咨询中', P3: '方案沟通', P4: '待治疗',
    P5: '治疗中', P6: '待跟进', P7: '随访中', P8: '已完成'
  };
  V.LC_SI = { P1: 1, P2: 2, P3: 3, P4: 4, P5: 5, P6: 6, P7: 7, P8: 8 };
  /* 反向表：中文/数字 → 阶段码。旧叫法一并兼容（信息不删除） */
  V.ST7_LC = {};
  V.SI_LC = {};
  Object.keys(V.LC_ST7).forEach(function (k) {
    V.ST7_LC[V.LC_ST7[k]] = k;
    V.SI_LC[V.LC_SI[k]] = k;
  });
  V.ST7_LC['复诊'] = 'P7';        /* 历史叫法保留 */
  V.ST7_LC['长期管理'] = 'P8';

  V.lcSi = function (lc) { return V.LC_SI[lc] || 0; };
  V.lcSt7 = function (lc) { return V.LC_ST7[lc] || '—'; };
  V.lcTag = function (lc) {
    var n = V.lcSi(lc);
    var cls = n <= 2 ? 'tg-gray' : n === 3 ? 'tg-orange' : n === 4 ? 'tg-blue'
      : n === 5 ? 'tg-teal' : n === 6 ? 'tg-purple' : n === 7 ? 'tg-green' : 'tg-green';
    return '<span class="tg ' + cls + '">' + lc + ' ' + V.lcSt7(lc) + '</span>';
  };

  /* ---------- 角色 ---------- */
  V.ROLES = ['consultant', 'doctor', 'director'];
  V.ROLE_CN = { consultant: '咨询师', doctor: '医生', director: '院长' };
  V.ROLE_BR = { consultant: '咨询师台', doctor: '医生台', director: '院长台' };

  /* ---------- 业务枚举 ---------- */
  V.PROJECTS = ['超声炮', '热玛吉', '黄金微针', '水光针', '光子嫩肤', '皮秒', 'DPL'];
  V.SOURCES = ['自然到店', '老客转介', '线上咨询', '美团点评', '抖音', '小红书', '渠道合作'];
  V.ROOMS = ['诊疗室 A', '诊疗室 B', '注射室', '光电室', '手术室 1'];
  V.PAY_METHODS = ['微信支付', '支付宝', '银行卡', '现金', '对公转账', '分期（3 期）', '分期（6 期）'];
  V.ORDER_STATUS = ['待支付', '已支付', '已分期', '已退款'];
  V.CHANNELS = ['电话', '企微', '短信'];

  /* ---------- 随访完整流程（Rev4 · 规则 → 计划 → 提醒 → 执行 → 回收） ---------- */
  V.FU_RULE_KIND = ['设备类', '注射类', '通用'];
  V.FU_RULE_STATUS = ['启用', '暂停'];
  /* 规则适用人群（决定自动生成计划时命中哪些客户） */
  V.FU_AUDIENCE = ['全部客户', '年消费 ≥10W', '维护期（P6–P8）', '敏感肌标签', '价格敏感'];
  V.FU_RULE_SCOPES = ['*', '超声炮', '热玛吉', '黄金微针', '水光针', '光子嫩肤', '皮秒', 'DPL'];

  /* 计划状态机：待启动 → 进行中 →（已完成 | 已终止）
     「异常」是叠加标记，不是独立状态（一个进行中的计划可以带异常） */
  V.FU_PLAN_STATUS = ['待启动', '进行中', '已完成', '已终止'];
  /* 节点状态机：未开始 → 待执行 →（已完成 | 已跳过 | 已取消）
     逾期/失联同样是叠加标记，由 due + attempt 推导，不单独存 */
  V.FU_NODE_STATUS = ['未开始', '待执行', '已完成', '已跳过', '已取消'];

  /* 异常分类（完整流程里的「回收」环节靠它分流） */
  V.FU_EXCEPTIONS = [
    { k: 'unreachable', t: '失联', desc: '连续 3 次未接通 → 回流主管并降频' },
    { k: 'overdue', t: '逾期', desc: '节点超期未执行 → 标红并催办' },
    { k: 'deferred', t: '客户暂缓', desc: '客户主动要求暂缓 → 暂缓处理并记录原因' },
    { k: 'recheck', t: '需复诊', desc: '随访发现异常 → 直接开复诊预约' },
    { k: 'lost', t: '已流失', desc: '确认不再回访 → 终止计划' }
  ];

  /* ---------- AI 建议三态（Rev4 · 建议 → 采纳 → 落库 → 留痕 → 可撤销） ---------- */
  V.AI_STATUS = ['待确认', '已采纳', '已忽略'];
  V.AI_TYPES = {
    risk: { t: '风险', cls: 'tg-red', desc: '临床风险信号' },
    gap: { t: '缺项', cls: 'tg-orange', desc: '资料或条件缺失' },
    timing: { t: '时机', cls: 'tg-blue', desc: '处于最佳动作窗口' },
    talk: { t: '沟通', cls: 'tg-purple', desc: '沟通策略建议' },
    biz: { t: '经营', cls: 'tg-teal', desc: '经营异常与机会' }
  };
  /* 采纳后落到哪张表（完整流程的终点；前端据此显示「去处理」的目标模块） */
  V.AI_LANDING = {
    timing: { table: 'tasks', mod: 'followup', label: '生成随访任务', verb: '去随访' },
    gap: { table: 'tasks', mod: 'patients', label: '生成缺项催办任务', verb: '去补录' },
    risk: { table: 'tasks', mod: 'queue', label: '生成复查 / 评估任务', verb: '去处理' },
    talk: { table: 'tasks', mod: 'plans', label: '生成话术准备任务', verb: '去讲解' },
    biz: { table: 'tasks', mod: 'cockpit', label: '生成经营跟进任务', verb: '看驾驶舱' }
  };

  /* ---------- 疗效追踪（Rev4） ---------- */
  /* VISIA 四维：色斑 / 毛孔 / 红斑 / 纹理，分数越高越差，故「改善率 = 下降百分比」 */
  V.EFF_DIMS = [
    { k: 'spot', t: '色斑' },
    { k: 'pore', t: '毛孔' },
    { k: 'red', t: '红斑' },
    { k: 'tex', t: '纹理' }
  ];
  V.EFF_STATUS = ['追踪中', '已完成', '已终止'];

  /* ---------- 患者端授权（Rev4 · 移动端视图用） ---------- */
  V.AUTHZ_ITEMS = ['同意书', '影像资料使用', '企微 / 短信触达', '疗效数据用于科研'];

  /* ---------- 客户分类（生命周期视图用，与效果追踪同说明） ---------- */
  V.SEGMENTS = [
    { k: 'new', t: '新客', desc: '建档 30 天内且未成交' },
    { k: 'active', t: '活跃客户', desc: '近 90 天有到店或成交' },
    { k: 'value', t: '高价值客户', desc: '累计消费 ≥10W' },
    { k: 'maintain', t: '维护期客户', desc: '已完成治疗，处于 P6–P8' },
    { k: 'sleep', t: '沉默客户', desc: '>180 天未到诊' },
    { k: 'risk', t: '流失提醒', desc: '有未处理的异常或投诉记录' }
  ];

  /* 随访场景（§3.3） */
  V.FU_SCENES = [
    { k: 'd1', t: '手术后 Day1', day: 1, desc: '手术后首日反应确认' },
    { k: 'd3', t: '手术后 Day3', day: 3, desc: '红肿消退与护理确认' },
    { k: 'd7', t: '手术后 Day7', day: 7, desc: '初步效果与复查提示' },
    { k: 'd14', t: '手术后 Day14', day: 14, desc: '敏感肌加频复查与耐受评估' },
    { k: 'd30', t: '手术后 Day30', day: 30, desc: '效果稳定期评估' },
    { k: 'd90', t: '手术后 Day90', day: 90, desc: '效果定型与维护建议' },
    { k: 'rebuy', t: '复购窗口（3-6 月）', day: 120, desc: '疗程/项目衔接' },
    { k: 'review', t: '复评提醒', day: 180, desc: '年度复评与档案更新' }
  ];

  /* 检查类型 / 对比方面（§9.6） */
  V.EXAM_TYPES = ['全部', '超声', 'VISIA', '皮肤CT', '皮肤检测'];
  V.EXAM_KIND = {
    ultrasound: '超声', visia: 'VISIA', skinct: '皮肤CT', skindetect: '皮肤检测'
  };
  V.CMP_DIMS = ['历史对比', '同龄人对比', '标准对比'];

  /* 医生四要素（§0.4） */
  V.ELEMS = [
    { k: 'basis', t: '依据', cls: 'e1', i: '①' },
    { k: 'uncertainty', t: '不确定性', cls: 'e2', i: '②' },
    { k: 'gap', t: '缺项', cls: 'e3', i: '③' },
    { k: 'counter', t: '反例', cls: 'e4', i: '④' }
  ];

  /* 不良反应分级（D-7） */
  V.RISK_LEVELS = [
    { k: 'mild', t: '轻度', cls: 'tg-green', desc: '局部可自行缓解，留观即可' },
    { k: 'middle', t: '中度', cls: 'tg-orange', desc: '需干预处理并当日复诊' },
    { k: 'severe', t: '重度', cls: 'tg-red', desc: '立即上报，启动应急预案' }
  ];

  /* 审批类型（§8.2） */
  V.APPROVAL_TYPES = ['折扣申请', '执业证书变更', '有效期变更', '退款申请', '剂量超限'];
  V.APPROVAL_STATUS = ['待处理', '已通过', '已驳回', '已暂缓处理'];

  /* 待诊四卡片（§6） */
  V.QUEUE_CARDS = ['今日待诊', '检查齐备', '资料待补', '平均等待'];

  /* 灵犀快捷指令（§9.1，每角色 ≤3 条） ---------- */
  V.LX_QUICK = {
    consultant: ['跟进客户', '随访话术', '复购窗口'],
    doctor: ['今天待诊患者', '患者风险', '术前缺项'],
    director: ['待处理事项', '经营指标', '合规待办']
  };

  /* ============================================================
     Rev11 新增常量（权限受控的真实交互补全）
     全部放进本文件的理由：10_const 是「枚举唯一定义源」，
     新表字段的取值域必须与渲染端/校验端共用一个来源，避免两处各写一份。
     ============================================================ */

  /* ---------- 客诉工单（M6） ----------
     USERS 只有 6 个账号（3 咨询师 / 2 医生 / 1 院长），**没有前台、客服、店长**
     → 「前台口头接到」这一步必须在系统里留痕，故「信息来源」设为必填。 */
  V.COMPLAINT_SOURCES = ['前台转述', '客户直接', '电话', '企微'];
  V.COMPLAINT_TYPES = ['医疗类', '服务类', '价格类', '合同类'];
  /* 类型 → 责任角色（§5.7 分派表）。建单时**自动分派**：
     系统里没有「客服主管」这个角色，人工分派会凭空多出一个无主步骤。 */
  V.COMPLAINT_ROUTE = {
    '医疗类': 'doctor', '服务类': 'consultant', '价格类': 'director', '合同类': 'director'
  };
  /* 等级 → SLA 小时（高 4h / 中 24h / 低 72h） */
  V.COMPLAINT_LEVELS = [
    { k: '高', sla: 4, cls: 'tg-red' },
    { k: '中', sla: 24, cls: 'tg-orange' },
    { k: '低', sla: 72, cls: 'tg-gray' }
  ];
  /* 5 态状态机：待受理 → 处理中 → 待确认 →（已关闭 | 已驳回） */
  V.COMPLAINT_STATUS = ['待受理', '处理中', '待确认', '已关闭', '已驳回'];

  /* ---------- SLA 颜色档（§5.5：>4h 灰 / 1–4h 橙 / <1h 或超时 红） ---------- */
  V.SLA_OK_MIN = 240;
  V.SLA_WARN_MIN = 60;

  /* ---------- 套餐配置化 ---------- */
  V.PKG_CATEGORIES = ['面部抗衰', '肤质改善', '轮廓塑形', '注射填充', '身体管理'];
  V.PKG_STAGES = ['P4', 'P5', 'P6', 'P7', 'P8'];

  /* ---------- 看板四列（仅视图，不移动） ---------- */
  V.BOARD_COLS = [
    { k: 'new', t: '新客（P1）', lcs: ['P1'] },
    { k: 'talking', t: '咨询中（P2–P3）', lcs: ['P2', 'P3'] },
    { k: 'waiting', t: '待治疗（P4–P6）', lcs: ['P4', 'P5', 'P6'] },
    { k: 'done', t: '已完成（P7–P8）', lcs: ['P7', 'P8'] }
  ];

  /* ---------- 生命周期时间轴五节点（§5.4） ---------- */
  V.TL_NODES = [
    { k: 'first', t: '初次到店', lcs: ['P1', 'P2', 'P3'] },
    { k: 'deal', t: '成交客户', lcs: ['P4'] },
    { k: 'rebuy', t: '复购客户', lcs: ['P5', 'P6'] },
    { k: 'loyal', t: '忠诚客户', lcs: ['P7'] },
    { k: 'vip', t: '高价值客户', lcs: ['P8'] }
  ];

  /* ---------- 话术模板库（C3） ----------
     常量文本，**不新增 MOCKDB 表**（§9 只允许 packageDefs / fieldPerms / complaints 三张表）。 */
  V.TALK_TPL = [
    { k: 't1', scene: '初次咨询', seg: 'new', title: '先确认预期，再谈项目', body: '您最在意的部位和最想解决的问题是什么？我们先把这一层说清楚，再看适合什么项目。' },
    { k: 't2', scene: '价格异议', seg: 'active', title: '不承诺效果，讲清差异', body: '这个价格对应的设备和发数不同，我把两套方案的差别摆出来，您自己判断。' },
    { k: 't3', scene: '方案讲解', seg: 'active', title: '把不确定性说在前面', body: '效果窗口存在个体差异，通常 2–4 周逐步显现；如果出现异常反应，我们有明确的处理流程。' },
    { k: 't4', scene: '手术后邀约', seg: 'maintain', title: '用恢复节点做邀约', body: '按您的恢复节奏，Day7 可以做一次复查，把现在的状态拍下来和手术后对比。' },
    { k: 't5', scene: '沉默唤醒', seg: 'sleep', title: '先关心，再提项目', body: '上次的治疗已经过去一段时间，想确认下目前的感受，有没有需要调整的地方。' },
    { k: 't6', scene: '复购窗口', seg: 'maintain', title: '衔接下一疗程', body: '这一次的效果按周期看会在 3–6 个月逐步回落，提前把下一次的时间排出来会更从容。' }
  ];

  /* ---------- 并发症知识库（D5） ----------
     等级取值与 V.RISK_LEVELS 对齐（轻度 / 中度 / 重度）。 */
  V.COMPLICATIONS = [
    { k: 'c1', name: '红斑 / 水肿', level: '轻度', handle: '冷敷 + 修复敷料，24–48h 复评', stop: '若 72h 未消退需排除热损伤' },
    { k: 'c2', name: '色素沉着', level: '轻度', handle: '严格防晒 + 停用刺激性护肤品，4 周复评', stop: '持续加深需皮肤镜评估' },
    { k: 'c3', name: '灼热 / 疼痛', level: '中度', handle: '书面记录皮温与范围，当日复诊', stop: '出现持续灼热立即上报' },
    { k: 'c4', name: '水疱 / 破溃', level: '中度', handle: '无菌处理 + 外用药物，禁止自行处理', stop: '面积扩大需启动应急预案' },
    { k: 'c5', name: '感染征象', level: '重度', handle: '立即上报院长，启动应急预案并转诊', stop: '不得在院内自行处置' }
  ];

  /* ============================================================
     导航契约：12 / 7 / 7 = 26 项
     每项 { k:模块键, t:标题, n:角标函数名(可选) }
     ============================================================ */
  /* Rev7 改造 2：三台统一按 4 组骨架重组（分组数 4 / 3 / 3）。
     分组只动「归类」与「组名」，模块键 k 一个都没变 ——
     26 项导航、模块白名单、越权拦截、徽标函数全部按 k 索引，故零影响。
     分组数按参考截图统一：核心工作台 / 业务运营 / 业务支撑 / 系统。 */
  V.NAV = {
    consultant: [
      {
        g: '核心工作台', items: [
          { k: 'workbench', t: '工作台首页' },
          { k: 'patients', t: '患者 360 档案' },
          { k: 'schedule', t: '预约排程', n: 'badgeSchedule' },
          { k: 'consults', t: '咨询记录' }
        ]
      },
      {
        g: '业务运营', items: [
          { k: 'plans', t: '方案讲解' },
          { k: 'followup', t: '随访中心', n: 'badgeFollowup' },
          { k: 'billing', t: '费用结算', n: 'badgeBilling' },
          { k: 'reminders', t: '提醒记录管理' }
        ]
      },
      {
        g: '业务支撑', items: [
          { k: 'execution', t: '诊疗执行' },
          { k: 'lifecycle', t: '客户全程记录' },
          { k: 'reports', t: '报告与归档' }
        ]
      },
      { g: '系统', items: [{ k: 'settings', t: '系统设置' }] }
    ],
    doctor: [
      {
        g: '核心工作台', items: [
          { k: 'workbench', t: '工作台' },
          { k: 'queue', t: '待诊', n: 'badgeQueue' },
          { k: 'patients', t: '患者 360' }
        ]
      },
      {
        g: '诊疗', items: [
          { k: 'roster', t: '排期' },
          { k: 'treat', t: '治疗执行', n: 'badgeTreat' }
        ]
      },
      {
        g: '支撑', items: [
          { k: 'consult', t: '会诊记录', n: 'badgeConsult' },
          { k: 'reports', t: '报告中心' }
        ]
      }
    ],
    director: [
      {
        g: '核心工作台', items: [
          { k: 'workbench', t: '工作台', n: 'badgeDirectorDesk' },
          { k: 'todos', t: '待办事项', n: 'badgeTodos' }
        ]
      },
      {
        g: '经营', items: [
          { k: 'cockpit', t: '经营驾驶舱' },
          { k: 'audit', t: '操作日志' },
          { k: 'assets', t: '项目资产' }
        ]
      },
      {
        g: '管理', items: [
          { k: 'credentials', t: '人员执业证书' },
          { k: 'compliance', t: '合规中心', n: 'badgeCompliance' }
        ]
      }
    ]
  };

  /* ---------- 导航图标（Rev7 改造 2）----------
     22 个模块键 → 24×24 线条图标的内层标记（不含 <svg> 外壳）。
     全部内联、无图标库依赖；上色靠外层 <svg stroke="currentColor"> 继承，
     故形状标签一律不带 class —— 避免踩「自绘 SVG 用 class 上色」那条操作日志。 */
  V.NAV_ICON = {
    workbench: '<rect x="3" y="3" width="7" height="8" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="11" width="7" height="10" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
    patients: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c0-3.9 3.4-6.5 7.5-6.5s7.5 2.6 7.5 6.5"/>',
    schedule: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    consults: '<path d="M20.5 11.5a8 8 0 0 1-11.6 7.2L3.5 20.5l1.8-5.4A8 8 0 1 1 20.5 11.5Z"/>',
    plans: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3.5h6M9 10h6M9 14h6M9 18h3"/>',
    followup: '<path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1"/><path d="M20.5 3.5v5h-5"/>',
    billing: '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M2.5 10h19M6 14.5h3"/>',
    reminders: '<path d="M18 16.5v-5a6 6 0 1 0-12 0v5l-2 3h16l-2-3Z"/><path d="M10 22h4"/>',
    execution: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.6 2.6 4.9-5.6"/>',
    lifecycle: '<circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><path d="M7 12h3M14 12h3"/>',
    reports: '<path d="M14 3H7.5A2 2 0 0 0 5.5 5v14a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
    queue: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.2l3.2 2"/>',
    roster: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h2M14 14h2M8 18h2M14 18h2"/>',
    treat: '<path d="M3 12h3.4l2.3-6 3.6 12 2.4-6H21"/>',
    consult: '<circle cx="9.5" cy="8" r="3.4"/><path d="M3 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M17 4.2a3.4 3.4 0 0 1 0 6.6M18.5 20c0-2.6-.9-4.6-2.4-5.6"/>',
    todos: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.4 12.3l2.5 2.5 4.8-5.4"/>',
    cockpit: '<path d="M3.5 20.5h17M6.5 20.5V11M12 20.5V4M17.5 20.5v-6.5"/>',
    audit: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.6-4.6"/>',
    credentials: '<circle cx="12" cy="8.5" r="5"/><path d="M8.6 12.8L7 22l5-2.8 5 2.8-1.6-9.2"/>',
    assets: '<path d="M3.5 8L12 3.5 20.5 8v8L12 20.5 3.5 16V8Z"/><path d="M3.5 8L12 12.5 20.5 8M12 12.5v8"/>',
    compliance: '<path d="M12 3.2l7 2.9v5.6c0 4.3-2.9 7.9-7 8.9-4.1-1-7-4.6-7-8.9V6.1l7-2.9Z"/><path d="M9.3 12l2 2 3.4-4"/>'
  };

  /* 导航数量自证（运行时断言用） */
  V.navCount = function (role) {
    var n = 0;
    (V.NAV[role] || []).forEach(function (grp) { n += grp.items.length; });
    return n;
  };
  V.NAV_EXPECT = { consultant: 12, doctor: 7, director: 7 };

  /* 模块标题（面包屑/页头用） */
  V.modTitle = function (role, mod) {
    var t = '';
    (V.NAV[role] || []).forEach(function (g) {
      g.items.forEach(function (it) { if (it.k === mod) t = it.t; });
    });
    return t;
  };
  V.modGroup = function (role, mod) {
    var t = '';
    (V.NAV[role] || []).forEach(function (g) {
      g.items.forEach(function (it) { if (it.k === mod) t = g.g; });
    });
    return t;
  };

  /* 灵犀三段式文案（每角色 3 条主卡，§9.1） */
  V.LX_CARDS = {
    consultant: [
      { k: 'talk', t: '沟通建议', d: '先确认预期再谈方案' },
      { k: 'fu', t: '随访提醒', d: '手术后关键节点待触达' },
      { k: 'script', t: '话术建议', d: '按客户信息匹配话术方向' }
    ],
    doctor: [
      { k: 'clin', t: '临床辅助', d: '结合治疗史给出候选判断' },
      { k: 'risk', t: '风险提示', d: '关注异常指标与不良反应信号' },
      { k: 'gap', t: '缺项提醒', d: '图像资料与术前条件是否齐全' }
    ],
    director: [
      { k: 'biz', t: '经营发现', d: '收入结构与项目贡献变化' },
      { k: 'appr', t: '审批提醒', d: '待处理与冲突数据' },
      { k: 'comp', t: '合规风险', d: '执业证书有效期与整改进度' }
    ]
  };
  V.LX_MORE = {
    consultant: '复购窗口',
    doctor: '检查异常',
    director: '提醒'
  };
})();
