/* ============================================================
   90_boot.js · 启动 / 路由绑定 / 自检
   顺序：读业务快照 → 恢复会话（锁定才恢复）→ 校 hash → 渲染 → 自检
   ============================================================ */
(function () {
  'use strict';
  var V = window.__V9;

  /* 顶栏胶囊 → 身份切换（同一角色内的账号切换，用于演示数据隔离） */
  V.ACTS.switchUser = function (el) {
    var uid = el.getAttribute('data-uid');
    var u = V.getUserById(uid);
    if (!u) return;
    V.MOCKDB.session.uid = uid;
    V.PERSIST.saveSession();
    V.audit('切换身份', V.ROLE_CN[u.role] + ' ' + u.name + '（' + uid + '）', uid);
    V.save();
    V.closePopover();
    V.ctx = { mod: V.ctx.mod, pid: null };
    V.toast('已切换为 ' + u.name + '，数据范围随之收窄', 'ok');
    V.rerender();
  };
  /* 身份浮层抽成命名函数：Rev7 改造 4 把顶栏头像也接到同一个入口，
     两处共用一份实现，避免出现「胶囊里能切、头像点了没反应」。 */
  function identityPop(anchor) {
    /* 再点同一个入口 = 收起。配合 data-pp（点自己不会触发全局点外关闭）之后，
       没有这个分支就只剩「点空白处」一条关闭路径了。 */
    var _pp = document.getElementById('popover');
    if (_pp.classList.contains('on') && V._idPop === anchor) {
      V._idPop = null;
      V.closePopover();
      return;
    }
    /* 不在这里写 _idPop：紧接着的 openPopover 会把它清掉，
       身份标记必须等调用之后再写回（见本函数末尾）。 */
    var role = V.getRole();
    var us = V.MOCKDB.users.filter(function (u) { return u.role === role; });
    V.openPopover(anchor,
      '<div class="lx-sec">切换身份 · ' + V.ROLE_CN[role] + '<span class="lx-x"></span>' +
      '<span class="cd-n">' + us.length + ' 个账号</span></div>' +
      us.map(function (u) {
        return '<button class="pick-r" style="width:100%;border:0;background:' + (u.id === V.getUid() ? 'rgba(37,99,235,.10)' : 'transparent') + ';border-radius:6px" ' +
          'data-act="switchUser" data-uid="' + u.id + '">' +
          '<span class="sp" style="text-align:left"><b class="f12">' + V.esc(u.name) + '</b>' +
          '<span class="cd-n" style="display:block">' + V.esc(u.dept) + (u.title ? ' · ' + V.esc(u.title) : '') + '</span></span>' +
          (u.id === V.getUid() ? '<span class="tg tg-blue">当前</span>' : '') + '</button>';
      }).join('') +
      '<div class="mm-note" style="margin-top:8px">数据隔离按账号生效：咨询师只见本人客户，医生只见被分配患者，院长见全院。</div>',
      270);
    /* 收起判据靠这个标记：必须写在 openPopover 之后 ——
       openPopover 会先清空 _idPop（与灵犀面板共用 #popover，
       不能让上一个浮层的身份标记留下来）。写在前头等于给自己设了个
       永假的收起分支，表现为「再点同一个入口只会重画、不会收起」。 */
    V._idPop = anchor;
  }
  document.getElementById('tbPill').addEventListener('click', function () { identityPop(this); });
  var tbAvaEl = document.getElementById('tbAva');
  if (tbAvaEl) tbAvaEl.addEventListener('click', function () { identityPop(this); });

  /* 灵犀：输入框回车即发送；Esc 从上层往下逐层关闭 */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (typeof V.isLxPanelOpen === 'function' && V.isLxPanelOpen()) { V.closeLxPanel(); return; }
      if (document.getElementById('modalWrap').classList.contains('on')) { V.closeModal(); return; }
      if (document.getElementById('popover').classList.contains('on')) { V.closePopover(); return; }
      if (document.getElementById('drawer').classList.contains('on')) { V.closeDrawer(); return; }
      return;
    }
    if (e.target && e.target.id === 'lxInput' && e.key === 'Enter') {
      e.preventDefault();
      V.ACTS.lxSend();
    }
  });

  /* ================= 自检 ================= */
  V.selfCheck = function () {
    var out = { ok: true, items: [] };
    function ck(name, got, want) {
      var pass = String(got) === String(want);
      out.items.push({ name: name, got: got, want: want, pass: pass });
      if (!pass) out.ok = false;
    }
    ck('导航·咨询师', V.navCount('consultant'), V.NAV_EXPECT.consultant);
    ck('导航·医生', V.navCount('doctor'), V.NAV_EXPECT.doctor);
    ck('导航·院长', V.navCount('director'), V.NAV_EXPECT.director);
    ck('导航合计', V.navCount('consultant') + V.navCount('doctor') + V.navCount('director'), 26);
    ck('script 标签', document.querySelectorAll('script:not([data-probe])').length, 1);
    ck('外链资源', document.querySelectorAll('[src],[href]').length, 0);
    var v = V.validateMockDB();
    ck('validateMockDB', v.ok ? 'OK' : 'FAIL:' + v.issues.slice(0, 2).join('|'), 'OK');
    /* 灵犀已改悬浮（红线 18 更新）：看头像在不在、常驻侧栏是不是真的没了 */
    ck('灵犀悬浮头像', document.querySelectorAll('.lx-fab').length, 1);
    ck('灵犀不常驻', document.getElementById('lingxi') === null ? 0 : 1, 0);
    out.validate = v;
    return out;
  };

  /* ================= 启动 ================= */
  V.boot = function () {
    /* 1. 读业务快照（版本不匹配会自行丢弃重建） */
    var loaded = V.PERSIST.load();
    /* 1.5 快照可能是旧版本，派生字段（st7/si）一律重算，不信快照里的值 */
    V.deriveAll();
    /* 2. 角色归属：锁定 = 硬约束；未锁定 = 地址栏优先（便于把某角色的页面分享出去） */
    var sess = V.MOCKDB.session;
    if (V.PERSIST.restoreSession()) sess = V.MOCKDB.session;
    var urlRole = (String(location.hash || '').match(/^#(consultant|doctor|director)\//) || [])[1];
    var adoptRole = function (role) {
      sess.role = role;
      sess.uid = V.firstUserOfRole(role);
      sess.at = V.ts();
      V.PERSIST.saveSession();
    };
    if (sess.locked) {
      /* 锁定了就不认地址栏里的角色 */
      if (urlRole !== sess.role) location.hash = '#' + sess.role + '/workbench';
    } else if (urlRole) {
      adoptRole(urlRole);
    } else {
      /* 地址栏没带角色（直接双击打开文件）→ 从咨询师台起 */
      adoptRole('consultant');
      location.hash = '#consultant/workbench';
    }
    /* 4. 首次落盘 */
    V.save();

    /* 5. 渲染（此刻的角色归属属于「恢复现场」而非用户切换，不写操作日志） */
    V._booting = true;
    try { V.onHash(); } finally { V._booting = false; }

    /* 6. 自检留痕（不阻塞界面） */
    try {
      var sc = V.selfCheck();
      var s = V.stats();
      console.log('[V9 Rev4] 启动完成 · 快照 ' + (loaded.ok ? '已恢复(' + loaded.applied + ' 张表)' : '未恢复：' + loaded.why) +
        ' · 角色 ' + sess.role + ' · 客户 ' + s.patients + ' 位 · 校验 ' + (sc.validate.ok ? 'OK' : 'FAIL') +
        ' · 自检 ' + sc.items.filter(function (i) { return i.pass; }).length + '/' + sc.items.length);
      window.__V9_DIAG = { loaded: loaded, selfCheck: sc, at: V.ts() };
    } catch (e) {
      console.warn('[V9 Rev4] 自检异常：' + (e && e.message));
    }
  };

  window.addEventListener('hashchange', function () { V.onHash(); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', V.boot);
  else V.boot();
})();
