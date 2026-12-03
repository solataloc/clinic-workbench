/* ============================================================
   75_patient.js · 患者端移动视图（Rev4 新功能 4）

   形态：三工作台之外的手机外框浮层（#mpWrap），渲染在 #main 之外。
        桌面红线「每屏主操作 ≤2 / 每屏实心主色 ≤2」是为工作台定的，
        对移动视图没有意义，所以本模块刻意不进 #main，也就不占这两个名额。

   数据同源：只读 V.MOCKDB（patients / appointments / orders / cards /
        authz / reminders / efficacy / fuPlans / followups），
        不新增存储键、不另立说明、不复制一份演示数据。

   子标签状态只放内存 V.PT.seg，不进 hash —— 改 hash 结构会破坏
   #role/mod/pid 的既有语义，并让 26 屏路由断言全部要重写。
   ============================================================ */
(function () {
  'use strict';
  var V = (window.__V9 = window.__V9 || {});

  /* ---------------- 0. 状态 ---------------- */
  V.PT = V.PT || {};
  /* 底部 Tab：6 个视图。与桌面导航红线（12/7/7）无关 ——
     它是移动视图内部的分段，不是工作台导航项。 */
  V.PT.TABS = [
    { k: 'home', t: '首页' },
    { k: 'plan', t: '我的方案' },
    { k: 'eff', t: '疗效对比' },
    { k: 'fu', t: '随访待办' },
    { k: 'msg', t: '消息' },
    { k: 'me', t: '我的' }
  ];
  V.PT.seg = 'home';
  V.PT.cur = null;

  /* ---------------- 1. 取数（视图只消费，不再各自过滤） ---------------- */
  V.ptAll = function () { return V.MOCKDB.patients || []; };

  /* 演示患者打分：优先选「一眼能看出产品价值」的那位。
     硬编码某个 pid 会在种子变化时静默失效（打开就是空白首页），所以按数据实算。
     权重体现重要性：有排期 > 有随访计划 > 有消息 > 有卡券/疗效/授权。 */
  V.ptScore = function (p) {
    var s = 0;
    if (V.ptNextAppt(p.id)) s += 4;
    if (V.fuPlansOf(p.id).length) s += 3;
    if (V.ptMsgs(p.id).length) s += 2;
    if (V.ptCards(p.id).length) s += 1;
    if (V.effOf(p.id).length) s += 1;
    if (V.ptAuthz(p.id).length) s += 1;
    return s;
  };
  /* 当前演示患者。指定的人不存在时自动回落，保证任何时刻都有内容可渲染。
     回落顺序：数据最全的一位 → 第一个人 → null。 */
  V.ptCur = function () {
    var list = V.ptAll(), hit = null;
    list.forEach(function (p) { if (p.id === V.PT.cur) hit = p; });
    if (hit) return hit;
    var pick = null, best = -1;
    list.forEach(function (p) {
      var s = V.ptScore(p);
      if (s > best) { best = s; pick = p; }
    });
    pick = pick || list[0] || null;
    V.PT.cur = pick ? pick.id : null;
    return pick;
  };
  V.ptCards = function (pid) {
    return (V.MOCKDB.cards || []).filter(function (c) { return c.patientId === pid; });
  };
  V.ptAuthz = function (pid) {
    return (V.MOCKDB.authz || []).filter(function (a) { return a.patientId === pid; });
  };
  /* 提醒记录即「消息」：同一条数据在咨询师台是触达留痕，在患者端是收件箱 */
  V.ptMsgs = function (pid) {
    return (V.MOCKDB.reminders || []).filter(function (r) { return r.patientId === pid; })
      .sort(function (a, b) { return String(b.ts).localeCompare(String(a.ts)); });
  };
  /* 下次预约：今天及以后、未取消，按日期+时间取最近一条 */
  V.ptNextAppt = function (pid) {
    var hit = (V.MOCKDB.appointments || []).filter(function (a) {
      return a.patientId === pid && a.status !== 'cancelled' &&
        String(a.date).slice(0, 10) >= V.TODAY;
    });
    hit.sort(function (a, b) {
      return (String(a.date) + a.startTime).localeCompare(String(b.date) + b.startTime);
    });
    return hit[0] || null;
  };
  /* 随访场景码 → 中文（复用常量表，不在本文件另写一份对照） */
  V.ptScene = function (k) {
    var t = k;
    V.FU_SCENES.forEach(function (s) { if (s.k === k) t = s.t; });
    return t;
  };

  /* ---------------- 2. 渲染小件 ---------------- */
  V.ptKV = function (k, v) {
    return '<div class="mp-kv"><span>' + V.esc(k) + '</span><b>' + v + '</b></div>';
  };
  V.ptCard = function (title, inner) {
    return '<div class="mp-card"><h3 class="mp-h2">' + V.esc(title) + '</h3>' + inner + '</div>';
  };
  V.ptNone = function (t) { return '<div class="mp-none">' + V.esc(t) + '</div>'; };
  V.ptPlain = function (t) { return '<div class="mp-plain">' + V.esc(t) + '</div>'; };
  /* 行：状态点 + 主副文案 + 右侧金额/结果 */
  V.ptLi = function (state, main, sub, right) {
    return '<div class="mp-li"><i class="mp-dot" data-s="' + V.esc(state) + '"></i>' +
      '<div><b>' + V.esc(main) + '</b><p class="mp-sub">' + sub + '</p></div>' +
      (right ? '<span class="mp-amt">' + right + '</span>' : '') + '</div>';
  };

  /* ---------------- 3. 六个视图 ---------------- */
  /* 3.1 首页：下次预约 / 待办随访 / 最新消息 */
  V.ptHome = function (p) {
    var out = [], ap = V.ptNextAppt(p.id);
    out.push(V.ptCard('下次预约', ap
      ? V.ptKV('时间', V.esc(V.relDay(ap.date) + ' ' + ap.startTime)) +
        V.ptKV('项目', V.esc(ap.project)) +
        V.ptKV('地点', V.esc(ap.room)) +
        V.ptKV('状态', '<span class="tg ' + (ap.status === 'confirmed' ? 'tg-green' : 'tg-orange') +
          '">' + (ap.status === 'confirmed' ? '已确认' : '待确认') + '</span>')
      : V.ptNone('暂无排期')));

    /* 待办随访：第一条「还有待执行节点」的计划 */
    var nxt = null;
    V.fuPlansOf(p.id).forEach(function (pl) {
      if (nxt) return;
      var st = V.fuPlanStat(pl);
      if (st.next) nxt = { pl: pl, st: st, node: st.next };
    });
    out.push(V.ptCard('待办随访', nxt
      ? V.ptKV('项目', V.esc(nxt.pl.project)) +
        V.ptKV('节点', V.esc(V.ptScene(nxt.node.scene) + ' · ' + V.relDay(nxt.node.ts))) +
        V.ptKV('已完成', V.esc(nxt.st.closed + ' / ' + nxt.st.total + ' 个节点'))
      : V.ptNone('当前没有需要你配合的随访')));

    var msgs = V.ptMsgs(p.id);
    out.push(V.ptCard('最新消息', msgs.length
      ? V.ptLi(msgs[0].status === '已发送' ? 'done' : 'todo', msgs[0].content,
        V.esc(msgs[0].channel) + ' · ' + V.esc(V.relDay(msgs[0].ts)))
      : V.ptNone('暂无新消息')));

    out.push('<div class="mp-act"><button class="mp-bt" data-act="mpGo" data-pid="' +
      V.esc(p.id) + '">在系统中查看</button></div>');
    return out.join('');
  };

  /* 3.2 我的方案：消费记录 + 卡券储值 */
  V.ptPlan = function (p) {
    var out = [], ods = V.getOrdersByPatient(p.id);
    out.push(V.ptCard('消费记录', ods.length ? ods.map(function (o) {
      return V.ptLi(o.status === '已支付' ? 'done' : 'todo',
        (o.items || []).join('、') || '项目',
        V.esc(o.ts) + ' · ' + V.esc(o.method) + ' · ' + V.esc(o.status),
        V.money(o.amount));
    }).join('') : V.ptNone('还没有消费记录')));

    var cs = V.ptCards(p.id);
    out.push(V.ptCard('卡券与储值', cs.length ? cs.map(function (c) {
      return V.ptLi(c.status === '使用中' ? 'todo' : 'done', c.name,
        V.esc(c.kind) + ' · 已用 ' + V.esc(c.used + '/' + c.total) + ' 次 · 有效至 ' +
        V.esc(String(c.expiry).slice(0, 10)),
        V.money(c.balance));
    }).join('') : V.ptNone('暂无卡券')));
    return out.join('');
  };

  /* 3.3 疗效对比：四维分数 + 相对基线的下降幅度（分数越低越好） */
  V.ptEff = function (p) {
    var efs = V.effOf(p.id);
    if (!efs.length) return V.ptCard('疗效对比', V.ptNone('暂无疗效记录'));
    return efs.map(function (ef) {
      var avg = V.effAvgRate(ef), cur = V.effCur(ef), last = V.effLatest(ef);
      var rows = V.EFF_DIMS.map(function (d) {
        var r = V.effDimRate(ef, d.k);
        var cls = r > 0 ? 'mp-good' : r < 0 ? 'mp-bad' : '';
        return V.ptKV(d.t, V.esc(String(ef.base[d.k])) + ' → ' + V.esc(String(cur[d.k])) +
          ' <b class="' + cls + '">' + (r > 0 ? '降' : r < 0 ? '升' : '持平') +
          Math.abs(r) + '%</b>');
      }).join('');
      return V.ptCard(ef.project + ' · 效果变化',
        V.ptKV('平均下降', '<b class="' + (avg > 0 ? 'mp-good' : avg < 0 ? 'mp-bad' : '') + '">' +
          Math.abs(avg) + '%</b>') + rows +
        V.ptPlain('分数越低越好，上面写的是相对术前基线的变化幅度。') +
        (last ? V.ptPlain('最近一次复测：' + V.relDay(last.at))
          : V.ptPlain('还没有复测记录，下次到店会安排。')));
    }).join('');
  };

  /* 3.4 随访待办：计划进度 + 节点清单 */
  V.ptFu = function (p) {
    var plans = V.fuPlansOf(p.id);
    if (!plans.length) return V.ptCard('随访待办', V.ptNone('当前没有随访计划'));
    return plans.map(function (pl) {
      var st = V.fuPlanStat(pl);
      var ns = V.fuNodesOf(pl.id).filter(function (f) { return f.status !== '已取消'; });
      var list = ns.length ? ns.map(function (f) {
        var fl = V.fuNodeFlags(f);
        return V.ptLi(f.status === '已完成' ? 'done' : f.status === '待执行' ? 'todo' : '',
          V.ptScene(f.scene),
          V.esc(f.status) + ' · ' + V.esc(V.relDay(f.ts)) +
          (fl.length ? ' · ' + fl.map(function (k) { return V.fuFlagTag(k); }).join('') : ''));
      }).join('') : V.ptNone('该计划暂无节点');
      return V.ptCard(pl.project + ' 随访',
        V.ptKV('计划状态', V.esc(pl.status)) +
        V.ptKV('完成进度', V.esc(st.closed + ' / ' + st.total + ' 个节点（' + st.pct + '%）')) +
        list);
    }).join('');
  };

  /* 3.5 消息：提醒记录的收件箱视图 */
  V.ptMsg = function (p) {
    var ms = V.ptMsgs(p.id);
    if (!ms.length) return V.ptCard('消息', V.ptNone('暂无消息'));
    return V.ptCard('全部消息', ms.map(function (m) {
      return V.ptLi(m.status === '已发送' ? 'done' : 'todo', m.content,
        V.esc(m.channel) + ' · ' + V.esc(m.status) + ' · ' + V.esc(V.relDay(m.ts)) +
        (m.fail ? ' · ' + V.esc(m.fail) : ''));
    }).join(''));
  };

  /* 3.6 我的：基本信息 + 授权项 */
  V.ptMe = function (p) {
    var out = [];
    out.push(V.ptCard('基本信息',
      V.ptKV('姓名', V.esc(p.name)) +
      V.ptKV('手机', V.esc(String(p.phone).slice(0, 3) + '****' + String(p.phone).slice(-4))) +
      V.ptKV('当前阶段', V.lcTag(p.lifecycle)) +
      V.ptKV('来源', V.esc(p.source)) +
      V.ptKV('标签', V.esc((p.tags || []).join('、') || '—'))));

    var az = V.ptAuthz(p.id);
    var yes = az.filter(function (a) { return a.signed; }).length;
    out.push(V.ptCard('我的授权', az.length
      ? V.ptKV('已签署', V.esc(yes + ' / ' + az.length + ' 项')) + az.map(function (a) {
        return V.ptLi(a.signed ? 'done' : 'todo', a.item,
          a.signed ? '已于 ' + V.esc(V.relDay(a.at)) + ' 签署'
            : '尚未签署，到店时工作人员会当面确认');
      }).join('')
      : V.ptNone('暂无授权记录')));

    out.push('<div class="mp-act"><button class="mp-bt" data-act="mpGo" data-pid="' +
      V.esc(p.id) + '">在系统中查看</button></div>');
    return out.join('');
  };

  /* ---------------- 4. 装配与渲染 ---------------- */
  V.ptBody = function (p) {
    if (!p) return V.ptNone('没有可展示的客户数据');
    if (V.PT.seg === 'plan') return V.ptPlan(p);
    if (V.PT.seg === 'eff') return V.ptEff(p);
    if (V.PT.seg === 'fu') return V.ptFu(p);
    if (V.PT.seg === 'msg') return V.ptMsg(p);
    if (V.PT.seg === 'me') return V.ptMe(p);
    return V.ptHome(p);
  };

  V.ptRender = function () {
    var wrap = document.getElementById('mpWrap');
    if (!wrap) return;
    var p = V.ptCur();
    var t = document.getElementById('mpTitle');
    if (t) t.textContent = p ? (p.name + ' · 患者端') : '患者端';

    var pick = document.getElementById('mpPick');
    if (pick) {
      pick.innerHTML = V.ptAll().map(function (x) {
        return '<button class="mp-pk"' + (p && x.id === p.id ? ' data-on="1"' : '') +
          ' data-act="mpPk" data-pid="' + V.esc(x.id) + '">' + V.esc(x.name) + '</button>';
      }).join('');
    }

    var bd = document.getElementById('mpBody');
    if (bd) bd.innerHTML = V.ptBody(p);

    var tb = document.getElementById('mpTab');
    if (tb) {
      tb.innerHTML = V.PT.TABS.map(function (x) {
        return '<button class="mp-tab"' + (x.k === V.PT.seg ? ' data-on="1"' : '') +
          ' data-act="mpTab" data-k="' + x.k + '">' + V.esc(x.t) + '</button>';
      }).join('');
    }

    /* 手机内所有 [data-act] 必须在这里自己绑：它在 #main 之外，
       而探针的死按钮扫描只覆盖 #main 与 .tb。
       bindActs 自带 __b 幂等标记，重复调用不会重复绑定。 */
    V.bindActs(wrap);
  };

  /* ---------------- 5. 开合 ---------------- */
  V.ptIsOpen = function () {
    var w = document.getElementById('mpWrap');
    return !!w && !w.hasAttribute('hidden');
  };
  V.ptOpen = function () {
    var w = document.getElementById('mpWrap');
    if (!w) return;
    V.ptCur();
    V.ptRender();
    w.removeAttribute('hidden');
  };
  V.ptClose = function () {
    var w = document.getElementById('mpWrap');
    if (w) w.setAttribute('hidden', 'hidden');
  };
  V.ptSet = function (k) {
    var hit = false;
    V.PT.TABS.forEach(function (x) { if (x.k === k) hit = true; });
    V.PT.seg = hit ? k : 'home';
    V.ptRender();
  };
  V.ptPickPatient = function (pid) {
    V.PT.cur = pid;
    V.ptRender();
  };

  /* ---------------- 6. 动作 ---------------- */
  V.ACTS.mpClose = function () { V.ptClose(); };
  V.ACTS.mpTab = function (el) { V.ptSet(el.getAttribute('data-k')); };
  V.ACTS.mpPk = function (el) { V.ptPickPatient(el.getAttribute('data-pid')); };
  /* 出口：患者端只读，任何写入都回工作台由有权限的角色执行 */
  V.ACTS.mpGo = function (el) {
    var pid = el.getAttribute('data-pid');
    var role = V.getRole();
    var canSee = !!(V.VIEWS[role] && V.VIEWS[role].patients) && !!V.scopedPatient(pid);
    V.ptClose();
    if (canSee) {
      V.go('patients', pid);
      V.toast('已切到工作台查看该客户');
    } else {
      V.go('workbench');
      V.toast('当前角色看不到该客户，已回到工作台');
    }
  };

  /* ---------------- 7. 绑定入口（顶栏按钮 / 遮罩 / Esc） ---------------- */
  var tbPt = document.getElementById('tbPt');
  if (tbPt) tbPt.addEventListener('click', function () { V.ptOpen(); });

  var mpWrap = document.getElementById('mpWrap');
  if (mpWrap) {
    /* 点遮罩空白处关闭；点手机本体不关 */
    mpWrap.addEventListener('click', function (e) {
      if (e.target === mpWrap) V.ptClose();
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && V.ptIsOpen()) V.ptClose();
  });
})();
