/* ============================================================
   80_ui.js · 界面基础设施
   Toast / Modal / Drawer(四层) / Popover / 表单 / 动作委托 / 路由 / 导航 / 多检查项目
   红线 15：每屏主操作 ≤2 —— 由 renderMain 强制截断，页面自己写不出第 3 个
   ============================================================ */
(function () {
  'use strict';
  var V = (window.__V9 = window.__V9 || {});
  var $ = V.$, $$ = V.$$, esc = V.esc;
  var MAIN_MAX_ACTIONS = 2;

  /* ================= 1. Toast ================= */
  V.toast = function (msg, kind) {
    var w = document.getElementById('toastWrap');
    var d = document.createElement('div');
    d.className = 'ts' + (kind ? ' ' + kind : '');
    d.textContent = msg;
    w.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, kind === 'err' ? 4000 : 2500);
  };

  /* ================= 2. 表单助手 ================= */
  V.f = {
    field: function (name, label, inner, opt) {
      opt = opt || {};
      return '<div class="fm-f"><label class="fm-l" for="f_' + name + '">' + esc(label) +
        (opt.req ? ' <i class="req">*</i>' : '') +
        (opt.tip ? '<span class="fm-tip">' + esc(opt.tip) + '</span>' : '') +
        '</label>' + inner + '<div class="fm-e" data-err="' + name + '"></div></div>';
    },
    text: function (name, label, opt) {
      opt = opt || {};
      return V.f.field(name, label, '<input type="' + (opt.type || 'text') + '" name="' + name +
        '" id="f_' + name + '" value="' + esc(opt.value === undefined ? '' : opt.value) +
        '" placeholder="' + esc(opt.ph || '') + '"' + (opt.attr || '') + '>', opt);
    },
    select: function (name, label, opts, opt) {
      opt = opt || {};
      var o = opts.map(function (x) {
        var val = typeof x === 'string' ? x : x.v, tx = typeof x === 'string' ? x : x.t;
        return '<option value="' + esc(val) + '"' + (val === opt.value ? ' selected' : '') + '>' + esc(tx) + '</option>';
      }).join('');
      return V.f.field(name, label, '<select name="' + name + '" id="f_' + name + '">' +
        (opt.ph ? '<option value="">' + esc(opt.ph) + '</option>' : '') + o + '</select>', opt);
    },
    area: function (name, label, opt) {
      opt = opt || {};
      return V.f.field(name, label, '<textarea name="' + name + '" id="f_' + name +
        '" placeholder="' + esc(opt.ph || '') + '">' + esc(opt.value || '') + '</textarea>', opt);
    }
  };
  V.readForm = function (root) {
    var out = {};
    $$('[name]', root).forEach(function (el) { out[el.getAttribute('name')] = (el.value || '').trim(); });
    return out;
  };
  V.applyErrors = function (root, errors) {
    $$('.fm-e', root).forEach(function (e) { e.textContent = ''; });
    $$('input,select,textarea', root).forEach(function (e) { e.classList.remove('bad'); });
    Object.keys(errors || {}).forEach(function (k) {
      var e = $('[data-err="' + k + '"]', root);
      if (e) e.textContent = errors[k];
      var i = $('[name="' + k + '"]', root);
      if (i) i.classList.add('bad');
    });
  };

  /* ================= 演示处理中态 ================= */
  /* 真实点击后 200–500ms 内必须有可见反馈，否则演示时像「点了没反应」。
     判据用 e.isTrusted：无头闸门（探针 / 布局 / 审计）一律走 el.click()
     合成事件，isTrusted=false → 走原来的同步分支，行为与改造前等价；
     只有真人点击才走这 260ms 的处理中态。
     __busy 既做重入保护，也顺手把「连点两下提交两次」堵住（幂等）。 */
  V.BUSY_MS = 260;
  V.busyRun = function (btn, fn) {
    if (!btn || btn.__busy) return;
    btn.__busy = 1;
    var raw = btn.innerHTML;
    var w = btn.offsetWidth;
    btn.disabled = true;
    if (w) btn.style.minWidth = w + 'px';
    btn.textContent = '处理中…';
    setTimeout(function () {
      btn.innerHTML = raw;
      btn.style.minWidth = '';
      btn.disabled = false;
      btn.__busy = 0;
      fn();
    }, V.BUSY_MS);
  };

  /* ================= 3. Modal ================= */
  V.openModal = function (o) {
    V._mbox = o;
    var box = document.getElementById('modalBox');
    var btns = (o.buttons || []).map(function (b, i) {
      return '<button class="bt lg ' + (b.cls || '') + '" data-mb="' + i + '">' + esc(b.t) + '</button>';
    }).join('');
    box.style.width = (o.width || 540) + 'px';
    box.innerHTML =
      '<div class="md-h">' + esc(o.title || '') + '<button class="md-x" data-mb="close">✕</button></div>' +
      '<div class="md-b" id="mdBody">' + (o.body || '') + '</div>' +
      (btns ? '<div class="md-f"><span class="sp"></span>' + btns + '</div>' : '');
    document.getElementById('modalWrap').classList.add('on');
    V.bindActs(box);
    if (o.mount) o.mount($('#mdBody'));
  };
  V.closeModal = function () {
    document.getElementById('modalWrap').classList.remove('on');
    document.getElementById('modalBox').innerHTML = '';
    V._mbox = null;
  };
  document.getElementById('modalWrap').addEventListener('click', function (e) {
    if (e.target === this) V.closeModal();
  });
  document.getElementById('modalBox').addEventListener('click', function (e) {
    var b = e.target.closest('[data-mb]');
    if (!b) return;
    var k = b.getAttribute('data-mb');
    if (k === 'close') { V.closeModal(); return; }
    var fn = V._mbox && V._mbox.buttons && V._mbox.buttons[parseInt(k, 10)];
    if (!fn || !fn.fn) return;
    /* 主/危险按钮给处理中态；合成点击（闸门）走原路径 */
    if (e.isTrusted && /\b(pri|dgr)\b/.test(b.className)) {
      V.busyRun(b, function () { fn.fn($('#mdBody'), V._mbox); });
      return;
    }
    fn.fn($('#mdBody'), V._mbox);
  });

  /* 确认框 */
  V.confirm = function (o) {
    V.openModal({
      title: o.title || '请确认', width: o.width || 460,
      body: '<div class="f13" style="line-height:1.7">' + (o.body || '') + '</div>',
      buttons: [
        { t: o.cancelText || '取消', fn: function () { V.closeModal(); if (o.onCancel) o.onCancel(); } },
        { t: o.okText || '确认', cls: o.danger ? 'dgr' : 'pri', fn: function () { V.closeModal(); o.onOk && o.onOk(); } }
      ]
    });
  };

  /* ================= 4. Drawer（四层：Header / Context / MainTask / Secondary，Footer） ================= */
  V.openDrawer = function (o) {
    V._dwo = o;
    document.getElementById('dwTitle').textContent = o.title || '';
    var tag = document.getElementById('dwTag');
    if (o.tag) { tag.hidden = false; tag.className = 'tg ' + (o.tagCls || 'tg-gray'); tag.textContent = o.tag; }
    else tag.hidden = true;

    var body = '';
    if (o.ctx) body += '<div class="dw-ctx">' + o.ctx + '</div>';
    body += '<div class="dw-main"><div class="dw-main-h">' + esc(o.mainTitle || '当前任务') + '</div>' + (o.main || '') + '</div>';
    (o.secondary || []).forEach(function (s, i) {
      body += '<div class="dw-sec" data-open="' + (s.open ? 1 : 0) + '">' +
        '<div class="dw-sec-h" data-dwsec="' + i + '"><span class="dw-caret">▶</span><span>' + esc(s.t) + '</span>' +
        '<span class="sp"></span><span class="cd-n">' + esc(s.hint || '') + '</span></div>' +
        '<div class="dw-sec-b">' + (s.body || '') + '</div></div>';
    });
    document.getElementById('dwBody').innerHTML = body;
    /* 抽屉内部允许写 data-act，必须绑定 —— 不绑就是「画得出、点不动」的死按钮。
       探针的死按钮闸门只扫 #main 与 .tb，扫不到抽屉，所以这里漏了不会被自动发现。 */
    V.bindActs(document.getElementById('dwBody'));

    var foot = (o.buttons || []).map(function (b, i) {
      return '<button class="bt lg ' + (b.cls || '') + '" data-dwb="' + i + '"' + (b.dis ? ' disabled' : '') + '>' + esc(b.t) + '</button>';
    }).join('');
    document.getElementById('dwFoot').innerHTML = '<span class="sp"></span>' + foot;

    document.getElementById('mask').classList.add('on');
    document.getElementById('drawer').classList.add('on');
    if (o.mount) o.mount($('#dwBody'));
  };
  V.closeDrawer = function () {
    document.getElementById('mask').classList.remove('on');
    document.getElementById('drawer').classList.remove('on');
    V._dwo = null;
  };
  document.getElementById('dwClose').addEventListener('click', function () { V.closeDrawer(); });
  document.getElementById('mask').addEventListener('click', function () { V.closeDrawer(); });
  document.getElementById('dwFoot').addEventListener('click', function (e) {
    var b = e.target.closest('[data-dwb]');
    if (!b) return;
    var fn = V._dwo && V._dwo.buttons && V._dwo.buttons[parseInt(b.getAttribute('data-dwb'), 10)];
    if (!fn || !fn.fn) return;
    if (e.isTrusted && /\b(pri|dgr)\b/.test(b.className)) {
      V.busyRun(b, function () { fn.fn($('#dwBody'), V._dwo); });
      return;
    }
    fn.fn($('#dwBody'), V._dwo);
  });
  document.getElementById('dwBody').addEventListener('click', function (e) {
    var h = e.target.closest('[data-dwsec]');
    if (!h) return;
    var sec = h.parentNode, i = h.getAttribute('data-dwsec');
    var open = sec.getAttribute('data-open') === '1';
    /* 红线 21：Secondary 同时最多 1 个展开 */
    $$('.dw-sec[data-open="1"]', document.getElementById('dwBody')).forEach(function (s) {
      if (s !== sec) s.setAttribute('data-open', '0');
    });
    sec.setAttribute('data-open', open ? '0' : '1');
  });

  /* ================= 5. Popover ================= */
  V.openPopover = function (anchor, html, w) {
    var pp = document.getElementById('popover');
    /* 通用 popover 与灵犀面板共用 #popover：进来先摘掉面板标记（§3.4 专属样式） */
    pp.removeAttribute('data-lx');
    /* 同理摘掉「身份浮层」标记：共用容器，上一个浮层的身份状态不能留给下一个 */
    V._idPop = null;
    pp.innerHTML = html;
    pp.style.width = (w || 300) + 'px';
    pp.classList.add('on');
    var r = anchor ? anchor.getBoundingClientRect() : { left: 300, top: 100, bottom: 140 };
    var left = Math.max(12, Math.min(r.left, window.innerWidth - (w || 300) - 14));
    var top = r.bottom + 7;
    if (top + 240 > window.innerHeight) top = Math.max(12, r.top - 250);
    pp.style.left = left + 'px';
    pp.style.top = top + 'px';
    V.bindActs(pp);
  };
  V.closePopover = function () {
    var pp = document.getElementById('popover');
    pp.classList.remove('on');
    pp.innerHTML = '';
    pp.removeAttribute('data-lx');
  };
  document.addEventListener('click', function (e) {
    var pp = document.getElementById('popover');
    if (!pp.classList.contains('on')) return;
    /* 就地更新会把被点的节点 replaceChild 掉，事件冒泡到 document 时
       e.target 已脱离 DOM —— 此时 pp.contains(e.target) 恒为 false，
       会被误判成「点了面板外」，面板被自己点出来的更新关掉。
       判据：目标已不在文档里 = 这次点击被面板内部消费了。 */
    if (!document.contains(e.target)) return;
    if (pp.contains(e.target)) return;
    if (e.target.closest('[data-pp]')) return;
    V.closePopover();
  });

  /* ================= 6. 动作委托 ================= */
  /* 容器已在 30_core 预置：此处绝不能整体覆盖，否则会抹掉 40/50/60/70 已挂上的动作 */
  V.bindActs = function (root) {
    /* $$ 是 root.querySelectorAll，不含 root 自身。灵犀悬浮头像把 data-act 写在
       按钮本体上（bindActs(#lxFab)），不补 root 就一个都匹配不到 -> 点了没反应。 */
    var actEls = $$('[data-act]', root);
    if (root && root.nodeType === 1 && root.matches('[data-act]')) actEls.unshift(root);
    actEls.forEach(function (el) {
      if (el.__b) return;
      el.__b = 1;
      el.addEventListener('click', function (ev) {
        var actName = el.getAttribute('data-act');
        var fn = V.ACTS[actName];
        if (!fn) {
          /* 静默失败必须留痕：界面上有这个按钮却没人接，巡检要能抓到 */
          window.__V9_DEADACTS = window.__V9_DEADACTS || [];
          if (window.__V9_DEADACTS.indexOf(actName) < 0) window.__V9_DEADACTS.push(actName);
          console.warn('[V9] 未注册动作：' + actName);
          return;
        }
        ev.preventDefault();
        fn(el, ev);
      });
    });
    $$('[data-cmp]', root).forEach(function (el) {
      if (el.__c) return;
      el.__c = 1;
      var box = el.closest('.cmp');
      function upd() {
        var p = parseInt(el.value, 10);
        var a = $('.cmp-a', box), l = $('.cmp-line', box), h = $('.cmp-h', box);
        if (a) a.style.clipPath = 'inset(0 ' + (100 - p) + '% 0 0)';
        if (l) l.style.left = p + '%';
        if (h) h.style.left = p + '%';
      }
      el.addEventListener('input', upd);
      upd();
    });
  };

  /* ================= 7. 路由 ================= */
  V.ctx = { mod: 'workbench', pid: null };

  /* ================= 7.5 模块内子标签（Rev4） =================
     状态只放内存：改 hash 结构会破坏 #role/mod/pid 的既有语义，
     并让 26 屏路由断言全部要重写 —— 收益不值这个回归风险。 */
  V.SEG = {};
  /* 归一化选中项：传入值非法时回落到第一个，并把结果写回，保证多次渲染一致 */
  V.segPick = function (mod, seg, list) {
    var ok = false;
    list.forEach(function (t) { if (t.k === seg) ok = true; });
    var cur = ok ? seg : list[0].k;
    V.SEG[mod] = cur;
    return cur;
  };
  V.tabsHTML = function (list, cur, mod) {
    return '<div class="tabs">' + list.map(function (t) {
      return '<button class="tab' + (t.k === cur ? ' on' : '') + '"' +
        ' data-act="seg" data-mod="' + mod + '" data-k="' + t.k + '">' +
        esc(t.t) + (t.n ? '<i class="tab-n' + (t.warn ? ' tab-warn' : '') + '">' + t.n + '</i>' : '') +
        '</button>';
    }).join('') + '</div>';
  };
  V.ACTS.seg = function (el) {
    var mod = el.getAttribute('data-mod');
    V.SEG[mod] = el.getAttribute('data-k');
    V.renderMain(V.getRole(), mod, V.ctx.pid);
  };
  V.parseHash = function () {
    var parts = String(location.hash || '').replace(/^#/, '').split('/');
    var role = V.ROLES.indexOf(parts[0]) >= 0 ? parts[0] : V.getRole();
    return { role: role, mod: parts[1] || 'workbench', pid: parts[2] || null };
  };
  V.go = function (mod, pid) {
    var h = '#' + V.getRole() + '/' + mod + (pid ? '/' + pid : '');
    if (location.hash === h) V.onHash();
    else location.hash = h;
  };
  V.onHash = function () {
    var r = V.parseHash();
    if (V.ROLES.indexOf(r.role) < 0) { location.hash = '#consultant/workbench'; return; }
    /* 锁定 = 硬约束：地址栏里写别的角色也不认，就地改写回锁定角色 */
    if (V.MOCKDB.session.locked && r.role !== V.getRole()) {
      location.hash = '#' + V.getRole() + '/workbench';
      return;
    }
    if (r.role !== V.getRole()) {
      var from = V.getRole();
      V.MOCKDB.session.role = r.role;
      V.MOCKDB.session.uid = V.firstUserOfRole(r.role);
      V.MOCKDB.session.at = V.ts();
      V.PERSIST.saveSession();
      /* 只在「人在页面上操作」时留痕。启动时按地址栏恢复现场不算一次切换，
         否则每次刷新都会凭空多一条「切换角色」记录。 */
      if (!V._booting) {
        V.audit('切换角色', V.ROLE_CN[from] + ' → ' + V.ROLE_CN[r.role], V.getUid());
        V.save();
      }
    }
    /* 越权拦截 */
    if (!V.guardRoute(r.role, r.mod)) {
      V.denyAccess(r.mod);
      location.hash = '#' + r.role + '/workbench';
      return;
    }
    V.ctx.mod = r.mod;
    V.ctx.pid = r.pid;
    V.closePopover();
    V.renderShell();
    V.renderMain(r.role, r.mod, r.pid);
  };

  /* ================= 8. 外壳渲染（顶栏 / 导航 / 灵犀） ================= */
  V.navHTML = function (role) {
    /* Rev7 改造 2：4 分组 + 每项前置 16px 线条图标（V.NAV_ICON）+ 右侧角标，
       整块换成「上层滚动列表 (.nv-list) + 下层常驻用户卡 (.nv-user)」两段式。
       模板产出的是 #nav 的完整 innerHTML —— 因为 renderShell 走的是 innerHTML 赋值，
       只在外面写死 .nv-user 会在第一次渲染时被整段抹掉（用户卡消失）。 */
    var u = V.currentUser();
    var h = '<div class="nv-list">';
    (V.NAV[role] || []).forEach(function (g) {
      h += '<div class="nv-grp">' + esc(g.g) + '</div>';
      g.items.forEach(function (it) {
        var n = (it.n && V.BADGE[it.n]) ? V.BADGE[it.n]() : null;
        var ic = V.NAV_ICON[it.k] || '';
        h += '<button class="nv-item" data-mod="' + it.k + '"' +
          (V.ctx.mod === it.k ? ' data-on="1"' : '') + '>' +
          '<span class="nv-i">' + (ic ?
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"' +
            ' stroke-linecap="round" stroke-linejoin="round">' + ic + '</svg>' : '') +
          '</span>' +
          '<span class="nv-t">' + esc(it.t) + '</span>' +
          (n ? '<span class="nv-badge">' + n + '</span>' : '') + '</button>';
      });
    });
    h += '</div>';
    h += '<div class="nv-user"><div class="nv-user-ava">' +
      esc(u ? u.name.slice(0, 1) : '—') + '</div><div class="nv-user-i">' +
      '<div class="nv-user-n">' + esc(u ? u.name : '—') + '</div>' +
      '<div class="nv-user-r">' + esc(u ? (u.dept + ' · ' + V.ROLE_CN[role]) : '—') +
      '</div></div></div>';
    return h;
  };
  /* 徽标容器已在 30_core.js 预置（`V.BADGE = V.BADGE || {}`），这里**不能**再写
     `V.BADGE = {}` —— 40/50/60 是在加载期就 `V.BADGE.badgeXxx = …` 的，
     组装顺序里它们排在 80_ui.js 之前，整体覆盖会把那些方法一次性清空。
     实测症状：三台左导航的计数徽标全部消失（#nav .nv-badge 数量恒为 0），
     而页面不报错、闸门全绿 —— 已由 _static_refs.py 上锁防复发。 */
  V.BADGE = V.BADGE || {};
  V.renderShell = function () {
    var role = V.getRole(), u = V.currentUser();
    document.getElementById('tbRole').textContent = V.ROLE_CN[role];
    document.getElementById('tbDot').setAttribute('data-r', role);
    document.getElementById('tbUser').textContent = u ? (u.name + ' · ' + u.dept) : '—';
    document.getElementById('tbTime').textContent = V.TODAY + ' ' + V.nowHM();
    /* Rev7 改造 4：顶栏自动关联 ---------------------------------------------------
       ① 铃铛角标 = 本角色待处理数；为 0 时隐藏而不是显示 "0" ——
          「0 条」和「没有」在视觉上是两件事，挂着 0 会让人以为系统坏了。
       ② 头像取姓名首字，与左导航用户卡同源（V.currentUser），三处不会打架。
       ③ 搜索框清空：搜索的作用域就是「当前这一屏」，换屏即失效才符合
          placeholder 的承诺；否则会出现「跳到新页面却只剩几行」的莫名现象。 */
    var bn = document.getElementById('tbBellN');
    if (bn) {
      var bc = V.tbBellCount(role);
      bn.hidden = !(bc > 0);
      bn.textContent = bc > 99 ? '99+' : String(bc);
    }
    var av = document.getElementById('tbAva');
    if (av) av.textContent = u ? u.name.slice(0, 1) : '林';
    var sq = document.getElementById('tbSearch');
    if (sq && sq.value) { sq.value = ''; V.tbFilter(''); }
    $$('#tbSw button').forEach(function (b) {
      if (b.getAttribute('data-role') === role) b.setAttribute('data-on', '1');
      else b.removeAttribute('data-on');
    });
    var lk = document.getElementById('tbLock');
    var locked = !!V.MOCKDB.session.locked;
    lk.textContent = locked ? '已锁定角色' : '锁定角色';
    /* 锁定是「状态」不是「主操作」：浅色主色即可，别占掉同屏主操作名额 */
    lk.className = 'bt' + (locked ? ' tint' : '');
    document.getElementById('nav').innerHTML = V.navHTML(role);
    V.bindActs(document.getElementById('nav'));
    /* 顶栏图标（设置 / 铃铛）走既有派发器：bindActs 不含 root，
       故传 .tb 容器整段扫一遍，一次绑定后自带 __b 幂等标记。 */
    V.bindActs(document.querySelector('.tb'));
    /* 灵犀已改悬浮：头像常驻在骨架里，这里只做绑定 + 面板同步 */
    V.bindActs(document.getElementById('lxFab'));
    if (typeof V.renderLxPanel === 'function') V.renderLxPanel();
  };
  document.getElementById('nav').addEventListener('click', function (e) {
    var b = e.target.closest('.nv-item');
    if (!b) return;
    V.go(b.getAttribute('data-mod'));
    /* Rev8：窄屏下点完导航项要顺手收起抽屉，否则内容被自己挡着 */
    if (V.isNarrow()) V.navDrawer(false);
  });
  $$('#tbSw button').forEach(function (b) {
    b.addEventListener('click', function () { V.setRole(b.getAttribute('data-role')); });
  });
  /* Rev7 改造 4/10：顶栏搜索 —— 输入即过滤当前屏；Esc 先吞掉再清空。
     stopPropagation 是必需的：90_boot 在 document 上挂了「Esc 分类关闭浮层」，
     不拦住就会连带把抽屉 / 灵犀面板一起关掉，一次 Esc 关两层。 */
  var tbSearchEl = document.getElementById('tbSearch');
  if (tbSearchEl) {
    tbSearchEl.addEventListener('input', function () { V.tbFilter(tbSearchEl.value); });
    tbSearchEl.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        tbSearchEl.value = '';
        V.tbFilter('');
        tbSearchEl.blur();
      }
    });
  }
  document.getElementById('tbLock').addEventListener('click', function () {
    var s = V.MOCKDB.session;
    s.locked = !s.locked;
    s.by = V.getUid(); s.at = V.ts();
    V.PERSIST.saveSession();
    V.audit('角色锁定', (s.locked ? '开启锁定' : '关闭锁定') + '（' + V.ROLE_CN[s.role] + '）', V.getUid());
    V.save();
    V.toast(s.locked
      ? '已锁定「' + V.ROLE_CN[s.role] + '」· 刷新或分享链接都保持这个角色'
      : '已取消锁定 · 之后按链接里的角色打开', s.locked ? 'ok' : '');
    V.renderShell();
  });

  /* ================= 9. 主区渲染（主操作硬截断 ≤2） ================= */
  V.renderMain = function (role, mod, pid) {
    var fn = (V.VIEWS[role] || {})[mod];
    var main = document.getElementById('main');
    if (!fn) {
      main.innerHTML = '<div class="empty"><b>·</b>该模块尚未实现</div>';
      return;
    }
    /* 视图函数第二个参数 = 当前子标签；视图在返回值里回传 o.seg 供高亮 */
    var o = fn(pid, V.SEG[mod]) || {};
    var acts = (o.actions || []).slice(0, MAIN_MAX_ACTIONS).map(function (a, i) {
      return '<button class="bt ' + (a.cls || (i === 0 ? 'pri' : '')) + '" data-act="' + a.k + '"' +
        (a.attr || '') + '>' + esc(a.t) + '</button>';
    }).join('');
    var segBar = (o.tabs && o.tabs.length)
      ? V.tabsHTML(o.tabs, o.seg || V.SEG[mod], mod) : '';
    main.innerHTML =
      '<div class="mn-hd"><div><h1>' + esc(o.title || V.modTitle(role, mod)) + '</h1>' +
      '<p>' + esc(o.desc || (V.modGroup(role, mod) + ' · ' + V.ROLE_CN[role])) + '</p></div>' +
      '<span class="sp"></span><div class="mn-act">' + acts + '</div></div>' +
      segBar + (o.body || '');
    V.bindActs(main);
    /* 局部重渲染（如 AI 卡采纳后只刷 #main）不会走 renderShell，
       此时搜索框里还留着关键词，但行节点已是新 DOM —— 必须重新应用一次，
       否则会出现「输入框有词、列表却没过滤」的假状态。 */
    var tsEl = document.getElementById('tbSearch');
    if (tsEl && tsEl.value) V.tbFilter(tsEl.value);
    if (o.mount) o.mount(main);
  };
  V.rerender = function () {
    V.renderShell();
    var r = V.parseHash();
    V.renderMain(r.role, r.mod, r.pid);
  };
  /* V.VIEWS 已在 30_core 预置（40/50/60 加载期即注册各自视图表） */
  V.MAIN_MAX_ACTIONS = MAIN_MAX_ACTIONS;

  /* ================= 10. 复用片段 ================= */
  V.lcBar = function (lc) {
    var n = V.lcSi(lc), h = '<span class="lc">';
    V.LC8.forEach(function (x, i) {
      var on = (i + 1) <= n;
      h += '<i class="lc-p"' + (on ? ' data-on="1"' : '') + (i + 1 === n - 1 ? ' data-dn="1"' : '') + '></i>';
    });
    return h + '<span class="lc-t">' + lc + ' ' + V.lcSt7(lc) + '</span></span>';
  };
  /* Rev11：电话属敏感字段，必须走 V.mask —— 这里是 11 处抽屉/页眉的共用出口，
     漏掉它等于权限表里 f_phone 对医生设 false 也没用（探针实测抓到过一次）。 */
  V.patientLine = function (p, role) {
    if (!p) return '';
    var c = V.getConsultantById(p.consultantId), d = V.getDoctorById(p.doctorId);
    return '<b class="f13">' + esc(p.name) + '</b>' +
      '<span class="tg tg-line">' + p.id + '</span>' +
      '<span class="tg tg-line">' + esc(V.mask('f_phone', p.phone, role)) + '</span>' +
      V.lcTag(p.lifecycle) +
      (p.risk ? '<span class="tg ' + (p.risk === 'high' ? 'tg-red' : 'tg-orange') + '">风险 ' + (p.risk === 'high' ? '高' : '中') + '</span>' : '') +
      '<span class="cd-n">咨询师 ' + esc(c ? c.name : '—') + ' · 主诊 ' + esc(d ? d.name : '未分配') + '</span>';
  };
  V.todoBox = function (mod, id, done) {
    return '<button class="todo" data-act="todo" data-mod="' + mod + '" data-id="' + id + '"' +
      (done ? ' data-done="1"' : '') + ' title="标记完成">✓</button>';
  };
  V.empty = function (txt) { return '<div class="empty"><b>·</b>' + esc(txt) + '</div>'; };
  V.AFTERRENDER = [];

  /* ================= 11. 图像检查（多检查项目） ================= */
  V.mmState = { type: '全部', dim: '历史对比' };
  function imgTag(key) {
    var im = V.IMG[key], meta = V.IMG_META[key] || { w: 300, h: 300 };
    if (!im || !im.data) {
      return '<div class="mm-miss" style="aspect-ratio:' + meta.w + '/' + meta.h + '">' +
        esc(meta.label || '图像') + '<br>素材待生成</div>';
    }
    return '<img src="' + im.data + '" alt="' + esc(meta.label || key) + '">';
  }
  V.mmImgTag = imgTag;

  /* 超声「当前」：皮下层次清晰 + 轻度水肿 */
  V.usSVG = function (kind) {
    var layers = kind === 'now'
      ? [['#f3d9d9', '0-18'], ['#f7e7e7', '18-40'], ['#e8edf3', '40-70'], ['#f5f7fa', '70-100']]
      : [['#e6eef6', '0-18'], ['#eef4f9', '18-40'], ['#e8edf3', '40-70'], ['#f5f7fa', '70-100']];
    var h = '<svg viewBox="0 0 600 300" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="超声切面">';
    h += '<rect x="0" y="0" width="600" height="300" fill="#0f1720"></rect>';
    /* 组织层次 */
    var order = kind === 'now'
      ? [[16, 34, '#e9c9c9'], [50, 26, '#e3b9b9'], [76, 40, '#cfd8e3'], [116, 60, '#5b6b7d'], [176, 90, '#39485a']]
      : [[16, 30, '#dfe9f2'], [46, 24, '#d5e2ee'], [70, 42, '#c8d6e4'], [112, 66, '#66788a'], [178, 92, '#3d4c5e']];
    order.forEach(function (o) {
      h += '<rect x="30" y="' + o[0] + '" width="540" height="' + o[1] + '" rx="7" fill="' + o[2] + '" opacity="' + (kind === 'now' ? '0.92' : '0.85') + '"></rect>';
    });
    /* 回声亮点 */
    var pts = kind === 'now' ? [[120, 40], [240, 62], [360, 52], [470, 44], [180, 96], [420, 100]]
      : [[110, 36], [250, 56], [380, 48], [480, 40]];
    pts.forEach(function (p, i) {
      h += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (kind === 'now' ? 4 : 3) + '" fill="#ffffff" opacity="' + (kind === 'now' ? 0.55 : 0.4) + '"></circle>';
    });
    if (kind === 'now') {
      h += '<rect x="150" y="70" width="260" height="26" rx="13" fill="#f6b0b0" opacity="0.5"></rect>';
      h += '<text x="280" y="88" text-anchor="middle" font-size="12" fill="#7a2626" font-family="sans-serif">皮下轻度水肿区</text>';
    } else {
      h += '<rect x="150" y="66" width="260" height="24" rx="12" fill="#9fd8bd" opacity="0.45"></rect>';
      h += '<text x="280" y="83" text-anchor="middle" font-size="12" fill="#1f5c40" font-family="sans-serif">水肿消退 · 层次连续</text>';
    }
    /* 标尺 */
    h += '<line x1="30" y1="284" x2="570" y2="284" stroke="#5c6b7d" stroke-width="1"></line>';
    [0, 1, 2, 3, 4].forEach(function (i) {
      var x = 30 + i * 135;
      h += '<line x1="' + x + '" y1="284" x2="' + x + '" y2="292" stroke="#5c6b7d" stroke-width="1"></line>';
      h += '<text x="' + x + '" y="272" font-size="11" fill="#8b98a8" font-family="sans-serif">' + (i * 5) + 'mm</text>';
    });
    h += '</svg>';
    return h;
  };

  V.mmHTML = function (pid, compact) {
    var t = V.mmState.type, d = V.mmState.dim;
    var chips = V.EXAM_TYPES.map(function (x) {
      return '<button class="mm-chip" data-act="mmType" data-v="' + x + '"' + (x === t ? ' data-on="1"' : '') + '>' + x + '</button>';
    }).join('');
    var dims = V.CMP_DIMS.map(function (x) {
      return '<button class="mm-chip" data-act="mmDim" data-v="' + x + '"' + (x === d ? ' data-on="1"' : '') + '>' + x + '</button>';
    }).join('');
    var items = V.EXAM.items(t);
    var grid = items.map(function (c) {
      if (c.cmp) {
        var meta = V.IMG_META[c.img] || { w: 600, h: 800 }, hasImg = !!(V.IMG[c.img] && V.IMG[c.img].data);
        var src = hasImg ? V.IMG[c.img].data : '';
        return '<div class="mm-it" style="grid-column:span 2">' +
          '<div class="mm-im" style="aspect-ratio:' + meta.w + '/' + meta.h + '">' +
          (hasImg
            ? '<div class="cmp"><img class="cmp-b" src="' + src + '" alt="原始">' +
            '<img class="cmp-a" src="' + src + '" alt="处理后示意" style="filter:saturate(1.18) contrast(1.06) brightness(1.02)">' +
            '<div class="cmp-line" style="left:50%"></div><div class="cmp-h" style="left:50%">⇄</div>' +
            '<span class="cmp-tag" style="left:8px">原始</span><span class="cmp-tag" style="right:8px">处理后示意</span>' +
            '<input class="cmp-r" type="range" min="0" max="100" value="50" data-cmp="1" aria-label="中线拖动对比"></div>'
            : '<div class="mm-miss" style="aspect-ratio:' + meta.w + '/' + meta.h + '">正面对比图<br>素材待生成</div>') +
          '<span class="mm-wm">演示数据</span></div>' +
          '<div class="mm-cap"><b>' + esc(c.title) + '</b><span class="cd-n">' + c.size + '</span></div></div>';
      }
      if (c.kind === 'svg') {
        return '<div class="mm-it" style="grid-column:span 2">' +
          '<div class="mm-im" style="aspect-ratio:600/300;position:relative">' + V.usSVG(c.img === 'usNow' ? 'now' : 'exp') +
          '<span class="mm-wm">演示数据</span></div>' +
          '<div class="mm-cap"><b>' + esc(c.title) + '</b><span class="cd-n">' + c.size + ' · SVG 绘制</span></div></div>';
      }
      return '<div class="mm-it"><div class="mm-im" style="aspect-ratio:' + c.size.replace('x', '/') + ';position:relative">' +
        imgTag(c.img) + '<span class="mm-wm">演示数据</span></div>' +
        '<div class="mm-cap"><span class="sp">' + esc(c.title) + '</span><span class="tg tg-gray">' + c.pri + '</span></div></div>';
    }).join('');

    return '<div class="cd"><div class="cd-h"><span>图像检查</span>' +
      '<span class="cd-n">' + items.length + ' / ' + V.EXAM.catalog.length + ' 项</span>' +
      '<span class="sp"><\/span></div><div class="cd-b">' +
      '<div class="mm-chips" style="margin-bottom:8px"><span class="cd-n">检查类型</span>' + chips + '</div>' +
      '<div class="mm-chips" style="margin-bottom:12px"><span class="cd-n">对比方面</span>' + dims + '</div>' +
      '<div class="mm-grid">' + (grid || V.empty('该类型下暂无检查项')) + '</div>' +
      '<div class="mm-note" style="margin-top:12px">医学声明：本区图像仅用于沟通演示，<b>仅供参考，不作为诊断依据</b>；当前对比方面为「' + esc(d) + '」，素材为合成演示数据。</div>' +
      '</div></div>';
  };
  V.ACTS.mmType = function (el) {
    V.mmState.type = el.getAttribute('data-v');
    var host = el.closest('.cd');
    if (host) { host.outerHTML = V.mmHTML(V.ctx.pid, true); V.bindActs(document.getElementById('main')); }
  };
  V.ACTS.mmDim = function (el) {
    V.mmState.dim = el.getAttribute('data-v');
    var host = el.closest('.cd');
    if (host) { host.outerHTML = V.mmHTML(V.ctx.pid, true); V.bindActs(document.getElementById('main')); }
  };

  /* ================= 12. 待办打勾（§9.4） ================= */
  V.ACTS.todo = function (el) {
    var mod = el.getAttribute('data-mod'), id = el.getAttribute('data-id');
    var label = el.getAttribute('data-label') || '';
    var now = V.toggleTodo(mod, id, label);
    el.setAttribute('data-done', now ? '1' : '0');
    var tr = el.closest('tr'); if (tr) tr.setAttribute('data-done', now ? '1' : '0');
    var host = el.closest('.cd, .dw-main');
    if (host) { host.removeAttribute('data-todo'); }
    V.toast(now ? '已标记完成并写入留痕' : '已取消完成标记', now ? 'ok' : '');
    V.renderShell();
  };

  /* ================= 13. 响应式：窄屏导航抽屉（Rev8） =================
     ≤991 时左导航脱离文档流改为抽屉，由顶栏汉堡开合；≥992 自动收回，
     避免「窄屏开了抽屉、拉宽窗口后导航悬在内容上」的假状态。
     无死按钮：navToggle 在此注册，_static_refs 闸门扫得到。 */
  V.NAV_BP = 992;
  V.isNarrow = function () { return window.innerWidth < V.NAV_BP; };
  V.navDrawer = function (on) {
    var nv = document.getElementById('nav');
    var mk = document.getElementById('navMask');
    var bt = document.getElementById('tbMenu');
    if (!nv) return;
    if (on) { nv.setAttribute('data-open', '1'); if (mk) mk.classList.add('on'); }
    else { nv.removeAttribute('data-open'); if (mk) mk.classList.remove('on'); }
    if (bt) bt.setAttribute('aria-expanded', on ? 'true' : 'false');
  };
  V.ACTS.navToggle = function () {
    var nv = document.getElementById('nav');
    V.navDrawer(!nv || nv.getAttribute('data-open') !== '1');
  };
  (function () {
    var mk = document.getElementById('navMask');
    /* 元素缺失时不许抛错：IIFE 一旦中断，整个界面基础设施全部失效 */
    if (mk) mk.addEventListener('click', function () { V.navDrawer(false); });
    window.addEventListener('resize', function () { if (!V.isNarrow()) V.navDrawer(false); });
  })();
})();
