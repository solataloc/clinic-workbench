/* ============================================================
   20_data.js · MOCKDB 单一事实源 + 种子数据
   核心 11 对象：Patient Task AIAction AIInsight Timeline Record
                FollowUp Treatment Approval Order AuditLog
   支撑表（由 §3.4 / §9.4 / §1.4 / §1.1 / §1.3 导航红线 13 要求）：
                users appointments reminders assets credentials compliance
                todoDone session meta
   Rev4 新增（四个新功能的完整流程数据）：
                fuRules fuPlans（随访完整流程）· efficacy（疗效追踪）
                authz cards（患者端）
   种子锚点：15 位患者覆盖 P1–P8；3 咨询师 / 2 医生 / 1 院长
   ============================================================ */
(function () {
  'use strict';
  var V = (window.__V9 = window.__V9 || {});

  /* ---------- 日期工具（种子按「今天」相对生成，首屏永远新鲜） ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(dt) { return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()); }
  var NOW = new Date();
  function D(off) { return iso(new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + off)); }
  function T(off, hm) { return D(off) + ' ' + (hm || '09:00'); }
  var TODAY = D(0);
  V.TODAY = TODAY;

  /* ---------- 用户（3 咨询师 / 2 医生 / 1 院长） ---------- */
  var USERS = [
    { id: 'u01', name: '林知夏', role: 'consultant', dept: '咨询部', phone: '13800002201' },
    { id: 'u02', name: '周婉宁', role: 'consultant', dept: '咨询部', phone: '13800002202' },
    { id: 'u03', name: '何沁', role: 'consultant', dept: '咨询部', phone: '13800002203' },
    { id: 'u04', name: '沈砚清', role: 'doctor', dept: '皮肤科', phone: '13800002204', title: '副主任医师' },
    { id: 'u05', name: '顾承之', role: 'doctor', dept: '皮肤科', phone: '13800002205', title: '主治医师' },
    { id: 'u06', name: '章明远', role: 'director', dept: '院办', phone: '13800002206', title: '院长' }
  ];

  /* ---------- 15 位患者 · p001–p015 · 覆盖 P1–P8 ---------- */
  var PATIENTS = [
    { id: 'p001', name: '林晚晴', phone: '13800001101', birthday: '1993-04-18', source: '小红书', lifecycle: 'P1', consultantId: 'u01', doctorId: null, risk: null, inConsult: false, tags: ['初次到店', '轻医美意向'], createdAt: T(-2, '10:12') },
    { id: 'p002', name: '沈知远', phone: '13800001102', birthday: '1988-11-02', source: '线上咨询', lifecycle: 'P2', consultantId: 'u02', doctorId: null, risk: null, inConsult: false, tags: ['抗衰意向', '预算待确认'], createdAt: T(-5, '14:30') },
    { id: 'p003', name: '陆见川', phone: '13800001103', birthday: '1979-07-25', source: '老客转介', lifecycle: 'P3', consultantId: 'u03', doctorId: 'u04', risk: null, inConsult: false, tags: ['高价值', '方案沟通中'], createdAt: T(-12, '09:40') },
    { id: 'p004', name: '苏晚棠', phone: '13800001104', birthday: '1990-02-14', source: '美团点评', lifecycle: 'P4', addr: '上海市静安区南京西路 ●● 号 ●●● 室', consultantId: 'u01', doctorId: 'u04', risk: null, inConsult: false, tags: ['已缴费', '首次治疗'], createdAt: T(-15, '16:20') },
    { id: 'p005', name: '江砚白', phone: '13800001105', birthday: '1985-09-30', source: '渠道合作', lifecycle: 'P5', addr: '上海市徐汇区淮海中路 ●● 号', consultantId: 'u02', doctorId: 'u04', risk: 'high', inConsult: true, tags: ['治疗中', '敏感肌'], createdAt: T(-21, '11:05') },
    { id: 'p006', name: '温言', phone: '13800001106', birthday: '1996-06-08', source: '抖音', lifecycle: 'P6', consultantId: 'u03', doctorId: 'u04', risk: null, inConsult: false, tags: ['手术后待跟进'], createdAt: T(-27, '15:48') },
    { id: 'p007', name: '许清和', phone: '13800001107', birthday: '1982-12-19', source: '老客转介', lifecycle: 'P7', consultantId: 'u01', doctorId: 'u04', risk: 'mid', inConsult: false, tags: ['随访中', '复购潜力'], createdAt: T(-64, '10:33') },
    { id: 'p008', name: '程亦舟', phone: '13800001108', birthday: '1975-03-27', source: '自然到店', lifecycle: 'P8', addr: '上海市浦东新区世纪大道 ●● 号', consultantId: 'u02', doctorId: 'u04', risk: null, inConsult: false, tags: ['已完成', '年卡客户'], createdAt: T(-96, '13:10') },
    { id: 'p009', name: '柳含烟', phone: '13800001109', birthday: '1994-08-15', source: '小红书', lifecycle: 'P2', consultantId: 'u03', doctorId: 'u05', risk: null, inConsult: false, tags: ['水光意向', '价格敏感'], createdAt: T(-4, '17:02') },
    { id: 'p010', name: '裴之澜', phone: '13800001110', birthday: '1987-01-09', source: '线上咨询', lifecycle: 'P4', addr: '上海市黄浦区淮海东路 ●● 号', consultantId: 'u01', doctorId: 'u05', risk: null, inConsult: false, tags: ['已缴费', '皮秒疗程'], createdAt: T(-18, '09:15') },
    { id: 'p011', name: '邵闻笛', phone: '13800001111', birthday: '1996-10-21', source: '抖音', lifecycle: 'P1', consultantId: 'u03', doctorId: null, risk: null, inConsult: false, tags: ['初次到店', '抗衰意向'], createdAt: T(-1, '10:05') },
    { id: 'p012', name: '顾南枝', phone: '13800001112', birthday: '1991-03-05', source: '老客转介', lifecycle: 'P3', consultantId: 'u01', doctorId: 'u04', risk: null, inConsult: false, tags: ['方案沟通中', '高价值'], createdAt: T(-5, '15:20') },
    { id: 'p013', name: '裴清野', phone: '13800001113', birthday: '1983-08-11', source: '自然到店', lifecycle: 'P5', consultantId: 'u02', doctorId: 'u05', risk: 'mid', inConsult: true, tags: ['治疗中', '敏感肌'], createdAt: T(-14, '10:30') },
    { id: 'p014', name: '仇云归', phone: '13800001114', birthday: '1997-12-02', source: '美团点评', lifecycle: 'P6', addr: '上海市长宁区延安西路 ●● 号', consultantId: 'u03', doctorId: 'u04', risk: null, inConsult: false, tags: ['手术后待跟进'], createdAt: T(-26, '13:40') },
    { id: 'p015', name: '傅时明', phone: '13800001115', birthday: '1980-05-23', source: '渠道合作', lifecycle: 'P7', consultantId: 'u01', doctorId: 'u04', risk: null, inConsult: false, tags: ['随访中', '复购潜力'], createdAt: T(-68, '10:20') },
    { id: 'p016', name: '姜在野', phone: '13800001116', birthday: '1986-03-14', source: '美团点评', lifecycle: 'P4', addr: '上海市杨浦区五角场 ●● 号', consultantId: 'u02', doctorId: 'u04', risk: null, inConsult: false, tags: ['已缴费', '超声炮疗程'], createdAt: T(-9, '11:20') },
    { id: 'p017', name: '闻素秋', phone: '13800001117', birthday: '1993-11-07', source: '小红书', lifecycle: 'P4', consultantId: 'u03', doctorId: 'u04', risk: null, inConsult: false, tags: ['已缴费', '黄金微针'], createdAt: T(-6, '15:40') }
  ];

  /* ---------- 诊断记录（10 条 · 含 consent 1 条） ---------- */
  var RECORDS = [
    { id: 'r001', patientId: 'p004', type: 'consult', examType: null, data: { chief: '面部松弛、下颌缘轮廓模糊，希望改善', history: '未做过光电类治疗', allergy: '无' }, ts: T(-9, '10:20'), by: 'u01' },
    { id: 'r002', patientId: 'p004', type: 'exam', examType: 'ultrasound', data: { depth: '3.0mm', region: '面颊/下颌缘', finding: '真皮浅层回声均匀，SMAS 层连续性良好' }, ts: T(-8, '11:35'), by: 'u04' },
    { id: 'r003', patientId: 'p004', type: 'consent', examType: null, data: { title: '超声炮治疗同意书', signed: true, signer: '苏晚棠', items: ['治疗原理与预期', '可能的不良反应', '手术后护理要求'] }, ts: T(-7, '15:10'), by: 'u04' },
    { id: 'r004', patientId: 'p005', type: 'diagnosis', examType: null, data: { elem: { basis: '超声示皮下组织轻度水肿，与手术后反应一致', uncertainty: '创面愈合速度存在个体差异', gap: '缺手术后 72h 皮温记录', counter: '若持续灼热需排除热损伤' }, level: '中度' }, ts: T(-1, '09:50'), by: 'u04' },
    { id: 'r005', patientId: 'p003', type: 'consult', examType: null, data: { chief: '法令纹加深、希望自然改善', history: '三年前做过一次水光', allergy: '青霉素过敏' }, ts: T(-11, '14:05'), by: 'u03' },
    { id: 'r006', patientId: 'p012', type: 'consult', examType: null, data: { chief: '面部细纹与轻度松弛，希望改善肤质与轮廓', history: '两年前做过一次热玛吉', allergy: '无' }, ts: T(-5, '15:20'), by: 'u01' },
    { id: 'r007', patientId: 'p012', type: 'exam', examType: 'visia', data: { depth: '—', region: '全面部', finding: '色素沉着评分 62、毛孔评分 48、红斑评分 31，以两颊色沉为主' }, ts: T(-5, '15:55'), by: 'u04' },
    { id: 'r008', patientId: 'p013', type: 'exam', examType: 'ultrasound', data: { depth: '2.6mm', region: '面颊 / 下颌缘', finding: '真皮浅层轻度水肿，与手术后 Day3 反应一致，SMAS 层连续' }, ts: T(-1, '10:40'), by: 'u05' },
    { id: 'r009', patientId: 'p014', type: 'consent', examType: null, data: { title: '水光针治疗同意书', signed: true, signer: '仇云归', items: ['治疗原理与预期', '可能的不良反应', '手术后护理要求'] }, ts: T(-25, '13:30'), by: 'u04' },
    { id: 'r010', patientId: 'p011', type: 'consult', examType: null, data: { chief: '面部轮廓下垂、希望自然提升', history: '首次接触医美项目', allergy: '无' }, ts: T(-1, '10:05'), by: 'u03' },
    { id: 'r011', patientId: 'p016', type: 'consent', examType: null, data: { title: '超声炮治疗同意书', signed: true, signer: '姜在野', items: ['治疗原理与预期', '可能的不良反应', '手术后护理要求'] }, ts: T(-9, '12:10'), by: 'u04' },
    { id: 'r012', patientId: 'p017', type: 'consent', examType: null, data: { title: '黄金微针治疗同意书', signed: true, signer: '闻素秋', items: ['治疗原理与预期', '可能的不良反应', '手术后护理要求'] }, ts: T(-6, '16:30'), by: 'u04' }
  ];

  /* ---------- 治疗（12 条） ---------- */
  var TREATMENTS = [
    { id: 'tf001', patientId: 'p004', project: '超声炮', batchNo: 'US-2608-A17', stage: '待排期', doctorId: 'u04', ts: T(-7, '15:20') },
    { id: 'tf002', patientId: 'p005', project: '热玛吉', batchNo: 'TH-2609-B03', stage: '进行中', doctorId: 'u04', ts: T(-1, '09:30') },
    { id: 'tf003', patientId: 'p006', project: '水光针', batchNo: 'SG-2608-C11', stage: '已完成', doctorId: 'u04', ts: T(-24, '14:00') },
    { id: 'tf004', patientId: 'p007', project: '黄金微针', batchNo: 'GM-2607-D02', stage: '已完成', doctorId: 'u04', ts: T(-58, '10:30') },
    { id: 'tf005', patientId: 'p008', project: '光子嫩肤', batchNo: 'DPL-2606-E08', stage: '已完成', doctorId: 'u04', ts: T(-92, '15:40') },
    { id: 'tf006', patientId: 'p010', project: '皮秒', batchNo: 'PS-2609-A05', stage: '待排期', doctorId: 'u05', ts: T(-10, '11:00') },
    { id: 'tf007', patientId: 'p003', project: '热玛吉', batchNo: 'TH-2505-Z09', stage: '已完成', doctorId: 'u04', ts: T(-320, '14:20') },
    { id: 'tf008', patientId: 'p007', project: '水光针', batchNo: 'SG-2509-K04', stage: '已完成', doctorId: 'u04', ts: T(-360, '10:10') },
    { id: 'tf009', patientId: 'p012', project: '热玛吉', batchNo: 'TH-2609-C08', stage: '待排期', doctorId: 'u04', ts: T(-3, '11:20') },
    { id: 'tf010', patientId: 'p013', project: '热玛吉', batchNo: 'TH-2609-B11', stage: '进行中', doctorId: 'u05', ts: T(-2, '10:30') },
    { id: 'tf011', patientId: 'p014', project: '水光针', batchNo: 'SG-2609-D01', stage: '已完成', doctorId: 'u04', ts: T(-26, '13:40') },
    { id: 'tf012', patientId: 'p015', project: '黄金微针', batchNo: 'GM-2605-F13', stage: '已完成', doctorId: 'u04', ts: T(-66, '10:20') },
    { id: 'tf013', patientId: 'p016', project: '超声炮', batchNo: 'US-2609-A21', stage: '待排期', doctorId: 'u04', ts: T(-9, '11:50') },
    { id: 'tf014', patientId: 'p017', project: '黄金微针', batchNo: 'GM-2609-B07', stage: '待排期', doctorId: 'u04', ts: T(-6, '16:15') }
  ];

  /* ---------- 随访节点（21 条 · 挂靠 fuPlans，承载完整流程的「执行 / 回收」） ----------
     节点状态：未开始 → 待执行 →（已完成 | 已跳过 | 已取消）
     attempt = 触达尝试次数（≥3 触发「失联」异常回流）
     result  = 回收结论，决定计划如何推进（见 FU_RESULTS） */
  var FOLLOWUPS = [
    /* fp001 · p007 黄金微针（u01）· d30 逾期 */
    { id: 'fu001', planId: 'fp001', patientId: 'p007', scene: 'd1', day: 1, channel: '企微', content: '手术后首日：确认红肿范围与冷敷执行情况', status: '已完成', attempt: 1, result: '已触达，状态正常', note: '轻微泛红，已指导冷敷', ts: T(-57, '10:20'), at: T(-57, '10:35') },
    { id: 'fu002', planId: 'fp001', patientId: 'p007', scene: 'd3', day: 3, channel: '电话', content: '手术后 Day3：确认消退进度，提示防晒', status: '已完成', attempt: 1, result: '已触达，状态正常', note: '', ts: T(-55, '10:00'), at: T(-55, '10:12') },
    { id: 'fu003', planId: 'fp001', patientId: 'p007', scene: 'd7', day: 7, channel: '企微', content: '手术后 Day7：初步效果确认与复查提示', status: '已完成', attempt: 2, result: '已触达，状态正常', note: '第 2 次才接通', ts: T(-51, '10:20'), at: T(-50, '09:40') },
    { id: 'fu004', planId: 'fp001', patientId: 'p007', scene: 'd30', day: 30, channel: '电话', content: '手术后 Day30：效果稳定期评估', status: '待执行', attempt: 1, result: null, note: '', ts: T(-2, '14:00'), at: null },
    /* fp002 · p015 黄金微针（u01） */
    { id: 'fu005', planId: 'fp002', patientId: 'p015', scene: 'd1', day: 1, channel: '企微', content: '手术后首日：确认红肿范围与冷敷执行情况', status: '已完成', attempt: 1, result: '已触达，状态正常', note: '', ts: T(-65, '10:30'), at: T(-65, '10:44') },
    { id: 'fu006', planId: 'fp002', patientId: 'p015', scene: 'd3', day: 3, channel: '企微', content: '手术后 Day3：确认消退进度，提示防晒', status: '已完成', attempt: 1, result: '已触达，状态正常', note: '', ts: T(-63, '10:00'), at: T(-63, '10:05') },
    { id: 'fu007', planId: 'fp002', patientId: 'p015', scene: 'd7', day: 7, channel: '电话', content: '手术后 Day7：初步效果确认与复查提示', status: '已完成', attempt: 1, result: '已触达，状态正常', note: '效果符合预期', ts: T(-59, '15:00'), at: T(-59, '15:20') },
    { id: 'fu008', planId: 'fp002', patientId: 'p015', scene: 'd30', day: 30, channel: '企微', content: '手术后 Day30：效果稳定期评估', status: '待执行', attempt: 0, result: null, note: '', ts: T(2, '15:00'), at: null },
    /* fp003 · p006 水光针（u03） */
    { id: 'fu009', planId: 'fp003', patientId: 'p006', scene: 'd1', day: 1, channel: '企微', content: '手术后首日：确认红肿范围与冷敷执行情况', status: '待执行', attempt: 0, result: null, note: '', ts: T(0, '09:00'), at: null },
    { id: 'fu010', planId: 'fp003', patientId: 'p006', scene: 'd7', day: 7, channel: '电话', content: '手术后 Day7：初步效果确认与复查提示', status: '未开始', attempt: 0, result: null, note: '', ts: T(6, '10:00'), at: null },
    { id: 'fu011', planId: 'fp003', patientId: 'p006', scene: 'd30', day: 30, channel: '企微', content: '手术后 Day30：效果稳定期评估', status: '未开始', attempt: 0, result: null, note: '', ts: T(29, '10:00'), at: null },
    { id: 'fu012', planId: 'fp003', patientId: 'p006', scene: 'd90', day: 90, channel: '电话', content: '手术后 Day90：效果定型与维护建议', status: '未开始', attempt: 0, result: null, note: '', ts: T(89, '10:00'), at: null },
    /* fp004 · p014 水光针（u03） */
    { id: 'fu013', planId: 'fp004', patientId: 'p014', scene: 'd1', day: 1, channel: '企微', content: '手术后首日：确认红肿范围与冷敷执行情况', status: '待执行', attempt: 0, result: null, note: '', ts: T(0, '09:10'), at: null },
    { id: 'fu014', planId: 'fp004', patientId: 'p014', scene: 'd7', day: 7, channel: '企微', content: '手术后 Day7：初步效果确认与复查提示', status: '未开始', attempt: 0, result: null, note: '', ts: T(6, '10:00'), at: null },
    { id: 'fu015', planId: 'fp004', patientId: 'p014', scene: 'd30', day: 30, channel: '电话', content: '手术后 Day30：效果稳定期评估', status: '未开始', attempt: 0, result: null, note: '', ts: T(29, '10:00'), at: null },
    /* fp005 · p005 热玛吉（敏感肌 · u02）· 已失联三次 */
    { id: 'fu016', planId: 'fp005', patientId: 'p005', scene: 'd1', day: 1, channel: '电话', content: '手术后首日：热玛吉手术后反应确认（含异常上报跟进）', status: '待执行', attempt: 3, result: null, note: '三次未接通，已回流主管', ts: T(0, '08:30'), at: null },
    /* fp006 · p013 热玛吉（敏感肌 · u02） */
    { id: 'fu017', planId: 'fp006', patientId: 'p013', scene: 'd3', day: 3, channel: '电话', content: '手术后 Day3：确认消退进度，提示防晒与保湿', status: '待执行', attempt: 1, result: null, note: '', ts: T(1, '10:30'), at: null },
    { id: 'fu018', planId: 'fp006', patientId: 'p013', scene: 'd14', day: 14, channel: '企微', content: '手术后 Day14：敏感肌加频复查与耐受评估', status: '未开始', attempt: 0, result: null, note: '', ts: T(12, '10:00'), at: null },
    /* fp007 · p008 复购窗口（u02）· 已完成 */
    { id: 'fu019', planId: 'fp007', patientId: 'p008', scene: 'rebuy', day: 120, channel: '电话', content: '复购窗口：年度维护方案衔接', status: '已完成', attempt: 1, result: '已触达，需复诊', note: '已预约年度复评', ts: T(-2, '11:40'), at: T(-2, '12:05') },
    { id: 'fu020', planId: 'fp007', patientId: 'p008', scene: 'review', day: 180, channel: '电话', content: '年度复评：档案更新与年卡续期沟通', status: '已完成', attempt: 1, result: '已触达，状态正常', note: '年卡已续期', ts: T(-1, '10:40'), at: T(-1, '11:00') },
    /* fp008 · p003 热玛吉（u03）· 已完成 */
    { id: 'fu021', planId: 'fp008', patientId: 'p003', scene: 'd30', day: 30, channel: '短信', content: '手术后 Day30：历史疗程效果回访', status: '已完成', attempt: 1, result: '已触达，状态正常', note: '历史疗程回访', ts: T(-290, '16:00'), at: T(-290, '16:30') }
  ];

  /* ---------- 订单（10 条） ---------- */
  var ORDERS = [
    { id: 'od001', patientId: 'p004', amount: 12800, method: '微信支付', status: '已支付', items: ['超声炮（全面部）'], ts: T(-7, '15:05') },
    { id: 'od002', patientId: 'p005', amount: 9800, method: '银行卡', status: '已支付', items: ['热玛吉 900 发'], ts: T(-2, '16:30') },
    { id: 'od003', patientId: 'p006', amount: 3600, method: '分期（3 期）', status: '已分期', items: ['水光针（3 次疗程）'], ts: T(-25, '13:40') },
    { id: 'od004', patientId: 'p007', amount: 6800, method: '支付宝', status: '已支付', items: ['黄金微针（全面部）'], ts: T(-59, '10:05') },
    { id: 'od005', patientId: 'p008', amount: 4200, method: '微信支付', status: '已支付', items: ['光子嫩肤（5 次卡）'], ts: T(-93, '15:20') },
    { id: 'od006', patientId: 'p003', amount: 12800, method: '微信支付', status: '待支付', items: ['热玛吉 900 发（方案已讲解）'], ts: T(-6, '14:25') },
    { id: 'od007', patientId: 'p012', amount: 13800, method: '微信支付', status: '待支付', items: ['热玛吉 900 发（方案已讲解）'], ts: T(-1, '16:10') },
    { id: 'od008', patientId: 'p013', amount: 9800, method: '支付宝', status: '已支付', items: ['热玛吉 900 发（追加）'], ts: T(-3, '15:40') },
    { id: 'od009', patientId: 'p014', amount: 3600, method: '微信支付', status: '已支付', items: ['水光针（3 次疗程）'], ts: T(-25, '13:40') },
    { id: 'od010', patientId: 'p015', amount: 6800, method: '分期（6 期）', status: '已分期', items: ['黄金微针（维护疗程）'], ts: T(-16, '10:30') },
    { id: 'od011', patientId: 'p016', amount: 16800, method: '微信支付', status: '已支付', items: ['超声炮（全面部 + 颈部）'], ts: T(-9, '11:45') },
    { id: 'od012', patientId: 'p017', amount: 9800, method: '分期（3 期）', status: '已分期', items: ['黄金微针（3 次疗程）'], ts: T(-6, '16:10') }
  ];

  /* ---------- 审批（6 条 · 折扣/执业证书/有效期各 1；ap001 带信息对不上） ---------- */
  var APPROVALS = [
    { id: 'ap001', type: '折扣申请', patientId: 'p010', amount: 2400, applicant: 'u01', status: '待处理', reason: '老客转介，申请 12% 折扣', conflict: '折扣后单价 ¥6,820 低于该项目成本线 ¥7,100，不可通过', ts: T(-1, '17:20') },
    { id: 'ap002', type: '执业证书变更', patientId: null, amount: 0, applicant: 'u03', status: '待处理', reason: '申请新增「黄金微针」操作授权', conflict: null, ts: T(-2, '10:40') },
    { id: 'ap003', type: '有效期变更', patientId: null, amount: 0, applicant: 'u04', status: '待处理', reason: '「超声炮」治疗头剩余有效期延长申请', conflict: null, ts: T(0, '08:50') },
    { id: 'ap004', type: '退款申请', patientId: 'p013', amount: 9800, applicant: 'u02', status: '已通过', reason: '手术后反应确认，按合同条款办理部分退款', conflict: null, ts: T(-4, '14:20') },
    { id: 'ap005', type: '剂量超限', patientId: 'p014', amount: 0, applicant: 'u04', status: '待处理', reason: '水光针单次注射剂量申请上调至常规上限 1.2 倍', conflict: '剂量超限需院长与主诊医师双签，当前缺主诊医师签字', ts: T(0, '09:15') },
    { id: 'ap006', type: '折扣申请', patientId: 'p015', amount: 1200, applicant: 'u01', status: '待处理', reason: '老客年卡续期，申请 8% 折扣', conflict: null, ts: T(-2, '16:20') }
  ];

  /* ---------- AI 记录（5 条） ---------- */
  var AIACTIONS = [
    { id: 'aa001', patientId: 'p001', act: '生成沟通建议', ts: T(0, '09:05'), by: 'u01' },
    { id: 'aa002', patientId: 'p004', act: '生成随访话术', ts: T(-1, '10:15'), by: 'u01' },
    { id: 'aa003', patientId: 'p005', act: '采纳四要素诊断候选', ts: T(-1, '09:55'), by: 'u04' },
    { id: 'aa004', patientId: 'p007', act: '识别复购窗口', ts: T(-2, '11:30'), by: 'u01' },
    { id: 'aa005', patientId: 'p009', act: '生成方案讲解要点', ts: T(0, '09:40'), by: 'u03' }
  ];

  /* ---------- AI 发现 / 建议（10 条 · 三态完整流程） ----------
     status 三态：待确认 →（已采纳 | 已忽略）；已采纳可撤销（回到待确认）
     evidence  = 「依据数据」逐条列出（点开建议卡能看到，避免 AI 给结论不给依据）
     landing   = 采纳后落到哪张业务表（V.AI_LANDING 的 key）
     adopted   = 采纳留痕 { at, by, taskId }，撤销时一并清空 */
  var AIINSIGHTS = [
    { id: 'in001', patientId: 'p005', type: 'risk', landing: 'risk', text: '热玛吉手术后 Day1，皮下轻度水肿 + 自述灼热感，建议 72h 内复查皮温', confidence: 0.82, evidence: ['手术后 Day1 上报中度不良反应（皮下水肿）', '自述灼热感持续 6 小时', '同项目历史样本 82% 在 72h 内缓解'], status: '待确认', adopted: null, ts: T(0, '08:35') },
    { id: 'in002', patientId: 'p007', type: 'timing', landing: 'timing', text: '黄金微针手术后 58 天，已进入复购窗口（3–6 月），建议衔接维护疗程', confidence: 0.76, evidence: ['末次治疗距今 58 天', '复购窗口规则 fr05 命中', '客户属维护期 P7'], status: '待确认', adopted: null, ts: T(-2, '11:30') },
    { id: 'in003', patientId: 'p010', type: 'gap', landing: 'gap', text: '缺术前血常规与凝血功能报告，手术前检查无法通过', confidence: 0.91, evidence: ['手术前检查清单 4 项中缺 2 项', '方案已讲解但未收款', '皮秒手具 9 天后到期'], status: '待确认', adopted: null, ts: T(-1, '16:50') },
    { id: 'in004', patientId: 'p001', type: 'talk', landing: 'talk', text: '初次到店、来源为小红书，建议先确认预期管理再进入方案', confidence: 0.68, evidence: ['来源标签：小红书', '首次到店，无治疗史', '同来源客户首次咨询 41% 继续洽谈'], status: '待确认', adopted: null, ts: T(0, '09:05') },
    { id: 'in005', patientId: 'p009', type: 'risk', landing: 'risk', text: '价格敏感型客户，直接报价易流失，建议先讲价值锚点', confidence: 0.64, evidence: ['标签含「价格敏感」', '本次为第二次沟通', '上一轮未留资'], status: '待确认', adopted: null, ts: T(0, '09:40') },
    { id: 'in006', patientId: 'p013', type: 'risk', landing: 'risk', text: '热玛吉手术后 Day3 仍有轻度水肿，建议继续观察并记录皮温变化', confidence: 0.79, evidence: ['手术后 Day3 超声示轻度水肿', '敏感肌标签命中规则 fr04', 'Day3 随访尚未执行'], status: '待确认', adopted: null, ts: T(0, '09:20') },
    { id: 'in007', patientId: 'p015', type: 'timing', landing: 'timing', text: '黄金微针手术后 66 天，已进入复购窗口（3-6 月），建议衔接维护疗程', confidence: 0.74, evidence: ['末次治疗距今 66 天', '复购窗口规则 fr05 命中', '历史复购 2 次'], status: '待确认', adopted: null, ts: T(-1, '15:10') },
    { id: 'in008', patientId: 'p014', type: 'gap', landing: 'gap', text: '缺水光针手术后 72h 反馈记录，随访无法继续推进', confidence: 0.88, evidence: ['手术后 26 天仍无 Day1 反馈', 'Day1 节点状态为待执行', '同类客户平均 1.2 天回填'], status: '待确认', adopted: null, ts: T(0, '09:05') },
    { id: 'in009', patientId: 'p003', type: 'biz', landing: 'biz', text: '热玛吉订单 ¥12,800 待支付 6 天，方案已讲解但未收款', confidence: 0.83, evidence: ['订单 od006 待支付 6 天', '方案讲解记录已存在', '客户历史单客消费 ¥12,800'], status: '待确认', adopted: null, ts: T(-1, '09:30') },
    { id: 'in010', patientId: 'p012', type: 'timing', landing: 'timing', text: '方案已讲解 3 天未答复，建议 48h 内做一次价值复述', confidence: 0.61, evidence: ['方案讲解时间 T-3', '订单 ¥13,800 待支付', '同项目平均决策周期 4.2 天'], status: '待确认', adopted: null, ts: T(0, '09:45') }
  ];

  /* ---------- 操作记录（20 条 · 覆盖 P1–P8） ---------- */
  var TIMELINE = [
    { id: 'tl001', patientId: 'p001', event: '建档：小红书来源，初次到店', ts: T(-2, '10:12'), by: 'u01' },
    { id: 'tl002', patientId: 'p002', event: '进入咨询中：首次线上沟通完成', ts: T(-4, '14:35'), by: 'u02' },
    { id: 'tl003', patientId: 'p003', event: '进入方案沟通：热玛吉方案已讲解并标记已讲解', ts: T(-6, '14:25'), by: 'u03' },
    { id: 'tl004', patientId: 'p004', event: '收款 ¥12,800：进入待治疗（P4）', ts: T(-7, '15:05'), by: 'u01' },
    { id: 'tl005', patientId: 'p005', event: '开始治疗：热玛吉，进入治疗中（P5）', ts: T(-1, '09:30'), by: 'u04' },
    { id: 'tl006', patientId: 'p006', event: '完成治疗：水光针，进入待跟进（P6）并生成随访任务', ts: T(-24, '14:00'), by: 'u04' },
    { id: 'tl007', patientId: 'p007', event: '随访完成 Day7：进入随访中（P7）', ts: T(-51, '10:20'), by: 'u01' },
    { id: 'tl008', patientId: 'p008', event: '进入已完成：Day90 随访完成', ts: T(-2, '11:15'), by: 'u02' },
    { id: 'tl009', patientId: 'p005', event: '上报不良反应（中度）：皮下水肿，已通知院长', ts: T(0, '08:36'), by: 'u04' },
    { id: 'tl010', patientId: 'p010', event: '提交折扣申请 ¥2,400，等待院长审批', ts: T(-1, '17:20'), by: 'u01' },
    { id: 'tl011', patientId: 'p011', event: '建档：抖音来源，初次到店', ts: T(-1, '10:05'), by: 'u03' },
    { id: 'tl012', patientId: 'p012', event: '进入方案沟通：热玛吉方案已讲解，等待客户答复', ts: T(-3, '11:20'), by: 'u01' },
    { id: 'tl013', patientId: 'p013', event: '开始治疗：热玛吉追加，进入治疗中（P5）', ts: T(-2, '10:30'), by: 'u05' },
    { id: 'tl014', patientId: 'p014', event: '完成治疗：水光针，进入待跟进（P6）并生成随访任务', ts: T(-26, '13:40'), by: 'u04' },
    { id: 'tl015', patientId: 'p015', event: '完成治疗：黄金微针，进入已完成（P7）', ts: T(-66, '10:20'), by: 'u04' },
    { id: 'tl016', patientId: 'p012', event: '提交订单 ¥13,800，等待收款', ts: T(-1, '16:10'), by: 'u01' },
    { id: 'tl017', patientId: 'p013', event: '上报手术后反应（轻度）：皮下水肿，已安排 Day3 随访', ts: T(0, '09:20'), by: 'u05' },
    { id: 'tl018', patientId: 'p007', event: '随访完成 Day30：效果稳定，已衔接维护疗程', ts: T(0, '08:00'), by: 'u01' },
    { id: 'tl019', patientId: 'p010', event: '缺项催办：凝血功能报告已发送提醒', ts: T(0, '09:20'), by: 'u01' },
    { id: 'tl020', patientId: 'p008', event: '年度复评：档案已更新，年卡续期沟通完成', ts: T(-1, '10:40'), by: 'u02' },
    { id: 'tl021', patientId: 'p016', event: '建档：美团点评来源，初次到店', ts: T(-9, '11:20'), by: 'u02' },
    { id: 'tl022', patientId: 'p016', event: '收款 ¥16,800：进入待治疗（P4）', ts: T(-9, '11:45'), by: 'u02' },
    { id: 'tl023', patientId: 'p017', event: '建档：小红书来源，初次到店', ts: T(-6, '15:40'), by: 'u03' },
    { id: 'tl024', patientId: 'p017', event: '收款 ¥9,800：进入待治疗（P4）', ts: T(-6, '16:10'), by: 'u03' }
  ];

  /* ---------- 操作日志日志（30 条 · 近 7 天） ---------- */
  var AUDIT = [
    { id: 'ag001', act: '新建患者', target: 'p001 林晚晴', ts: T(-2, '10:12'), by: 'u01' },
    { id: 'ag002', act: '新建预约', target: 'p001 · 今日 10:00 咨询', ts: T(-2, '10:20'), by: 'u01' },
    { id: 'ag003', act: '编辑患者', target: 'p002 来源 → 线上咨询', ts: T(-5, '14:26'), by: 'u02' },
    { id: 'ag004', act: '记录咨询', target: 'p003 面诊前记录', ts: T(-11, '14:05'), by: 'u03' },
    { id: 'ag005', act: '方案讲解', target: 'p003 热玛吉方案已讲解', ts: T(-6, '14:25'), by: 'u03' },
    { id: 'ag006', act: '收款', target: 'od001 ¥12,800 · P3→P4', ts: T(-7, '15:05'), by: 'u01' },
    { id: 'ag007', act: '签署知情同意', target: 'p004 超声炮同意书', ts: T(-7, '15:10'), by: 'u04' },
    { id: 'ag008', act: '接诊', target: 'p004 inConsult=true', ts: T(-6, '09:20'), by: 'u04' },
    { id: 'ag009', act: 'AI 结论采纳', target: 'p005 四要素诊断候选', ts: T(-1, '09:55'), by: 'u04' },
    { id: 'ag010', act: '开始治疗', target: 'p005 热玛吉 · P4→P5', ts: T(-1, '09:30'), by: 'u04' },
    { id: 'ag011', act: '完成治疗', target: 'p006 水光针 · P5→P6', ts: T(-24, '14:00'), by: 'u04' },
    { id: 'ag012', act: '不良反应上报', target: 'p005 中度 · 皮下水肿', ts: T(0, '08:36'), by: 'u04' },
    { id: 'ag013', act: '发起随访', target: 'p005 手术后 Day1', ts: T(0, '08:30'), by: 'u02' },
    { id: 'ag014', act: '随访完成', target: 'p007 Day7 · P6→P7', ts: T(-51, '10:20'), by: 'u01' },
    { id: 'ag015', act: '提交折扣申请', target: 'p010 ¥2,400', ts: T(-1, '17:20'), by: 'u01' },
    { id: 'ag016', act: '审批驳回', target: 'ap003 有效期变更（材料不齐）', ts: T(-3, '11:02'), by: 'u06' },
    { id: 'ag017', act: '执业证书冻结', target: 'u05 设备操作授权暂停', ts: T(-10, '09:15'), by: 'u06' },
    { id: 'ag018', act: '合规整改', target: '合规项：手术后告知书归档补齐', ts: T(-4, '16:40'), by: 'u06' },
    { id: 'ag019', act: '查看报告', target: 'p008 手术后报告（全院只读）', ts: T(-2, '11:20'), by: 'u06' },
    { id: 'ag020', act: '生成经营周报', target: '第 38 周经营驾驶舱', ts: T(-1, '08:10'), by: 'u06' },
    { id: 'ag021', act: '新建患者', target: 'p011 邵闻笛', ts: T(-1, '10:05'), by: 'u03' },
    { id: 'ag022', act: '记录咨询', target: 'p012 面诊前记录', ts: T(-5, '15:20'), by: 'u01' },
    { id: 'ag023', act: '方案讲解', target: 'p012 热玛吉方案已讲解', ts: T(-3, '11:20'), by: 'u01' },
    { id: 'ag024', act: '收款', target: 'od008 ¥9,800 · 已支付', ts: T(-3, '15:40'), by: 'u02' },
    { id: 'ag025', act: '开始治疗', target: 'p013 热玛吉 · P4→P5', ts: T(-2, '10:30'), by: 'u05' },
    { id: 'ag026', act: '完成治疗', target: 'p014 水光针 · P5→P6', ts: T(-26, '13:40'), by: 'u04' },
    { id: 'ag027', act: '提交折扣申请', target: 'p015 ¥1,200', ts: T(-2, '16:20'), by: 'u01' },
    { id: 'ag028', act: '审批通过', target: 'ap004 退款申请（按合同部分退款）', ts: T(-4, '14:20'), by: 'u06' },
    { id: 'ag029', act: '有效期提醒', target: 'as003 皮秒手具剩余 9 天', ts: T(0, '08:20'), by: 'u06' },
    { id: 'ag030', act: '执业证书登记', target: 'cr006 热玛吉设备操作证', ts: T(-6, '09:30'), by: 'u06' },
    { id: 'ag031', act: '新建患者', target: 'p016 姜在野', ts: T(-9, '11:20'), by: 'u02' },
    { id: 'ag032', act: '收款', target: 'od011 ¥16,800 · P3→P4', ts: T(-9, '11:45'), by: 'u02' },
    { id: 'ag033', act: '新建患者', target: 'p017 闻素秋', ts: T(-6, '15:40'), by: 'u03' },
    { id: 'ag034', act: '收款', target: 'od012 ¥9,800 · P3→P4', ts: T(-6, '16:10'), by: 'u03' }
  ];

  /* ---------- 预约（供 §3.4 冲突检测；今日档期 · 含到店时间用于计算等待） ---------- */
    var APPOINTMENTS = [
    { id: 'ap_01', patientId: 'p001', consultantId: 'u01', date: TODAY, startTime: '10:00', duration: 60, project: '超声炮', room: '诊疗室 A', note: '初次面诊', status: 'confirmed', checkIn: '09:41' },
    { id: 'ap_02', patientId: 'p004', consultantId: 'u01', date: TODAY, startTime: '11:30', duration: 45, project: '超声炮', room: '光电室', note: '手术前检查', status: 'confirmed', checkIn: '11:12' },
    { id: 'ap_03', patientId: 'p007', consultantId: 'u01', date: TODAY, startTime: '14:00', duration: 30, project: '黄金微针', room: '诊疗室 B', note: 'Day30 总结', status: 'confirmed', checkIn: '13:44' },
    { id: 'ap_04', patientId: 'p010', consultantId: 'u01', date: TODAY, startTime: '16:00', duration: 60, project: '皮秒', room: '光电室', note: '', status: 'pending', checkIn: null },
    { id: 'ap_05', patientId: 'p002', consultantId: 'u02', date: TODAY, startTime: '09:30', duration: 45, project: '热玛吉', room: '诊疗室 A', note: '二次沟通', status: 'confirmed', checkIn: '09:13' },
    { id: 'ap_06', patientId: 'p005', consultantId: 'u02', date: TODAY, startTime: '15:00', duration: 30, project: '热玛吉', room: '诊疗室 B', note: '手术后复查', status: 'confirmed', checkIn: '14:44' },
    { id: 'ap_07', patientId: 'p009', consultantId: 'u03', date: TODAY, startTime: '10:30', duration: 45, project: '水光针', room: '注射室', note: '', status: 'pending', checkIn: '10:13' },
    { id: 'ap_08', patientId: 'p003', consultantId: 'u03', date: TODAY, startTime: '13:30', duration: 30, project: '热玛吉', room: '诊疗室 A', note: '方案答疑', status: 'cancelled', checkIn: null },
    { id: 'ap_09', patientId: 'p012', consultantId: 'u01', date: TODAY, startTime: '09:00', duration: 60, project: '热玛吉', room: '诊疗室 A', note: '方案讲解', status: 'confirmed', checkIn: '08:43' },
    { id: 'ap_10', patientId: 'p013', consultantId: 'u02', date: TODAY, startTime: '11:00', duration: 45, project: '热玛吉', room: '光电室', note: '手术后复查', status: 'confirmed', checkIn: '10:42' },
    { id: 'ap_11', patientId: 'p015', consultantId: 'u01', date: TODAY, startTime: '15:30', duration: 30, project: '黄金微针', room: '诊疗室 B', note: 'Day90 总结', status: 'confirmed', checkIn: '15:12' },
    { id: 'ap_12', patientId: 'p011', consultantId: 'u03', date: TODAY, startTime: '17:00', duration: 45, project: '水光针', room: '注射室', note: '', status: 'pending', checkIn: null },
    { id: 'ap_13', patientId: 'p016', consultantId: 'u02', date: TODAY, startTime: '10:30', duration: 45, project: '超声炮', room: '诊疗室 A', note: '手术前检查', status: 'confirmed', checkIn: '10:08' },
    { id: 'ap_14', patientId: 'p017', consultantId: 'u03', date: TODAY, startTime: '14:30', duration: 30, project: '黄金微针', room: '诊疗室 B', note: '手术前检查', status: 'pending', checkIn: null }
  ];

  /* ---------- 任务（待办骨干） ---------- */
  var TASKS = [
    { id: 'tk001', patientId: 'p001', type: 'consult', title: '完成初次面诊并记录咨询', due: TODAY, status: '待处理', assigneeId: 'u01', role: 'consultant' },
    { id: 'tk002', patientId: 'p004', type: 'preop', title: '超声炮手术前检查（缺项：血常规）', due: TODAY, status: '待处理', assigneeId: 'u04', role: 'doctor' },
    { id: 'tk003', patientId: 'p005', type: 'complication', title: '跟进中度不良反应：72h 皮温复查', due: TODAY, status: '待处理', assigneeId: 'u04', role: 'doctor' },
    { id: 'tk004', patientId: 'p006', type: 'followup', title: '手术后 Day1 随访触达', due: TODAY, status: '待处理', assigneeId: 'u03', role: 'consultant' },
    { id: 'tk005', patientId: 'p010', type: 'preop', title: '皮秒手术前检查（缺项：凝血功能）', due: TODAY, status: '待处理', assigneeId: 'u05', role: 'doctor' },
    { id: 'tk006', patientId: 'p007', type: 'followup', title: 'Day30 效果评估随访', due: D(2), status: '待处理', assigneeId: 'u01', role: 'consultant' },
    { id: 'tk007', patientId: 'p003', type: 'order', title: '热玛吉尾款催收（订单待支付）', due: TODAY, status: '待处理', assigneeId: 'u03', role: 'consultant' },
    { id: 'tk008', patientId: 'p009', type: 'consult', title: '水光方案讲解并报价', due: D(1), status: '待处理', assigneeId: 'u03', role: 'consultant' },
    { id: 'tk009', patientId: null, type: 'approval', title: '审批：p010 折扣申请（含信息对不上）', due: TODAY, status: '待处理', assigneeId: 'u06', role: 'director' },
    { id: 'tk010', patientId: null, type: 'approval', title: '审批：新增黄金微针操作授权', due: TODAY, status: '待处理', assigneeId: 'u06', role: 'director' },
    { id: 'tk011', patientId: null, type: 'alert', title: '处理不良反应提醒（p005 中度）', due: TODAY, status: '待处理', assigneeId: 'u06', role: 'director' },
    { id: 'tk012', patientId: null, type: 'compliance', title: '合规整改：执业证书有效期记录更新', due: D(3), status: '待处理', assigneeId: 'u06', role: 'director' },
    { id: 'tk013', patientId: 'p008', type: 'report', title: '归档光子嫩肤 5 次卡报告', due: D(1), status: '已完成', assigneeId: 'u04', role: 'doctor' },
    { id: 'tk014', patientId: 'p002', type: 'consult', title: '预约二次沟通并准备方案对比', due: TODAY, status: '待处理', assigneeId: 'u02', role: 'consultant' },
    /* 医生侧会诊：原有 3 条 consult 任务全部派给咨询师，导致医生台「会诊记录」
       首次进入是空表。补一条落在 u04 负责患者上的会诊，保证导航入口都有内容。 */
    { id: 'tk015', patientId: 'p006', type: 'consult', title: '水光针疗程联合评估（会诊）', due: D(1), status: '待处理', assigneeId: 'u04', role: 'doctor' },
    { id: 'tk016', patientId: 'p015', type: 'followup', title: 'Day30 总结：效果评估并衔接维护疗程', due: TODAY, status: '待处理', assigneeId: 'u01', role: 'consultant' },
    { id: 'tk017', patientId: 'p014', type: 'followup', title: '手术后 Day1 随访触达', due: TODAY, status: '待处理', assigneeId: 'u03', role: 'consultant' },
    { id: 'tk018', patientId: 'p011', type: 'consult', title: '初次面诊评估并完成咨询记录', due: D(1), status: '待处理', assigneeId: 'u05', role: 'doctor' },
    { id: 'tk019', patientId: 'p010', type: 'preop', title: '皮秒手术前检查复核（缺项催办）', due: D(1), status: '待处理', assigneeId: 'u05', role: 'doctor' },
    { id: 'tk020', patientId: null, type: 'report', title: '审核 9 月经营周报并归档', due: D(2), status: '已完成', assigneeId: 'u06', role: 'director' }
  ];

  /* ---------- 提醒记录（10 条 · 完整流程的「触达」环节） ----------
     每条挂 planId + fid，故提醒发出去之后能追到「哪个计划的哪个节点」；
     failed 记录失败原因（通道异常 / 客户拒收），失败会回流到「异常回流」区 */
  var REMINDERS = [
    { id: 'rm001', planId: 'fp003', fid: 'fu009', patientId: 'p006', scene: 'd1', channel: '企微', content: '手术后首日护理提醒已发送', status: '已发送', respondAt: T(0, '09:12'), fail: null, ts: T(0, '09:00') },
    { id: 'rm002', planId: 'fp005', fid: 'fu016', patientId: 'p005', scene: 'd1', channel: '电话', content: '手术后首日电话随访（第 3 次尝试）', status: '已发送', respondAt: null, fail: '三次未接通，转人工跟进', ts: T(0, '08:30') },
    { id: 'rm003', planId: 'fp001', fid: 'fu004', patientId: 'p007', scene: 'd30', channel: '企微', content: 'Day30 复评预约提醒', status: '已发送', respondAt: T(-2, '11:00'), fail: null, ts: T(-2, '10:00') },
    { id: 'rm004', planId: 'fp004', fid: 'fu014', patientId: 'p014', scene: 'd1', channel: '企微', content: '手术后首日护理提醒', status: '待发送', respondAt: null, fail: null, ts: T(1, '09:00') },
    { id: 'rm005', planId: 'fp002', fid: 'fu008', patientId: 'p015', scene: 'd30', channel: '企微', content: 'Day30 复评预约提醒待发送', status: '待发送', respondAt: null, fail: null, ts: T(2, '08:50') },
    { id: 'rm006', planId: 'fp006', fid: 'fu018', patientId: 'p013', scene: 'd14', channel: '企微', content: '敏感肌加频复查提醒', status: '待发送', respondAt: null, fail: null, ts: T(12, '09:00') },
    { id: 'rm007', planId: 'fp007', fid: 'fu020', patientId: 'p008', scene: 'review', channel: '电话', content: '年度复评提醒已发送并接通', status: '已发送', respondAt: T(-1, '10:52'), fail: null, ts: T(-1, '10:40') },
    { id: 'rm008', planId: null, fid: null, patientId: 'p004', scene: 'preop', channel: '短信', content: '术前 24h 禁酒禁烟提醒', status: '已发送', respondAt: null, fail: null, ts: T(-1, '18:00') },
    { id: 'rm009', planId: null, fid: null, patientId: 'p010', scene: 'preop', channel: '电话', content: '凝血功能报告催办', status: '待发送', respondAt: null, fail: null, ts: T(0, '09:20') },
    { id: 'rm010', planId: null, fid: null, patientId: 'p002', scene: 'booking', channel: '短信', content: '预约确认与到店导航', status: '已发送', respondAt: T(0, '08:12'), fail: null, ts: T(0, '08:00') }
  ];

  /* ---------- 项目资产（导航「项目资产」） ---------- */
  var ASSETS = [
    { id: 'as001', name: '超声炮治疗头', kind: 'device', model: 'UF-3.0', qty: 2, unit: '个', expiry: D(38), status: '在用' },
    { id: 'as002', name: '热玛吉一次性探头', kind: 'consumable', model: 'TH-900', qty: 6, unit: '支', expiry: D(120), status: '在用' },
    { id: 'as003', name: '皮秒手具', kind: 'device', model: 'PS-755', qty: 1, unit: '套', expiry: D(9), status: '有效期提醒' },
    { id: 'as004', name: '水光针注射器', kind: 'consumable', model: 'SG-32G', qty: 48, unit: '支', expiry: D(210), status: '在用' },
    { id: 'as005', name: '黄金微针针头', kind: 'consumable', model: 'GM-25', qty: 12, unit: '支', expiry: D(64), status: '在用' },
    { id: 'as006', name: 'DPL 滤光片', kind: 'device', model: 'DPL-560', qty: 1, unit: '片', expiry: D(-3), status: '已过期停用' },
    { id: 'as007', name: '射频治疗头（体部）', kind: 'device', model: 'RF-B20', qty: 1, unit: '个', expiry: D(150), status: '在用' },
    { id: 'as008', name: '无菌敷贴（手术后）', kind: 'consumable', model: 'DR-10', qty: 120, unit: '片', expiry: D(300), status: '在用' }
  ];

  /* ---------- 人员执业证书（导航「人员执业证书」） ---------- */
  var CREDS = [
    { id: 'cr001', userId: 'u04', name: '沈砚清', kind: '医师执业证', no: '1102018xxxx31', issued: '2018-06-01', expiry: D(420), status: '有效' },
    { id: 'cr002', userId: 'u04', name: '沈砚清', kind: '超声炮设备操作证', no: 'UF-2024-0182', issued: '2024-03-15', expiry: D(180), status: '有效' },
    { id: 'cr003', userId: 'u05', name: '顾承之', kind: '医师执业证', no: '1102020xxxx17', issued: '2020-09-01', expiry: D(300), status: '有效' },
    { id: 'cr004', userId: 'u05', name: '顾承之', kind: '皮秒设备操作授权', no: 'PS-2025-0044', issued: '2025-01-20', expiry: D(21), status: '即将到期' },
    { id: 'cr005', userId: 'u03', name: '何沁', kind: '医美咨询师岗位培训证', no: 'CS-2023-0091', issued: '2023-05-10', expiry: D(96), status: '有效' },
    { id: 'cr006', userId: 'u04', name: '沈砚清', kind: '热玛吉设备操作证', no: 'TH-2025-0077', issued: '2025-04-10', expiry: D(240), status: '有效' }
  ];

  /* ============================================================
     新功能 1 · 随访完整流程（规则 → 计划 → 提醒 → 执行 → 回收）
     ============================================================ */
  /* 随访规则：完整流程的起点。一条规则 = 一组随访时间窗 + 适用项目 + 适用人群。
     「最近触发 / 已生成计划 / 触达率」三项都是真实统计说明，不写死。 */
  var FURULES = [
    { id: 'fr01', name: '设备类 · 手术后标准随访', kind: '设备类', scopes: ['超声炮', '热玛吉', '黄金微针', '皮秒', 'DPL', '光子嫩肤'], nodes: ['d1', 'd3', 'd7', 'd30'], audience: '全部客户', channels: ['企微', '电话'], status: '启用', ownerId: 'u01', ts: T(-120, '09:00') },
    { id: 'fr02', name: '注射类 · 手术后随访', kind: '注射类', scopes: ['水光针'], nodes: ['d1', 'd7', 'd30', 'd90'], audience: '全部客户', channels: ['企微'], status: '启用', ownerId: 'u03', ts: T(-118, '09:00') },
    { id: 'fr03', name: '高价值客户 · 强化随访', kind: '通用', scopes: ['*'], nodes: ['d1', 'd3', 'd7', 'd30', 'd90', 'rebuy'], audience: '年消费 ≥10W', channels: ['电话', '企微'], status: '启用', ownerId: 'u01', ts: T(-96, '09:00') },
    { id: 'fr04', name: '敏感肌 · 加频随访', kind: '设备类', scopes: ['热玛吉', '超声炮'], nodes: ['d1', 'd3', 'd7', 'd14', 'd30'], audience: '敏感肌标签', channels: ['企微', '电话'], status: '启用', ownerId: 'u02', ts: T(-80, '09:00') },
    { id: 'fr05', name: '复购窗口 · 维护衔接', kind: '通用', scopes: ['*'], nodes: ['rebuy'], audience: '维护期（P6–P8）', channels: ['企微'], status: '启用', ownerId: 'u01', ts: T(-78, '09:00') },
    { id: 'fr06', name: '年度复评 · 档案更新', kind: '通用', scopes: ['*'], nodes: ['review'], audience: '全部客户', channels: ['电话'], status: '暂停', ownerId: 'u02', ts: T(-300, '09:00') }
  ];

  /* 随访计划：规则在某位客户身上的实例化结果。一条计划 = 一串节点。
     状态：待启动 → 进行中 →（已完成 | 已终止）
     exception：叠加异常标记 { k, note, at }，不清空计划，只做回流提示。 */
  var FUPLANS = [
    { id: 'fp001', patientId: 'p007', ruleId: 'fr01', project: '黄金微针', startAt: T(-58, '10:30'), status: '进行中', exception: { k: 'overdue', note: 'Day30 节点已超期 2 天未执行', at: T(0, '09:00') }, ts: T(-58, '10:30') },
    { id: 'fp002', patientId: 'p015', ruleId: 'fr01', project: '黄金微针', startAt: T(-66, '10:20'), status: '进行中', exception: null, ts: T(-66, '10:20') },
    { id: 'fp003', patientId: 'p006', ruleId: 'fr02', project: '水光针', startAt: T(-24, '14:00'), status: '进行中', exception: null, ts: T(-24, '14:00') },
    { id: 'fp004', patientId: 'p014', ruleId: 'fr02', project: '水光针', startAt: T(-26, '13:40'), status: '进行中', exception: { k: 'overdue', note: 'Day1 节点超期未执行，已生成缺项提醒', at: T(0, '09:05') }, ts: T(-26, '13:40') },
    { id: 'fp005', patientId: 'p005', ruleId: 'fr04', project: '热玛吉', startAt: T(-1, '09:30'), status: '进行中', exception: { k: 'unreachable', note: 'Day1 三次未接通，已回流主管并降频', at: T(0, '12:00') }, ts: T(-1, '09:30') },
    { id: 'fp006', patientId: 'p013', ruleId: 'fr04', project: '热玛吉', startAt: T(-2, '10:30'), status: '进行中', exception: null, ts: T(-2, '10:30') },
    { id: 'fp007', patientId: 'p008', ruleId: 'fr05', project: '光子嫩肤', startAt: T(-93, '15:40'), status: '已完成', exception: null, ts: T(-93, '15:40') },
    { id: 'fp008', patientId: 'p003', ruleId: 'fr01', project: '热玛吉', startAt: T(-320, '14:20'), status: '已终止', exception: { k: 'lost', note: '客户确认不再回访，计划终止', at: T(-260, '10:00') }, ts: T(-320, '14:20') }
  ];

  /* ============================================================
     新功能 3 · 疗效追踪（VISIA 四维 + 满意度 + 复购意向）
     ============================================================ */
  /* base = 术前基线（分数越高越差）；checks = 各时间点复测。
     改善率 = (base − 当前) / base，由 30_core 的 V.effRate() 统一计算。 */
  var EFFICACY = [
    { id: 'ef001', patientId: 'p007', project: '黄金微针', treatId: 'tf004', base: { spot: 62, pore: 48, red: 31, tex: 55 }, baseAt: T(-58, '10:30'), checks: [
      { at: T(-28, '10:00'), spot: 54, pore: 44, red: 27, tex: 49, score: 8.2, satisfaction: 5, want: '复购', by: 'u01', note: '毛孔改善明显，客户满意' },
      { at: T(-2, '11:15'), spot: 47, pore: 40, red: 24, tex: 45, score: 8.6, satisfaction: 5, want: '复购', by: 'u01', note: '稳定期，建议衔接维护' }
    ], nextReview: D(28), status: '追踪中' },
    { id: 'ef002', patientId: 'p008', project: '光子嫩肤', treatId: 'tf005', base: { spot: 58, pore: 42, red: 36, tex: 51 }, baseAt: T(-92, '15:40'), checks: [
      { at: T(-62, '10:00'), spot: 49, pore: 39, red: 30, tex: 46, score: 8.9, satisfaction: 5, want: '复购', by: 'u02', note: '红斑改善显著' },
      { at: T(-2, '11:15'), spot: 41, pore: 37, red: 25, tex: 42, score: 9.1, satisfaction: 5, want: '转介绍', by: 'u02', note: '已完成疗程，年卡续期' }
    ], nextReview: D(88), status: '已完成' },
    { id: 'ef003', patientId: 'p015', project: '黄金微针', treatId: 'tf012', base: { spot: 60, pore: 52, red: 28, tex: 57 }, baseAt: T(-66, '10:20'), checks: [
      { at: T(-36, '10:00'), spot: 52, pore: 46, red: 25, tex: 51, score: 7.8, satisfaction: 4, want: '待定', by: 'u01', note: '色斑改善偏慢，需二次评估' }
    ], nextReview: D(3), status: '追踪中' },
    { id: 'ef004', patientId: 'p003', project: '热玛吉', treatId: 'tf007', base: { spot: 55, pore: 41, red: 22, tex: 62 }, baseAt: T(-320, '14:20'), checks: [
      { at: T(-230, '10:00'), spot: 50, pore: 39, red: 20, tex: 54, score: 8.4, satisfaction: 4, want: '复购', by: 'u03', note: '轮廓提升符合预期' }
    ], nextReview: D(-10), status: '已完成' },
    { id: 'ef005', patientId: 'p014', project: '水光针', treatId: 'tf011', base: { spot: 44, pore: 50, red: 33, tex: 46 }, baseAt: T(-26, '13:40'), checks: [], nextReview: D(4), status: '追踪中' },
    { id: 'ef006', patientId: 'p006', project: '水光针', treatId: 'tf003', base: { spot: 46, pore: 47, red: 30, tex: 44 }, baseAt: T(-24, '14:00'), checks: [], nextReview: D(6), status: '追踪中' }
  ];

  /* ============================================================
     新功能 4 · 患者端（移动端）—— 授权 + 卡券
     ============================================================ */
  /* 患者对自己数据的授权项（移动端「授权」视图用） */
  var AUTHZ = [
    { id: 'az001', patientId: 'p007', item: '同意书', signed: true, at: T(-58, '10:15'), by: 'u01' },
    { id: 'az002', patientId: 'p007', item: '影像资料使用', signed: true, at: T(-58, '10:16'), by: 'u01' },
    { id: 'az003', patientId: 'p007', item: '企微 / 短信触达', signed: true, at: T(-58, '10:17'), by: 'u01' },
    { id: 'az004', patientId: 'p007', item: '疗效数据用于科研', signed: false, at: null, by: null },
    { id: 'az005', patientId: 'p008', item: '同意书', signed: true, at: T(-92, '15:30'), by: 'u02' },
    { id: 'az006', patientId: 'p008', item: '影像资料使用', signed: true, at: T(-92, '15:31'), by: 'u02' },
    { id: 'az007', patientId: 'p008', item: '企微 / 短信触达', signed: true, at: T(-92, '15:32'), by: 'u02' },
    { id: 'az008', patientId: 'p008', item: '疗效数据用于科研', signed: true, at: T(-2, '11:00'), by: 'u02' },
    { id: 'az009', patientId: 'p003', item: '同意书', signed: true, at: T(-320, '14:10'), by: 'u03' },
    { id: 'az010', patientId: 'p003', item: '影像资料使用', signed: false, at: null, by: null }
  ];

  /* 卡券 / 储值（移动端「卡包」视图用；金额与 orders 说明一致，不另立数字） */
  var CARDS = [
    { id: 'cd001', patientId: 'p008', name: '澜栖抗衰年卡', kind: '年卡', total: 5, used: 5, amount: 4200, balance: 0, expiry: D(96), status: '已完成' },
    { id: 'cd002', patientId: 'p008', name: '光子嫩肤 5 次卡', kind: '次卡', total: 5, used: 5, amount: 4200, balance: 0, expiry: D(96), status: '已完成' },
    { id: 'cd003', patientId: 'p006', name: '水光针 3 次疗程卡', kind: '次卡', total: 3, used: 1, amount: 3600, balance: 2400, expiry: D(180), status: '使用中' },
    { id: 'cd004', patientId: 'p014', name: '水光针 3 次疗程卡', kind: '次卡', total: 3, used: 1, amount: 3600, balance: 2400, expiry: D(178), status: '使用中' },
    { id: 'cd005', patientId: 'p015', name: '黄金微针维护卡', kind: '次卡', total: 3, used: 1, amount: 6800, balance: 4533, expiry: D(120), status: '使用中' },
    { id: 'cd006', patientId: 'p007', name: '黄金微针维护卡', kind: '次卡', total: 3, used: 1, amount: 6800, balance: 4533, expiry: D(150), status: '使用中' }
  ];

  /* ---------- 合规中心（导航「合规中心」） ---------- */
  var COMPLIANCE = [
    { id: 'cp001', title: '手术后告知书归档补齐', level: '中', ownerId: 'u05', due: D(3), status: '整改中', desc: '2026-09 抽查发现 2 份手术后告知书未归档' },
    { id: 'cp002', title: '超声炮治疗头有效期超期复检', level: '高', ownerId: 'u04', due: D(1), status: '待整改', desc: 'UF-3.0 治疗头累计发数接近上限，需复检确认' },
    { id: 'cp003', title: '咨询话术禁用词自查', level: '低', ownerId: 'u01', due: D(7), status: '已办结', desc: '已更新话术模板，剔除绝对化表述' },
    { id: 'cp004', title: '设备操作授权记录同步', level: '中', ownerId: 'u05', due: D(5), status: '待整改', desc: '皮秒授权 21 天后到期，需提前续期' },
    { id: 'cp005', title: '手术前检查记录缺项回补', level: '高', ownerId: 'u04', due: D(1), status: '整改中', desc: '2026-09 抽查发现 3 例手术前检查缺凝血功能记录' },
    { id: 'cp006', title: '随访话术合规抽检', level: '低', ownerId: 'u03', due: D(6), status: '待整改', desc: '抽查 10 条随访记录，确认无绝对化表述' }
  ];

  /* ============================================================
     Rev11 新增三张表（§9 白名单：只允许这三张）
     为何不派生：
       · packageDefs —— treatments 只有 {project,batchNo,stage}，
         没有次数/有效期/价格，派生不出来（P7 探测结论）
       · fieldPerms  —— 策略表，不是业务数据的投影
       · complaints  —— 客诉是独立工单实体，有自己的 5 态状态机与处理日志
     命名避让：COMPLIANCE 已占用 cp001–cp006，客诉统一用 cs 前缀
     （记「同名不同串」教训：前缀撞车会让按 id 取值的代码静默取错表）。
     ============================================================ */

  /* ---------- 套餐定义（不派生） ---------- */
  var PACKAGEDEFS = [
    { id: 'pk001', name: '超声炮紧致套餐', category: '面部抗衰', project: '超声炮', sessions: 3, validity: 180, price: 19800, suitable: ['P4', 'P5', 'P6'] },
    { id: 'pk002', name: '热玛吉焕颜套餐', category: '面部抗衰', project: '热玛吉', sessions: 2, validity: 240, price: 25600, suitable: ['P4', 'P5'] },
    { id: 'pk003', name: '黄金微针修复套餐', category: '肤质改善', project: '黄金微针', sessions: 3, validity: 150, price: 16800, suitable: ['P4', 'P5', 'P6'] },
    { id: 'pk004', name: '水光针补水疗程', category: '注射填充', project: '水光针', sessions: 3, validity: 120, price: 3600, suitable: ['P2', 'P3', 'P4'] },
    { id: 'pk005', name: '光子嫩肤净肤卡', category: '肤质改善', project: '光子嫩肤', sessions: 5, validity: 365, price: 4200, suitable: ['P4', 'P6'] },
    { id: 'pk006', name: '皮秒淡斑疗程', category: '肤质改善', project: '皮秒', sessions: 3, validity: 180, price: 13800, suitable: ['P4', 'P5'] }
  ];

  /* ---------- 敏感字段权限（M5） ----------
     on = 总开关：关掉 → 全站该字段渲染 ***（与角色列无关）
     角色列 = 策略：开关开着也仍按角色裁定
     数据侧说明：客户住址本章新增 addr 字段（只给 6 位有订单的客户填）
       银行卡信息在当前数据模型里没有对应字段 —— 保留策略行，
       它的开关对渲染无可见影响，已在偏差清单登记。 */
  var FIELD_PERMS = [
    { id: 'f_phone', t: '客户手机号', consultant: true, doctor: false, director: true, on: true },
    { id: 'f_addr', t: '客户住址', consultant: true, doctor: false, director: true, on: true },
    { id: 'f_amount', t: '消费金额', consultant: true, doctor: false, director: true, on: true },
    { id: 'f_cost', t: '成本价', consultant: false, doctor: false, director: true, on: true },
    { id: 'f_bonus', t: '员工业绩提成', consultant: false, doctor: false, director: true, on: true },
    { id: 'f_record', t: '病历详情', consultant: false, doctor: true, director: true, on: true },
    { id: 'f_bank', t: '银行卡信息', consultant: false, doctor: false, director: true, on: true }
  ];

  /* ---------- 客诉工单（M6） ----------
     recorder = 代录人（只有咨询师能代录）
     handler  = 当前处理人（按类型自动分派）
     closer   = 关闭人（只有院长能关闭）
     分派日志 by: 'sys' = 系统自动分派（不是人在操作，故不冒名到某个账号） */
  var COMPLAINTS = [
    {
      id: 'cs001', patientId: 'p005', source: '前台转述', type: '医疗类', level: '高',
      title: '热玛吉手术后持续灼热', desc: '客户反馈手术后第 3 天面部仍有灼热感，情绪较紧张。',
      status: '处理中', recorder: 'u02', handler: 'u04', closer: null,
      openedAt: T(-1, '11:20'), closedAt: null, resolve: '',
      log: [
        { at: T(-1, '11:20'), by: 'u02', act: '代录建单', note: '前台口头接到，客户在院等候' },
        { at: T(-1, '11:20'), by: 'sys', act: '自动分派', note: '医疗类 → 主诊医生' },
        { at: T(-1, '14:10'), by: 'u04', act: '受理', note: '已安排当日复查，记录皮温' }
      ]
    },
    {
      id: 'cs002', patientId: 'p010', source: '客户直接', type: '价格类', level: '中',
      title: '套餐报价与到店价不一致', desc: '客户称线上看到的价格与实际到店报价不一致，要求说明。',
      status: '待受理', recorder: 'u01', handler: null, closer: null,
      openedAt: T(0, '08:40'), closedAt: null, resolve: '',
      log: [{ at: T(0, '08:40'), by: 'u01', act: '代录建单', note: '客户直接到店反映' },
            { at: T(0, '08:40'), by: 'sys', act: '自动分派', note: '价格类 → 院长' }]
    },
    {
      id: 'cs003', patientId: 'p014', source: '企微', type: '服务类', level: '中',
      title: '等待时间过长', desc: '客户反映预约 13:30，实际 14:05 才开始，全程无人告知。',
      status: '待确认', recorder: 'u03', handler: 'u03', closer: null,
      openedAt: T(-2, '14:20'), closedAt: null, resolve: '',
      log: [
        { at: T(-2, '14:20'), by: 'u03', act: '代录建单', note: '客户企微反馈' },
        { at: T(-2, '14:20'), by: 'sys', act: '自动分派', note: '服务类 → 咨询师' },
        { at: T(-1, '10:20'), by: 'u03', act: '处理', note: '已致歉并补偿一次护理，待客户确认' }
      ]
    },
    {
      id: 'cs004', patientId: 'p008', source: '电话', type: '合同类', level: '低',
      title: '年卡续期条款咨询', desc: '客户对年卡续期条款有疑问，要求书面确认。',
      status: '已关闭', recorder: 'u02', handler: 'u06', closer: 'u06',
      openedAt: T(-9, '10:05'), closedAt: T(-8, '11:30'), resolve: '已出具书面条款说明，客户认可',
      log: [
        { at: T(-9, '10:05'), by: 'u02', act: '代录建单', note: '电话接到' },
        { at: T(-9, '10:05'), by: 'sys', act: '自动分派', note: '合同类 → 院长' },
        { at: T(-8, '11:30'), by: 'u06', act: '关闭', note: '已出具书面条款说明，客户认可' }
      ]
    },
    {
      id: 'cs005', patientId: 'p016', source: '客户直接', type: '医疗类', level: '低',
      title: '手术后护理指引不清', desc: '客户表示手术后护理注意事项没听清，需要书面材料。',
      status: '已关闭', recorder: 'u02', handler: 'u04', closer: 'u06',
      openedAt: T(-5, '16:40'), closedAt: T(-4, '09:20'), resolve: '已补充书面护理单，客户确认收到',
      log: [
        { at: T(-5, '16:40'), by: 'u02', act: '代录建单', note: '客户离院前提出' },
        { at: T(-5, '16:40'), by: 'sys', act: '自动分派', note: '医疗类 → 主诊医生' },
        { at: T(-4, '09:00'), by: 'u04', act: '处理', note: '已补充书面护理单' },
        { at: T(-4, '09:20'), by: 'u06', act: '关闭', note: '客户确认收到' }
      ]
    }
  ];

  /* ============================================================
     组装
     ============================================================ */
  var db = {
    meta: { app: '医美 AI 数字员工平台 V9', rev: 'Rev4', seededAt: T(0, '08:00'), day: TODAY },
    users: USERS,
    patients: PATIENTS,
    tasks: TASKS,
    appointments: APPOINTMENTS,
    followups: FOLLOWUPS,
    records: RECORDS,
    treatments: TREATMENTS,
    approvals: APPROVALS,
    orders: ORDERS,
    aiActions: AIACTIONS,
    aiInsights: AIINSIGHTS,
    timeline: TIMELINE,
    auditLog: AUDIT,
    reminders: REMINDERS,
    assets: ASSETS,
    credentials: CREDS,
    compliance: COMPLIANCE,
    /* Rev4 新增：随访完整流程 / 疗效追踪 / 患者端 */
    fuRules: FURULES,
    fuPlans: FUPLANS,
    efficacy: EFFICACY,
    authz: AUTHZ,
    cards: CARDS,
    /* Rev11 新增三张表 */
    packageDefs: PACKAGEDEFS,
    fieldPerms: FIELD_PERMS,
    complaints: COMPLAINTS,
    todoDone: {},
    session: { role: 'consultant', uid: 'u01', locked: false, by: null, at: null }
  };

  /* 派生只读视图（咨询师/医生花名册） */
  db.consultants = USERS.filter(function (u) { return u.role === 'consultant'; })
    .map(function (u) { return { id: u.id, name: u.name, role: 'consultant', dept: u.dept }; });
  db.doctors = USERS.filter(function (u) { return u.role === 'doctor'; })
    .map(function (u) { return { id: u.id, name: u.name, role: 'doctor', dept: u.dept, title: u.title }; });

  V.MOCKDB = db;
  V.SEED_SPEC = {
    patients: PATIENTS.length, treatments: TREATMENTS.length, followups: FOLLOWUPS.length,
    records: RECORDS.length, approvals: APPROVALS.length, orders: ORDERS.length,
    aiActions: AIACTIONS.length, aiInsights: AIINSIGHTS.length,
    timeline: TIMELINE.length, auditLog: AUDIT.length,
    consultants: db.consultants.length, doctors: db.doctors.length,
    fuRules: FURULES.length, fuPlans: FUPLANS.length, efficacy: EFFICACY.length,
    authz: AUTHZ.length, cards: CARDS.length,
    packageDefs: PACKAGEDEFS.length, fieldPerms: FIELD_PERMS.length,
    complaints: COMPLAINTS.length
  };
})();
