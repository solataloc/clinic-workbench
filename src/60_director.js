/* ============================================================
   60_director.js · 院长 / 运营台（7 项导航）
   完整流程：M-1 通过（有信息对不上不允许通过）/ M-2 驳回（原因必填）
        M-3 暂缓处理 / M-4 提醒处理（分类 → 派任务/忽略）/ M-5 执业证书冻结（自动禁排）
        M-6 合规整改（写 approvals + auditLog）/ M-7 驾驶舱查看明细
   ============================================================ */
(function () {
  'use strict';
  var V = window.__V9;
  var esc = V.esc, $ = V.$;
  var VIEWS = (V.VIEWS.director = V.VIEWS.director || {});
  var tbl = function (head, rows, e) {
    if (!rows.length) return V.empty(e || '暂无数据');
    return '<table class="tbl"><thead><tr>' + head.map(function (h) {
      return '<th' + (h.r ? ' style="text-align:right"' : '') + '>' + h.t + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  };
  function apTag(s) {
    var m = { '待处理': 'tg-orange', '已通过': 'tg-green', '已驳回': 'tg-red', '已暂缓处理': 'tg-gray' };
    return '<span class="tg ' + (m[s] || 'tg-gray') + '">' + s + '</span>';
  }
  function uName(id) { var u = V.getUserById(id); return u ? u.name : (id || '—'); }
  function pending() { return V.MOCKDB.approvals.filter(function (a) { return a.status === '待处理'; }); }
  function alerts() {
    return V.MOCKDB.aiInsights.filter(function (i) {
      return i.status === '待确认' && (i.type === 'risk' || i.type === 'gap');
    });
  }
  V.apTag = apTag;

  /* ============================================================
     1 · 工作台（首屏 = 待处理 + 提醒置顶，§0.5-4）
     ============================================================ */
  VIEWS.workbench = function () {
    var s = V.stats(), aps = pending(), als = alerts();
    var kpi = [
      { l: '待处理', ico: '\u{1F4DD}', trend: 'approval', v: aps.length, d: '其中含信息对不上 ' + aps.filter(function (a) { return a.conflict; }).length + ' 条', cls: aps.length ? 'up' : '' },
      { l: '需要关注', ico: '\u26A0\uFE0F', trend: 'insight', v: als.length, d: '风险 + 缺项待处理', cls: als.length ? 'up' : '' },
      { l: '累计收款', ico: '\u{1F4B0}', trend: 'order', v: V.money(s.paid), d: '已支付 + 已分期', cls: '' },
      { l: '治疗中患者', ico: '\u{1FA7A}', chip: '占在档 ' + Math.round(s.inTreat / Math.max(1, s.patients) * 100) + '%', v: s.inTreat + '<small>人</small>', d: 'P5 治疗中（全院）', cls: '' }
    ];
    var alertRows = als.slice(0, 6).map(function (i) {
      var done = V.isTodoDone('director/alert', i.id);
      return '<tr' + (done ? ' data-done="1"' : '') + '><td style="width:26px">' + V.todoBox('director/alert', i.id, done) + '</td>' +
        '<td><b>' + esc(V.pName(i.patientId)) + '</b></td>' +
        '<td>' + (i.type === 'risk' ? '<span class="tg tg-red">风险</span>' : '<span class="tg tg-orange">缺项</span>') + '</td>' +
        '<td class="thin">' + esc(i.text) + '</td>' +
        '<td class="thin mono">' + esc(i.ts) + '</td>' +
        '<td><div class="ops"><button class="bt tint" data-act="mAlert" data-id="' + i.id + '">处理</button>' +
        '<button class="bt" data-act="mAlertIgnore" data-id="' + i.id + '">忽略</button></div></td></tr>';
    });
    var apRows = aps.map(function (a) {
      return '<tr><td class="thin">' + esc(a.type) + '</td>' +
        '<td>' + (a.patientId ? esc(V.pName(a.patientId)) : '—') + '</td>' +
        '<td class="num">' + (a.amount ? V.money(a.amount) : '—') + '</td>' +
        '<td class="thin">' + esc(uName(a.applicant)) + '</td>' +
        '<td class="thin">' + esc(a.reason) + '</td>' +
        '<td>' + (a.conflict ? '<span class="tg tg-red">信息对不上</span>' : '<span class="tg tg-green">无冲突</span>') + '</td>' +
        '<td><div class="ops"><button class="bt tint" data-act="mApproval" data-id="' + a.id + '">处理</button></div></td></tr>';
    });
    /* AI 建议全部记录（Rev4 功能2）：与上方「需要关注」分工 ——
       上方只列待处理，这里列出全部状态且不截断 —— 一旦截断，
       排在后面的建议会连同它的「撤销」入口一起从 DOM 消失，撤销即不可达。 */
    var aiSec = '<div class="cd mt12"><div class="cd-h"><span>AI 建议</span>' +
      '<span class="tg tg-orange">' + V.MOCKDB.aiInsights.filter(function (i) {
        return i.status === '待确认';
      }).length + ' 条待确认</span><span class="sp"></span>' +
      '<span class="cd-n">与上方分工：提醒是待处理清单，这里是全部记录，可撤销</span></div>' +
      '<div class="cd-b">' + V.aiList(V.MOCKDB.aiInsights.slice().sort(function (a, b) {
        return (a.status === '待确认' ? 0 : 1) - (b.status === '待确认' ? 0 : 1);
      }), { empty: '暂无 AI 建议' }) + '</div></div>';
    return {
      title: '院长工作台', desc: '首屏即待处理 + 提醒置顶 · 主轴：经营与合规',
      actions: [{ t: '待办事项', k: 'mGoTodos', cls: 'pri' }, { t: '经营驾驶舱', k: 'mGoCockpit' }],
      body: V.aiSummaryHTML('director') +
        '<div class="gr g4" style="margin-bottom:12px">' + kpi.map(function (k) {
        return V.kpiCard(k);
      }).join('') + '</div>' +
        /* Rev7 改造 6：待处理 / 需要关注 / AI 建议三块进左 2/3，右 1/3 让给 AI 主动工作卡 */
        '<div class="gr g23"><div class="col">' +
        '<div class="cd"><div class="cd-h"><span>待处理</span><span class="tg tg-orange">' + aps.length + ' 条</span>' +
        '<span class="sp"></span><span class="cd-n">含信息对不上的只能暂缓处理（M-1/M-3）</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '类型' }, { t: '关联客户' }, { t: '金额', r: 1 }, { t: '申请人' }, { t: '原因' }, { t: '数据校验' }, { t: '操作' }], apRows, '暂无待处理') + '</div></div>' +
        '</div><div class="col" style="align-self:start">' +
        V.aiWorkCardHTML('director') + '</div></div>' +
        '<div class="cd mt12"><div class="cd-h"><span>需要关注（置顶）</span><span class="tg tg-red">' + als.length + ' 条</span>' +
        '<span class="sp"></span><span class="cd-n">来自医生不良反应上报（D-7）与 AI 发现</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '' }, { t: '患者' }, { t: '类型' }, { t: '内容' }, { t: '时间' }, { t: '操作' }], alertRows, '暂无提醒') + '</div></div>' + aiSec
    };
  };
  V.BADGE.badgeDirectorDesk = function () {
    var n = pending().length + alerts().length;
    return n || null;
  };
  V.BADGE.badgeTodos = function () {
    return V.MOCKDB.tasks.filter(function (t) {
      return t.role === 'director' && t.status === '待处理';
    }).length || null;
  };
  V.BADGE.badgeCompliance = function () {
    return V.MOCKDB.compliance.filter(function (c) { return c.status !== '已办结'; }).length || null;
  };
  A_go('mGoTodos', 'todos');
  A_go('mGoCockpit', 'cockpit');
  function A_go(k, mod) { V.ACTS[k] = function () { V.go(mod); }; }

  /* ============================================================
     2 · 待办事项
     ============================================================ */
  VIEWS.todos = function () {
    var ts = V.MOCKDB.tasks.filter(function (t) { return t.role === 'director' && t.status === '待处理'; });
    var rows = ts.map(function (t) {
      var done = V.isTodoDone('director/todos', t.id);
      return '<tr' + (done ? ' data-done="1"' : '') + '><td style="width:26px">' + V.todoBox('director/todos', t.id, done) + '</td>' +
        '<td class="td-name">' + esc(t.title) + '</td>' +
        '<td class="thin">' + (t.patientId ? esc(V.pName(t.patientId)) : '—') + '</td>' +
        '<td>' + (t.type === 'approval' ? '<span class="tg tg-orange">审批</span>'
          : t.type === 'alert' ? '<span class="tg tg-red">提醒</span>'
            : t.type === 'compliance' ? '<span class="tg tg-purple">合规</span>' : '<span class="tg tg-gray">其他</span>') + '</td>' +
        '<td class="thin">' + V.relDay(t.due) + '</td>' +
        '<td><div class="ops">' +
        (t.type === 'approval' ? '<button class="bt tint" data-act="mGoApproval">去审批</button>' : '') +
        (t.type === 'alert' ? '<button class="bt tint" data-act="mGoAlert">去处理提醒</button>' : '') +
        (t.type === 'compliance' ? '<button class="bt tint" data-act="mGoCompliance">去整改</button>' : '') +
        '</div></td></tr>';
    });
    return {
      title: '待办事项', desc: '院长侧待办统一入口 · 分派自审批链 / 提醒链 / 合规',
      actions: [{ t: '待处理列表', k: 'mGoApproval' }, { t: '提醒列表', k: 'mGoAlert' }],
      body: '<div class="cd"><div class="cd-h"><span>我的待办</span><span class="cd-n">' + ts.length + ' 条</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '' }, { t: '事项' }, { t: '关联' }, { t: '来源' }, { t: '截止' }, { t: '操作' }], rows, '暂无待办') + '</div></div>'
    };
  };
  V.ACTS.mGoApproval = function () { V.go('workbench'); V.toast('待处理已置顶在工作台', ''); };
  V.ACTS.mGoAlert = function () { V.go('workbench'); V.toast('需要关注已置顶在工作台', ''); };
  V.ACTS.mGoCompliance = function () { V.go('compliance'); };

  /* ============================================================
     3 · 经营驾驶舱（M-7 可查看明细）
     ============================================================ */
  V.cockpitDrill = null;
  VIEWS.cockpit = function () {
    var m = V.MOCKDB, s = V.stats();
    var byProject = {};
    m.orders.forEach(function (o) {
      (o.items || []).forEach(function (it) {
        var k = it.replace(/（.*?）/g, '');
        byProject[k] = (byProject[k] || 0) + o.amount / (o.items.length || 1);
      });
    });
    var maxP = Math.max.apply(null, Object.keys(byProject).map(function (k) { return byProject[k]; }).concat([1]));
    var bars = Object.keys(byProject).sort(function (a, b) { return byProject[b] - byProject[a]; }).map(function (k) {
      return '<div class="bar-r"><span class="bar-t">' + esc(k) + '</span>' +
        '<span class="bar"><i style="width:' + (byProject[k] / maxP * 100) + '%"></i></span>' +
        '<span class="num">' + V.money(Math.round(byProject[k])) + '</span></div>';
    }).join('');
    /* 近 4 周收款：按订单时间落在最近 28 天的 7 日窗口分桶，全部由订单数据算出 */
    var WK = [0, 0, 0, 0];
    V.MOCKDB.orders.forEach(function (o) {
      if (o.status === '待支付' || o.status === '已退款') return;
      var ago = Math.round((new Date(V.TODAY.replace(/-/g, '/'))
        - new Date(String(o.ts).slice(0, 10).replace(/-/g, '/'))) / 86400000);
      if (ago < 0 || ago > 27) return;
      WK[3 - Math.floor(ago / 7)] += o.amount;
    });
    var weeks = ['前 3 周', '前 2 周', '上周', '本周'];
    var vals = WK;
    var maxW = Math.max.apply(null, vals.concat([1]));
    var wDelta = WK[2] ? Math.round((WK[3] - WK[2]) / WK[2] * 1000) / 10 : 0;
    var wCaption = '本周 ' + V.money(WK[3]) + '，较上周 ' + (wDelta >= 0 ? '+' : '') + wDelta
      + '%（' + V.money(WK[2]) + ' → ' + V.money(WK[3]) + '）';
    var hist = weeks.map(function (w, i) {
      return '<div class="hst-c" title="' + V.money(vals[i]) + '"><span class="cd-n">' + Math.round(vals[i] / 1000) + 'k</span>' +
        '<span class="hst-b" style="height:' + Math.max(6, vals[i] / maxW * 68) + 'px"></span>' +
        '<span class="hst-l">' + w + '</span></div>';
    }).join('');
    var drill = V.cockpitDrill;
    return {
      title: '经营驾驶舱', desc: '全院指标 · 点开指标卡可看客户明细（M-7）',
      actions: [{ t: '导出周报', k: 'mExport', cls: 'pri' }],
      body: '<div class="gr g4" style="margin-bottom:12px">' +
        '<button class="kpi" data-act="mDrill" data-v="paid" style="text-align:left"><div class="kpi-l">累计收款</div>' +
        '<div class="kpi-v">' + V.money(s.paid) + '</div><div class="kpi-d">点开看客户明细</div></button>' +
        '<button class="kpi" data-act="mDrill" data-v="pending" style="text-align:left"><div class="kpi-l">待收款</div>' +
        '<div class="kpi-v">' + V.money(s.pending) + '</div><div class="kpi-d">点开看更多</div></button>' +
        '<button class="kpi" data-act="mDrill" data-v="patients" style="text-align:left"><div class="kpi-l">全院客户</div>' +
        '<div class="kpi-v">' + s.patients + '<small>人</small></div><div class="kpi-d">点开看更多</div></button>' +
        '<button class="kpi" data-act="mDrill" data-v="alerts" style="text-align:left"><div class="kpi-l">需要关注</div>' +
        '<div class="kpi-v">' + s.alerts + '</div><div class="kpi-d">点开看更多</div></button></div>' +
        V.dualAxis() +
        '<div class="gr g2" style="margin-bottom:12px">' +
        '<div class="cd"><div class="cd-h"><span>项目贡献</span><span class="cd-n">按订单拆分估算</span></div><div class="cd-b"><div class="bars">' + (bars || V.empty('暂无订单')) + '</div></div></div>' +
        '<div class="cd"><div class="cd-h"><span>近 4 周收款</span><span class="cd-n">单位：元</span></div><div class="cd-b"><div class="hst">' + hist + '</div>' +
        '<div class="cd-n mt8">' + wCaption + '</div></div></div></div>' +
        '<div class="gr g2" style="margin-bottom:12px">' +
        '<div class="cd"><div class="cd-h"><span>客户阶段结构</span><span class="cd-n">P1–P8</span></div><div class="cd-b"><div class="bars">' +
        V.LC8.map(function (lc) {
          var n = m.patients.filter(function (p) { return p.lifecycle === lc; }).length;
          return '<div class="bar-r"><span class="bar-t">' + lc + ' ' + V.lcSt7(lc) + '</span>' +
            '<span class="bar"><i style="width:' + (n / Math.max(1, m.patients.length) * 100) + '%"></i></span>' +
            '<span class="num">' + n + ' 人</span></div>';
        }).join('') + '</div></div></div>' +
        '<div class="cd"><div class="cd-h"><span>医生产能</span><span class="cd-n">已完成治疗数</span></div><div class="cd-b"><div class="bars">' +
        m.doctors.map(function (d) {
          var n = m.treatments.filter(function (t) { return t.doctorId === d.id && t.stage === '已完成'; }).length;
          var mx = Math.max(1, m.treatments.filter(function (t) { return t.stage === '已完成'; }).length);
          return '<div class="bar-r"><span class="bar-t">' + esc(d.name) + '</span>' +
            '<span class="bar"><i style="width:' + (n / mx * 100) + '%"></i></span><span class="num">' + n + ' 例</span></div>';
        }).join('') + '</div></div></div></div>' +
        '<div class="cd" id="drillBox">' + (drill ? drill : '<div class="cd-h"><span>明细</span><span class="cd-n">点击上方任一指标卡</span></div><div class="cd-b">' + V.empty('尚未选择要查看的指标') + '</div>') + '</div>'
    };
  };
  V.ACTS.mDrill = function (el) {
    var v = el.getAttribute('data-v'), m = V.MOCKDB, head = '', rows = [];
    if (v === 'paid' || v === 'pending') {
      var want = v === 'paid';
      var ods = m.orders.filter(function (o) { return want ? o.status !== '待支付' : o.status === '待支付'; });
      head = [{ t: '订单号' }, { t: '客户' }, { t: '项目' }, { t: '金额', r: 1 }, { t: '状态' }];
      rows = ods.map(function (o) {
        return '<tr><td class="mono thin">' + o.id + '</td><td>' + esc(V.pName(o.patientId)) + '</td>' +
          '<td class="thin">' + esc(o.items.join('、')) + '</td><td class="num">' + V.money(o.amount) + '</td>' +
          '<td>' + V.odTag(o.status) + '</td></tr>';
      });
    } else if (v === 'patients') {
      head = [{ t: '客户' }, { t: '阶段' }, { t: '来源' }, { t: '咨询师' }, { t: '主诊医生' }];
      rows = m.patients.map(function (p) {
        return '<tr><td>' + esc(p.name) + ' <span class="cd-n mono">' + p.id + '</span></td><td>' + V.lcTag(p.lifecycle) + '</td>' +
          '<td class="thin">' + esc(p.source) + '</td><td class="thin">' + esc(uName(p.consultantId)) + '</td>' +
          '<td class="thin">' + esc(p.doctorId ? uName(p.doctorId) : '未分配') + '</td></tr>';
      });
    } else {
      head = [{ t: '患者' }, { t: '类型' }, { t: '内容' }, { t: '可信度', r: 1 }, { t: '状态' }];
      rows = m.aiInsights.filter(function (i) { return i.type === 'risk' || i.type === 'gap'; }).map(function (i) {
        return '<tr><td>' + esc(V.pName(i.patientId)) + '</td>' +
          '<td>' + (i.type === 'risk' ? '<span class="tg tg-red">风险</span>' : '<span class="tg tg-orange">缺项</span>') + '</td>' +
          '<td class="thin">' + esc(i.text) + '</td><td class="num">' + Math.round(i.confidence * 100) + '%</td>' +
          '<td>' + V.aiTag(i.status) + '</td></tr>';
      });
    }
    V.cockpitDrill = '<div class="cd-h"><span>明细 · ' + esc({ paid: '累计收款', pending: '待收款', patients: '全院客户', alerts: '需要关注' }[v]) +
      '</span><span class="cd-n">' + rows.length + ' 条</span></div><div class="cd-b p0">' + tbl(head, rows) + '</div>';
    V.renderMain('director', 'cockpit', null);
    V.toast('已展开：' + rows.length + ' 条明细', 'ok');
  };
  V.ACTS.mExport = function () {
    var s = V.stats();
    V.audit('导出经营周报', '客户 ' + s.patients + ' 人 / 收款 ' + V.money(s.paid), V.getUid());
    V.save();
    V.toast('周报已生成并留痕（演示环境不落盘文件）', 'ok');
  };

  /* ============================================================
     4 · 操作日志
     ============================================================ */
  VIEWS.audit = function () {
    var logs = V.MOCKDB.auditLog.slice(0, 80);
    var kinds = {};
    logs.forEach(function (l) { kinds[l.act] = (kinds[l.act] || 0) + 1; });
    var rows = logs.map(function (l) {
      return '<tr><td class="thin mono">' + esc(l.ts) + '</td><td>' + esc(l.act) + '</td>' +
        '<td class="thin">' + esc(l.target) + '</td><td class="thin">' + esc(uName(l.by)) + '</td></tr>';
    });
    return {
      title: '操作日志', desc: '全院操作留痕（只读，不可改）· 共 ' + V.MOCKDB.auditLog.length + ' 条',
      actions: [],
      body: '<div class="gr g4" style="margin-bottom:12px">' +
        Object.keys(kinds).sort(function (a, b) { return kinds[b] - kinds[a]; }).slice(0, 4).map(function (k) {
          return '<div class="kpi"><div class="kpi-l">' + esc(k) + '</div><div class="kpi-v">' + kinds[k] + '<small>次</small></div></div>';
        }).join('') + '</div>' +
        '<div class="cd"><div class="cd-h"><span>操作日志</span><span class="cd-n">按时间倒序（最多 80 条）</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '时间' }, { t: '动作' }, { t: '对象' }, { t: '操作人' }], rows, '暂无日志') + '</div></div>'
    };
  };

  /* ============================================================
     5 · 人员执业证书（M-5 冻结 → 自动禁排）
     ============================================================ */
  VIEWS.credentials = function (pid, seg) {
    /* Rev11 · 多筛选组合 + 批量底栏（院长侧） */
    var FLT = [
      { k: 'st', t: '状态', opts: [{ v: '有效', t: '有效' }, { v: '已冻结', t: '已冻结' }] },
      { k: 'exp', t: '有效期', opts: [{ v: 'expired', t: '已过期' }, { v: 'soon', t: '30 天内到期' }, { v: 'ok', t: '正常' }] }
    ];
    var f = V.flt('credentials', FLT);
    var all = V.MOCKDB.credentials.filter(function (c) {
      var days = V.daysBetween(V.TODAY, c.expiry);
      var exp = days < 0 ? 'expired' : days < 30 ? 'soon' : 'ok';
      return V.hit(c.status, f.st) && V.hit(exp, f.exp);
    });
    V.pruneSel('credentials', all.map(function (c) { return c.id; }));
    var rows = all.map(function (c) {
      var days = V.daysBetween(V.TODAY, c.expiry);
      return '<tr' + (c.status === '已冻结' ? ' data-done="1"' : '') + '><td class="p0">' + V.selBox('credentials', c.id) + '</td>' +
        '<td><b>' + esc(c.name) + '</b> <span class="cd-n">' + esc(c.userId) + '</span></td>' +
        '<td class="thin">' + esc(c.kind) + '</td><td class="mono thin">' + esc(c.no) + '</td>' +
        '<td class="thin mono">' + esc(c.expiry) + '</td>' +
        '<td>' + (days < 0 ? '<span class="tg tg-red">已过期</span>' : days < 30 ? '<span class="tg tg-orange">' + days + ' 天后到期</span>' : '<span class="tg tg-green">有效</span>') + '</td>' +
        '<td>' + (c.status === '已冻结' ? '<span class="tg tg-red">已冻结</span>' : '<span class="tg tg-green">' + c.status + '</span>') + '</td>' +
        '<td><div class="ops">' + (c.status === '已冻结'
          ? '<button class="bt" data-act="mUnfreeze" data-id="' + c.id + '">解冻</button>'
          : '<button class="bt dgr" data-act="mFreeze" data-id="' + c.id + '">冻结</button>') + '</div></td></tr>';
    });
    return {
      title: '人员执业证书', desc: '执业证书记录 + 冻结（M-5）· 筛后 ' + all.length + ' / 共 ' + V.MOCKDB.credentials.length + ' 条',
      actions: [{ t: '新建执业证书', k: 'mCredNew', cls: 'pri' }],
      body: V.fltBar('credentials', FLT) +
        '<div class="cd"><div class="cd-h"><span>执业证书记录</span><span class="cd-n">' + V.MOCKDB.credentials.length + ' 条</span>' +
        '<span class="sp"></span><span class="cd-n">勾选行首方框可批量提醒</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '' }, { t: '姓名' }, { t: '执业证书类型' }, { t: '编号' }, { t: '有效期至' }, { t: '有效期' }, { t: '状态' }, { t: '操作' }], rows, '暂无执业证书') + '</div>' +
        V.bulkBar('credentials', all.length, [
          { k: 'mBulkRemind', t: '批量到期提醒', cls: 'pri' },
          { k: 'mBulkFreeze', t: '批量冻结' }
        ]) + '</div>'
    };
  };

  V.ACTS.mFreeze = function (el) {
    var c = V.MOCKDB.credentials.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!c) return;
    V.confirm({
      title: '冻结执业证书（M-5）', danger: true,
      body: '将冻结 <b>' + esc(c.name) + '</b> 的「' + esc(c.kind) + '」。<br>' +
        '影响：该医生的<b>排期与治疗执行自动禁排</b>，需解冻后恢复。',
      okText: '二次确认冻结', onOk: function () { doFreeze(c, true); }
    });
  };
  V.ACTS.mUnfreeze = function (el) {
    var c = V.MOCKDB.credentials.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!c) return;
    V.confirm({
      title: '解冻执业证书', body: '恢复 <b>' + esc(c.name) + '</b> 的「' + esc(c.kind) + '」至有效状态？',
      okText: '确认解冻', onOk: function () { doFreeze(c, false); }
    });
  };
  function doFreeze(c, freeze) {
    c.status = freeze ? '已冻结' : '有效';
    V.audit(freeze ? '执业证书冻结' : '执业证书解冻', c.name + ' · ' + c.kind + (freeze ? '（排期自动禁排）' : '（恢复排期）'), V.getUid());
    if (freeze) {
      V.MOCKDB.tasks.unshift({
        id: V.uid('tk'), patientId: null, type: 'compliance',
        title: '执业证书冻结跟进：' + c.name + ' · ' + c.kind, due: V.TODAY,
        status: '待处理', assigneeId: 'u06', role: 'director'
      });
    }
    V.save();
    V.toast(freeze ? '已冻结 · ' + c.name + ' 的排期已自动禁排' : '已解冻 · 排期恢复', freeze ? 'warn' : 'ok');
    V.rerender();
  }
  V.ACTS.mCredNew = function () {
    V.openModal({
      title: '新建执业证书',
      body: '<div class="fm">' +
        V.f.select('userId', '持有人', V.MOCKDB.users.map(function (u) { return { v: u.id, t: u.name + ' · ' + V.ROLE_CN[u.role] }; }), { req: 1, ph: '请选择' }) +
        V.f.text('kind', '执业证书类型', { req: 1, ph: '如：皮秒设备操作授权' }) +
        V.f.text('no', '证书编号', { req: 1 }) +
        V.f.text('expiry', '有效期至', { type: 'date', req: 1 }) + '</div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '保存', cls: 'pri', fn: function (root) {
          var d = V.readForm(root), errs = {};
          if (!d.userId) errs.userId = '请选择持有人';
          if (!d.kind) errs.kind = '类型必填';
          if (!d.no) errs.no = '编号必填';
          if (!d.expiry) errs.expiry = '有效期必填';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); return; }
          V.MOCKDB.credentials.push({
            id: V.uid('cr'), userId: d.userId, name: uName(d.userId), kind: d.kind,
            no: d.no, issued: V.TODAY, expiry: d.expiry, status: '有效'
          });
          V.audit('新建执业证书', d.userId + ' · ' + d.kind, V.getUid());
          V.save(); V.closeModal(); V.toast('执业证书已登记', 'ok'); V.rerender();
        }
      }]
    });
  };


  /* ============================================================
     Rev11 · 批 1 院长侧批量操作（≤3 按钮：2 个动作 + 取消选择）
     ============================================================ */
  V.ACTS.mBulkRemind = function () {
    if (V.getRole() !== 'director') return V.denyRole('批量到期提醒', '仅院长可批量提醒');
    var ids = Object.keys(V.selOf('credentials').ids);
    if (!ids.length) return V.toast('请先勾选记录', 'err');
    var n = 0;
    ids.forEach(function (id) {
      var c = V.MOCKDB.credentials.filter(function (x) { return x.id === id; })[0];
      if (!c) return;
      var days = V.daysBetween(V.TODAY, c.expiry);
      V.MOCKDB.tasks.unshift({
        id: V.uid('tk'), patientId: null, type: 'compliance',
        title: '执业证书到期提醒：' + c.name + ' · ' + c.kind + '（' + (days < 0 ? '已过期' : days + ' 天后到期') + '）',
        due: V.TODAY, status: '待处理', assigneeId: c.userId,
        role: (V.getUserById(c.userId) || {}).role || 'doctor'
      });
      V.audit('批量证书到期提醒', c.name + ' · ' + c.kind, V.getUid());
      n += 1;
    });
    V.save();
    V.selClearAll('credentials');
    V.toast('已生成 ' + n + ' 条到期提醒任务', 'ok');
    V.rerender();
  };
  V.ACTS.mBulkFreeze = function () {
    if (V.getRole() !== 'director') return V.denyRole('批量冻结', '仅院长可批量冻结');
    var ids = Object.keys(V.selOf('credentials').ids);
    if (!ids.length) return V.toast('请先勾选记录', 'err');
    var cands = V.MOCKDB.credentials.filter(function (c) {
      return ids.indexOf(c.id) >= 0 && c.status !== '已冻结';
    });
    if (!cands.length) return V.toast('所选记录均已冻结，无需重复操作', 'warn');
    V.confirm({
      title: '批量冻结执业证书（M-5）', danger: true,
      body: '将冻结 <b>' + cands.length + '</b> 条证书（已冻结的会自动跳过）。<br>' +
        '影响：对应医生的<b>排期与治疗执行自动禁排</b>，需解冻后恢复。',
      okText: '二次确认冻结 ' + cands.length + ' 条',
      onOk: function () {
        cands.forEach(function (c) {
          c.status = '已冻结';
          V.audit('执业证书冻结', c.name + ' · ' + c.kind + '（排期自动禁排）', V.getUid());
        });
        V.save();
        V.selClearAll('credentials');
        V.toast('已批量冻结 ' + cands.length + ' 条（已跳过 ' + (ids.length - cands.length) + ' 条已冻结）', 'warn');
        V.rerender();
      }
    });
  };

  /* ============================================================
     6 · 项目资产
     ============================================================ */
  VIEWS.assets = function (pid, seg) {
    /* Rev11 批2：资产台账 / 套餐配置 两个子标签。
       加子标签而不是加导航项 —— 守住 12/7/7 的 26 项契约。 */
    var ATABS = [{ k: 'list', t: '设备与耗材' }, { k: 'pkg', t: '套餐配置' }];
    var acur = V.segPick('assets', seg, ATABS);
    if (acur === 'pkg') {
      var pks = V.MOCKDB.packageDefs;
      return {
        title: '项目资产',
        desc: '套餐配置 · 共 ' + pks.length + ' 个（在售 '
          + pks.filter(V.pkgEnabled).length + ' 个）· 由院长维护',
        actions: [{ t: '新建套餐', k: 'mPkgNew', cls: 'pri' }],
        tabs: ATABS, seg: acur,
        body: '<div class="cd"><div class="cd-h"><span>套餐定义</span>' +
          '<span class="cd-n">' + pks.length + ' 个</span>' +
          '<span class="sp"></span><span class="cd-n">下架后咨询师端「方案讲解」不再展示该套餐</span></div>' +
          '<div class="cd-b p0">' + V.pkgTable(pks, true) + '</div>' +
          '<div class="cd-f">价格与次数由院长维护；咨询师端只读引用同一份数据，改完即同步。</div></div>'
      };
    }
    var rows = V.MOCKDB.assets.map(function (a) {
      var days = V.daysBetween(V.TODAY, a.expiry);
      return '<tr' + (a.status === '已过期停用' ? ' data-done="1"' : '') + '><td><b>' + esc(a.name) + '</b></td>' +
        '<td>' + (a.kind === 'device' ? '<span class="tg tg-blue">设备</span>' : '<span class="tg tg-teal">耗材</span>') + '</td>' +
        '<td class="mono thin">' + esc(a.model) + '</td>' +
        '<td class="num">' + a.qty + ' ' + esc(a.unit) + '</td>' +
        '<td class="thin mono">' + esc(a.expiry) + '</td>' +
        '<td>' + (days < 0 ? '<span class="tg tg-red">已过期</span>' : days < 15 ? '<span class="tg tg-orange">' + days + ' 天提醒</span>' : '<span class="tg tg-green">正常</span>') + '</td>' +
        '<td>' + esc(a.status) + '</td>' +
        '<td><div class="ops">' +
        (a.status === '已过期停用' ? '<button class="bt" data-act="mAssetOn" data-id="' + a.id + '">启用</button>'
          : '<button class="bt dgr" data-act="mAssetOff" data-id="' + a.id + '">停用</button>') +
        '</div></td></tr>';
    });
    return {
      title: '项目资产', desc: '设备 / 耗材记录 · 过期停用后不能用于手术前检查',
      actions: [{ t: '新建资产', k: 'mAssetNew', cls: 'pri' }],
      tabs: ATABS, seg: acur,
      body: '<div class="cd"><div class="cd-h"><span>资产记录</span><span class="cd-n">' + V.MOCKDB.assets.length + ' 项</span>' +
        '<span class="sp"></span><span class="cd-n">有效期提醒 ' + V.MOCKDB.assets.filter(function (a) {
          return V.daysBetween(V.TODAY, a.expiry) < 15; }).length + ' 项</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '名称' }, { t: '类别' }, { t: '型号' }, { t: '数量', r: 1 }, { t: '有效期至' }, { t: '有效期状态' }, { t: '状态' }, { t: '操作' }], rows, '暂无资产') + '</div></div>'
    };
  };
  V.ACTS.mAssetOff = function (el) {
    var a = V.MOCKDB.assets.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!a) return;
    V.confirm({
      title: '停用资产', danger: true, body: '停用 <b>' + esc(a.name) + '</b>（' + esc(a.model) + '）？<br>停用后手术前检查将无法匹配该型号批次号。',
      okText: '确认停用', onOk: function () {
        a.status = '已过期停用';
        V.audit('停用资产', a.name + ' ' + a.model, V.getUid());
        V.save(); V.toast('资产已停用', 'warn'); V.rerender();
      }
    });
  };
  V.ACTS.mAssetOn = function (el) {
    var a = V.MOCKDB.assets.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!a) return;
    a.status = '在用';
    V.audit('启用资产', a.name + ' ' + a.model, V.getUid());
    V.save(); V.toast('资产已启用', 'ok'); V.rerender();
  };
  V.ACTS.mAssetNew = function () {
    V.openModal({
      title: '新建资产',
      body: '<div class="fm">' +
        V.f.text('name', '名称', { req: 1, ph: '如：超皮秒手具' }) +
        '<div class="fm-2">' + V.f.select('kind', '类别', [{ v: 'device', t: '设备' }, { v: 'consumable', t: '耗材' }], { value: 'device' }) +
        V.f.text('model', '型号', { req: 1, ph: '批次号前缀用于手术前检查匹配' }) + '</div>' +
        '<div class="fm-2">' + V.f.text('qty', '数量', { type: 'number', req: 1, value: 1 }) +
        V.f.text('unit', '单位', { value: '个' }) + '</div>' +
        V.f.text('expiry', '有效期至', { type: 'date', req: 1 }) + '</div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '保存', cls: 'pri', fn: function (root) {
          var d = V.readForm(root), errs = {};
          if (!d.name) errs.name = '名称必填';
          if (!d.model) errs.model = '型号必填（批次号前缀）';
          if (!d.expiry) errs.expiry = '有效期必填';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); return; }
          V.MOCKDB.assets.push({
            id: V.uid('as'), name: d.name, kind: d.kind, model: d.model,
            qty: Number(d.qty) || 1, unit: d.unit || '个', expiry: d.expiry, status: '在用'
          });
          V.audit('新建资产', d.name + ' ' + d.model, V.getUid());
          V.save(); V.closeModal(); V.toast('资产已登记', 'ok'); V.rerender();
        }
      }]
    });
  };

  /* ============================================================
     7 · 合规中心（M-6）
     ============================================================ */
  VIEWS.compliance = function (pid, seg) {
    /* Rev11 批2：合规事项 / 敏感字段权限。字段脱敏属数据合规，故并在这里，
       同样不加导航项。 */
    var CTABS = [{ k: 'list', t: '合规事项' }, { k: 'perm', t: '敏感字段权限' }];
    var ccur = V.segPick('compliance', seg, CTABS);
    if (ccur === 'perm') {
      return {
        title: '合规中心', desc: '敏感字段权限 · 总开关 + 按角色，改完立即生效',
        actions: [], tabs: CTABS, seg: ccur, body: V.permBoard()
      };
    }
    var rows = V.MOCKDB.compliance.map(function (c) {
      var lc = { '高': 'tg-red', '中': 'tg-orange', '低': 'tg-gray' }[c.level] || 'tg-gray';
      return '<tr' + (c.status === '已办结' ? ' data-done="1"' : '') + '><td><b>' + esc(c.title) + '</b><div class="cd-n">' + esc(c.desc) + '</div></td>' +
        '<td><span class="tg ' + lc + '">' + esc(c.level) + '</span></td>' +
        '<td class="thin">' + esc(uName(c.ownerId)) + '</td>' +
        '<td class="thin mono">' + esc(c.due) + '</td>' +
        '<td>' + (c.status === '已办结' ? '<span class="tg tg-green">已办结</span>'
          : c.status === '整改中' ? '<span class="tg tg-blue">整改中</span>' : '<span class="tg tg-orange">待整改</span>') + '</td>' +
        '<td><div class="ops">' + (c.status === '已办结'
          ? '<span class="thin">—</span>'
          : '<button class="bt tint" data-act="mComply" data-id="' + c.id + '">提交整改</button>') + '</div></td></tr>';
    });
    return {
      title: '合规中心', desc: '合规整改（M-6）· 提交后进入审批并留痕，直到整改完成',
      actions: [{ t: '新建合规项', k: 'mCompNew', cls: 'pri' }],
      tabs: CTABS, seg: ccur,
      body: '<div class="gr g3" style="margin-bottom:12px">' +
        '<div class="kpi"><div class="kpi-l">未办结</div><div class="kpi-v up">' + V.MOCKDB.compliance.filter(function (c) { return c.status !== '已办结'; }).length + '<small>项</small></div></div>' +
        '<div class="kpi"><div class="kpi-l">高风险</div><div class="kpi-v up">' + V.MOCKDB.compliance.filter(function (c) { return c.level === '高' && c.status !== '已办结'; }).length + '<small>项</small></div></div>' +
        '<div class="kpi"><div class="kpi-l">已办结</div><div class="kpi-v dn">' + V.MOCKDB.compliance.filter(function (c) { return c.status === '已办结'; }).length + '<small>项</small></div></div></div>' +
        '<div class="cd"><div class="cd-h"><span>合规事项</span><span class="cd-n">' + V.MOCKDB.compliance.length + ' 项</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '事项' }, { t: '等级' }, { t: '责任人' }, { t: '截止' }, { t: '状态' }, { t: '操作' }], rows, '暂无合规事项') + '</div></div>'
    };
  };
  V.ACTS.mComply = function (el) {
    var c = V.MOCKDB.compliance.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!c) return;
    V.openModal({
      title: '合规整改（M-6）', width: 560,
      body: '<div class="fm">' +
        '<div class="fr e3"><h4><i class="fr-i">!</i>' + esc(c.title) + ' · ' + esc(c.level) + '风险</h4><p>' + esc(c.desc) + '</p></div>' +
        V.f.area('plan', '整改方案', { req: 1, ph: '具体措施、完成时限、责任人' }) +
        V.f.select('result', '整改结论', ['整改完成，申请办结', '转为长期观察', '需上报监管部门'], { value: '整改完成，申请办结' }) +
        '<div class="mm-note">提交后会进入院长的审批列表，该合规项状态同步更新，并留下操作记录。</div></div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '提交整改', cls: 'pri', fn: function (root) {
          var d = V.readForm(root);
          if (!d.plan) { V.applyErrors(root, { plan: '整改方案必填' }); return V.toast('请填写整改方案', 'err'); }
          V.MOCKDB.approvals.unshift({
            id: V.uid('ap'), type: '合规整改', patientId: null, amount: 0,
            applicant: V.getUid(), status: '待处理',
            reason: c.title + '：' + d.plan, conflict: null, ts: V.ts()
          });
          c.status = d.result === '整改完成，申请办结' ? '已办结' : '整改中';
          c.plan = d.plan;
          V.audit('合规整改', c.id + ' ' + c.title + ' → ' + c.status, V.getUid());
          V.save(); V.closeModal(); V.toast('整改已提交：approvals +1、合规项 → ' + c.status, 'ok'); V.rerender();
        }
      }]
    });
  };
  V.ACTS.mCompNew = function () {
    V.openModal({
      title: '新建合规项',
      body: '<div class="fm">' +
        V.f.text('title', '事项名称', { req: 1 }) +
        V.f.select('level', '风险等级', ['高', '中', '低'], { req: 1, value: '中' }) +
        V.f.select('ownerId', '责任人', V.MOCKDB.users.map(function (u) { return { v: u.id, t: u.name }; }), { req: 1, ph: '请选择' }) +
        V.f.text('due', '整改截止', { type: 'date', req: 1, value: V.TODAY }) +
        V.f.area('desc', '问题描述', { req: 1 }) + '</div>',
      buttons: [        {
          t: '保存', cls: 'pri', fn: function (root) {
            var d = V.readForm(root), errs = {};
            if (!d.title) errs.title = '名称必填';
            if (!d.ownerId) errs.ownerId = '责任人必选';          if (!d.desc) errs.desc = '问题描述必填';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); return; }
          V.MOCKDB.compliance.unshift({
            id: V.uid('cp'), title: d.title, level: d.level, ownerId: d.ownerId,
            due: d.due, status: '待整改', desc: d.desc
          });
          V.audit('新建合规项', d.title + ' · ' + d.level + '风险', V.getUid());
          V.save(); V.closeModal(); V.toast('合规项已创建', 'ok'); V.rerender();
        }
      }]
    });
  };

  /* ============================================================
     审批动作（M-1 / M-2 / M-3）+ 提醒（M-4）
     ============================================================ */
  V.ACTS.mApproval = function (el) {
    var a = V.MOCKDB.approvals.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!a) return;
    var canPass = !a.conflict;
    V.openDrawer({
      title: '审批处理（M-1 / M-2 / M-3）', tag: a.type, tagCls: 'tg-orange',
      ctx: '<b>' + esc(a.type) + '</b><span class="tg tg-line">' + a.id + '</span>' +
        (a.patientId ? '<span class="cd-n">' + esc(V.pName(a.patientId)) + '</span>' : '') +
        '<span class="sp"></span><b>' + (a.amount ? V.money(a.amount) : '—') + '</b>',
      mainTitle: '数据校验结果',
      main: (a.conflict
        ? '<div class="fr e3"><h4><i class="fr-i">!</i>存在信息对不上，不允许通过</h4><p>' + esc(a.conflict) + '</p>' +
        '<p class="mt8 muted f12">信息对不上时不允许通过，只能暂缓处理或驳回。</p></div>'
        : '<div class="fr e1"><h4><i class="fr-i">①</i>数据校验通过</h4><p>申请金额、关联客户、申请人执业证书均无冲突，可执行通过。</p></div>') +
        '<div class="fm mt8">' + V.f.text('applicant', '申请人', { value: uName(a.applicant) }) +
        V.f.area('reason', '申请原因', { value: a.reason }) +
        V.f.area('opinion', '审批意见', { ph: '通过时可选，驳回 / 暂缓处理时必填' }) + '</div>',
      secondary: [{
        t: '审批链规则', hint: '规则', body:
          '<div class="f12 muted">通过 → approvals 状态变更 + 通知申请人<br>驳回 → 原因必填，订单取消/保持原状<br>暂缓处理 → 标记待补充材料并通知</div>'
      }, {
        t: '历史审批记录', hint: V.MOCKDB.approvals.length + ' 条', body:
          V.MOCKDB.approvals.map(function (x) {
            return '<div class="row g8" style="padding:8px 0"><span class="mono thin">' + x.id + '</span>' +
              '<span class="sp f12">' + esc(x.type) + '</span>' + apTag(x.status) + '</div>';
          }).join('')
      }],
      buttons: [
        { t: '驳回', cls: 'dgr', fn: function () { finish(a, '已驳回'); } },
        { t: '暂缓处理（补充材料）', fn: function () { finish(a, '已暂缓处理'); } },
        { t: '通过', cls: 'pri', dis: !canPass, fn: function () { finish(a, '已通过'); } }
      ]
    });
    function finish(a, to) {
      var d = V.readForm($('#dwBody'));
      if (to !== '已通过' && !d.opinion) { V.applyErrors($('#dwBody'), { opinion: '驳回 / 暂缓处理必须填写意见' }); V.toast('请填写审批意见', 'err'); return; }
      if (to === '已通过' && a.conflict) { V.toast('存在信息对不上，不允许通过（M-1）', 'err'); return; }
      a.status = to;
      a.opinion = d.opinion || '同意';
      a.by = V.getUid();
      a.at = V.ts();
      V.audit('审批' + to.replace('已', ''), a.id + ' ' + a.type + (a.patientId ? ' ' + a.patientId : ''), V.getUid());
      if (to === '已通过' && a.patientId) {
        V.track({ patientId: a.patientId, event: '折扣申请已通过：' + V.money(a.amount) + '（' + d.opinion + '）' });
      }
      if (to === '已通过' && a.type === '退款申请') {
        var o = V.MOCKDB.orders.filter(function (x) { return x.patientId === a.patientId && x.status !== '已退款'; })[0];
        if (o) { o.status = '已退款'; V.audit('退款生效', o.id + ' ' + V.money(o.amount), V.getUid()); }
      }
      var t = V.MOCKDB.tasks.filter(function (x) { return x.type === 'approval' && x.status === '待处理'; })[0];
      if (t) { t.status = '已完成'; }
      V.save(); V.closeDrawer();
      V.toast('审批已' + to.replace('已', '') + '并通知申请人', to === '已通过' ? 'ok' : 'warn');
      V.rerender();
    }
  };

  /* M-4 提醒处理 */
  V.ACTS.mAlert = function (el) {
    var i = V.MOCKDB.aiInsights.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!i) return;
    V.openDrawer({
      title: '提醒处理（M-4）', tag: i.type === 'risk' ? '风险' : '缺项', tagCls: i.type === 'risk' ? 'tg-red' : 'tg-orange',
      ctx: '<b>' + esc(V.pName(i.patientId)) + '</b><span class="tg tg-line">' + i.patientId + '</span>' +
        '<span class="cd-n">可信度 ' + Math.round(i.confidence * 100) + '%</span><span class="sp"></span><span class="cd-n mono">' + i.ts + '</span>',
      mainTitle: '提醒内容',
      main: '<div class="fr ' + (i.type === 'risk' ? 'e3' : 'e2') + '"><h4><i class="fr-i">' + (i.type === 'risk' ? '③' : '②') + '</i>' +
        (i.type === 'risk' ? '风险提示' : '缺项提醒') + '</h4><p>' + esc(i.text) + '</p></div>' +
        '<div class="fm mt8">' +
        V.f.select('action', '处理方式', ['派任务给主诊医生', '派任务给咨询师', '转合规中心', '仅记录，不派任务'], { req: 1, value: '派任务给主诊医生' }) +
        V.f.area('note', '处理说明', { ph: '处置要求与时限' }) + '</div>',
      secondary: [{
        t: '关联上下文', hint: '只读', body: (function () {
          var p = V.getPatientById(i.patientId);
          return '<div class="f12">阶段 ' + (p ? p.lifecycle + ' ' + V.lcSt7(p.lifecycle) : '—') +
            '<br>主诊 ' + esc(p && p.doctorId ? uName(p.doctorId) : '未分配') +
            '<br>咨询师 ' + esc(p ? uName(p.consultantId) : '—') + '</div>';
        })()
      }],
      buttons: [{ t: '取消', fn: function () { V.closeDrawer(); } }, {
        t: '确认处理', cls: 'pri', fn: function () {
          var d = V.readForm($('#dwBody'));
          /* 收敛到 V.AI_STATUS：撤销 / 忽略按钮才有共同说明 */
          i.status = '已采纳';
          i.handle = { action: d.action, note: d.note, by: V.getUid(), at: V.ts() };
          var p = V.getPatientById(i.patientId);
          if (/派任务/.test(d.action)) {
            var who = d.action === '派任务给咨询师' ? (p && p.consultantId) : (p && p.doctorId);
            V.MOCKDB.tasks.unshift({
              id: V.uid('tk'), patientId: i.patientId, type: 'alert',
              title: '提醒处置：' + i.text.slice(0, 28), due: V.TODAY, status: '待处理',
              assigneeId: who || 'u04', role: d.action === '派任务给咨询师' ? 'consultant' : 'doctor'
            });
          }
          if (d.action === '转合规中心') {
            V.MOCKDB.compliance.unshift({
              id: V.uid('cp'), title: '提醒转办：' + i.text.slice(0, 20), level: '中',
              ownerId: 'u06', due: V.TODAY, status: '待整改', desc: i.text
            });
          }
          i.adopted = { at: V.ts(), by: V.getUid(),
            taskId: (V.MOCKDB.tasks[0] && /^提醒处置/.test(V.MOCKDB.tasks[0].title))
              ? V.MOCKDB.tasks[0].id : null, table: 'tasks', mod: 'queue' };
          V.audit('提醒处理', i.patientId + ' · ' + d.action, V.getUid());
          V.track({ patientId: i.patientId, event: '院长处理提醒：' + d.action + (d.note ? '（' + d.note + '）' : '') });
          V.save(); V.closeDrawer(); V.toast('提醒已处理并派发', 'ok'); V.rerender();
        }
      }]
    });
  };
  V.ACTS.mAlertIgnore = function (el) {
    var i = V.MOCKDB.aiInsights.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!i) return;
    V.confirm({
      title: '忽略提醒', body: '忽略该条提醒：<b>' + esc(i.text.slice(0, 40)) + '…</b><br>忽略后仍保留在发现列表，可追溯。',
      okText: '确认忽略', onOk: function () {
        /* 交给统一三态机的忽略分支：状态 / 留痕 / 说明只有一份实现 */
        var r = V.aiIgnore(i.id, '院长在提醒处理里判定无需处理');
        if (!r.ok) return V.toast(r.reason, 'err');
        V.save(); V.toast('已忽略并留痕', 'warn'); V.rerender();
      }
    });
  };

  /* ============================================================
     Rev11 · 批2：双轴趋势图 / 套餐配置 CRUD / 敏感字段权限开关
     ============================================================ */

  /* ---------- 双轴趋势图（左轴收款 · 右轴成交客户数）----------
     为什么自绘 SVG：单文件零外链是硬约束，本图只需柱 + 折线 + 两条轴，
     手写比引 200KB 依赖更可控。上色一律 inline 写死在形状上，不用 class ——
     本项目踩过「自绘 SVG 用 class 上色渲染成黑块」的坑。 */
  V.dualAxis = function () {
    var WK = 12;
    var now = new Date(V.TODAY.replace(/-/g, '/')).getTime();
    var amt = [], who = [];
    for (var i = 0; i < WK; i++) { amt.push(0); who.push({}); }
    V.MOCKDB.orders.forEach(function (o) {
      if (o.status === '待支付' || o.status === '已退款') return;
      var t = new Date(String(o.ts).slice(0, 10).replace(/-/g, '/')).getTime();
      var ago = Math.floor((now - t) / 86400000);
      if (ago < 0 || ago >= WK * 7) return;
      var idx = WK - 1 - Math.floor(ago / 7);
      amt[idx] += o.amount;
      who[idx][o.patientId] = 1;
    });
    var cnt = who.map(function (m) { return Object.keys(m).length; });
    function nice(v) {
      if (v <= 0) return 1;
      var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
      return Math.ceil(v / p * 2) / 2 * p;
    }
    var maxA = nice(Math.max.apply(null, amt.concat([0])));
    var maxC = Math.max.apply(null, cnt.concat([1]));
    var L = 68, R = 48, T = 16, B = 32, VW = 900, VH = 250;
    var pw = VW - L - R, ph = VH - T - B;
    function cx(n) { return L + pw / WK * (n + 0.5); }
    function cyb(v) { return T + ph - (maxA ? v / maxA * ph : 0); }
    function cyl(v) { return T + ph - (maxC ? v / maxC * ph : 0); }
    function kl(v) {
      return v >= 10000 ? '¥' + Math.round(v / 1000) + 'k' : '¥' + Math.round(v);
    }
    var g = '';
    for (var k = 0; k <= 4; k++) {
      var y = T + ph * k / 4;
      g += '<line x1="' + L + '" y1="' + y + '" x2="' + (L + pw) + '" y2="' + y + '" stroke="#e2e8f0" stroke-width="1"/>';
      g += '<text x="' + (L - 8) + '" y="' + (y + 4) + '" font-size="11" fill="#64748b" text-anchor="end">' + kl(maxA * (1 - k / 4)) + '</text>';
      g += '<text x="' + (L + pw + 8) + '" y="' + (y + 4) + '" font-size="11" fill="#0891b2" text-anchor="start">' + Math.round(maxC * (1 - k / 4)) + '</text>';
    }
    var bw = pw / WK * 0.5;
    var bars = amt.map(function (v, n) {
      var h = maxA ? v / maxA * ph : 0;
      if (h < 2) h = 2;
      return '<rect x="' + (cx(n) - bw / 2) + '" y="' + (T + ph - h) + '" width="' + bw + '" height="' + h + '" fill="#3b82f6"/>';
    }).join('');
    var pts = cnt.map(function (v, n) { return cx(n) + ',' + cyl(v); }).join(' ');
    var line = '<polyline points="' + pts + '" fill="none" stroke="#0891b2" stroke-width="2"/>';
    var dots = cnt.map(function (v, n) {
      return '<circle cx="' + cx(n) + '" cy="' + cyl(v) + '" r="3" fill="#fff" stroke="#0891b2" stroke-width="2"/>';
    }).join('');
    var xl = amt.map(function (v, n) {
      if (n % 3 !== 0 && n !== WK - 1) return '';
      var lb = n === WK - 1 ? '本周' : n === WK - 2 ? '上周' : '前 ' + (WK - 1 - n) + ' 周';
      return '<text x="' + cx(n) + '" y="' + (T + ph + 18) + '" font-size="11" fill="#64748b" text-anchor="middle">' + lb + '</text>';
    }).join('');
    var tot = amt.reduce(function (a, b) { return a + b; }, 0);
    var totC = cnt.reduce(function (a, b) { return a + b; }, 0);
    var svg = '<svg viewBox="0 0 ' + VW + ' ' + VH + '" width="100%" style="display:block;height:auto" role="img" aria-label="近 12 周收款与成交客户数双轴趋势">' +
      g + bars + line + dots + xl + '</svg>';
    return '<div class="cd" style="margin-bottom:12px"><div class="cd-h"><span>收款与成交趋势</span>' +
      '<span class="cd-n">近 12 周 · 柱=收款（左轴，元）· 折线=有成交的客户数（右轴，人）</span>' +
      '<span class="sp"></span><span class="cd-n">合计 ' + V.money(tot) + ' / 成交 ' + totC + ' 人次</span></div>' +
      '<div class="cd-b">' + svg + '</div></div>';
  };

  /* ---------- 敏感字段权限表 ---------- */
  V.permBoard = function () {
    var rows = V.MOCKDB.fieldPerms.map(function (f) {
      function cell(k) {
        var on = (k === 'on') ? !!f.on : !!f[k];
        return '<button class="bt' + (on ? ' tint' : '') + '" data-act="mFieldToggle" data-id="' + f.id +
          '" data-k="' + k + '">' + (on ? '可见' : '屏蔽') + '</button>';
      }
      return '<tr><td><b>' + esc(f.t) + '</b> <span class="cd-n mono">' + f.id + '</span></td>' +
        '<td>' + cell('on') + '</td><td>' + cell('consultant') + '</td>' +
        '<td>' + cell('doctor') + '</td><td>' + cell('director') + '</td></tr>';
    });
    return '<div class="cd"><div class="cd-h"><span>敏感字段权限</span>' +
      '<span class="cd-n">' + V.MOCKDB.fieldPerms.length + ' 个字段</span>' +
      '<span class="sp"></span><span class="cd-n">点按钮切换；总开关关掉后与角色列无关，一律 ***</span></div>' +
      '<div class="cd-b p0">' + tbl([{ t: '字段' }, { t: '总开关' }, { t: '咨询师' }, { t: '医生' }, { t: '院长' }], rows, '暂无字段策略') + '</div>' +
      '<div class="cd-f">所有敏感字段的显示都由这张表决定；这里的改动对全站立即生效。</div></div>';
  };

  /* ---------- 套餐表单（新建 / 编辑共用） ---------- */
  V.pkgForm = function (pk) {
    var CATS = ['面部抗衰', '肤质改善', '注射填充', '身体塑形'];
    return '<div class="fm">' +
      V.f.text('name', '套餐名称', { req: 1, value: pk ? pk.name : '', ph: '如：超声炮紧致套餐' }) +
      '<div class="fm-2">' +
      V.f.select('category', '分类', CATS, { req: 1, value: pk ? pk.category : CATS[0] }) +
      V.f.text('project', '对应项目', { req: 1, value: pk ? pk.project : '', ph: '如：超声炮' }) + '</div>' +
      '<div class="fm-2">' +
      V.f.text('sessions', '次数', { type: 'number', req: 1, value: pk ? pk.sessions : 3 }) +
      V.f.text('validity', '有效期（天）', { type: 'number', req: 1, value: pk ? pk.validity : 180 }) + '</div>' +
      V.f.text('price', '价格（元）', { type: 'number', req: 1, value: pk ? pk.price : 0 }) +
      V.f.text('suitable', '适用阶段', { value: pk ? (pk.suitable || []).join(',') : 'P4,P5', ph: '逗号分隔，如 P4,P5,P6' }) +
      '</div>';
  };
  /* 唯一写入口：新建与编辑共用，保证「校验 + 留痕 + 落库」只有一份实现 */
  function savePkg(root, pk) {
    var d = V.readForm(root), errs = {};
    if (!d.name) errs.name = '套餐名称必填';
    if (!d.project) errs.project = '对应项目必填';
    if (!(Number(d.sessions) > 0)) errs.sessions = '次数需为正整数';
    if (!(Number(d.validity) > 0)) errs.validity = '有效期需为正整数';
    if (!(Number(d.price) > 0)) errs.price = '价格需大于 0';
    if (Object.keys(errs).length) { V.applyErrors(root, errs); return; }
    var rec = {
      name: d.name, category: d.category, project: d.project,
      sessions: Number(d.sessions), validity: Number(d.validity), price: Number(d.price),
      suitable: String(d.suitable || '').split(/[,，、]/).map(function (x) { return x.trim(); })
        .filter(function (x) { return !!x; })
    };
    if (pk) {
      Object.keys(rec).forEach(function (k) { pk[k] = rec[k]; });
      V.audit('编辑套餐', pk.id + ' ' + rec.name + ' · ' + V.money(rec.price), V.getUid());
    } else {
      rec.id = V.uid('pk');
      rec.enabled = true;
      V.MOCKDB.packageDefs.push(rec);
      V.audit('新建套餐', rec.id + ' ' + rec.name + ' · ' + V.money(rec.price), V.getUid());
    }
    V.save(); V.closeModal();
    V.toast(pk ? '套餐已更新：' + rec.name : '套餐已新建：' + rec.name, 'ok');
    V.rerender();
  }

  V.ACTS.mPkgNew = function () {
    if (V.getRole() !== 'director') return V.denyRole('新建套餐', '仅院长可维护套餐配置');
    V.openModal({
      title: '新建套餐', width: 560, body: V.pkgForm(null),
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } },
        { t: '保存', cls: 'pri', fn: function (root) { savePkg(root, null); } }]
    });
  };
  V.ACTS.mPkgEdit = function (el) {
    if (V.getRole() !== 'director') return V.denyRole('编辑套餐', '仅院长可维护套餐配置');
    var pk = V.MOCKDB.packageDefs.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!pk) return;
    V.openModal({
      title: '编辑套餐 · ' + pk.id, width: 560, body: V.pkgForm(pk),
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } },
        { t: '保存', cls: 'pri', fn: function (root) { savePkg(root, pk); } }]
    });
  };
  V.ACTS.mPkgToggle = function (el) {
    if (V.getRole() !== 'director') return V.denyRole('上下架套餐', '仅院长可维护套餐配置');
    var pk = V.MOCKDB.packageDefs.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!pk) return;
    var isOn = V.pkgEnabled(pk);
    function run() {
      pk.enabled = !isOn;
      V.audit(isOn ? '套餐下架' : '套餐上架', pk.id + ' ' + pk.name, V.getUid());
      V.save();
      V.toast(isOn ? '已下架：' + pk.name + '（咨询师端价目不再展示）' : '已上架：' + pk.name, isOn ? 'warn' : 'ok');
      V.rerender();
    }
    if (!isOn) { run(); return; }
    V.confirm({
      title: '下架套餐', danger: true,
      body: '下架 <b>' + esc(pk.name) + '</b>？<br>下架后咨询师端「方案讲解 → 套餐价目」不再展示该套餐，历史讲解记录不受影响。',
      okText: '确认下架', onOk: run
    });
  };

  V.ACTS.mFieldToggle = function (el) {
    if (V.getRole() !== 'director') return V.denyRole('调整敏感字段权限', '仅院长可调整');
    var f = V.fieldDef(el.getAttribute('data-id')), k = el.getAttribute('data-k');
    if (!f) return;
    if (k === 'on') f.on = !f.on; else f[k] = !f[k];
    var now = (k === 'on') ? !!f.on : !!f[k];
    V.audit('敏感字段权限调整', f.t + ' · ' + (k === 'on' ? '总开关' : V.ROLE_CN[k]) +
      ' → ' + (now ? '可见' : '屏蔽'), V.getUid());
    V.save();
    V.toast(f.t + ' · ' + (k === 'on' ? '总开关' : V.ROLE_CN[k]) + ' 已设为「' + (now ? '可见' : '屏蔽') + '」', now ? 'ok' : 'warn');
    V.rerender();
  };
})();
