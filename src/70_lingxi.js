/* ============================================================
   70_lingxi.js · 灵犀（面板四段式，§9.1）
   形态（§3.2 已签字）：不常驻，右下角 56×56 悬浮头像；点击弹出
   420×(100vh-56) 全貌面板（Rev9 §3.2：由屏幕右侧滑入；取代 Rev3 的 400×640 左上弹出）。
   ① 状态区：头像 48×48 + 名字 + 一句话状态
   ② 工作卡区：≤3 条 AI 发现 +「查看更多」（面板内就地展开）
   ③ 任务列表区（Rev3 第 4 轮新增，不计入红线 23）：
      3 个可折叠分组 —— 待完成 / 待处理 / 已完成
      数据来源：tasks（按角色 + 可见患者过滤）· approvals（待处理）· todoDone（勾选留痕）
   ④ 对话区：1 输入框 + 1 发送按钮 + ≤3 快捷指令
   禁止出现：标准流程 / 关键指标 / 业务表格 / Timeline / 完整患者资料
   ============================================================ */
(function () {
  'use strict';
  var V = window.__V9;
  var esc = V.esc;
  V.lxLog = [];
  /* 任务列表分组展开状态（仅会话级，不落盘） */
  V.lxGrp = { todo: 1, ap: 0, done: 0 };

  function stateLine(role) {
    var s = V.stats();
    if (role === 'consultant') {
      var fu = V.MOCKDB.followups.filter(function (f) {
        return f.status === '待执行' && V.visiblePatients().some(function (p) { return p.id === f.patientId; });
      }).length;
      return '今天有 ' + fu + ' 条随访待触达、' + s.visits + ' 个预约';
    }
    if (role === 'doctor') {
      var q = V.visiblePatients().filter(function (p) { return p.lifecycle === 'P4'; }).length;
      return '待诊 ' + q + ' 位，' + (s.alerts || 0) + ' 条风险 / 缺项待看';
    }
    var ap = V.MOCKDB.approvals.filter(function (a) { return a.status === '待处理'; }).length;
    return '待处理 ' + ap + ' 条、需要关注 ' + (s.alerts || 0) + ' 条';
  }

  /* ---------------------------------------------------------------
     近 4 周收款分桶（与院长驾驶舱同源说明：按订单时间落在最近 28 天
     的 7 日窗口分桶，全部由订单数据算出，不写死演示数字）
     --------------------------------------------------------------- */
  function weekSum() {
    var WK = [0, 0, 0, 0];
    V.MOCKDB.orders.forEach(function (o) {
      if (o.status === '待支付' || o.status === '已退款') return;
      var ago = Math.round((new Date(V.TODAY.replace(/-/g, '/'))
        - new Date(String(o.ts).slice(0, 10).replace(/-/g, '/'))) / 86400000);
      if (ago < 0 || ago > 27) return;
      WK[3 - Math.floor(ago / 7)] += o.amount;
    });
    return WK;
  }
  function topProject() {
    var by = {};
    V.MOCKDB.orders.forEach(function (o) {
      if (o.status === '待支付' || o.status === '已退款') return;
      (o.items || []).forEach(function (it) {
        var k = String(it).replace(/（.*?）/g, '').split(' ')[0];
        by[k] = (by[k] || 0) + o.amount / (o.items.length || 1);
      });
    });
    var ks = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; });
    return ks[0] || '—';
  }

  /* ---------------------------------------------------------------
     ③ 任务列表：数据源 = tasks + approvals + todoDone
     --------------------------------------------------------------- */
  function lxKey(role) { return 'lx/' + role; }

  function scopeTasks(role) {
    var pids = V.visiblePatients().map(function (p) { return p.id; });
    return V.MOCKDB.tasks.filter(function (t) {
      if (t.role !== role) return false;
      if (t.patientId && pids.indexOf(t.patientId) < 0) return false;
      return true;
    });
  }

  function lxGroups(role) {
    var all = scopeTasks(role), k = lxKey(role);
    var todo = all.filter(function (t) {
      return t.status !== '已完成' && !V.isTodoDone(k, t.id);
    });
    var done = all.filter(function (t) {
      return t.status === '已完成' || V.isTodoDone(k, t.id);
    });
    var pids = V.visiblePatients().map(function (p) { return p.id; });
    var ap = V.MOCKDB.approvals.filter(function (a) {
      if (a.status !== '待处理') return false;
      if (role === 'director') return true;
      return a.patientId ? pids.indexOf(a.patientId) >= 0 : a.applicant === V.getUid();
    });
    return { todo: todo, ap: ap, done: done };
  }

  function taskRow(t, k, isDone) {
    return '<button class="lx-ti' + (isDone ? ' done' : '') + '" data-act="lxTodo"' +
      ' data-mod="' + esc(k) + '" data-id="' + esc(t.id) + '" data-label="' + esc(t.title) + '">' +
      '<i class="todo"' + (isDone ? ' data-done="1"' : '') + '></i>' +
      '<span class="lx-ti-t">' + esc(t.title) + '</span>' +
      '<em class="lx-ti-m">' + esc(V.relDay(t.due)) + '</em></button>';
  }

  function apRow(a) {
    return '<button class="lx-ti" data-act="lxAp" data-id="' + esc(a.id) + '">' +
      '<i class="lx-dot' + (a.conflict ? ' warn' : '') + '"></i>' +
      '<span class="lx-ti-t">' + esc(a.type + '：' + (a.patientId ? V.pName(a.patientId) : '机构级事项')) + '</span>' +
      '<em class="lx-ti-m">' + (a.conflict ? '含信息对不上' : V.relDay(a.ts)) + '</em></button>';
  }

  /* 区级折叠状态（仅会话级，不落盘）。0 = 折叠（默认），1 = 展开。
     与 V.lxGrp（组级）互不影响：区折叠时组状态保留，展开后回到原样。 */
  V.lxFold = { ai: 0, task: 0 };

  /* 折叠区外壳。k 同时是状态键与 data-k（供 lxTodo 定位计数节点） */
  function foldHTML(k, title, badge, body) {
    var open = !!V.lxFold[k];
    return '<div class="lx-fold" data-open="' + (open ? '1' : '0') + '">' +
      '<button class="lx-fold-h" data-act="lxFold" data-k="' + k + '">' +
      '<i class="lx-caret"></i><span>' + title + '</span><b>' + badge + '</b>' +
      '<span class="sp"></span><em class="lx-fold-x">' + (open ? '收起' : '展开') + '</em></button>' +
      '<div class="lx-fold-b">' + body + '</div></div>';
  }

  function grpHTML(g, title, n, body) {
    var open = !!V.lxGrp[g];
    return '<div class="lx-grp" data-open="' + (open ? '1' : '0') + '">' +
      '<button class="lx-grp-h" data-act="lxTg" data-g="' + g + '">' +
      '<i class="lx-caret"></i><span>' + title + '</span><b>' + n + '</b>' +
      '<span class="sp"></span><em class="lx-grp-x">' + (open ? '收起' : '展开') + '</em></button>' +
      '<div class="lx-grp-b">' + body + '</div></div>';
  }

  function tasksHTML(role) {
    var g = lxGroups(role), k = lxKey(role);
    var todoB = g.todo.length
      ? g.todo.map(function (t) { return taskRow(t, k, false); }).join('')
      : '<div class="lx-tip">暂无待完成任务，勾选即完成</div>';
    var apB = g.ap.length
      ? g.ap.map(apRow).join('')
      : '<div class="lx-tip">暂无待处理事项</div>';
    var doneB = g.done.length
      ? g.done.map(function (t) { return taskRow(t, k, true); }).join('')
      : '<div class="lx-tip">暂无已完成，勾选上面的待完成即会归入这里</div>';
    return foldHTML('task', '任务列表', '共 ' + (g.todo.length + g.ap.length + g.done.length) + ' 项',
      grpHTML('todo', '待完成', g.todo.length, todoB) +
      grpHTML('ap', '待处理', g.ap.length, apB) +
      grpHTML('done', '已完成', g.done.length, doneB));
  }

  /* 每角色 3 条主卡（真实数据驱动，不写死文案） */
  function cards(role) {
    var out = [];
    if (role === 'consultant') {
      var p1 = V.visiblePatients().filter(function (p) { return V.lcSi(p.lifecycle) === 3; })[0];
      out.push({
        t: '沟通建议', i: '①', cls: 'e1',
        d: p1 ? (p1.name + ' 已到方案沟通阶段，建议先确认预期再谈报价') : '暂无处于方案沟通的客户',
        cf: 0.71, act: p1 ? { k: 'c360', pid: p1.id, t: '进入 360' } : null
      });
      var f1 = V.MOCKDB.followups.filter(function (f) {
        return f.status === '待执行' && V.visiblePatients().some(function (p) { return p.id === f.patientId; });
      })[0];
      out.push({
        t: '随访提醒', i: '②', cls: 'e2',
        d: f1 ? (V.pName(f1.patientId) + ' ' + V.fuScene(f1.scene) + ' 待触达') : '当前无待触达随访',
        cf: 0.83, act: f1 ? { k: 'cFuRun', id: f1.id, t: '执行随访' } : null
      });
      var p2 = V.visiblePatients().filter(function (p) { return (p.tags || []).indexOf('价格敏感') >= 0; })[0];
      out.push({
        t: '话术建议', i: '③', cls: 'e3',
        d: p2 ? (p2.name + ' 属价格敏感型，建议先讲价值锚点再报价') : '暂无需调整话术的客户',
        cf: 0.64, act: p2 ? { k: 'cFollowup', pid: p2.id, t: '生成话术' } : null
      });
    } else if (role === 'doctor') {
      var q = V.visiblePatients().filter(function (p) { return p.lifecycle === 'P4'; })[0];
      out.push({
        t: '临床辅助', i: '①', cls: 'e1',
        d: q ? (q.name + ' 待治疗，' + (V.getRecordsByPatient(q.id).filter(function (r) { return r.type === 'exam'; }).length) + ' 项检查可参考') : '暂无待诊患者',
        cf: 0.76, act: q ? { k: 'dPreop', pid: q.id, t: '手术前检查' } : null
      });
      var r1 = V.MOCKDB.aiInsights.filter(function (i) {
        return i.type === 'risk' && i.status === '待确认' && V.visiblePatients().some(function (p) { return p.id === i.patientId; });
      })[0];
      out.push({
        t: '风险提示', i: '②', cls: 'e2',
        d: r1 ? r1.text : '当前无未处理风险',
        cf: r1 ? r1.confidence : 0.6, act: r1 ? { k: 'c360', pid: r1.patientId, t: '查看患者' } : null
      });
      var g1 = V.MOCKDB.aiInsights.filter(function (i) {
        return i.type === 'gap' && V.visiblePatients().some(function (p) { return p.id === i.patientId; });
      })[0];
      out.push({
        t: '缺项提醒', i: '③', cls: 'e3',
        d: g1 ? g1.text : '术前条件齐备',
        cf: g1 ? g1.confidence : 0.55, act: g1 ? { k: 'c360', pid: g1.patientId, t: '补录缺项' } : null
      });
    } else {
      var WK = weekSum();
      var dlt = WK[2] ? Math.round((WK[3] - WK[2]) / WK[2] * 1000) / 10 : 0;
      out.push({
        t: '经营发现', i: '①', cls: 'e1',
        d: '本周收款 ' + V.money(WK[3]) + '，较上周 ' + (dlt >= 0 ? '+' : '') + dlt + '%，项目贡献最高为' + topProject(),
        cf: 0.8, act: { k: 'lxGo', mod: 'cockpit', t: '看驾驶舱' }
      });
      var ap = V.MOCKDB.approvals.filter(function (a) { return a.status === '待处理'; })[0];
      out.push({
        t: '审批提醒', i: '②', cls: 'e2',
        d: ap ? (ap.type + '：' + ap.reason + (ap.conflict ? '（含信息对不上，不可通过）' : '')) : '暂无待处理',
        cf: 0.88, act: ap ? { k: 'mApproval', id: ap.id, t: '去审批' } : null
      });
      var cp = V.MOCKDB.compliance.filter(function (c) { return c.status !== '已办结'; })[0];
      out.push({
        t: '合规风险', i: '③', cls: 'e3',
        d: cp ? (cp.title + '（' + cp.level + '风险 · ' + cp.status + '）') : '合规项均已办结',
        cf: 0.74, act: cp ? { k: 'lxGo', mod: 'compliance', t: '去处理' } : null
      });
    }
    return out.slice(0, 3);
  }
  V.lxCards = cards;

  /* 查看更多内容（每角色不同，§9.1） */
  function moreHTML(role) {
    var inner = '';
    if (role === 'consultant') {
      var win = V.visiblePatients().filter(function (p) { return V.lcSi(p.lifecycle) >= 6; });
      inner = '<div class="cd-n" style="margin-bottom:8px">复购窗口（P6–P8）</div>' +
        (win.length ? win.map(function (p) {
          return '<div class="lx-card"><h5>' + esc(p.name) + ' <span class="cd-n">' + p.lifecycle + '</span></h5>' +
            '<p>已进入维护期，可衔接维护疗程</p><div class="lx-m"><span class="sp"></span>' +
            '<button class="bt" data-act="c360" data-pid="' + p.id + '">查看</button></div></div>';
        }).join('') : '<div class="f12 muted">暂无进入复购窗口的客户</div>');
    } else if (role === 'doctor') {
      var ab = V.MOCKDB.records.filter(function (r) {
        return r.type === 'exam' && V.visiblePatients().some(function (p) { return p.id === r.patientId; });
      });
      inner = '<div class="cd-n" style="margin-bottom:8px">检查异常</div>' +
        (ab.length ? ab.map(function (r) {
          return '<div class="lx-card"><h5>' + esc(V.pName(r.patientId)) + ' <span class="cd-n">' + (V.EXAM_KIND[r.examType] || '') + '</span></h5>' +
            '<p>' + esc((r.data && r.data.finding) || '—') + '</p><div class="lx-m"><span class="sp"></span>' +
            '<button class="bt" data-act="c360" data-pid="' + r.patientId + '">查看</button></div></div>';
        }).join('') : '<div class="f12 muted">暂无检查异常</div>');
    } else {
      var al = V.MOCKDB.aiInsights.filter(function (i) { return i.status === '待确认'; });
      inner = '<div class="cd-n" style="margin-bottom:8px">提醒</div>' +
        (al.length ? al.map(function (i) {
          return '<div class="lx-card"><h5>' + esc(V.pName(i.patientId)) + ' <span class="cd-n">' + (i.type === 'risk' ? '风险' : i.type === 'gap' ? '缺项' : i.type) + '</span></h5>' +
            '<p>' + esc(i.text) + '</p><div class="lx-m"><span class="sp"></span>' +
            '<button class="bt" data-act="mAlert" data-id="' + i.id + '">处理</button></div></div>';
        }).join('') : '<div class="f12 muted">暂无提醒</div>');
    }
    return inner;
  }

  /* ============================================================
     lingxiHTML —— 面板外壳（① 状态 / ② 工作卡 / ③ 任务列表 / ④ 对话）
     ============================================================ */
  /* AI 建议三态区（Rev4 功能2）：只列待确认，最多 2 条，避免面板过长。
     面板内严禁用表格（探针断言 #popover 内 table 数为 0）；动作就地更新。 */
  function aiSecHTML() {
    var all = V.aiPending();
    var pend = all.slice(0, 2);
    return foldHTML('ai', 'AI 建议', all.length ? all.length + ' 条待确认' : '暂无待确认',
      pend.length ? V.aiList(pend) : '<div class="ai-none">当前没有待确认的建议</div>');
  }

  V.lingxiHTML = function () {
    var role = V.getRole(), u = V.currentUser();
    var cs = cards(role);
    /* ① 状态区 */
    var head = '<div class="lx-hd">' +
      '<span class="lx-av">灵</span>' +
      '<div><b>灵犀</b><span>' + esc(stateLine(role)) + '</span></div>' +
      '<span class="sp"></span><span class="lx-live"><i></i>在线</span></div>';
    /* ② 工作卡区（≤3 条） */
    var body = '<div class="lx-body"><div class="lx-sec">AI 发现<span class="lx-x"></span>' +
      '<button data-act="lxMore" data-pp="1">查看更多</button></div>' +
      cs.map(function (c) {
        return '<div class="lx-card"><h5><i class="fr-i ' + c.cls + '" style="background:var(--blue)">' + c.i + '</i>' + esc(c.t) + '</h5>' +
          '<p>' + esc(c.d) + '</p>' +
          '<div class="lx-m"><span class="lx-cf"><i style="width:' + Math.round(c.cf * 100) + '%"></i></span>' +
          '<span>' + Math.round(c.cf * 100) + '%</span><span class="sp"></span>' +
          (c.act ? '<button class="bt" data-act="' + c.act.k + '"' +
            (c.act.pid ? ' data-pid="' + c.act.pid + '"' : '') + (c.act.id ? ' data-id="' + c.act.id + '"' : '') +
            (c.act.mod ? ' data-mod="' + c.act.mod + '"' : '') + '>' + esc(c.act.t) + '</button>' : '') +
          '</div></div>';
      }).join('') +
      aiSecHTML() +
      /* ③ 任务列表区（不计入红线 23） */
      tasksHTML(role) + '</div>';
    /* ④ 对话区 */
    var quick = V.LX_QUICK[role].slice(0, 3).map(function (q) {
      return '<button data-act="lxAsk" data-q="' + esc(q) + '">' + esc(q) + '</button>';
    }).join('');
    var log = V.lxLog.slice(-4).map(function (m) {
      return '<div class="lx-msg ' + m.role + '">' + (m.role === 'a' ? '<b>灵犀：</b>' : '') +
        esc(m.text).replace(/\n/g, '<br>') + '</div>';
    }).join('');
    var foot = '<div class="lx-ft">' +
      (log ? '<div class="lx-msg-wrap" style="max-height:170px;overflow-y:auto;margin-bottom:8px">' + log + '</div>' : '') +
      '<div class="lx-quick">' + quick + '</div>' +
      '<div class="lx-in"><input id="lxInput" placeholder="问灵犀…" maxlength="80">' +
      '<button class="go" data-act="lxSend" title="发送">→</button></div></div>';
    return head + body + foot;
  };

  /* ============================================================
     动作
     ============================================================ */
  V.ACTS.lxGo = function (el) { V.go(el.getAttribute('data-mod')); V.closePopover(); };
  V.ACTS.lxMore = function () {
    var box = document.querySelector('#popover .lx-body');
    if (!box) return;
    var role = V.getRole();
    /* 就地展开：不再另开 popover —— 两者共用 #popover，会把面板本身顶掉 */
    box.innerHTML = '<div class="lx-sec">' + esc(V.LX_MORE[role]) + '<span class="lx-x"></span>' +
      '<button data-act="lxBack">收起</button></div>' + moreHTML(role);
    V.bindActs(box);
  };
  V.ACTS.lxBack = function () { V.openLxPanel(false); };

  /* 任务列表：折叠切换
     ⚠️ 必须就地改属性，不能调 renderLxPanel() 整面板重画：
        重画会把「被点击的这个节点」从 #popover 里摘下来，
        而 80_ui.js 的文档级「点外部即关闭」判定是 pp.contains(e.target)，
        节点一脱离就误判为点了外部，直接 closePopover() 把面板清空。
        （通用 popover 的按钮靠 data-pp 豁免；灵犀面板内的按钮没有这个豁免。） */
  V.ACTS.lxTg = function (el) {
    var g = el.getAttribute('data-g');
    V.lxGrp[g] = V.lxGrp[g] ? 0 : 1;
    var box = el.closest('.lx-grp');
    if (!box) return;
    box.setAttribute('data-open', V.lxGrp[g] ? '1' : '0');
    var x = box.querySelector('.lx-grp-x');
    if (x) x.textContent = V.lxGrp[g] ? '收起' : '展开';
  };
  /* 折叠区（AI 建议 / 任务列表）整体折叠 —— 同样必须就地改属性。
     理由与 lxTg 一致：重建 DOM 会让被点节点脱离 #popover，
     触发 80_ui.js 的「点外部即关闭」判定，面板自己关掉。 */
  V.ACTS.lxFold = function (el) {
    var k = el.getAttribute('data-k');
    V.lxFold[k] = V.lxFold[k] ? 0 : 1;
    var box = el.closest('.lx-fold');
    if (!box) return;
    box.setAttribute('data-open', V.lxFold[k] ? '1' : '0');
    var x = box.querySelector('.lx-fold-x');
    if (x) x.textContent = V.lxFold[k] ? '收起' : '展开';
  };

  /* 任务列表：勾选完成（复用 todoDone 机制，带操作日志留痕）
     同样就地搬移行（待完成 ⇄ 已完成），不整面板重画 —— 理由见上。 */
  V.ACTS.lxTodo = function (el) {
    var now = V.toggleTodo(el.getAttribute('data-mod'), el.getAttribute('data-id'),
      el.getAttribute('data-label') || '');
    var boxes = document.querySelectorAll('#popover .lx-grp-b');
    if (boxes.length < 3) return;
    var bTodo = boxes[0], bAp = boxes[1], bDone = boxes[2];

    function setTip(b, txt) {
      var t = b.querySelector('.lx-tip');
      if (t) t.remove();
      if (!b.querySelector('.lx-ti')) {
        t = document.createElement('div');
        t.className = 'lx-tip';
        t.textContent = txt;
        b.appendChild(t);
      }
    }
    var bx = el.querySelector('.todo');
    el.classList.toggle('done', now);
    if (bx) { if (now) bx.setAttribute('data-done', '1'); else bx.removeAttribute('data-done'); }
    if (now) bDone.insertBefore(el, bDone.firstChild);
    else {
      var first = bTodo.querySelector('.lx-ti');
      if (first) bTodo.insertBefore(el, first); else bTodo.appendChild(el);
    }
    setTip(bTodo, '暂无待完成任务，勾选即完成');
    setTip(bDone, '暂无已完成，勾选上面的待完成即会归入这里');

    /* 分组计数 + 顶部合计 */
    var heads = document.querySelectorAll('#popover .lx-grp-h');
    var nT = bTodo.querySelectorAll('.lx-ti').length;
    var nA = bAp.querySelectorAll('.lx-ti').length;
    var nD = bDone.querySelectorAll('.lx-ti').length;
    if (heads[0]) heads[0].querySelector('b').textContent = nT;
    if (heads[2]) heads[2].querySelector('b').textContent = nD;
    var total = document.querySelector('#popover .lx-fold-h[data-k="task"] b');
    if (total) total.textContent = '共 ' + (nT + nA + nD) + ' 项';
  };
  /* 任务列表：待处理 → 定位到审批模块（审批权在院长） */
  V.ACTS.lxAp = function () {
    V.closeLxPanel();
    if (V.getRole() === 'director') { V.go('todos'); V.toast('已定位到待处理列表', 'ok'); }
    else V.toast('审批由院长处理，已为你定位到「待办中心」', 'warn');
  };

  /* ============================================================
     全貌面板开关（Rev9 §3.2：由屏幕右侧滑入，420 × calc(100vh-56)，贴右 z-index 220）
     ============================================================ */
  V.isLxPanelOpen = function () {
    var pp = document.getElementById('popover');
    return pp.getAttribute('data-lx') === '1' && pp.classList.contains('on');
  };
  V.openLxPanel = function (doFocus) {
    var pp = document.getElementById('popover');
    pp.setAttribute('data-lx', '1');
    pp.innerHTML = V.lingxiHTML();
    /* Rev9 §3.2：右侧固定滑入。位置/尺寸由 .pp[data-lx="1"] 的 CSS 决定，
       不再按头像坐标算 left/top（旧版 400×640 左弹）。
       顺带清掉通用浮层（openPopover）可能残留的行内定位。 */
    pp.style.left = ''; pp.style.top = ''; pp.style.width = '';
    pp.classList.add('on');
    V.bindActs(pp);
    if (doFocus) { var i = document.getElementById('lxInput'); if (i) i.focus(); }
  };
  V.closeLxPanel = function () { if (V.isLxPanelOpen()) V.closePopover(); };
  V.toggleLxPanel = function () { if (V.isLxPanelOpen()) V.closeLxPanel(); else V.openLxPanel(true); };
  /* 角色切换 / 路由变化时：开着就重画，关着不动（不抢焦点） */
  V.renderLxPanel = function () { if (V.isLxPanelOpen()) V.openLxPanel(false); };
  V.ACTS.lxPanel = function () { V.toggleLxPanel(); };

  /* ============================================================
     问答：角色 × 关键词矩阵（Rev5 改造 4）
     设计原则：
       ① 只回答本岗位能做的事，不越权 —— 医生问审批会明确回「无审批权限」
       ② 回应 = 1 行标题 + 真实数据明细 + 1 行建议，数据全部取自 MOCKDB，不编造
       ③ 首字符统一语义：📋 清单 · 📊 指标 · ⚠️ 风险 · 📝 话术 · 🔔 提醒
       ④ 具体分支在前、泛化分支（待办/今天）下沉到兜底前：
          否则「今天有哪些待处理」会被「今天」抢走（Rev4 已踩）
     ============================================================ */
  function say(a) { return a.join('\n'); }
  var SEQ = ['① ', '② ', '③ ', '④ '];
  function seg(pid) { return pid ? V.pName(pid) : '机构级事项'; }

  /* 泛化分支：待办 / 今天（三台共用，故抽出来避免三份拷贝走形） */
  function todoReply(role) {
    var g = lxGroups(role), rows = [];
    g.todo.slice(0, 2).forEach(function (t) {
      rows.push(SEQ[rows.length] + '待完成 · ' + t.title + ' · ' + V.relDay(t.due));
    });
    if (g.ap.length) {
      rows.push(SEQ[rows.length] + '待处理 · ' + g.ap.length + ' 条（' +
        g.ap.slice(0, 2).map(function (a) { return a.type; }).join('、') + '）');
    }
    if (!rows.length) rows.push('· 暂无待处理事项');
    return say(['📋 今天待办：待完成 ' + g.todo.length + ' 项 / 待处理 ' + g.ap.length +
      ' 项 / 已完成 ' + g.done.length + ' 项']
      .concat(rows, ['建议：面板「任务列表」里可以直接勾选，勾选会写入操作记录。']));
  }

  function answer(q) {
    var role = V.getRole(), m = V.MOCKDB, s = V.stats();
    var pids = V.visiblePatients().map(function (p) { return p.id; });
    var mine = function (pid) { return pids.indexOf(pid) >= 0; };

    /* ==================== 咨询师 ==================== */
    if (role === 'consultant') {
      /* 话术必须排在「跟进/随访」之前：「随访话术」同时含「随访」 */
      if (/话术/.test(q)) {
        var sens = V.visiblePatients().filter(function (p) {
          return (p.tags || []).indexOf('价格敏感') >= 0;
        })[0];
        var f0 = m.followups.filter(function (f) {
          return f.status === '待执行' && mine(f.patientId);
        })[0];
        var me = V.currentUser() || {};
        return say(['📝 参考话术：',
          '「' + (f0 ? V.pName(f0.patientId) : 'XX') + ' 您好，我是澜栖医美的 ' + (me.name || '顾问') +
            '。您手术后第 ' + (f0 ? f0.day : 'N') + ' 天了，想跟您确认一下恢复情况……」',
          '· 结构：先确认体验感受 → 再说改善情况 → 最后才提下一步',
          '· 用词：修复 / 改善 / 维护 / 复评（不用绝对化表述）',
          sens ? '· 本次对象：' + sens.name + '（价格敏感，先讲价值锚点）'
               : '· 当前无价格敏感客户，可按通用模板调整',
          '建议：手术后 3 天内先只问感受，不要带任何项目名。']);
      }
      /* 排除含「风险/缺项/异常」的问法：「客户风险」应落到下面的风险分支，
         不能因为含「客户」就被跟进分支抢走（与「随访话术」同理）。 */
      if (/跟进|客户|触达/.test(q) && !/风险|缺项|异常/.test(q)) {
        var fus = m.followups.filter(function (f) {
          return f.status === '待执行' && mine(f.patientId);
        }).sort(function (a, b) { return a.ts.localeCompare(b.ts); });
        var unpaid = m.orders.filter(function (o) {
          return o.status === '待支付' && mine(o.patientId);
        });
        var plan = V.visiblePatients().filter(function (p) { return V.lcSi(p.lifecycle) === 3; })[0];
        var r1 = [];
        fus.slice(0, 2).forEach(function (f) {
          r1.push(SEQ[r1.length] + V.pName(f.patientId) + ' · ' + V.fuScene(f.scene) + ' 待触达');
        });
        unpaid.slice(0, 1).forEach(function (o) {
          r1.push(SEQ[r1.length] + V.pName(o.patientId) + ' · 待收款 ' + V.money(o.amount));
        });
        if (plan) r1.push(SEQ[r1.length] + plan.name + ' · 方案确认跟进');
        var n1 = fus.length + unpaid.length + (plan ? 1 : 0);
        if (!r1.length) r1.push('· 当前没有待跟进的客户');
        return say(['📋 今天有 ' + n1 + ' 位客户需要跟进：']
          .concat(r1, ['建议按「手术后优先 → 待收款 → 方案确认」顺序触达。']));
      }
      if (/风险|缺项|异常/.test(q)) {
        var rc = V.visiblePatients().filter(function (p) { return !!p.risk; });
        var al = m.aiInsights.filter(function (i) {
          return i.status === '待确认' && (i.type === 'risk' || i.type === 'gap') && mine(i.patientId);
        });
        var r2 = [];
        rc.slice(0, 2).forEach(function (p) {
          r2.push(SEQ[r2.length] + p.name + ' · ' + (p.risk === 'high' ? '高' : '中') + '风险 · ' +
            V.lcSt7(p.lifecycle));
        });
        al.forEach(function (i) {
          if (r2.length >= 4) return;
          r2.push(SEQ[r2.length] + V.pName(i.patientId) + ' · ' +
            (i.type === 'risk' ? '风险' : '缺项') + ' · ' + i.text);
        });
        if (!r2.length) r2.push('· 当前没有风险或缺项待处理');
        return say(['⚠️ 有 ' + (rc.length + al.length) + ' 位客户需要关注：']
          .concat(r2, ['建议：优先处理高风险，以及阻断手术前检查的那一条。']));
      }
      if (/复购|窗口/.test(q)) {
        var w = V.visiblePatients().filter(function (p) { return V.lcSi(p.lifecycle) >= 6; });
        var r3 = [];
        w.slice(0, 4).forEach(function (p) {
          var tf = V.getTreatmentsByPatient(p.id)[0];
          var last = tf ? String(tf.ts) : String(p.createdAt);
          var ago = Math.round((new Date(V.TODAY.replace(/-/g, '/')) -
            new Date(last.slice(0, 10).replace(/-/g, '/'))) / 86400000);
          r3.push(SEQ[r3.length] + p.name + ' · 上次治疗 ' + (tf ? tf.project : '—') + '，距今 ' + ago + ' 天');
        });
        if (!r3.length) r3.push('· 当前没有进入复购窗口的客户');
        return say(['🔔 有 ' + w.length + ' 位客户进入复购窗口：']
          .concat(r3, ['建议：3–6 个月是维护疗程的自然衔接窗口，用「复评」切入而不是「推销」。']));
      }
      if (/待办|任务|今天|该做什么/.test(q)) return todoReply(role);
    }

    /* ==================== 医生 ==================== */
    else if (role === 'doctor') {
      if (/待处理|审批/.test(q)) {
        return say(['（医生无审批权限）',
          '审批由院长处理；你提交的事项可在「待办中心」查看处理进度。',
          '当前分配给你的待办 ' + lxGroups('doctor').todo.length + ' 项。']);
      }
      if (/缺项/.test(q)) {
        var q4 = V.visiblePatients().filter(function (p) { return p.lifecycle === 'P4'; });
        var r4 = [], n4 = 0;
        q4.forEach(function (p) {
          var rec = V.getRecordsByPatient(p.id), miss = [];
          if (!rec.some(function (r) { return r.type === 'exam'; })) miss.push('术前检查');
          if (!rec.some(function (r) { return r.type === 'consent'; })) miss.push('同意书');
          if (!miss.length) return;
          n4 += 1;
          if (r4.length < 4) r4.push(SEQ[r4.length] + p.name + ' · 缺 ' + miss.join(' / '));
        });
        if (!r4.length) r4.push('· 待诊患者术前条件齐备');
        return say(['📋 有 ' + n4 + ' 位患者术前检查缺项：']
          .concat(r4, ['建议：缺项未补齐不要排期，先催资料或补录。']));
      }
      if (/风险|异常/.test(q)) {
        var al2 = m.aiInsights.filter(function (i) {
          return i.status === '待确认' && (i.type === 'risk' || i.type === 'gap') && mine(i.patientId);
        });
        var r5 = al2.slice(0, 4).map(function (i, i2) {
          return SEQ[i2] + V.pName(i.patientId) + ' · ' + (i.type === 'risk' ? '风险' : '缺项') +
            ' · ' + i.text + '（可信度 ' + Math.round(i.confidence * 100) + '%）';
        });
        if (!r5.length) r5.push('· 当前没有需关注的异常');
        return say(['⚠️ 有 ' + al2.length + ' 位患者需关注：']
          .concat(r5, ['建议：先处理阻断手术前检查的那条，其余按可信度从高到低排。']));
      }
      if (/待诊|患者|排队|接诊|今天|待办|任务|该做什么/.test(q)) {
        var q5 = V.visiblePatients().filter(function (p) { return p.lifecycle === 'P4'; });
        var r6 = [];
        q5.forEach(function (p) {
          if (r6.length >= 4) return;
          var rec = V.getRecordsByPatient(p.id);
          var ok = rec.some(function (r) { return r.type === 'consent'; }) &&
                   rec.some(function (r) { return r.type === 'exam'; });
          var tf = V.getTreatmentsByPatient(p.id).filter(function (t) { return t.stage === '待排期'; })[0];
          r6.push(SEQ[r6.length] + p.name + ' · ' + p.lifecycle + ' · ' + (tf ? tf.project : '—') +
            ' · 术前条件 ' + (ok ? '已签' : '未签（需催）'));
        });
        if (!r6.length) r6.push('· 当前没有待治疗患者');
        var arrived = q5.filter(function (p) { return p.inConsult; }).length;
        return say(['📋 今天有 ' + q5.length + ' 位待诊患者：']
          .concat(r6, ['已到店 ' + arrived + ' 位，待到店 ' + (q5.length - arrived) + ' 位。',
            '建议：术前条件未签的先催资料，不要直接排期。']));
      }
    }

    /* ==================== 院长 ==================== */
    else {
      if (/待处理|审批/.test(q)) {
        var gap = lxGroups('director').ap;
        var cf = gap.filter(function (a) { return a.conflict; });
        if (!gap.length) {
          return say(['📋 待处理：0 条', '· 当前没有待处理事项',
            '建议：下属提交后会自动出现在这里。']);
        }
        var r7 = gap.slice(0, 4).map(function (a, i3) {
          return SEQ[i3] + a.type + ' · ' + seg(a.patientId) +
            (a.amount ? ' · ' + V.money(a.amount) : '');
        });
        return say(['📋 有 ' + gap.length + ' 项待处理：']
          .concat(r7, ['其中 ' + cf.length + ' 项存在信息对不上（只能暂缓处理）。',
            '建议：含信息对不上的不可直接通过，需先修正数据或暂缓处理。']));
      }
      if (/合规|执业证书|有效期/.test(q)) {
        var cp = m.compliance.filter(function (c) { return c.status !== '已办结'; });
        var r8 = cp.slice(0, 4).map(function (c, i4) {
          return SEQ[i4] + c.level + '等级 · ' + c.title + ' · ' + c.status +
            ' · 截止 ' + V.relDay(c.due);
        });
        if (!r8.length) r8.push('· 合规项均已办结');
        return say(['📋 有 ' + cp.length + ' 项合规待办：']
          .concat(r8, ['建议：高风险项优先，执业证书有效期类需提前 30 天启动续期。']));
      }
      if (/经营|收入|收款|指标|本周|业绩/.test(q)) {
        var WK = weekSum();
        var dlt = WK[2] ? Math.round((WK[3] - WK[2]) / WK[2] * 1000) / 10 : 0;
        return say(['📊 本周关键指标：',
          '· 累计收款 ' + V.money(s.paid) + '（已支付 + 已分期）',
          '· 待收款 ' + V.money(s.pending),
          '· 本周收款 ' + V.money(WK[3]) + '，比上期 ' + (dlt >= 0 ? '+' : '') + dlt + '%',
          '· 在治客户 ' + s.inTreat + ' 人 · 待处理 ' + s.approvals + ' 条 · 需要关注 ' + s.alerts + ' 条',
          '· 项目贡献最高：' + topProject(),
          '建议：详细拆分在「经营驾驶舱」，指标卡点开可看客户明细。']);
      }
      if (/风险|提醒|异常/.test(q)) {
        var al3 = m.aiInsights.filter(function (i) { return i.status === '待确认'; });
        var r9 = al3.slice(0, 4).map(function (i, i5) {
          return SEQ[i5] + (i.type === 'risk' ? '风险' : i.type === 'gap' ? '缺项' : '提示') +
            ' · ' + V.pName(i.patientId) + ' · ' + i.text;
        });
        if (!r9.length) r9.push('· 当前没有需要关注');
        return say(['⚠️ 有 ' + al3.length + ' 条需要关注：']
          .concat(r9, ['建议：优先处理高风险，缺项类催办后自动回填。']));
      }
      if (/待办|任务|今天|该做什么/.test(q)) return todoReply(role);
    }

    /* ==================== 兜底 ==================== */
    return say(['我可以帮你查：待跟进客户 / 风险与缺项 / 待处理 / 经营指标 / 待诊队列 / 合规项',
      '也可以直接点下面的快捷指令。']);
  }
  V.lxAnswer = answer;

  /* 演示处理中态：真人点击先出「正在分析…」，320ms 后落问答。
     处理中只写 DOM、不动 V.lxLog —— 异步窗口内不产生
     「问已落库、答未落库」的半截数据。
     合成点击（闸门 el.click()，isTrusted=false）直接同步落库，与改造前一致。 */
  function lxCommit(q) {
    V.lxLog.push({ role: 'u', text: q });
    V.lxLog.push({ role: 'a', text: answer(q) });
    V.MOCKDB.aiActions.unshift({ id: V.uid('aa'), patientId: V.ctx.pid || null, act: '灵犀问答：' + q.slice(0, 20), ts: V.ts(), by: V.getUid() });
    V.save();
    V.renderLxPanel();
  }
  function lxThink(q, ev) {
    if (!(ev && ev.isTrusted)) { lxCommit(q); return; }
    var box = document.querySelector('#popover .lx-body');
    if (box) box.insertAdjacentHTML('beforeend', '<div class="lx-msg a" id="lxThink"><b>灵犀：</b>正在分析…</div>');
    setTimeout(function () { lxCommit(q); }, 320);
  }
  V.ACTS.lxSend = function (el, ev) {
    var i = document.getElementById('lxInput');
    var q = (i && i.value || '').trim();
    if (!q) return V.toast('请输入内容', 'warn');
    lxThink(q, ev);
  };
  V.ACTS.lxAsk = function (el, ev) {
    lxThink(el.getAttribute('data-q'), ev);
  };
})();
