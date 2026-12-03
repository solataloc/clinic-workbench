/* ============================================================
   50_doctor.js · 医生台（7 项导航）
   完整流程：D-1 接诊（只标 inConsult）/ D-2 进 360 / D-3 AI 四要素
        D-4 手术前检查（批次号不符即拦截）/ D-5 开始治疗→P5
        D-6 完成治疗→P6 + 自动生成随访任务 / D-7 不良反应上报
        D-8 会诊申请 / D-9 复诊评估
   ============================================================ */
(function () {
  'use strict';
  var V = window.__V9;
  var esc = V.esc, $ = V.$;
  var VIEWS = (V.VIEWS.doctor = V.VIEWS.doctor || {});
  var tbl = function (head, rows, e) {
    if (!rows.length) return V.empty(e || '暂无数据');
    return '<table class="tbl"><thead><tr>' + head.map(function (h) {
      return '<th' + (h.r ? ' style="text-align:right"' : '') + '>' + h.t + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  };
  var pLink = V.pLink, pName = V.pName;
  /* 相对日期（用于生成随访任务到期日） */
  function dueDay(n) {
    var d = new Date();
    d.setDate(d.getDate() + n);
    var p2 = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }
  function mine() { return V.visiblePatients(); }
  function myPids() { return mine().map(function (p) { return p.id; }); }
  function myTasks() {
    return V.MOCKDB.tasks.filter(function (t) { return t.assigneeId === V.getUid() && t.status === '待处理'; });
  }
  /* 执业证书冻结 → 自动禁排（M-5 自动生效） */
  V.isFrozen = function (uid) {
    return (V.MOCKDB.credentials || []).some(function (c) { return c.userId === uid && c.status === '已冻结'; });
  };
  /* 术前五条件（§6 D-4）
     ①知情同意 ②批次号核对 —— 自动核查（不满足即阻断，无法手动勾选绕过）
     ③禁忌症 ④术区清洁 ⑤设备参数 —— 医生逐项勾选
     ②的最终验证 = 现场录入批次号与治疗单批次号一致（不一致即拦截） */
  V.preopCheck = function (tf) {
    var consent = V.getRecordsByPatient(tf.patientId).filter(function (r) { return r.type === 'consent'; })[0];
    return [
      { k: 'consent', t: '知情同意已签署', d: consent ? ('已签 · ' + consent.ts) : '未签署，禁止开始治疗', ok: !!consent, lock: true },
      { k: 'batch', t: '耗材 / 治疗头批次号已登记', d: tf.batchNo ? ('治疗单批次号 ' + tf.batchNo + '；需现场核对一致') : '治疗单缺批次号，禁止开始治疗', ok: !!tf.batchNo, lock: true },
      { k: 'contra', t: '禁忌症排查确认', d: '过敏史 / 光敏史 / 妊娠期已排除', ok: false, lock: false },
      { k: 'clean', t: '术区清洁与卸妆确认', d: '已完成术区清洁并拍照存证', ok: false, lock: false },
      { k: 'param', t: '设备参数复核', d: '能量 / 发数 / 冷却参数已复核', ok: false, lock: false }
    ];
  };

  /* ============================================================
     1 · 工作台（首屏 = 四要素诊疗主轴）
     ============================================================ */
  VIEWS.workbench = function () {
    var ps = mine(), pids = myPids();
    var q = ps.filter(function (p) { return p.lifecycle === 'P4'; });
    var arrived = q.filter(function (p) { return p.inConsult; }).length;
    var recs = V.MOCKDB.records.filter(function (r) { return pids.indexOf(r.patientId) >= 0; });
    var ready = 0, blocked = 0;
    q.forEach(function (p) {
      var hasConsent = recs.some(function (r) { return r.patientId === p.id && r.type === 'consent'; });
      var hasExam = recs.some(function (r) { return r.patientId === p.id && r.type === 'exam'; });
      if (hasConsent && hasExam) ready += 1;
      else blocked += 1;
    });
    /* 平均等待 = 今日已到店档期的（预约时间 − 到店时间）平均值，全部由数据算出 */
    var wSum = 0, wN = 0;
    V.MOCKDB.appointments.forEach(function (a) {
      if (a.date === V.TODAY && a.checkIn) {
        wSum += Math.max(0, V.minutes(a.startTime) - V.minutes(a.checkIn));
        wN += 1;
      }
    });
    var wait = wN ? Math.round(wSum / wN) : 0;
    /* Rev7 改造 4：四张卡都是「当日快照」，MOCKDB 里没有它们的历史序列。
       按「宁可少一个数字，也不给查不到出处的数字」的纪律，这里不编比上期，
       改挂一个同样由本卡分子分母现算的构成比 chip。 */
    var pct = function (n) { return q.length ? Math.round(n / q.length * 100) + '%' : '—'; };
    var cards = [
      { l: '今日待诊', ico: '\u{1F4CB}', chip: '到店 ' + pct(arrived), v: arrived + '<small>/ ' + q.length + '</small>', d: '已到店 / 待到店', cls: '' },
      { l: '检查齐备', ico: '\u2705', chip: '齐备 ' + pct(ready), v: ready + '<small>/ ' + q.length + '</small>', d: '齐备例数 / 待诊总数', cls: '' },
      { l: '资料待补', ico: '\u26A0\uFE0F', chip: '阻断 ' + pct(blocked), v: blocked, d: '已生成催办任务', cls: blocked ? 'up' : '' },
      { l: '平均等待', ico: '\u23F1', chip: '样本 ' + wN + ' 位', v: wait + '<small>分钟</small>', d: '目标 ≤ 20 分钟 · ' + (wait <= 20 ? '达成' : '超出') + '（' + wN + ' 位已到店）', cls: wait <= 20 ? 'dn' : 'up' }
    ];
    var ins = V.MOCKDB.aiInsights.filter(function (i) {
      /* 三态区展示全部状态，否则采纳后卡片会消失、撤销无从入口 */
      return pids.indexOf(i.patientId) >= 0 && (i.type === 'risk' || i.type === 'gap');
    });
    return {
      title: '医生工作台', desc: '首屏即四要素诊疗主轴 · 待诊四卡片',
      actions: [{ t: '处理待诊', k: 'dGoQueue', cls: 'pri' }, { t: '治疗执行', k: 'dGoTreat' }],
      body: V.aiSummaryHTML('doctor') + '<div class="gr g4" style="margin-bottom:12px">' + cards.map(function (c) {
        return V.kpiCard(c);
      }).join('') + '</div>' +
        (V.isFrozen(V.getUid()) ? '<div class="fr e3" style="margin-bottom:12px"><h4><i class="fr-i">!</i>本人执业证书已被冻结</h4>' +
          '<p>排期与治疗执行已自动禁排，请联系院长处理（M-5 自动生效）。</p></div>' : '') +
        '<div class="gr g23"><div class="col g12">' +
        '<div class="cd"><div class="cd-h"><span>待我处理</span><span class="tg tg-red">' + myTasks().filter(function (t) {
          return !V.isTodoDone('doctor/workbench', t.id); }).length + ' 项未完成</span><span class="sp"></span>' +
        '<span class="cd-n">勾选完成，系统自动记录</span></div><div class="cd-b p0">' +
        tbl([{ t: '' }, { t: '事项' }, { t: '患者' }, { t: '截止' }, { t: '操作' }],
          myTasks().map(function (t) {
            var done = V.isTodoDone('doctor/workbench', t.id);
            return '<tr' + (done ? ' data-done="1"' : '') + '><td style="width:26px">' + V.todoBox('doctor/workbench', t.id, done) + '</td>' +
              '<td class="td-name">' + esc(t.title) + '</td><td>' + (t.patientId ? pLink(t.patientId) : '—') + '</td>' +
              '<td class="thin">' + V.relDay(t.due) + '</td><td><div class="ops">' +
              (t.type === 'preop' && t.patientId ? '<button class="bt tint" data-act="dPreop" data-pid="' + t.patientId + '">手术前检查</button>' : '') +
              (t.patientId ? '<button class="bt" data-act="c360" data-pid="' + t.patientId + '">进 360</button>' : '') +
              '</div></td></tr>';
          }), '今日无待办') + '</div></div>' +
        '<div class="cd"><div class="cd-h"><span>待诊队列</span><span class="cd-n">P4 待治疗 · 仅分配患者</span>' +
        '<span class="sp"></span><button class="bt" data-act="dGoQueue">查看全部</button></div><div class="cd-b p0">' +
        tbl([{ t: '患者' }, { t: '项目' }, { t: '到店' }, { t: '操作' }],
          q.slice(0, 5).map(function (p) {
            var tf = V.getTreatmentsByPatient(p.id).filter(function (t) { return t.stage === '待排期'; })[0];
            return '<tr><td>' + pLink(p.id) + '</td><td class="thin">' + esc(tf ? tf.project : '—') + '</td>' +
              '<td>' + (p.inConsult ? '<span class="tg tg-green">已到店</span>' : '<span class="tg tg-gray">待到店</span>') + '</td>' +
              '<td><div class="ops"><button class="bt" data-act="dReceive" data-pid="' + p.id + '">接诊</button>' +
              '<button class="bt" data-act="c360" data-pid="' + p.id + '">360</button></div></td></tr>';
          }), '暂无待诊患者') + '</div><div class="cd-f">待诊队列按客户阶段 P4 自动汇总，接诊后自动进入治疗执行。</div></div>' +
        /* 四要素速览：临床主轴，与待诊队列同栏；右栏留给 AI 卡 + 风险提醒。 */
        '<div class="cd"><div class="cd-h"><span>四要素诊疗速览</span><span class="cd-n">依据 / 不确定性 / 缺项 / 反例</span></div><div class="cd-b">' +
        (function () {
          var last = V.MOCKDB.records.filter(function (r) {
            return r.type === 'diagnosis' && pids.indexOf(r.patientId) >= 0;
          }).sort(function (a, b) { return b.ts.localeCompare(a.ts); })[0];
          var el = (last && last.data && last.data.elem) || {};
          var pid2 = last ? last.patientId : null;
          return V.ELEMS.map(function (e) {
            return '<div class="fr ' + e.cls + '"><h4><i class="fr-i">' + e.i + '</i>' + e.t +
              (pid2 ? '<span class="sp"></span><span class="cd-n">' + esc(pName(pid2)) + '</span>' : '') + '</h4>' +
              '<p>' + esc(el[e.k] || '（暂无数值，进入 360 生成结论）') + '</p></div>';
          }).join('');
        })() + '</div></div>' +
        '</div><div class="col g12">' +
        /* Rev7 改造 7：右 1/3 栏首屏即 AI 主动工作卡（本栏本就是 g23 的右 1/3，
           不新开栅格，避免出现「1/3 里再切 2/3」的嵌套歧义）。 */
        V.aiWorkCardHTML('doctor') +
        '<div class="cd"><div class="cd-h"><span>风险 / 缺项提醒</span>' +
        '<span class="tg tg-orange">' + ins.filter(function (i) { return i.status === '待确认'; }).length +
        ' 条待确认</span><span class="sp"></span><span class="cd-n">采纳即生成任务，可撤销</span></div>' +
        '<div class="cd-b">' + V.aiList(ins.slice(0, 6), { empty: '暂无风险 / 缺项' }) + '</div></div>' +
        '</div></div>'
    };
  };
  V.BADGE.badgeQueue = function () {
    return V.visiblePatients().filter(function (p) { return p.lifecycle === 'P4'; }).length || null;
  };
  V.BADGE.badgeTreat = function () {
    var pids = V.visiblePatients().map(function (p) { return p.id; });
    return V.MOCKDB.treatments.filter(function (t) {
      return pids.indexOf(t.patientId) >= 0 && t.stage !== '已完成' && t.stage !== '已取消';
    }).length || null;
  };
  V.BADGE.badgeConsult = function () {
    return V.MOCKDB.tasks.filter(function (t) {
      return t.type === 'consult' && t.assigneeId === V.getUid() && t.status === '待处理';
    }).length || null;
  };

  /* ============================================================
     2 · 待诊
     ============================================================ */
  VIEWS.queue = function () {
    var q = mine().filter(function (p) { return p.lifecycle === 'P4'; });
    var rows = q.map(function (p) {
      var tf = V.getTreatmentsByPatient(p.id).filter(function (t) { return t.stage === '待排期'; })[0];
      var recs = V.getRecordsByPatient(p.id);
      var consent = recs.some(function (r) { return r.type === 'consent'; });
      var exam = recs.filter(function (r) { return r.type === 'exam'; }).length;
      return '<tr><td>' + pLink(p.id) + ' <span class="cd-n mono">' + p.id + '</span></td>' +
        '<td>' + V.lcTag(p.lifecycle) + '</td>' +
        '<td class="thin">' + esc(tf ? tf.project : '—') + '</td>' +
        '<td class="mono thin">' + esc(tf ? tf.batchNo : '—') + '</td>' +
        '<td>' + (consent ? '<span class="tg tg-green">已签</span>' : '<span class="tg tg-red">未签</span>') +
        ' <span class="tg ' + (exam ? 'tg-green' : 'tg-orange') + '">检查 ' + exam + '</span></td>' +
        '<td>' + (p.inConsult ? '<span class="tg tg-teal">诊疗中</span>' : '<span class="tg tg-gray">未接诊</span>') + '</td>' +
        '<td><div class="ops">' +
        (p.inConsult ? '' : '<button class="bt tint" data-act="dReceive" data-pid="' + p.id + '">接诊</button>') +
        '<button class="bt" data-act="c360" data-pid="' + p.id + '">360</button>' +
        '<button class="bt" data-act="dRevisit" data-pid="' + p.id + '">复诊评估</button>' +
        '</div></td></tr>';
    });
    return {
      title: '待诊', desc: 'P4 待治疗队列（仅分配给我的患者）· 接诊只标记「诊疗中」，不改阶段',
      actions: [{ t: '刷新队列', k: 'dGoQueue', cls: 'pri' }],
      body: '<div class="cd"><div class="cd-h"><span>待诊队列</span><span class="cd-n">' + q.length + ' 位</span>' +
        '<span class="sp"></span><span class="cd-n">接诊 → 进 360（D-1 / D-2）</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '患者' }, { t: '阶段' }, { t: '项目' }, { t: '批次号' }, { t: '术前条件' }, { t: '诊疗中' }, { t: '操作' }], rows, '暂无待诊患者') + '</div><div class="cd-f">本队列只收录阶段 P4 且已分配给你的患者，收款到账后自动进入；接诊只标记「诊疗中」，不改变客户阶段。</div></div>'
    };
  };

  /* ============================================================
     3 · 患者 360（复用共用实现）
     ============================================================ */
  /* Rev11：必须转发 seg —— 否则 360 的 Tab 点了不生效（回落 info） */
  VIEWS.patients = function (pid, seg) {
    if (pid) return V.p360(pid, 'doctor', seg);
    var rows = mine().map(function (p) {
      var c = V.getConsultantById(p.consultantId);
      return '<tr><td>' + pLink(p.id) + ' <span class="cd-n mono">' + p.id + '</span></td>' +
        '<td>' + V.lcTag(p.lifecycle) + '</td><td class="thin">' + esc(p.source) + '</td>' +
        '<td class="thin">' + esc(c ? c.name : '—') + '</td>' +
        '<td>' + (p.risk ? '<span class="tg tg-red">风险</span>' : '<span class="tg tg-gray">低</span>') + '</td>' +
        '<td><div class="ops"><button class="bt" data-act="c360" data-pid="' + p.id + '">查看 360</button>' +
        '<button class="bt" data-act="dRevisit" data-pid="' + p.id + '">复诊评估</button></div></td></tr>';
    });
    return {
      title: '患者 360', desc: '仅分配给我的患者 · 共 ' + mine().length + ' 位',
      actions: [], body: '<div class="cd"><div class="cd-h"><span>我的患者</span><span class="cd-n">点击姓名进入 360</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '姓名' }, { t: '阶段' }, { t: '来源' }, { t: '咨询师' }, { t: '风险' }, { t: '操作' }], rows, '暂无患者') + '</div></div>'
    };
  };

  /* ============================================================
     4 · 排期
     ============================================================ */
  VIEWS.roster = function () {
    var pids = myPids();
    var tfs = V.MOCKDB.treatments.filter(function (t) { return pids.indexOf(t.patientId) >= 0; })
      .sort(function (a, b) { return b.ts.localeCompare(a.ts); });
    var frozen = V.isFrozen(V.getUid());
    var rows = tfs.map(function (t) {
      return '<tr><td>' + pLink(t.patientId) + '</td><td>' + esc(t.project) + '</td>' +
        '<td class="mono thin">' + esc(t.batchNo) + '</td><td>' + V.tfTag(t.stage) + '</td>' +
        '<td class="thin mono">' + t.ts.slice(0, 10) + '</td>' +
        '<td><div class="ops">' + (t.stage === '待排期'
          ? '<button class="bt tint" data-act="dPreop" data-pid="' + t.patientId + '"' + (frozen ? ' disabled' : '') + '>手术前检查并排期</button>'
          : '<span class="thin">已排期</span>') + '</div></td></tr>';
    });
    return {
      title: '排期', desc: '手术 / 治疗排期 · 执业证书冻结时自动禁排（M-5 自动生效）',
      actions: [],
      body: (frozen ? '<div class="fr e3" style="margin-bottom:12px"><h4><i class="fr-i">!</i>排期已自动禁用</h4>' +
        '<p>本人执业证书状态为「已冻结」，系统已自动禁排。解冻后恢复。</p></div>' : '') +
        '<div class="cd"><div class="cd-h"><span>我的排期</span><span class="cd-n">' + tfs.length + ' 条</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '患者' }, { t: '项目' }, { t: '批次号' }, { t: '阶段' }, { t: '日期' }, { t: '操作' }], rows, '暂无排期') + '</div></div>'
    };
  };

  /* ============================================================
     5 · 治疗执行
     ============================================================ */
  VIEWS.treat = function () {
    var pids = myPids();
    var tfs = V.MOCKDB.treatments.filter(function (t) {
      return pids.indexOf(t.patientId) >= 0 && t.stage !== '已完成' && t.stage !== '已取消';
    }).sort(function (a, b) { return (a.stage === '进行中' ? 0 : 1) - (b.stage === '进行中' ? 0 : 1); });
    var frozen = V.isFrozen(V.getUid());
    var rows = tfs.map(function (t) {
      var p = V.getPatientById(t.patientId);
      return '<tr><td>' + pLink(t.patientId) + '</td><td>' + esc(t.project) + '</td>' +
        '<td class="mono thin">' + esc(t.batchNo) + '</td><td>' + V.tfTag(t.stage) + '</td>' +
        '<td>' + V.lcTag(p.lifecycle) + '</td>' +
        '<td><div class="ops">' +
        '<button class="bt tint" data-act="dPreop" data-pid="' + t.patientId + '"' + (frozen ? ' disabled' : '') + '>手术前检查</button>' +
        (t.stage === '进行中' ? '<button class="bt" data-act="dFinish" data-id="' + t.id + '">完成治疗</button>' : '') +
        '</div></td></tr>';
    });
    return {
      title: '治疗执行', desc: '手术前检查五条件（D-4）→ 开始治疗（D-5 → P5）→ 完成治疗（D-6 → P6 + 自动生成随访任务）',
      actions: [],
      body: (frozen ? '<div class="fr e3" style="margin-bottom:12px"><h4><i class="fr-i">!</i>执行已禁用</h4><p>本人执业证书已冻结，治疗执行被自动禁排（M-5 自动生效）。</p></div>' : '') +
        '<div class="cd"><div class="cd-h"><span>待执行治疗</span><span class="cd-n">' + tfs.length + ' 条</span>' +
        '<span class="sp"></span><span class="cd-n">批次号不符将拦截，不允许继续</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '患者' }, { t: '项目' }, { t: '批次号' }, { t: '治疗阶段' }, { t: '客户阶段' }, { t: '操作' }], rows, '暂无待执行治疗') + '</div><div class="cd-f">术前五条件未齐时会拦截开始治疗；完成治疗会自动生成 D1 / D3 / D7 随访任务并推进到 P6。</div></div>'
    };
  };

  /* ============================================================
     6 · 会诊记录
     ============================================================ */
  VIEWS.consult = function () {
    var pids = myPids();
    var cts = V.MOCKDB.tasks.filter(function (t) { return t.type === 'consult'; });
    var mineCt = cts.filter(function (t) { return t.assigneeId === V.getUid() || pids.indexOf(t.patientId) >= 0; });
    var rows = mineCt.map(function (t) {
      var done = V.isTodoDone('doctor/consult', t.id);
      return '<tr' + (done ? ' data-done="1"' : '') + '><td style="width:26px">' + V.todoBox('doctor/consult', t.id, done) + '</td>' +
        '<td class="thin">' + (t.patientId ? pLink(t.patientId) : '—') + '</td>' +
        '<td>' + esc(t.title) + '</td>' +
        '<td class="thin">' + esc((V.getUserById(t.assigneeId) || {}).name || t.assigneeId) + '</td>' +
        '<td class="thin mono">' + esc(t.due) + '</td>' +
        '<td>' + (t.status === '待处理' ? '<span class="tg tg-orange">进行中</span>' : '<span class="tg tg-green">已办结</span>') + '</td></tr>';
    });
    return {
      title: '会诊记录', desc: '会诊 / 转派（D-8）· 提交后写入 tasks 并通知目标医生',
      actions: [{ t: '发起会诊', k: 'dConsultNew', cls: 'pri' }],
      body: '<div class="cd"><div class="cd-h"><span>会诊事项</span><span class="cd-n">' + mineCt.length + ' 条</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '' }, { t: '患者' }, { t: '事项' }, { t: '负责医生' }, { t: '截止' }, { t: '状态' }], rows, '暂无会诊记录') + '</div><div class="cd-f">会诊提交后写入待办并通知目标医生，双方都能在自己的任务列表里看到这条记录。</div></div>'
    };
  };

  /* ============================================================
     7 · 报告中心
     ============================================================ */
  VIEWS.reports = function () {
    var pids = myPids();
    var recs = V.MOCKDB.records.filter(function (r) {
      return pids.indexOf(r.patientId) >= 0 && (r.type === 'exam' || r.type === 'diagnosis' || r.type === 'consent');
    }).sort(function (a, b) { return b.ts.localeCompare(a.ts); });
    var rows = recs.map(function (r) {
      var label = r.type === 'exam' ? (V.EXAM_KIND[r.examType] || '检查') : r.type === 'consent' ? '同意书' : '诊断报告';
      var done = V.isTodoDone('doctor/reports', r.id);
      return '<tr' + (done ? ' data-done="1"' : '') + '><td style="width:26px">' + V.todoBox('doctor/reports', r.id, done) + '</td>' +
        '<td>' + pLink(r.patientId) + '</td><td>' + label + '</td>' +
        '<td class="thin">' + esc((r.data && r.data.finding) || (r.data && r.data.title) || (r.data && r.data.basis) || '—') + '</td>' +
        '<td class="thin mono">' + r.ts + '</td>' +
        '<td><div class="ops"><button class="bt" data-act="c360" data-pid="' + r.patientId + '">查看</button></div></td></tr>';
    });
    return {
      title: '报告中心', desc: '仅分配患者的报告 · 勾选即归档',
      actions: [],
      body: '<div class="cd"><div class="cd-h"><span>报告列表</span><span class="cd-n">' + recs.length + ' 份</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '' }, { t: '患者' }, { t: '类型' }, { t: '摘要' }, { t: '时间' }, { t: '操作' }], rows, '暂无报告') + '</div></div>'
    };
  };

  /* ============================================================
     动作表（D-1 ~ D-9）
     ============================================================ */
  var A = V.ACTS;
  A.dGoQueue = function () { V.go('queue'); };
  A.dGoTreat = function () { V.go('treat'); };

  /* D-1 接诊：只标 inConsult */
  A.dReceive = function (el) {
    var p = V.scopedPatient(el.getAttribute('data-pid'));
    if (!p) return V.toast('无权接诊该患者', 'err');
    V.openDrawer({
      title: '接诊（D-1）', tag: p.lifecycle + ' ' + V.lcSt7(p.lifecycle), tagCls: 'tg-blue',
      ctx: V.patientLine(p), mainTitle: '接诊确认',
      main: '<div class="fr e2"><h4><i class="fr-i">②</i>接诊只标记「诊疗中」</h4>' +
        '<p>阶段保持 <b>' + p.lifecycle + ' ' + V.lcSt7(p.lifecycle) + '</b> 不变。「诊疗中」是单独一个标记，不是阶段。</p></div>' +
        '<div class="fm mt8">' + V.f.area('note', '接诊要点', { ph: '问诊要点、重点关注（可选）' }) + '</div>',
      secondary: [
        { t: '该患者的术前条件', hint: '自动核查', body: (function () {
            var recs = V.getRecordsByPatient(p.id);
            var has = function (ty) { return recs.some(function (r) { return r.type === ty; }); };
            return '<div class="f12">知情同意：' + (has('consent') ? '<b>已签</b>' : '<span style="color:var(--red)">未签</span>') +
              '<br>检查记录：' + recs.filter(function (r) { return r.type === 'exam'; }).length + ' 项<br>' +
              '诊断记录：' + recs.filter(function (r) { return r.type === 'diagnosis'; }).length + ' 项</div>';
          })() },
        { t: '风险发现', hint: (V.getAiInsightsByPatient(p.id).filter(function (i) { return i.type === 'risk'; }).length) + ' 条', body:
            (V.getAiInsightsByPatient(p.id).filter(function (i) { return i.type === 'risk'; })[0] || { text: '暂无风险发现' }).text }
      ],
      buttons: [{ t: '取消', fn: function () { V.closeDrawer(); } }, {
        t: '确认接诊', cls: 'pri', fn: function () {
          var d = V.readForm($('#dwBody'));
          V.setInConsult(p.id, true);
          if (d.note) V.track({ patientId: p.id, event: '接诊要点：' + d.note });
          V.closeDrawer(); V.toast('已接诊 · 已标记诊疗中（阶段未变）', 'ok'); V.rerender();
        }
      }]
    });
  };

  /* D-3 AI 结论四要素 */
  A.dElemEdit = function (el) {
    var p = V.scopedPatient(el.getAttribute('data-pid'));
    if (!p) return V.toast('无权操作该患者', 'err');
    var last = V.getRecordsByPatient(p.id).filter(function (r) { return r.type === 'diagnosis'; })[0];
    var el0 = (last && last.data && last.data.elem) || {
      basis: '超声示真皮浅层回声均匀，SMAS 层连续性良好',
      uncertainty: '个体愈合差异，效果窗口 ±2 周',
      gap: '缺手术后 72h 皮温记录',
      counter: '若出现持续灼热需排除热损伤'
    };
    V.openModal({
      title: 'AI 结论 · 四要素（D-3）', width: 620,
      body: '<div class="fm">' +
        '<div class="mm-note">四要素缺任意一项，就不能下结论。采纳 / 修改 / 拒绝只能选一个，都会留下记录。</div>' +
        V.ELEMS.map(function (e) {
          return '<div class="fr ' + e.cls + '"><h4><i class="fr-i">' + e.i + '</i>' + e.t + '</h4>' +
            '<textarea name="' + e.k + '" id="f_' + e.k + '" style="width:100%;min-height:52px;padding:8px;border:1px solid var(--bd);border-radius:var(--r6)">' + esc(el0[e.k] || '') + '</textarea>' +
            '<div class="fm-e" data-err="' + e.k + '"></div></div>';
        }).join('') +
        V.f.select('level', '判定等级', ['常规', '需关注', '需干预'], { value: '常规' }) + '</div>',
      buttons: [
        { t: '拒绝该候选', cls: 'dgr', fn: function () {
            V.MOCKDB.aiActions.unshift({ id: V.uid('aa'), patientId: p.id, act: '拒绝四要素诊断候选', ts: V.ts(), by: V.getUid() });
            V.audit('AI 结论拒绝', p.id + ' ' + p.name, V.getUid());
            V.save(); V.closeModal(); V.toast('已拒绝该候选并留痕', 'warn'); V.rerender();
          } },
        { t: '修改后采纳', fn: function (root) { save(root, '修改后采纳'); } },
        { t: '直接采纳', cls: 'pri', fn: function (root) { save(root, '采纳四要素诊断候选'); } }
      ]
    });
    function save(root, act) {
      var d = V.readForm(root), errs = {};
      V.ELEMS.forEach(function (e) { if (!d[e.k]) errs[e.k] = e.t + '不可为空（缺项即不合格）'; });
      if (Object.keys(errs).length) { V.applyErrors(root, errs); V.toast('四要素不齐，无法采纳', 'err'); return; }
      V.addRecord({
        patientId: p.id, type: 'diagnosis', act: act,
        data: { elem: { basis: d.basis, uncertainty: d.uncertainty, gap: d.gap, counter: d.counter }, level: d.level },
        timeline: '医生采纳四要素结论（' + d.level + '）'
      });
      V.MOCKDB.aiActions.unshift({ id: V.uid('aa'), patientId: p.id, act: act, ts: V.ts(), by: V.getUid() });
      if (d.level !== '常规') {
        V.aiInsight({ patientId: p.id, type: 'risk', act: '生成风险发现', text: '结论等级「' + d.level + '」：' + d.counter, confidence: 0.8 });
      }
      V.save(); V.closeModal(); V.toast('四要素已入库并留痕（records + aiActions）', 'ok'); V.rerender();
    }
  };

  /* D-4 手术前检查 → D-5 开始治疗 */
  A.dPreop = function (el) {
    var p = V.scopedPatient(el.getAttribute('data-pid'));
    if (!p) return V.toast('无权操作该患者', 'err');
    if (V.isFrozen(V.getUid())) return V.toast('执业证书已冻结，禁止执行（M-5 自动生效）', 'err');
    var tf = V.getTreatmentsByPatient(p.id).filter(function (t) { return t.stage === '待排期' || t.stage === '进行中'; })[0];
    if (!tf) return V.toast('该患者没有待执行的治疗单', 'warn');
    var conds = V.preopCheck(tf);
    V.openDrawer({
      title: '手术前检查（D-4）', tag: tf.stage, tagCls: 'tg-teal', ctx: V.patientLine(p),
      mainTitle: '五条件全绿才可继续',
      main: '<div class="f12 mb8" style="margin-bottom:8px">项目 <b>' + esc(tf.project) + '</b> · 批次号 <span class="mono">' + esc(tf.batchNo) + '</span></div>' +
        conds.map(function (c, i) {
          if (c.lock) {
            return '<div class="chk" data-ok="' + (c.ok ? 1 : 0) + '" data-bad="' + (c.ok ? 0 : 1) + '" style="margin-bottom:8px">' +
              '<input type="checkbox" ' + (c.ok ? 'checked' : '') + ' disabled>' +
              '<span class="chk-t"><b>' + esc(c.t) + '</b><span>' + esc(c.d) + '</span></span>' +
              '<span class="tg ' + (c.ok ? 'tg-green' : 'tg-red') + '">' + (c.ok ? '通过' : '阻断') + '</span></div>';
          }
          return '<label class="chk" data-ok="0" style="margin-bottom:8px"><input type="checkbox" name="ck_' + c.k + '">' +
            '<span class="chk-t"><b>' + esc(c.t) + '</b><span>' + esc(c.d) + '</span></span></label>';
        }).join('') +
        '<div class="fm mt8">' + V.f.text('batchIn', '现场批次号核对', { req: 1, ph: '输入器械/耗材实际批次号', value: '' }) + '</div>' +
        '<div id="preopMsg" class="mt8"></div>',
      secondary: [{
        t: '批次号不符的处理规则', hint: '规则', body:
          '<div class="f12 muted">现场批次号与治疗单批次号不一致 → <b>拦截，不允许继续</b>；需先更换耗材并更新治疗单批次号，或上报耗材异常。</div>'
      }, {
        t: '治疗单历史', hint: V.getTreatmentsByPatient(p.id).length + ' 条', body:
          V.getTreatmentsByPatient(p.id).map(function (t) {
            return '<div class="row g8" style="padding:8px 0"><span>' + esc(t.project) + '</span><span class="sp"></span>' +
              '<span class="mono thin">' + esc(t.batchNo) + '</span>' + V.tfTag(t.stage) + '</div>';
          }).join('') || '<div class="f12 muted">无</div>'
      }],
      buttons: [{ t: '取消', fn: function () { V.closeDrawer(); } }, {
        t: '核对通过并开始治疗', cls: 'pri', disabled: false, fn: function () {
          var box = $('#dwBody');
          var d = V.readForm(box);
          var lockedBad = conds.filter(function (c) { return c.lock && !c.ok; });
          if (lockedBad.length) { V.toast('自动核查未通过：' + lockedBad.map(function (c) { return c.t; }).join('、'), 'err'); return; }
          var missing = [];
          conds.forEach(function (c) { if (!c.lock && !d['ck_' + c.k]) missing.push(c.t); });
          if (missing.length) return V.toast('未完成：' + missing.join('、'), 'err');
          if (!d.batchIn) { V.applyErrors(box, { batchIn: '必须现场核对批次号' }); return V.toast('请填写现场批次号', 'err'); }
          if (d.batchIn.trim().toUpperCase() !== tf.batchNo.toUpperCase()) {
            $('#preopMsg').innerHTML = '<div class="fr e3"><h4><i class="fr-i">!</i>批次号不符，已拦截</h4>' +
              '<p>现场批次号 <b>' + esc(d.batchIn) + '</b> ≠ 治疗单批次号 <b>' + esc(tf.batchNo) + '</b>。<br>' +
              '不允许继续操作：请更换耗材并更新治疗单，或点击「上报耗材异常」。</p></div>' +
              '<div class="ops mt8"><button class="bt dgr" data-act="dMaterialAlert" data-id="' + tf.id + '">上报耗材异常</button></div>';
            V.bindActs(box);
            V.audit('手术前检查拦截', p.id + ' 批次号不符：' + d.batchIn + ' ≠ ' + tf.batchNo, V.getUid());
            V.save();
            V.toast('批次号不符，已拦截并留痕', 'err');
            return;
          }
          /* D-5 开始治疗 */
          tf.stage = '进行中';
          V.audit('手术前检查通过', tf.id + ' ' + p.id + ' 五条件全绿', V.getUid());
          V.track({ patientId: p.id, event: '手术前检查通过（知情同意 / 批次号 / 禁忌 / 清洁 / 参数）' });
          var adv = '';
          if (V.lcSi(p.lifecycle) === 4) {
            V.setLifecycle(p.id, 'P5', '开始治疗 ' + tf.project, '开始治疗');
            adv = '，阶段 P4→P5 治疗中';
          } else V.save();
          V.closeDrawer(); V.toast('已开始治疗' + adv, 'ok'); V.rerender();
        }
      }]
    });
    var box = $('#dwBody');
    box.addEventListener('change', function () {
      V.$$('#dwBody label.chk').forEach(function (l) {
        var i = l.querySelector('input');
        l.setAttribute('data-ok', i && i.checked ? 1 : 0);
      });
    });
  };
  A.dMaterialAlert = function (el) {
    var tf = V.MOCKDB.treatments.filter(function (t) { return t.id === el.getAttribute('data-id'); })[0];
    if (!tf) return;
    V.MOCKDB.tasks.unshift({
      id: V.uid('tk'), patientId: tf.patientId, type: 'asset', title: '耗材异常上报：' + tf.project + ' 批次号不符',
      due: V.TODAY, status: '待处理', assigneeId: 'u06', role: 'director'
    });
    V.aiInsight({ patientId: tf.patientId, type: 'gap', act: '上报耗材异常', text: '治疗单批次号 ' + tf.batchNo + ' 与现场不一致，已上报院长', confidence: 0.9 });
    V.audit('上报耗材异常', tf.id + ' ' + tf.batchNo, V.getUid());
    V.save(); V.toast('已上报院长并生成待办', 'warn'); V.rerender();
  };

  /* D-6 完成治疗 → P6 + 自动生成随访任务 */
  A.dFinish = function (el) {
    var tf = V.MOCKDB.treatments.filter(function (t) { return t.id === el.getAttribute('data-id'); })[0];
    if (!tf) return;
    var p = V.scopedPatient(tf.patientId);
    if (!p) return V.toast('无权操作', 'err');
    V.openModal({
      title: '完成治疗（D-6）', width: 560,
      body: '<div class="fm">' +
        '<div class="fr e1"><h4><i class="fr-i">①</i>' + esc(p.name) + ' · ' + esc(tf.project) + '</h4>' +
        '<p>完成后将：治疗单 → 已完成 · 阶段 → <b>P6 待跟进</b> · 自动生成 D1/D3/D7 三条随访任务</p></div>' +
        V.f.text('dose', '实发 / 能量参数', { value: '900 发 / 3.0J', req: 1 }) +
        V.f.select('reaction', '即时反应', ['轻微泛红，可自行消退', '明显泛红，需冷敷', '出现异常反应'], { value: '轻微泛红，可自行消退' }) +
        V.f.area('note', '手术后医嘱', { ph: '防晒、补水、避免高温环境等' }) +
        '<div id="confBox"></div></div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '确认完成', cls: 'pri', fn: function (root) {
          var d = V.readForm(root);
          tf.stage = '已完成';
          tf.dose = d.dose;
          var made = [];
          /* 优先走规则：治疗完成 → 匹配启用规则 → 自动生成随访计划（完整流程起点） */
          var auto = V.fuAutoPlan(p.id, tf.project);
          if (auto.ok) {
            made = V.fuNodesOf(auto.plan.id).map(function (f) { return 'D' + f.day; });
            V.MOCKDB.tasks.unshift({
              id: V.uid('tk'), patientId: p.id, type: 'followup',
              title: '执行随访计划：' + auto.rule.name + '（' + auto.nodes + ' 个节点）',
              due: dueDay(1), status: '待处理', assigneeId: p.consultantId, role: 'consultant'
            });
          } else {
            /* 兜底：没有任何规则覆盖该项目时，退化为 D1/D3/D7 三条临时节点，不留空白 */
            [{ k: 'd1', day: 1, ch: '企微', c: '手术后首日：确认红肿范围与冷敷执行情况' },
            { k: 'd3', day: 3, ch: '电话', c: '手术后 Day3：确认消退进度，提示防晒' },
            { k: 'd7', day: 7, ch: '企微', c: '手术后 Day7：初步效果确认与复查提示' }].forEach(function (x) {
              V.fuAddNode({
                patientId: p.id, scene: x.k, day: x.day, channel: x.ch,
                content: x.c, status: '待执行', ts: V.ts()
              });
              V.MOCKDB.tasks.unshift({
                id: V.uid('tk'), patientId: p.id, type: 'followup', title: '随访触达：手术后 Day' + x.day,
                due: dueDay(x.day), status: '待处理',
                assigneeId: p.consultantId, role: 'consultant'
              });
              made.push('Day' + x.day);
            });
          }
          V.audit('完成治疗', tf.id + ' ' + p.id + ' · ' + tf.project + ' · 生成随访 ' + made.join('/'), V.getUid());
          V.track({ patientId: p.id, event: '完成治疗：' + tf.project + '（' + d.reaction + '）' });
          if (d.reaction === '出现异常反应') {
            V.aiInsight({ patientId: p.id, type: 'risk', act: '生成风险发现', text: '治疗后出现异常反应，需 24h 内复查', confidence: 0.88 });
          }
          var adv = '';
          if (V.lcSi(p.lifecycle) === 5) { V.setLifecycle(p.id, 'P6', '完成治疗 ' + tf.project, '完成治疗'); adv = '，lifecycle P5→P6'; }
          else V.save();
          V.closeModal(); V.toast('治疗已完成' + adv + '，已生成 ' + made.length + ' 条随访任务并转咨询师', 'ok'); V.rerender();
        }
      }]
    });
  };

  /* D-7 不良反应上报 */
  A.dComplication = function (el) {
    var p = V.scopedPatient(el.getAttribute('data-pid'));
    if (!p) return V.toast('无权操作该患者', 'err');
    V.openModal({
      title: '不良反应上报（D-7）', width: 560,
      body: '<div class="fm">' +
        V.f.select('level', '分级', V.RISK_LEVELS.map(function (r) { return { v: r.k, t: r.t + ' · ' + r.desc }; }), { req: 1, value: 'middle' }) +
        V.f.area('desc', '表现描述', { req: 1, ph: '症状、范围、出现时间' }) +
        V.f.select('notify', '通知对象', ['院长 + 咨询师', '仅院长', '仅咨询师'], { value: '院长 + 咨询师' }) +
        '<div class="mm-note">提交后会生成一条风险记录并派给院长，同时留下操作记录与操作记录。</div></div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '确认上报', cls: 'pri', fn: function (root) {
          var d = V.readForm(root), errs = {};
          if (!d.desc) errs.desc = '表现描述必填';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); return V.toast('请填写表现描述', 'err'); }
          var rl = V.RISK_LEVELS.filter(function (r) { return r.k === d.level; })[0];
          p.risk = d.level === 'severe' ? 'high' : d.level === 'middle' ? 'mid' : p.risk;
          V.aiInsight({
            patientId: p.id, type: 'risk', act: '上报不良反应',
            text: '【' + rl.t + '】' + d.desc + '（上报人：' + (V.currentUser() || {}).name + '）', confidence: 0.9
          });
          V.MOCKDB.tasks.unshift({
            id: V.uid('tk'), patientId: p.id, type: 'alert',
            title: '不良反应提醒（' + rl.t + '）：' + p.name + ' · ' + d.desc.slice(0, 24),
            due: V.TODAY, status: '待处理', assigneeId: 'u06', role: 'director'
          });
          V.track({ patientId: p.id, event: '上报不良反应（' + rl.t + '）：' + d.desc });
          V.audit('不良反应上报', p.id + ' ' + rl.t, V.getUid());
          V.save(); V.closeModal(); V.toast('已上报（' + rl.t + '）· 院长需要关注已生成', 'warn'); V.rerender();
        }
      }]
    });
  };

  /* D-8 会诊申请 */
  A.dConsultNew = function () {
    var ps = mine();
    var docs = V.MOCKDB.doctors.filter(function (d) { return d.id !== V.getUid(); });
    V.openModal({
      title: '会诊申请（D-8）',
      body: '<div class="fm">' +
        V.f.select('patientId', '患者', ps.map(function (p) { return { v: p.id, t: p.name + '（' + p.lifecycle + '）' }; }), { req: 1, ph: '请选择' }) +
        V.f.select('doctorId', '会诊 / 转派医生', docs.map(function (d) { return { v: d.id, t: d.name + ' · ' + d.title }; }), { req: 1, ph: '请选择' }) +
        V.f.area('reason', '会诊原因', { req: 1, ph: '症状、疑难点、希望得到的判断' }) + '</div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '提交会诊', cls: 'pri', fn: function (root) {
          var d = V.readForm(root), errs = {};
          if (!d.patientId) errs.patientId = '请选择患者';
          if (!d.doctorId) errs.doctorId = '请选择医生';
          if (!d.reason) errs.reason = '会诊原因必填';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); return V.toast('请检查必填项', 'err'); }
          V.MOCKDB.tasks.unshift({
            id: V.uid('tk'), patientId: d.patientId, type: 'consult',
            title: '会诊：' + d.reason.slice(0, 30), due: V.TODAY, status: '待处理',
            assigneeId: d.doctorId, role: 'doctor'
          });
          V.audit('会诊申请', d.patientId + ' → ' + d.doctorId, V.getUid());
          V.track({ patientId: d.patientId, event: '发起会诊：' + d.reason.slice(0, 30) });
          V.save(); V.closeModal(); V.toast('会诊已提交并通知目标医生', 'ok'); V.rerender();
        }
      }]
    });
  };

  /* D-9 复诊评估 */
  A.dRevisit = function (el) {
    var p = V.scopedPatient(el.getAttribute('data-pid'));
    if (!p) return V.toast('无权操作该患者', 'err');
    var lastTf = V.getTreatmentsByPatient(p.id).filter(function (t) { return t.stage === '已完成'; })[0];
    V.openModal({
      title: '复诊评估（D-9）', width: 560,
      body: '<div class="fm">' +
        '<div class="fr e1"><h4><i class="fr-i">①</i>' + esc(p.name) + ' · ' + esc(lastTf ? lastTf.project : '无已完成治疗') + '</h4>' +
        '<p>' + (lastTf ? '上次治疗：' + lastTf.ts : '该患者暂无已完成治疗记录') + '</p></div>' +
        V.f.select('effect', '效果评估', ['达到预期', '部分达到预期', '未达预期'], { req: 1, value: '部分达到预期' }) +
        V.f.select('reaction', '不良反应', ['无', '轻微（可自行消退）', '需干预'], { value: '无' }) +
        V.f.select('plan', '后续建议', ['建议衔接维护疗程', '继续观察', '调整方案', '结束疗程'], { value: '建议衔接维护疗程' }) +
        V.f.area('note', '评估说明', { ph: '客观描述与医患沟通要点' }) + '</div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '保存评估', cls: 'pri', fn: function (root) {
          var d = V.readForm(root);
          V.addRecord({
            patientId: p.id, type: 'diagnosis', act: '复诊评估',
            data: { assess: { effect: d.effect, reaction: d.reaction, plan: d.plan, note: d.note }, elem: null },
            timeline: '复诊评估：' + d.effect + ' · 后续建议 ' + d.plan
          });
          if (d.reaction === '需干预') {
            V.aiInsight({ patientId: p.id, type: 'risk', act: '生成风险发现', text: '复诊发现需干预不良反应：' + (d.note || '见评估记录'), confidence: 0.85 });
          }
          if (d.plan === '建议衔接维护疗程') {
            V.aiInsight({ patientId: p.id, type: 'timing', act: '识别复购窗口', text: '复诊评估建议衔接维护疗程，已标记复购时机', confidence: 0.77 });
          }
          V.save(); V.closeModal(); V.toast('复诊评估已保存（records + timeline）', 'ok'); V.rerender();
        }
      }]
    });
  };
})();
