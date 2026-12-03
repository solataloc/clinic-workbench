/* ============================================================
   30_core.js · 核心机制
   工具 / 持久化 / 校验 / 角色隔离 / 正向查询 / 统一写回 / 业务函数
   铁律：生命周期只在本文件 4 个函数里被写；其它任何地方不得直接赋值
   ============================================================ */
(function () {
  'use strict';
  var V = (window.__V9 = window.__V9 || {});
  var M = V.MOCKDB;

  /* ---- 共享容器预置（勿删） -------------------------------------
     组装顺序里 40/50/60/70 排在 80_ui.js 之前，而它们在「加载期」就会
     往 V.ACTS / V.BADGE / V.VIEWS 上挂方法（如 40 的 `var A = V.ACTS;`、
     60 的 `V.BADGE.badgeTodos = …`）。若容器等到 80_ui.js 才创建，
     这里会抛 TypeError 并中断整段脚本，后面所有模块都不再执行。
     故所有共享容器统一在本文件最早建好；下游只能挂载，不得整体覆盖。 */
  V.ACTS = V.ACTS || {};
  V.BADGE = V.BADGE || {};
  V.VIEWS = V.VIEWS || {};
  V.f = V.f || {};
  V.IMG = V.IMG || {};
  V.AFTERRENDER = V.AFTERRENDER || [];
  /* Rev11：模块级筛选状态（多筛选组合）与列表多选状态。
     与 V.SEG 同层：只放内存，不进 hash —— 改 hash 结构会让 26 屏路由断言全部重写。 */
  V.FILTER = V.FILTER || {};
  V.SEL = V.SEL || {};

  /* ================= 1. 工具 ================= */
  V.$ = function (sel, root) { return (root || document).querySelector(sel); };
  V.$$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };
  V.esc = function (s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  var SEQ = 0;
  V.uid = function (p) { SEQ += 1; return (p || 'x') + (Date.now() % 1000000).toString(36) + SEQ.toString(36); };
  V.nowHM = function () {
    var d = new Date(); return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
  };
  V.ts = function () { return V.TODAY + ' ' + V.nowHM(); };
  V.money = function (n) { return '¥' + (n || 0).toLocaleString('zh-CN'); };
  V.minutes = function (s) {
    var p = String(s || '0:0').split(':');
    return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
  };
  V.fromMinutes = function (m) {
    m = ((m % 1440) + 1440) % 1440;
    var h = Math.floor(m / 60), mi = m % 60;
    return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi;
  };
  V.relDay = function (dstr) {
    if (!dstr) return '—';
    var d = String(dstr).slice(0, 10);
    if (d === V.TODAY) return '今天';
    var t = new Date(V.TODAY.replace(/-/g, '/')), x = new Date(d.replace(/-/g, '/'));
    var diff = Math.round((x - t) / 86400000);
    if (diff === -1) return '昨天';
    if (diff === 1) return '明天';
    if (diff < 0) return Math.abs(diff) + ' 天前';
    return diff + ' 天后';
  };
  V.daysBetween = function (a, b) {
    var x = new Date(String(a).slice(0, 10).replace(/-/g, '/'));
    var y = new Date(String(b).slice(0, 10).replace(/-/g, '/'));
    return Math.round((y - x) / 86400000);
  };

  /* ================= 2. 持久化 ================= */
  /* 会话态走独立存储键：与业务快照解耦，避免「快照覆盖」类时序问题 */
  V.PERSIST = {
    key: 'v9r3_db_v1',
    sKey: 'v9r3_session_v1',
    ver: 'v9.r4.0',
    entities: ['patients', 'tasks', 'appointments', 'followups', 'records', 'treatments',
      'approvals', 'orders', 'aiActions', 'aiInsights', 'timeline', 'auditLog',
      'reminders', 'assets', 'credentials', 'compliance', 'todoDone',
      /* Rev4：漏登记 = 刷新后静默回滚种子值，用户改动凭空消失 */
      'fuRules', 'fuPlans', 'efficacy', 'authz', 'cards',
      /* Rev11：同样漏登记 = 刷新后静默回滚种子值 */
      'packageDefs', 'fieldPerms', 'complaints'],
    lastErr: null,
    snapshot: function () {
      var data = {};
      V.PERSIST.entities.forEach(function (k) { data[k] = V.MOCKDB[k]; });
      return { v: V.PERSIST.ver, at: V.ts(), day: V.TODAY, data: data };
    },
    save: function () {
      try {
        localStorage.setItem(V.PERSIST.key, JSON.stringify(V.PERSIST.snapshot()));
        V.PERSIST.lastErr = null;
        return true;
      } catch (e) {
        /* 配额满：降级不崩，只记原因 */
        V.PERSIST.lastErr = '配额或序列化失败：' + (e && e.name);
        return false;
      }
    },
    load: function () {
      var raw;
      try { raw = localStorage.getItem(V.PERSIST.key); } catch (e) { return { ok: false, why: '读不到 localStorage' }; }
      if (!raw) return { ok: false, why: '无快照' };
      var snap;
      try { snap = JSON.parse(raw); } catch (e) { return { ok: false, why: '快照损坏，已丢弃' }; }
      if (!snap || snap.v !== V.PERSIST.ver) return { ok: false, why: '版本不匹配（' + (snap && snap.v) + '），已丢弃重建' };
      var n = 0;
      V.PERSIST.entities.forEach(function (k) {
        if (snap.data && Object.prototype.hasOwnProperty.call(snap.data, k) && snap.data[k] !== undefined) {
          V.MOCKDB[k] = snap.data[k]; n += 1;
        }
      });
      return { ok: true, applied: n };
    },
    clear: function () { try { localStorage.removeItem(V.PERSIST.key); } catch (e) {} },

    saveSession: function () {
      try { localStorage.setItem(V.PERSIST.sKey, JSON.stringify(V.MOCKDB.session)); return true; }
      catch (e) { return false; }
    },
    restoreSession: function () {
      var raw;
      try { raw = localStorage.getItem(V.PERSIST.sKey); } catch (e) { return false; }
      if (!raw) return false;
      var s;
      try { s = JSON.parse(raw); } catch (e) { return false; }
      if (!s || V.ROLES.indexOf(s.role) < 0) return false;
      V.MOCKDB.session = { role: s.role, uid: s.uid || null, locked: !!s.locked, by: s.by || null, at: s.at || null };
      if (!V.MOCKDB.session.uid) V.MOCKDB.session.uid = V.firstUserOfRole(s.role);
      return true;
    }
  };
  V.snapshot = V.PERSIST.snapshot;
  V.save = V.PERSIST.save;

  /* ================= 3. 校验 ================= */
  V.validateMockDB = function () {
    var m = V.MOCKDB, issues = [], notes = [], checked = 0;
    function chk(cond, msg) { checked += 1; if (!cond) issues.push(msg); }
    function note(cond, msg) { checked += 1; if (!cond) notes.push(msg); }

    var pids = {};
    (m.patients || []).forEach(function (p) { pids[p.id] = p; });
    var uids = {};
    (m.users || []).forEach(function (u) { uids[u.id] = u; });

    /* 3.1 患者：lifecycle 合法 / 归属有效 / st7 一致 / 手机唯一 */
    var phones = {};
    (m.patients || []).forEach(function (p) {
      chk(V.LC8.indexOf(p.lifecycle) >= 0, '患者 ' + p.id + ' 阶段值非法：' + p.lifecycle);
      chk(p.st7 === V.lcSt7(p.lifecycle), '患者 ' + p.id + ' st7「' + p.st7 + '」与 ' + p.lifecycle + ' 期望「' + V.lcSt7(p.lifecycle) + '」不一致');
      checked += 1; if (!phones[p.phone]) phones[p.phone] = []; phones[p.phone].push(p.id);
      chk(!!p.consultantId && !!uids[p.consultantId] && uids[p.consultantId].role === 'consultant',
        '患者 ' + p.id + ' consultantId 无效：' + p.consultantId);
      chk(p.doctorId === null || (!!uids[p.doctorId] && uids[p.doctorId].role === 'doctor'),
        '患者 ' + p.id + ' doctorId 无效：' + p.doctorId);
    });
    Object.keys(phones).forEach(function (ph) {
      chk(phones[ph].length === 1, '手机号重复：' + ph + ' → ' + phones[ph].join('/'));
    });

    /* 3.2 所有 patientId 有效（穿透每一张关联表） */
    var rel = ['tasks', 'appointments', 'followups', 'records', 'treatments', 'orders', 'aiActions', 'aiInsights', 'timeline', 'reminders'];
    rel.forEach(function (t) {
      (m[t] || []).forEach(function (o) {
        if (o.patientId === null || o.patientId === undefined) { checked += 1; return; }
        chk(!!pids[o.patientId], t + ' ' + o.id + ' 的 patientId 无效：' + o.patientId);
      });
    });

    /* 3.3 治疗 stage 与 lifecycle 一致（completed ⇒ 至少到 P6；P7/P8 为合法后续） */
    (m.treatments || []).forEach(function (tf) {
      var p = pids[tf.patientId];
      if (!p) return;
      if (tf.stage === '已完成') {
        note(V.lcSi(p.lifecycle) >= 6, '治疗 ' + tf.id + ' 已完成，但患者 ' + p.id + ' 仍在 ' + p.lifecycle);
      }
      if (tf.stage === '进行中') {
        note(p.lifecycle === 'P5', '治疗 ' + tf.id + ' 进行中，但患者 ' + p.id + ' 为 ' + p.lifecycle);
      }
    });

    /* 3.4 审批：待处理必须有原因；冲突标记不得被通过 */
    (m.approvals || []).forEach(function (a) {
      if (a.status === '待处理') chk(!!a.reason, '审批 ' + a.id + ' 待处理但缺原因');
      chk(a.type !== undefined, '审批 ' + a.id + ' 缺 type');
      chk(a.patientId === null || !!pids[a.patientId], '审批 ' + a.id + ' 的 patientId 无效：' + a.patientId);
    });

    /* 3.5 订单金额 */
    (m.orders || []).forEach(function (o) {
      chk(typeof o.amount === 'number' && o.amount > 0, '订单 ' + o.id + ' 金额非法：' + o.amount);
    });

    /* 3.6 生物质：分期订单必须有 method */
    (m.orders || []).forEach(function (o) {
      if (o.status === '已分期') chk(/分期/.test(o.method || ''), '订单 ' + o.id + ' 已分期但方式为 ' + o.method);
    });

    /* 3.7 随访完整流程：计划 ↔ 节点双向对账（完整流程最容易断在「有计划没节点」） */
    (m.fuPlans || []).forEach(function (pl) {
      var ns = (m.followups || []).filter(function (f) { return f.planId === pl.id; });
      chk(ns.length > 0, '随访计划 ' + pl.id + ' 没有任何节点，完整流程断裂');
      chk(V.FU_PLAN_STATUS.indexOf(pl.status) >= 0, '随访计划 ' + pl.id + ' 状态非法：' + pl.status);
      if (pl.exception) {
        var okk = V.FU_EXCEPTIONS.some(function (e) { return e.k === pl.exception.k; });
        chk(okk, '随访计划 ' + pl.id + ' 异常分类非法：' + pl.exception.k);
      }
    });
    (m.followups || []).forEach(function (f) {
      chk(!f.planId || !!(m.fuPlans || []).filter(function (pl) { return pl.id === f.planId; })[0],
        '随访节点 ' + f.id + ' 的 planId 无效：' + f.planId);
      chk(V.FU_NODE_STATUS.indexOf(f.status) >= 0, '随访节点 ' + f.id + ' 状态非法：' + f.status);
      chk(typeof f.attempt === 'number' && f.attempt >= 0, '随访节点 ' + f.id + ' attempt 非法：' + f.attempt);
    });
    (m.fuRules || []).forEach(function (r) {
      chk(V.FU_RULE_STATUS.indexOf(r.status) >= 0, '随访规则 ' + r.id + ' 状态非法：' + r.status);
      chk(!!(r.nodes && r.nodes.length), '随访规则 ' + r.id + ' 未配置节点');
    });

    /* 3.8 疗效：基线四维必须齐全且为正，复测时间不得早于基线 */
    (m.efficacy || []).forEach(function (ef) {
      var miss = [];
      V.EFF_DIMS.forEach(function (d) {
        var v = ef.base && ef.base[d.k];
        if (typeof v !== 'number' || v <= 0) miss.push(d.t);
      });
      chk(!miss.length, '疗效 ' + ef.id + ' 基线缺项或非法：' + miss.join('、'));
      (ef.checks || []).forEach(function (c, i) {
        chk(String(c.at).slice(0, 10) >= String(ef.baseAt).slice(0, 10),
          '疗效 ' + ef.id + ' 第 ' + (i + 1) + ' 次复测时间早于基线');
      });
      chk(V.EFF_STATUS.indexOf(ef.status) >= 0, '疗效 ' + ef.id + ' 状态非法：' + ef.status);
    });

    /* 3.9 患者端：授权项必须来自白名单 */
    (m.authz || []).forEach(function (a) {
      chk(V.AUTHZ_ITEMS.indexOf(a.item) >= 0, '授权 ' + a.id + ' 项目非法：' + a.item);
      chk(a.signed ? !!a.at : !a.at, '授权 ' + a.id + ' 签署状态与时间不一致');
    });

    return { ok: issues.length === 0, checked: checked, issues: issues, notes: notes };
  };

  /* ================= 4. 角色与隔离 ================= */
  V.roleWhitelist = function (role) {
    var ks = [];
    (V.NAV[role] || []).forEach(function (g) {
      g.items.forEach(function (it) { ks.push(it.k); });
    });
    return ks;
  };
  V.firstUserOfRole = function (role) {
    var hit = null;
    (V.MOCKDB.users || []).forEach(function (u) { if (!hit && u.role === role) hit = u.id; });
    return hit;
  };
  V.getRole = function () { return V.MOCKDB.session.role; };
  V.getUid = function () { return V.MOCKDB.session.uid; };
  V.currentUser = function () { return V.getUserById(V.getUid()); };
  V.getUserById = function (id) {
    var hit = null;
    (V.MOCKDB.users || []).forEach(function (u) { if (u.id === id) hit = u; });
    return hit || null;
  };

  /* 访问域：director=all / consultant=own / doctor=assigned */
  V.accessScope = function (p) {
    if (!p) return null;
    var r = V.getRole(), uid = V.getUid();
    if (r === 'director') return 'all';
    if (r === 'consultant') return p.consultantId === uid ? 'own' : null;
    if (r === 'doctor') return p.doctorId === uid ? 'assigned' : null;
    return null;
  };
  V.canAccess = function (p) { return !!V.accessScope(p); };

  /* 当前角色可见患者 */
  V.visiblePatients = function () {
    return (V.MOCKDB.patients || []).filter(function (p) { return V.canAccess(p); });
  };
  /* 取患者 + 权限前置（禁用的反向索引一律不走） */
  V.getPatientById = function (id) {
    var hit = null;
    (V.MOCKDB.patients || []).forEach(function (p) { if (p.id === id) hit = p; });
    return hit || null;
  };
  V.scopedPatient = function (id) {
    var p = V.getPatientById(id);
    return p && V.canAccess(p) ? p : null;
  };
  V.getConsultantById = function (id) {
    var hit = null; (V.MOCKDB.consultants || []).forEach(function (c) { if (c.id === id) hit = c; });
    return hit || null;
  };
  V.getDoctorById = function (id) {
    var hit = null; (V.MOCKDB.doctors || []).forEach(function (d) { if (d.id === id) hit = d; });
    return hit || null;
  };
  V.roundRobinConsultant = function () {
    var cs = V.MOCKDB.consultants || [];
    return cs.length ? cs[(V.MOCKDB.patients.length) % cs.length].id : null;
  };

  /* ---- 正向查询：按 patientId 取某张关联表 ------------------------------
     统一按 ts 倒序（最近在前），让调用处能稳定地用 [0] 取「最近一次」。
     注意：种子数据在单个患者内的书写顺序并不统一（p005 的操作记录是旧→新，
     p007 的治疗是新→旧），所以这里必须显式排序，不能依赖书写顺序。
     40/50/60/70 四个模块大量依赖这组函数，缺一个都会在点进对应界面时炸掉。 */
  function byPatientDESC(table, pid) {
    var list = (V.MOCKDB[table] || []).filter(function (o) { return o.patientId === pid; });
    return list.slice().sort(function (a, b) {
      var x = a.ts || a.createdAt || '', y = b.ts || b.createdAt || '';
      if (x === y) return 0;
      if (!x) return 1;
      if (!y) return -1;
      return x < y ? 1 : -1;
    });
  }
  V.getRecordsByPatient = function (pid) { return byPatientDESC('records', pid); };
  V.getTimelineByPatient = function (pid) { return byPatientDESC('timeline', pid); };
  V.getTreatmentsByPatient = function (pid) { return byPatientDESC('treatments', pid); };
  V.getOrdersByPatient = function (pid) { return byPatientDESC('orders', pid); };
  V.getFollowupsByPatient = function (pid) { return byPatientDESC('followups', pid); };
  V.getAiInsightsByPatient = function (pid) { return byPatientDESC('aiInsights', pid); };
  V.getAuditByPatient = function (pid) { return byPatientDESC('auditLog', pid); };

  /* ---- 派生字段：st7 / si 一律由 lifecycle 推出 -------------------------
     种子与快照都不必手写这两个字段，避免「结构化数据两处各写一份」而漂移；
     校验器 3.1 会比对 st7 与 lifecycle 的一致性，故写入端（setLifecycle /
     createPatient）与这里的推导必须是同一个映射。 ---- */
  V.deriveAll = function () {
    (V.MOCKDB.patients || []).forEach(function (p) {
      p.st7 = V.lcSt7(p.lifecycle);
      p.si = V.lcSi(p.lifecycle);
    });
  };
  V.deriveAll();   /* 种子数据先补一遍；boot 恢复快照后还会再补一遍 */

  /* 越权拦截：toast + 留痕 */
  V.denyAccess = function (mod, why) {
    var who = V.currentUser() ? V.currentUser().name : V.getUid();
    V.audit('越权拦截', V.ROLE_CN[V.getRole()] + ' ' + who + ' 尝试访问「' + (V.modTitle(V.getRole(), mod) || mod) + '」', V.getUid());
    V.toast('无权访问：当前角色为' + V.ROLE_CN[V.getRole()] + '，该模块不在白名单内', 'err');
    return false;
  };
  /* ================= 4.5 Rev11：字段级权限 / 通用越权拦截 / SLA ================ */

  /* ---- 敏感字段权限（M5）----
     未登记字段一律「默认可见」：反过来写（默认禁止）会让新增字段静默消失，
     那是比越权更难排查的一类故障。 */
  V.fieldDef = function (fid) {
    var hit = null;
    (V.MOCKDB.fieldPerms || []).forEach(function (f) { if (f.id === fid) hit = f; });
    return hit || null;
  };
  V.fieldPerm = function (fid, role) {
    var d = V.fieldDef(fid);
    if (!d) return true;
    if (!d.on) return false;
    return !!d[role || V.getRole()];
  };
  /* 统一遮罩出口：所有敏感字段渲染都必须走这里，否则开关关不掉 */
  V.mask = function (fid, text, role) {
    return V.fieldPerm(fid, role) ? text : '***';
  };

  /* ---- 通用越权拦截：toast + 留痕 + 返回 false（调用方据此「退回」）---- */
  V.denyRole = function (what, why) {
    var who = V.currentUser() ? V.currentUser().name : V.getUid();
    V.audit('越权拦截', V.ROLE_CN[V.getRole()] + ' ' + who + ' 尝试' + what
      + (why ? '（' + why + '）' : ''), V.getUid());
    V.toast('权限不足：当前角色为' + V.ROLE_CN[V.getRole()] + '，' + what + '不在权限范围内', 'err');
    return false;
  };

  /* ---- SLA（不新增定时器：每次 render 现算）---- */
  V.slaMins = function (openedAt, hours) {
    if (!openedAt) return null;
    var t = new Date(String(openedAt).replace(/-/g, '/')).getTime();
    if (isNaN(t)) return null;
    return Math.round((t + hours * 3600000 - Date.now()) / 60000);
  };
  V.slaCls = function (mins) {
    if (mins === null) return 'tg-gray';
    if (mins < V.SLA_WARN_MIN) return 'tg-red';
    if (mins <= V.SLA_OK_MIN) return 'tg-orange';
    return 'tg-gray';
  };
  V.slaTxt = function (mins) {
    if (mins === null) return '—';
    var over = mins < 0, a = Math.abs(mins);
    var h = Math.floor(a / 60), m = a % 60;
    var txt = h >= 24 ? (Math.floor(h / 24) + ' 天 ' + (h % 24) + ' 小时')
      : ((h ? h + ' 小时 ' : '') + m + ' 分钟');
    return over ? '已超时 ' + txt : '剩余 ' + txt;
  };
  V.slaHTML = function (openedAt, hours) {
    var mins = V.slaMins(openedAt, hours);
    return '<span class="tg ' + V.slaCls(mins) + '">' + V.slaTxt(mins) + '</span>';
  };
  V.compLevel = function (k) {
    var hit = null;
    V.COMPLAINT_LEVELS.forEach(function (l) { if (l.k === k) hit = l; });
    return hit || V.COMPLAINT_LEVELS[1];
  };

  /* ---- 客诉工单（M6）可见范围 ----
     咨询师 = 自己客户的 / 医生 = 分派给自己或负责患者的 / 院长 = 全部 */
  V.compVisible = function (c) {
    var role = V.getRole(), uid = V.getUid();
    if (role === 'director') return true;
    var p = V.getPatientById(c.patientId);
    if (role === 'consultant') return !!p && p.consultantId === uid;
    return c.handler === uid || (!!p && p.doctorId === uid);
  };
  V.compScope = function () {
    return (V.MOCKDB.complaints || []).filter(function (c) { return V.compVisible(c); });
  };
  /* 谁能推进这条工单：按类型归口；院长恒可；关闭单独由 V.isDirector 把关 */
  V.compCanEdit = function (c) {
    return V.getRole() === 'director' || V.COMPLAINT_ROUTE[c.type] === V.getRole();
  };
  V.isDirector = function () { return V.getRole() === 'director'; };

  /* ---- 套餐 ---- */
  V.pkgById = function (id) {
    var hit = null;
    (V.MOCKDB.packageDefs || []).forEach(function (pk) { if (pk.id === id) hit = pk; });
    return hit || null;
  };
  /* 权限矩阵：套餐配置 医生 ❌ → 医生台整个入口都不渲染 */
  V.pkgVisible = function () { return V.getRole() !== 'doctor'; };

  /* ---- 多筛选组合（V.FILTER[mod]）---- */
  V.flt = function (mod, def) {
    var cur = V.FILTER[mod] || {};
    def.forEach(function (d) { if (cur[d.k] === undefined) cur[d.k] = d.v || ''; });
    V.FILTER[mod] = cur;
    return cur;
  };
  /* 通用：判定候选值是否命中筛选（空串 = 不限） */
  V.hit = function (val, want) {
    if (!want) return true;
    return String(val) === String(want);
  };
  V.hitIn = function (vals, want) {
    if (!want) return true;
    return (vals || []).indexOf(want) >= 0;
  };

  /* ================= Rev11 · 客诉工单 / 话术的真实写回 =================
     这三支是 A.cCompNew / A.cCompOpen / A.cTalkUse 的唯一落点。
     放在核心层而不是咨询师台：院长台同样要推进客诉状态（关闭/驳回）。 */

  /* 建单：仅咨询师可代录，且只能录自己名下客户。
     分派与常量层一致 —— 医疗类跟主诊医生，其余按类型归口到该角色的首位账号。 */
  V.compNew = function (pid, d) {
    if (V.getRole() !== 'consultant') return { ok: false, reason: '仅咨询师可代录客诉' };
    var p = V.getPatientById(pid);
    if (!p) return { ok: false, reason: '客户不存在' };
    if (!V.scopedPatient(pid)) return { ok: false, reason: '该客户不在你的负责范围内' };
    if (!d || !d.source || !d.type || !d.level || !d.title || !d.desc) {
      return { ok: false, reason: '信息来源 / 类型 / 等级 / 摘要 / 描述 均为必填' };
    }
    var route = V.COMPLAINT_ROUTE[d.type];
    if (route === undefined) return { ok: false, reason: '未知的客诉类型：' + d.type };
    var lvl = V.compLevel(d.level);
    var at = V.ts(), uid = V.getUid(), n = 0;
    (V.MOCKDB.complaints || []).forEach(function (c) {
      var m = /^cs(\d+)$/.exec(String(c.id));
      if (m && parseInt(m[1], 10) > n) n = parseInt(m[1], 10);
    });
    var id = 'cs' + ('000' + (n + 1)).slice(-3);
    var handler = route === 'doctor'
      ? (p.doctorId || V.firstUserOfRole('doctor'))
      : V.firstUserOfRole(route);
    var comp = {
      id: id, patientId: pid, source: d.source, type: d.type, level: lvl.k,
      title: d.title, desc: d.desc,
      status: '待受理', recorder: uid, handler: handler || null, closer: null,
      openedAt: at, closedAt: null, resolve: '',
      log: [
        { at: at, by: uid, act: '代录建单', note: '来源：' + d.source },
        { at: at, by: 'sys', act: '自动分派', note: d.type + ' → ' + (V.ROLE_CN[route] || route) }
      ]
    };
    if (!V.MOCKDB.complaints) V.MOCKDB.complaints = [];
    V.MOCKDB.complaints.unshift(comp);
    V.audit('代录客诉建单', id + ' · ' + d.title, uid);
    V.track({ patientId: pid, event: '代录客诉建单：' + d.title });
    V.save();
    return { ok: true, comp: comp };
  };

  /* 状态推进（纯数据层）：归口角色可推进，关闭/驳回只认院长。
     为什么和 V.compStep 分开：这支没有 UI 副作用，可被审计脚本直接调用。 */
  V.compSet = function (id, status) {
    var c = null;
    (V.MOCKDB.complaints || []).forEach(function (x) { if (x.id === id) c = x; });
    if (!c) return { ok: false, reason: '工单不存在' };
    if (!V.compVisible(c)) return { ok: false, reason: '该工单不在你的可见范围内' };
    if (V.COMPLAINT_STATUS.indexOf(status) < 0) return { ok: false, reason: '未知状态：' + status };
    if (c.status === status) return { ok: false, reason: '工单已处于「' + status + '」' };
    var closing = (status === '已关闭' || status === '已驳回');
    if (closing && !V.isDirector()) return { ok: false, reason: '关闭 / 驳回仅院长可执行' };
    if (!closing && !V.compCanEdit(c)) return { ok: false, reason: '该类型不由本角色归口' };
    var at = V.ts(), uid = V.getUid();
    c.status = status;
    c.log = c.log || [];
    c.log.unshift({
      at: at, by: uid,
      act: status === '已关闭' ? '关闭' : (status === '已驳回' ? '驳回' : '推进至 ' + status),
      note: ''
    });
    if (closing) { c.closedAt = at; c.closer = uid; }
    V.audit('客诉工单' + status, id + ' · ' + c.title, uid);
    V.track({ patientId: c.patientId, event: '客诉工单' + status + '：' + c.title });
    V.save();
    return { ok: true, comp: c };
  };

  /* 工单抽屉页脚的推进入口：数据改完必须关抽屉 + 重渲染。
     本页没有「抽屉内局部刷新」机制，不关就是拿着旧快照继续显示。 */
  V.compStep = function (id, status) {
    var r = V.compSet(id, status);
    if (r.ok) {
      V.toast('已' + (status === '已关闭' ? '关闭' : status === '已驳回' ? '驳回' : '推进') + '：' + id, 'ok');
      V.closeDrawer();
      V.rerender();
    } else if (r.reason) {
      V.toast(r.reason, 'err');
    }
    return r;
  };

  /* 套用话术 → 生成真实任务（落在「待我处理」）。
     只建 task、不建随访节点：随访节点是 followup 模块的既有数据面，
     凭空插节点会污染随访计划统计；话术的产物本就该是一件「要做的事」。 */
  V.talkToTask = function (pid, tp, due) {
    if (!tp) return { ok: false, reason: '话术模板不存在' };
    if (V.getRole() !== 'consultant') return { ok: false, reason: '仅咨询师可套用话术生成随访任务' };
    var p = V.scopedPatient(pid);
    if (!p) return { ok: false, reason: '该客户不在你的负责范围内' };
    var uid = V.getUid(), n = 0;
    (V.MOCKDB.tasks || []).forEach(function (t) {
      var m = /^tk(\d+)$/.exec(String(t.id));
      if (m && parseInt(m[1], 10) > n) n = parseInt(m[1], 10);
    });
    var id = 'tk' + ('000' + (n + 1)).slice(-3);
    V.MOCKDB.tasks.unshift({
      id: id, patientId: pid, type: 'followup',
      title: '[' + tp.scene + '] ' + tp.title,
      due: due || V.TODAY, status: '待处理', assigneeId: uid, role: 'consultant',
      from: '话术模板 ' + tp.k
    });
    V.audit('套用话术生成随访任务', id + ' · ' + tp.title, uid);
    V.track({ patientId: pid, event: '生成随访任务（话术 ' + tp.k + '）：' + tp.title });
    V.save();
    return { ok: true, id: id };
  };

  /* ---- 批量选择（Rev11）：勾选态存 V.SEL[mod]，与 V.FILTER 同层，只放内存 ---- */
  V.selToggle = function (mod, id) {
    var s = V.selOf(mod);
    if (s.ids[id]) delete s.ids[id]; else s.ids[id] = 1;
    return s.ids[id] ? 1 : 0;
  };
  V.selClearAll = function (mod) { V.selOf(mod).ids = {}; };
  /* 筛选后把「已不在候选里」的行踢出选择集 ——
     否则会出现「已选 3 项」但屏幕上一行都没有（数字与画面打架）。 */
  V.pruneSel = function (mod, keepIds) {
    var s = V.selOf(mod), n = 0;
    Object.keys(s.ids).forEach(function (id) {
      if (keepIds.indexOf(id) < 0) { delete s.ids[id]; n += 1; }
    });
    return n;
  };

  /* ---- 通用「选择 / 筛选」动作：三台共用，放核心层避免各台各写一份 ---- */
  V.ACTS = V.ACTS || {};
  V.ACTS.selRow = function (el) {
    V.selToggle(el.getAttribute('data-mod'), el.getAttribute('data-id'));
    V.rerender();
  };
  V.ACTS.selClear = function (el) {
    V.selClearAll(el.getAttribute('data-mod'));
    V.rerender();
  };
  /* 芯片式筛选：一个按钮一个值，点「全部」= 该维度不限 */
  V.ACTS.fltSet = function (el) {
    var mod = el.getAttribute('data-mod'), k = el.getAttribute('data-f');
    var v = el.getAttribute('data-v') || '';
    V.FILTER[mod] = V.FILTER[mod] || {};
    V.FILTER[mod][k] = v;
    V.rerender();
  };
  V.ACTS.fltClear = function (el) {
    V.FILTER[el.getAttribute('data-mod')] = {};
    V.rerender();
  };

  V.guardRoute = function (role, mod) {
    if (V.ROLES.indexOf(role) < 0) return false;
    return V.roleWhitelist(role).indexOf(mod) >= 0;
  };

  /* 切换角色：更新会话 + 清上下文 + 重建三栏 + 留痕 */
  V.setRole = function (role, silent) {
    if (V.ROLES.indexOf(role) < 0) return { ok: false, reason: '未知角色：' + role };
    var from = V.getRole();
    V.MOCKDB.session.role = role;
    V.MOCKDB.session.uid = V.firstUserOfRole(role);
    V.MOCKDB.session.at = V.ts();
    V.PERSIST.saveSession();
    /* 清角色上下文（不串数据，不销毁 MOCKDB） */
    V.ctx = { pid: null, from: null };
    if (typeof V.closeDrawer === 'function') V.closeDrawer();
    if (typeof V.closeModal === 'function') V.closeModal();
    if (typeof V.closePopover === 'function') V.closePopover();
    if (!silent) {
      V.audit('切换角色', V.ROLE_CN[from] + ' → ' + V.ROLE_CN[role], V.getUid());
      V.save();
    }
    if (typeof V.renderShell === 'function') V.renderShell();
    if (typeof V.go === 'function') V.go('workbench');
    return { ok: true, from: from, to: role };
  };

  /* ================= 5. 统一写回（单一事实源 + 全对象同步 + 留痕） ================= */
  V.audit = function (act, target, by) {
    V.MOCKDB.auditLog.unshift({ id: V.uid('ag'), act: act, target: target, ts: V.ts(), by: by || V.getUid() });
    if (V.MOCKDB.auditLog.length > 400) V.MOCKDB.auditLog.length = 400;
    return true;
  };
  V.track = function (ev) {
    V.MOCKDB.timeline.unshift({
      id: V.uid('tl'), patientId: ev.patientId, event: ev.event, ts: ev.ts || V.ts(), by: ev.by || V.getUid()
    });
    return true;
  };
  V.aiInsight = function (o) {
    var ins = {
      id: V.uid('in'), patientId: o.patientId, type: o.type, text: o.text,
      confidence: typeof o.confidence === 'number' ? o.confidence : 0.7,
      ts: o.ts || V.ts(), status: o.status || '待确认',
      landing: o.landing || o.type, evidence: o.evidence || [], adopted: null
    };
    V.MOCKDB.aiInsights.unshift(ins);
    V.MOCKDB.aiActions.unshift({ id: V.uid('aa'), patientId: o.patientId, act: o.act || ('生成' + ins.type + '发现'), ts: ins.ts, by: V.getUid() });
    return ins;
  };

  /* 生命周期唯一写入点（全站仅 4 个函数调用） */
  V.setLifecycle = function (pid, lc, note, act) {
    var p = V.getPatientById(pid);
    if (!p) return { ok: false, reason: '患者不存在' };
    if (V.LC8.indexOf(lc) < 0) return { ok: false, reason: '非法阶段：' + lc };
    var from = p.lifecycle;
    p.lifecycle = lc;
    p.st7 = V.lcSt7(lc);   /* 派生 */
    p.si = V.lcSi(lc);     /* 派生 */
    V.track({ patientId: pid, event: (note || '阶段变更') + '：' + from + '→' + lc + '（' + V.lcSt7(lc) + '）' });
    V.audit(act || '阶段变更', p.id + ' ' + p.name + ' ' + from + '→' + lc, V.getUid());
    V.save();
    return { ok: true, from: from, to: lc, patient: p };
  };
  /* 「诊疗中」是独立标记，不是阶段 */
  V.setInConsult = function (pid, flag) {
    var p = V.getPatientById(pid);
    if (!p) return { ok: false, reason: '患者不存在' };
    p.inConsult = !!flag;
    V.track({ patientId: pid, event: flag ? '接诊：标记诊疗中（阶段不变，仍 ' + p.lifecycle + '）' : '结束接诊：取消诊疗中标记' });
    V.audit(flag ? '接诊' : '结束接诊', p.id + ' ' + p.name + ' inConsult=' + !!flag, V.getUid());
    V.save();
    return { ok: true, patient: p };
  };

  /* ================= 6. 业务函数 ================= */
  /* 新建患者（4 处入口共用同一实现） */
  V.createPatient = function (d) {
    var errs = {};
    var name = (d.name || '').trim(), phone = (d.phone || '').trim();
    if (!name) errs.name = '姓名必填';
    if (!phone) errs.phone = '电话必填';
    else if (!/^1[3-9]\d{9}$/.test(phone)) errs.phone = '手机号格式不正确（11 位，1 开头）';
    else {
      var dup = (V.MOCKDB.patients || []).filter(function (p) { return p.phone === phone; })[0];
      if (dup) errs.phone = '手机号已存在：' + dup.name + '（' + dup.id + '）';
    }
    if (!d.source) errs.source = '来源必选';
    if (Object.keys(errs).length) return { ok: false, errors: errs };

    var maxN = 0;
    (V.MOCKDB.patients || []).forEach(function (p) {
      var n = parseInt(String(p.id).replace(/[^0-9]/g, ''), 10);
      if (n > maxN) maxN = n;
    });
    var pid = 'p' + ('000' + (maxN + 1)).slice(-3);
    var p = {
      id: pid, name: name, phone: phone,
      birthday: d.birthday || null, source: d.source,
      lifecycle: 'P1', st7: V.lcSt7('P1'), si: 1,
      consultantId: V.getRole() === 'consultant' ? V.getUid() : V.roundRobinConsultant(),
      doctorId: null, risk: null, inConsult: false,
      tags: d.project ? ['意向：' + d.project] : [],
      note: d.note || '', createdAt: V.ts()
    };
    V.MOCKDB.patients.push(p);
    if (d.project) {
      V.MOCKDB.tasks.unshift({
        id: V.uid('tk'), patientId: pid, type: 'consult', title: '跟进意向项目：' + d.project,
        due: V.TODAY, status: '待处理', assigneeId: p.consultantId, role: 'consultant'
      });
    }
    V.track({ patientId: pid, event: '建档：' + p.source + (d.project ? '，意向 ' + d.project : '') });
    V.audit('新建患者', pid + ' ' + name, V.getUid());
    V.save();
    return { ok: true, patient: p };
  };

  /* 编辑患者（白名单字段，§3.6） */
  V.updatePatient = function (pid, d) {
    var p = V.getPatientById(pid);
    if (!p) return { ok: false, reason: '患者不存在' };
    var errs = {};
    if (d.name !== undefined) {
      if (!String(d.name).trim()) errs.name = '姓名必填';
    }
    if (d.phone !== undefined) {
      var ph = String(d.phone).trim();
      if (!/^1[3-9]\d{9}$/.test(ph)) errs.phone = '手机号格式不正确';
      else {
        var dup = (V.MOCKDB.patients || []).filter(function (x) { return x.phone === ph && x.id !== pid; })[0];
        if (dup) errs.phone = '手机号已被 ' + dup.name + ' 占用';
      }
    }
    if (!d.source && d.source !== undefined) errs.source = '来源必选';
    if (Object.keys(errs).length) return { ok: false, errors: errs };

    var changed = [];
    ['name', 'birthday', 'source'].forEach(function (k) {
      if (d[k] !== undefined && d[k] !== p[k]) { changed.push(k + ' ' + (p[k] || '—') + '→' + (d[k] || '—')); p[k] = d[k]; }
    });
    if (d.phone !== undefined && d.phone !== p.phone) { changed.push('phone → ' + d.phone); p.phone = d.phone; }
    V.audit('编辑患者', p.id + ' ' + (changed.join('，') || '无变更'), V.getUid());
    V.save();
    return { ok: true, patient: p, changed: changed };
  };

  /* 预约冲突检测（§3.4） */
  V.checkConflict = function (consultantId, date, startTime, duration, exceptId) {
    var s = V.minutes(startTime), e = s + (parseInt(duration, 10) || 30);
    return (V.MOCKDB.appointments || []).filter(function (a) {
      if (a.id === exceptId) return false;
      if (a.consultantId !== consultantId) return false;
      if (a.date !== date) return false;
      if (a.status === 'cancelled') return false;
      var as = V.minutes(a.startTime), ae = as + (parseInt(a.duration, 10) || 30);
      return !(ae <= s || as >= e);
    });
  };
  /* 最近 N 个可用时段建议 */
  V.suggestSlots = function (consultantId, date, duration, count) {
    count = count || 3;
    var dur = parseInt(duration, 10) || 30, out = [];
    for (var m = 9 * 60; m + dur <= 19 * 60 && out.length < count; m += 30) {
      var hm = V.fromMinutes(m);
      if (!V.checkConflict(consultantId, date, hm, dur, null).length) out.push(hm);
    }
    return out;
  };
  V.ROOMS_USED = function (room, date, startTime, duration, exceptId) {
    var s = V.minutes(startTime), e = s + (parseInt(duration, 10) || 30);
    return (V.MOCKDB.appointments || []).filter(function (a) {
      if (a.id === exceptId) return false;
      if (a.room !== room || a.date !== date || a.status === 'cancelled') return false;
      var as = V.minutes(a.startTime), ae = as + (parseInt(a.duration, 10) || 30);
      return !(ae <= s || as >= e);
    });
  };

  /* 新建/改期/取消预约 */
  V.saveAppointment = function (d) {
    var errs = {};
    if (!d.patientId) errs.patientId = '请选择患者';
    if (!d.date) errs.date = '请选择日期';
    if (!d.startTime) errs.startTime = '请选择开始时间';
    if (!d.project) errs.project = '请选择项目';
    if (!d.room) errs.room = '请选择房间';
    if (Object.keys(errs).length) return { ok: false, errors: errs };
    var dur = parseInt(d.duration, 10) || 30;
    if (dur <= 0 || dur > 480) return { ok: false, errors: { duration: '时长需在 1–480 分钟' } };
    var conf = V.checkConflict(d.consultantId, d.date, d.startTime, dur, d.id || null);
    if (conf.length && !d.force) {
      return {
        ok: false, conflict: conf,
        suggest: V.suggestSlots(d.consultantId, d.date, dur, 3),
        errors: { startTime: '与 ' + conf.length + ' 个档期冲突' }
      };
    }
    var who = V.getRole() === 'consultant' ? V.getUid() : d.consultantId;
    if (d.id) {
      var a = V.findAppointment(d.id);
      if (!a) return { ok: false, reason: '预约不存在' };
      var before = a.date + ' ' + a.startTime;
      a.date = d.date; a.startTime = d.startTime; a.duration = dur;
      a.project = d.project; a.room = d.room; a.note = d.note || '';
      a.status = d.status || a.status;
      V.audit('改期', a.id + ' ' + (a.patientId) + ' ' + before + ' → ' + a.date + ' ' + a.startTime, V.getUid());
      V.track({ patientId: a.patientId, event: '预约改期：' + before + ' → ' + a.date + ' ' + a.startTime });
      V.save();
      return { ok: true, appt: a, mode: 'update' };
    }
    var na = {
      id: V.uid('ap_'), patientId: d.patientId, consultantId: who, date: d.date,
      startTime: d.startTime, duration: dur, project: d.project, room: d.room,
      note: d.note || '', status: d.status || 'pending'
    };
    V.MOCKDB.appointments.push(na);
    V.MOCKDB.tasks.unshift({
      id: V.uid('tk'), patientId: d.patientId, type: 'appointment',
      title: '预约：' + d.date + ' ' + d.startTime + ' ' + d.project + '（' + d.room + '）',
      due: d.date, status: '待处理', assigneeId: who, role: 'consultant'
    });
    V.track({ patientId: d.patientId, event: '新建预约：' + d.date + ' ' + d.startTime + ' ' + d.project });
    V.audit('新建预约', d.patientId + ' · ' + d.date + ' ' + d.startTime + ' ' + d.project, V.getUid());
    V.save();
    return { ok: true, appt: na, mode: 'create' };
  };
  V.findAppointment = function (id) {
    var hit = null; (V.MOCKDB.appointments || []).forEach(function (a) { if (a.id === id) hit = a; });
    return hit || null;
  };
  V.cancelAppointment = function (id) {
    var a = V.findAppointment(id);
    if (!a) return { ok: false, reason: '预约不存在' };
    a.status = 'cancelled';
    V.audit('取消预约', a.id + ' ' + a.patientId + ' ' + a.date + ' ' + a.startTime, V.getUid());
    V.track({ patientId: a.patientId, event: '预约取消并释放档期：' + a.date + ' ' + a.startTime });
    V.save();
    return { ok: true, appt: a };
  };

  /* 记录（咨询 / 检查 / 同意 / 诊断） */
  V.addRecord = function (d) {
    var r = {
      id: V.uid('r'), patientId: d.patientId, type: d.type, examType: d.examType || null,
      data: d.data || {}, ts: V.ts(), by: V.getUid()
    };
    V.MOCKDB.records.push(r);
    V.audit(d.act || '新增记录', r.patientId + ' ' + d.type + (d.examType ? '/' + d.examType : ''), V.getUid());
    if (d.timeline) V.track({ patientId: d.patientId, event: d.timeline });
    V.save();
    return { ok: true, record: r };
  };

  /* 随访话术（C-7）：按客户信息匹配场景；含建议词；不出现产品名 */
  V.FUP = {
    scenes: V.FU_SCENES,
    scene: function (k) {
      var hit = null; V.FU_SCENES.forEach(function (s) { if (s.k === k) hit = s; });
      return hit;
    },
    gen: function (pid, sceneKey) {
      var p = V.getPatientById(pid);
      var sc = V.FUP.scene(sceneKey) || V.FU_SCENES[0];
      var who = p ? p.name : '客户';
      var stage = p ? V.lcSt7(p.lifecycle) : '—';
      var isRepair = /修复|改善|维护/.test(sc.desc);
      var warm = (p && p.tags && p.tags.indexOf('价格敏感') >= 0) ? '不急着谈项目，先把效果确认清楚' : '先确认体验感受，再顺势提下一步';
      return {
        scene: sc.k, sceneName: sc.t,
        title: sc.t + ' · ' + who,
        points: [
          '身份与阶段：' + who + '（当前 ' + stage + '）',
          '触达目的：' + sc.desc,
          '节奏建议：' + warm,
          '建议用词：修复、改善、维护、复评（避免绝对化表述）'
        ],
        content: '您好' + who + '，我是您的专属顾问。今天是' + sc.t + '，想跟您确认一下'
          + (sc.day <= 3 ? '当前的恢复情况，有没有不舒服的地方需要提前帮您安排改善措施。'
            : sc.day <= 7 ? '初步的改善感受，如果符合预期，我们可以把这个节奏固定下来。'
              : '现在稳定的改善状态，帮您做一次复评，看看是否需要衔接维护。')
          + '有任何顾虑都可以直接告诉我，我们按您的节奏来。'
      };
    }
  };

  /* 多检查项目检查目录（§9.6）——图片资源在 80_ui.js 注入 V.IMG */
  V.EXAM = {
    types: V.EXAM_TYPES, dims: V.CMP_DIMS,
    catalog: [
      { id: 'mm01', kind: 'photo', exam: '皮肤检测', title: '正面中位对比', size: '600x800', pri: 'P0', img: 'faceFront', cmp: true },
      { id: 'mm02', kind: 'photo', exam: '皮肤检测', title: '3D 轮廓 · 当前', size: '400x500', pri: 'P0', img: 'faceSideNow' },
      { id: 'mm03', kind: 'photo', exam: '皮肤检测', title: '3D 轮廓 · 预期', size: '400x500', pri: 'P0', img: 'faceSideExp' },
      { id: 'mm04', kind: 'svg', exam: '超声', title: '超声 · 当前', size: '600x300', pri: 'P0', img: 'usNow' },
      { id: 'mm05', kind: 'svg', exam: '超声', title: '超声 · 预期', size: '600x300', pri: 'P0', img: 'usExp' },
      { id: 'mm06', kind: 'photo', exam: 'VISIA', title: '皮肤特写 · 自然光', size: '300x300', pri: 'P1', img: 'skinNatural' },
      { id: 'mm07', kind: 'photo', exam: 'VISIA', title: '皮肤特写 · UV 光', size: '300x300', pri: 'P1', img: 'skinUV' },
      { id: 'mm08', kind: 'photo', exam: 'VISIA', title: '皮肤特写 · 红区', size: '300x300', pri: 'P1', img: 'skinRed' },
      { id: 'mm09', kind: 'photo', exam: 'VISIA', title: '皮肤特写 · 皮脂', size: '300x300', pri: 'P1', img: 'skinSebum' },
      { id: 'mm10', kind: 'photo', exam: '皮肤CT', title: '局部 · 色斑', size: '200x200', pri: 'P2', img: 'detSpot' },
      { id: 'mm11', kind: 'photo', exam: '皮肤CT', title: '局部 · 毛孔', size: '200x200', pri: 'P2', img: 'detPore' },
      { id: 'mm12', kind: 'photo', exam: '皮肤CT', title: '局部 · 泛红', size: '200x200', pri: 'P2', img: 'detFlush' }
    ],
    items: function (typeFilter) {
      return V.EXAM.catalog.filter(function (c) {
        return !typeFilter || typeFilter === '全部' || c.exam === typeFilter;
      });
    }
  };

  /* 待办打勾（§9.4）：键 `{模块名}:{序号}` */
  V.todoKey = function (mod, id) { return mod + ':' + id; };
  V.isTodoDone = function (mod, id) { return !!V.MOCKDB.todoDone[V.todoKey(mod, id)]; };
  V.toggleTodo = function (mod, id, label) {
    var k = V.todoKey(mod, id);
    if (V.MOCKDB.todoDone[k]) delete V.MOCKDB.todoDone[k];
    else V.MOCKDB.todoDone[k] = { at: V.ts(), by: V.getUid(), label: label || '' };
    V.audit('待办打勾', k + ' → ' + (V.MOCKDB.todoDone[k] ? '已完成' : '未完成'), V.getUid());
    V.save();
    return V.isTodoDone(mod, id);
  };

  /* ================= 6.5 随访完整流程（Rev4 · 规则→计划→提醒→执行→回收） =================
     设计约束：本节的函数是这些表的**唯一写入点**，视图层只调用、不直接改表。
     状态不再各存一份，一律由原始字段实时推出（避免「状态字段漂移」这种死无对证的问题）。 */

  /* 日期小工具：节点时间 = 计划启动 + 场景天数 */
  V.dayAfter = function (n, hm) {
    var d = new Date(V.TODAY.replace(/-/g, '/'));
    d.setDate(d.getDate() + n);
    function p(x) { return (x < 10 ? '0' : '') + x; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + (hm || '10:00');
  };
  V.daysUntil = function (dstr) { return V.daysBetween(V.TODAY, String(dstr).slice(0, 10)); };

  /* ---- 规则命中判定：把 V.FU_AUDIENCE 文案翻成可判定谓词，全部实时取数 ---- */
  V.fuAudienceHit = function (rule, p) {
    if (!rule || !p) return false;
    var a = rule.audience;
    if (a === '全部客户') return true;
    if (a === '维护期（P6–P8）') return V.lcSi(p.lifecycle) >= 6;
    if (a === '敏感肌标签') return (p.tags || []).indexOf('敏感肌') >= 0;
    if (a === '价格敏感') return (p.tags || []).indexOf('价格敏感') >= 0;
    if (a === '年消费 ≥10W') {
      var sum = V.MOCKDB.orders.filter(function (o) {
        return o.patientId === p.id && o.status !== '已退款';
      }).reduce(function (x, o) { return x + o.amount; }, 0);
      return sum >= 100000;
    }
    return false;
  };
  /* 规则是否覆盖某个项目（scopes 含 '*' 即通配） */
  V.fuScopeHit = function (rule, project) {
    if (!rule) return false;
    var sc = rule.scopes || [];
    return sc.indexOf('*') >= 0 || sc.indexOf(project) >= 0;
  };
  /* 某条规则在当前可见客户里命中多少人（规则库页面用来说明「这条规则在管谁」） */
  V.fuRuleHits = function (rule) {
    return V.visiblePatients().filter(function (p) { return V.fuAudienceHit(rule, p); });
  };

  /* ---- 取数 ---- */
  V.fuRule = function (id) {
    var hit = null; (V.MOCKDB.fuRules || []).forEach(function (r) { if (r.id === id) hit = r; });
    return hit || null;
  };
  V.fuPlan = function (id) {
    var hit = null; (V.MOCKDB.fuPlans || []).forEach(function (x) { if (x.id === id) hit = x; });
    return hit || null;
  };
  V.fuNodesOf = function (planId) {
    return (V.MOCKDB.followups || []).filter(function (f) { return f.planId === planId; })
      .sort(function (a, b) { return (a.day || 0) - (b.day || 0); });
  };
  V.fuPlansOf = function (pid) {
    return (V.MOCKDB.fuPlans || []).filter(function (x) { return x.patientId === pid; })
      .sort(function (a, b) { return String(b.ts).localeCompare(String(a.ts)); });
  };
  V.fuRemindOf = function (fid) {
    return (V.MOCKDB.reminders || []).filter(function (r) { return r.fid === fid; });
  };

  /* ---- 节点叠加标记：逾期 / 失联。由 due + attempt 推出，不单独存字段 ---- */
  V.fuNodeFlags = function (f) {
    var fl = [];
    /* 按日期比，不按字符串时间：否则刚建的当日节点会被自己判成逾期 */
    if (f.status === '待执行' && String(f.ts).slice(0, 10) < V.TODAY) fl.push('overdue');
    if ((f.attempt || 0) >= 3 && f.status === '待执行') fl.push('unreachable');
    return fl;
  };
  V.fuFlagTag = function (k) {
    var m = { unreachable: '失联', overdue: '逾期', deferred: '客户暂缓', recheck: '需复诊', lost: '已流失' };
    var cls = k === 'unreachable' || k === 'overdue' ? 'tg-red' : k === 'recheck' ? 'tg-orange' : 'tg-gray';
    return '<span class="tg ' + cls + '">' + (m[k] || k) + '</span>';
  };

  /* ---- 计划进度：全部由节点实时推出 ---- */
  V.fuPlanStat = function (plan) {
    var ns = V.fuNodesOf(plan.id);
    var r = { total: ns.length, done: 0, open: 0, overdue: 0, skip: 0, cancel: 0, wait: 0 };
    ns.forEach(function (f) {
      if (f.status === '已完成') r.done += 1;
      else if (f.status === '待执行') {
        r.open += 1;
        if (V.fuNodeFlags(f).indexOf('overdue') >= 0) r.overdue += 1;
      } else if (f.status === '已跳过') r.skip += 1;
      else if (f.status === '已取消') r.cancel += 1;
      else r.wait += 1;
    });
    r.closed = r.done + r.skip + r.cancel;
    r.pct = ns.length ? Math.round(r.closed / ns.length * 100) : 0;
    r.next = ns.filter(function (f) { return f.status === '待执行'; })[0] || null;
    return r;
  };

  /* ---- 回收：节点全部完整流程 → 计划自动完成；有完成但未完整流程 → 进行中 ---- */
  V.fuSettle = function (plan) {
    var ns = V.fuNodesOf(plan.id);
    if (!ns.length) return plan.status;
    if (plan.status === '已终止') return plan.status;
    var allClosed = ns.every(function (f) {
      return f.status === '已完成' || f.status === '已跳过' || f.status === '已取消';
    });
    var anyDone = ns.some(function (f) { return f.status === '已完成'; });
    if (allClosed) plan.status = '已完成';
    else if (anyDone && plan.status === '待启动') plan.status = '进行中';
    return plan.status;
  };

  /* ---- 异常回流：叠加标记，不动节点状态 ---- */
  V.fuSetException = function (planId, k, note) {
    var plan = V.fuPlan(planId);
    if (!plan) return { ok: false, reason: '计划不存在' };
    plan.exception = { k: k, note: note || '', at: V.ts() };
    V.audit('随访异常回流', plan.id + ' → ' + k + '（' + (note || '') + '）', V.getUid());
    V.save();
    return { ok: true, plan: plan };
  };

  /* ---- 随访节点唯一写入点：缺省字段在这里兜底。
     为什么要有它：手写创建点每多一个，就多一处「漏字段 → 脏数据 → 无人报错」。 ---- */
  V.fuAddNode = function (o) {
    var sc = V.FUP.scene(o.scene) || { day: 7, t: o.scene, desc: '' };
    var d = typeof o.day === 'number' ? o.day : sc.day;
    var node = {
      id: o.id || V.uid('fu'),
      planId: o.planId === undefined ? null : o.planId,
      patientId: o.patientId, scene: o.scene, day: d,
      channel: o.channel || '企微',
      content: o.content || (sc.t + '：' + sc.desc),
      status: o.status || (d <= 1 ? '待执行' : '未开始'),
      attempt: 0, result: null, note: '',
      ts: o.ts || (d <= 1 ? V.ts() : V.dayAfter(d)),
      at: null
    };
    if (o.append) V.MOCKDB.followups.push(node);
    else V.MOCKDB.followups.unshift(node);
    return node;
  };

  /* ---- 治疗完成 → 自动建计划（让规则库真的被用起来，而不是摆设）----
     选规则说明：启用 + 覆盖该项目 + 命中人群；多条命中取节点更多的那条（覆盖更全）。 */
  V.fuAutoPlan = function (pid, project) {
    var p = V.getPatientById(pid);
    if (!p) return { ok: false, reason: '患者不存在' };
    var cands = (V.MOCKDB.fuRules || []).filter(function (r) {
      return r.status === '启用' && V.fuScopeHit(r, project) && V.fuAudienceHit(r, p);
    }).sort(function (a, b) { return (b.nodes || []).length - (a.nodes || []).length; });
    if (!cands.length) return { ok: false, reason: '没有同时满足「覆盖该项目 + 命中该客户」的启用规则' };
    var r = V.fuGenPlan(pid, cands[0].id, project);
    if (r.ok) r.rule = cands[0];
    return r;
  };

  /* ---- 规则 → 计划：实例化一串节点（完整流程的「生成」环节） ---- */
  V.fuGenPlan = function (pid, ruleId, project) {
    var p = V.getPatientById(pid);
    if (!p) return { ok: false, reason: '患者不存在' };
    var rule = V.fuRule(ruleId);
    if (!rule) return { ok: false, reason: '规则不存在' };
    if (rule.status !== '启用') return { ok: false, reason: '规则「' + rule.name + '」已暂停，无法生成计划' };
    if (!V.fuScopeHit(rule, project)) return { ok: false, reason: '规则不覆盖「' + project + '」' };
    if (!V.fuAudienceHit(rule, p)) return { ok: false, reason: '该规则适用人群为「' + rule.audience + '」，本客户不符合' };
    var nodes = rule.nodes || [];
    if (!nodes.length) return { ok: false, reason: '该规则未配置随访节点，无法生成计划' };
    var at = V.ts();
    var plan = {
      id: V.uid('fp'), patientId: pid, ruleId: ruleId, project: project,
      startAt: at, status: '进行中', exception: null, ts: at
    };
    V.MOCKDB.fuPlans.unshift(plan);
    var made = 0;
    nodes.forEach(function (k) {
      var sc = V.FUP.scene(k) || { day: 7, t: k, desc: '' };
      V.fuAddNode({
        planId: plan.id, patientId: pid, scene: k, day: sc.day,
        channel: (rule.channels || ['企微'])[0],
        content: sc.t + '：' + sc.desc, append: true
      });
      made += 1;
    });
    V.track({ patientId: pid, event: '生成随访计划：' + rule.name + '（' + project + ' · ' + made + ' 个节点）' });
    V.audit('生成随访计划', pid + ' ' + rule.name + ' · ' + made + ' 节点', V.getUid());
    V.save();
    return { ok: true, plan: plan, nodes: made, rule: rule };
  };

  /* ---- 执行节点：随访完整流程的「唯一写入点」 ----
     result ∈ 已触达正常 / 已触达需复诊 / 未接通 / 客户要求暂缓 / 已流失
     返回 next 字段告诉界面「下一步该干什么」，避免出现悬空状态。 */
  V.FU_RESULTS = ['已触达，状态正常', '已触达，需复诊', '未接通', '客户要求暂缓', '已流失'];
  V.fuRun = function (fid, result, note) {
    var f = null;
    (V.MOCKDB.followups || []).forEach(function (x) { if (x.id === fid) f = x; });
    if (!f) return { ok: false, reason: '随访节点不存在' };
    if (f.status === '已完成' || f.status === '已取消') {
      return { ok: false, reason: '该节点已是「' + f.status + '」，不可重复执行' };
    }
    if (V.FU_RESULTS.indexOf(result) < 0) return { ok: false, reason: '结果取值非法：' + result };
    var plan = V.fuPlan(f.planId);
    var p = V.getPatientById(f.patientId);
    f.attempt = (f.attempt || 0) + 1;
    f.result = result;
    f.note = note || '';
    f.at = V.ts();
    var out = { ok: true, node: f, attempt: f.attempt, next: '', plan: plan };

    if (result === '未接通') {
      /* 提醒留痕：失败也要留证据，否则「为什么没触达」永远查不出 */
      V.MOCKDB.reminders.unshift({
        id: V.uid('rm'), planId: f.planId, fid: f.id, patientId: f.patientId, scene: f.scene,
        channel: f.channel, content: '第 ' + f.attempt + ' 次尝试未接通',
        status: '已发送', respondAt: null, fail: '第 ' + f.attempt + ' 次未接通', ts: V.ts()
      });
      if (f.attempt >= 3) {
        if (plan) plan.exception = { k: 'unreachable', note: '连续 ' + f.attempt + ' 次未接通，已回流主管并降频', at: V.ts() };
        out.next = '已连续 ' + f.attempt + ' 次未接通 → 已回流主管，可降频或改触达渠道';
      } else {
        out.next = '未接通（第 ' + f.attempt + '/3 次）→ 可改渠道或换个时段再试';
      }
    } else if (result === '客户要求暂缓') {
      f.status = '已跳过';
      if (plan) plan.exception = { k: 'deferred', note: '客户主动要求暂缓：' + (note || '未填原因'), at: V.ts() };
      out.next = '计划已暂缓处理（待恢复）→ 记下原因，恢复时从该节点继续';
    } else if (result === '已流失') {
      f.status = '已取消';
      if (plan) { plan.exception = { k: 'lost', note: '确认不再回访：' + (note || ''), at: V.ts() }; plan.status = '已终止'; }
      out.next = '计划已终止 → 客户转入沉默/流失分类，不再占用随访额度';
    } else {
      f.status = '已完成';
      V.MOCKDB.reminders.unshift({
        id: V.uid('rm'), planId: f.planId, fid: f.id, patientId: f.patientId, scene: f.scene,
        channel: f.channel, content: '已触达并记录：' + result,
        status: '已发送', respondAt: V.ts(), fail: null, ts: V.ts()
      });
      if (result === '已触达，需复诊') {
        if (plan) plan.exception = { k: 'recheck', note: '随访发现异常，建议开复诊预约', at: V.ts() };
        out.next = '客户需要复诊 → 下一步：直接开一条复诊预约';
        out.needRecheck = true;
      } else {
        out.next = '节点已完成 → 等待下一节点到期';
      }
      /* 阶段推进：P6 待跟进 + 随访完成 → P7 随访中（沿用既有规则） */
      if (p && V.lcSi(p.lifecycle) === 6) {
        V.setLifecycle(p.id, 'P7', '随访完成', '随访完成');
        out.advanced = 'P6→P7';
      }
    }
    if (plan) V.fuSettle(plan);
    V.fuSettleNodeRow(f);
    V.audit('执行随访', f.patientId + '·' + f.scene + '·' + result, V.getUid());
    V.track({ patientId: f.patientId, event: '执行随访：' + f.scene + '（' + result + '）' });
    V.save();
    return out;
  };
  /* 节点状态推进：到期自动从「未开始」升到「待执行」，让队列不会漏掉到期项 */
  V.fuSettleNodeRow = function (f) {
    if (f.status === '未开始' && String(f.ts) <= V.ts()) f.status = '待执行';
    return f.status;
  };
  /* 批量推进（进入随访中心时调一次，模拟「时间到了自动到期」） */
  V.fuRollDue = function (list) {
    var n = 0;
    (list || V.MOCKDB.followups).forEach(function (f) {
      var b = f.status;
      V.fuSettleNodeRow(f);
      if (b !== f.status) n += 1;
    });
    (V.MOCKDB.fuPlans || []).forEach(function (plan) { V.fuSettle(plan); });
    if (n) V.save();
    return n;
  };

  /* ---- 恢复 / 终止 ---- */
  V.fuResume = function (planId) {
    var plan = V.fuPlan(planId);
    if (!plan) return { ok: false, reason: '计划不存在' };
    if (plan.status === '已终止') return { ok: false, reason: '计划已终止，需重建' };
    plan.exception = null;
    plan.status = '进行中';
    V.audit('随访计划恢复', plan.id, V.getUid());
    V.save();
    return { ok: true, plan: plan };
  };
  V.fuTerminate = function (planId, why) {
    var plan = V.fuPlan(planId);
    if (!plan) return { ok: false, reason: '计划不存在' };
    plan.status = '已终止';
    plan.exception = { k: 'lost', note: why || '人工终止', at: V.ts() };
    V.fuNodesOf(planId).forEach(function (f) {
      if (f.status === '待执行' || f.status === '未开始') f.status = '已取消';
    });
    V.audit('随访计划终止', plan.id + ' · ' + (why || ''), V.getUid());
    V.save();
    return { ok: true, plan: plan };
  };

  /* ================= 6.6 疗效追踪（Rev4） ================= */
  /* VISIA 四维分数越高越差 → 改善率 = (基线 − 当前) / 基线；负值 = 变差 */
  V.effRate = function (base, cur) {
    if (typeof base !== 'number' || !base) return 0;
    return Math.round((base - cur) / base * 1000) / 10;
  };
  V.effLatest = function (ef) {
    if (!ef || !ef.checks || !ef.checks.length) return null;
    return ef.checks[ef.checks.length - 1];
  };
  /* 四维当日汇总（无复测则退化为基线，改善率 0） */
  V.effCur = function (ef) {
    if (!ef || !ef.base) return {};   /* 缺基线不能抛错，也不能算成 0 分 */
    var last = V.effLatest(ef);
    if (!last) return ef.base;
    var o = {};
    V.EFF_DIMS.forEach(function (d) { o[d.k] = typeof last[d.k] === 'number' ? last[d.k] : ef.base[d.k]; });
    return o;
  };
  V.effDimRate = function (ef, k) {
    if (!ef || !ef.base) return 0;
    return V.effRate(ef.base[k], V.effCur(ef)[k]);
  };
  V.effAvgRate = function (ef) {
    var t = 0;
    V.EFF_DIMS.forEach(function (d) { t += V.effDimRate(ef, d.k); });
    return Math.round(t / V.EFF_DIMS.length * 10) / 10;
  };
  V.effOf = function (pid) {
    return (V.MOCKDB.efficacy || []).filter(function (e) { return e.patientId === pid; });
  };
  /* 新增一次复测：唯一写入点 */
  V.effNewCheck = function (id, d) {
    var ef = null;
    (V.MOCKDB.efficacy || []).forEach(function (e) { if (e.id === id) ef = e; });
    if (!ef) return { ok: false, reason: '疗效记录不存在' };
    if (!ef.base) return { ok: false, reason: '缺少术前基线，请先补录基线再复测' };
    var bad = [];
    /* typeof NaN === 'number'，空输入会被 parseFloat 变成 NaN 并冒充合法分数 */
    V.EFF_DIMS.forEach(function (x) { if (typeof d[x.k] !== 'number' || !isFinite(d[x.k])) bad.push(x.t); });
    if (bad.length) return { ok: false, reason: '四维分数未填全：' + bad.join('、') };
    var rec = {
      at: V.ts(), score: d.score, satisfaction: d.satisfaction, want: d.want,
      by: V.getUid(), note: d.note || ''
    };
    V.EFF_DIMS.forEach(function (x) { rec[x.k] = d[x.k]; });
    ef.checks = ef.checks || [];
    ef.checks.push(rec);
    /* 改善率为负 → 自动回流随访异常，避免「数据变差但没人管」 */
    var avg = V.effAvgRate(ef);
    var warn = '';
    if (avg < 0) {
      warn = '整体较基线变差 ' + Math.abs(avg) + '%，已标记「需复诊」';
      ef.status = ef.status === '已完成' ? ef.status : '追踪中';
    }
    V.audit('录入疗效复测', id + ' ' + ef.patientId + ' · 平均改善 ' + avg + '%', V.getUid());
    V.track({ patientId: ef.patientId, event: '疗效复测：' + ef.project + '（平均改善 ' + avg + '%）' });
    V.save();
    return { ok: true, eff: ef, avg: avg, warn: warn };
  };

  /* ================= 6.7 AI 建议三态（Rev4 · 采纳→落库→留痕→可撤销） ================= */
  V.aiLanding = function (ins) {
    return V.AI_LANDING[ins && (ins.landing || ins.type)] || V.AI_LANDING.talk;
  };
  V.aiFind = function (id) {
    var hit = null; (V.MOCKDB.aiInsights || []).forEach(function (i) { if (i.id === id) hit = i; });
    return hit || null;
  };
  V.aiTag = function (st) {
    var cls = st === '已采纳' ? 'tg-green' : st === '已忽略' ? 'tg-gray' : 'tg-orange';
    return '<span class="tg ' + cls + '">' + V.esc(st || '待确认') + '</span>';
  };
  /* 采纳：落业务表 + 记 aiActions + 操作日志；重复采纳幂等拦截 */
  V.aiAdopt = function (id) {
    var ins = V.aiFind(id);
    if (!ins) return { ok: false, reason: '建议不存在' };
    if (ins.status === '已采纳') return { ok: false, reason: '该建议已采纳过，未重复生成任务', dup: true };
    var land = V.aiLanding(ins);
    var p = ins.patientId ? V.getPatientById(ins.patientId) : null;
    var tk = {
      id: V.uid('tk'), patientId: ins.patientId || null, type: 'ai',
      title: land.label + '：' + String(ins.text).slice(0, 26),
      due: V.TODAY, status: '待处理', assigneeId: V.getUid(), role: V.getRole(),
      fromInsight: ins.id
    };
    V.MOCKDB.tasks.unshift(tk);
    ins.status = '已采纳';
    ins.adopted = { at: V.ts(), by: V.getUid(), taskId: tk.id, table: 'tasks', mod: land.mod };
    V.MOCKDB.aiActions.unshift({
      id: V.uid('aa'), patientId: ins.patientId || null,
      act: '采纳建议 → ' + land.label, ts: V.ts(), by: V.getUid()
    });
    V.audit('采纳 AI 建议', ins.id + ' → tasks/' + tk.id + '（' + land.label + '）', V.getUid());
    if (p) V.track({ patientId: p.id, event: '采纳 AI 建议：' + land.label });
    V.save();
    return { ok: true, insight: ins, task: tk, land: land };
  };
  /* 撤销：删掉执行任务 + 回退状态 + 留痕（撤销本身也操作日志） */
  V.aiRevert = function (id) {
    var ins = V.aiFind(id);
    if (!ins) return { ok: false, reason: '建议不存在' };
    if (ins.status !== '已采纳' || !ins.adopted) return { ok: false, reason: '仅「已采纳」的建议可撤销' };
    var tid = ins.adopted.taskId;
    var i = -1;
    V.MOCKDB.tasks.forEach(function (t, k) { if (t.id === tid) i = k; });
    if (i >= 0) V.MOCKDB.tasks.splice(i, 1);
    ins.status = '待确认';
    ins.adopted = null;
    V.MOCKDB.aiActions.unshift({
      id: V.uid('aa'), patientId: ins.patientId || null,
      act: '撤销采纳（已删除任务 ' + tid + '）', ts: V.ts(), by: V.getUid()
    });
    V.audit('撤销 AI 建议', ins.id + ' 回退为待确认（任务 ' + tid + ' 已删）', V.getUid());
    V.save();
    return { ok: true, insight: ins, removedTask: tid };
  };
  V.aiIgnore = function (id, why) {
    var ins = V.aiFind(id);
    if (!ins) return { ok: false, reason: '建议不存在' };
    if (ins.status === '已采纳') return { ok: false, reason: '已采纳的建议请先撤销再忽略' };
    ins.status = '已忽略';
    ins.ignored = { at: V.ts(), by: V.getUid(), why: why || '人工判断无需处理' };
    V.audit('忽略 AI 建议', ins.id + ' · ' + (why || ''), V.getUid());
    V.save();
    return { ok: true, insight: ins };
  };
  /* 当前可见范围内、待确认的建议（三台工作台共用同一说明） */
  V.aiPending = function (types) {
    var pids = V.visiblePatients().map(function (p) { return p.id; });
    return (V.MOCKDB.aiInsights || []).filter(function (i) {
      return i.status === '待确认' && pids.indexOf(i.patientId) >= 0 &&
        (!types || types.indexOf(i.type) >= 0);
    });
  };

  /* ================= 6.8 客户分类（Rev4 · 生命周期视图用） ================= */
  /* 一人可命中多类；「流失提醒」优先级最高，避免被「活跃」掩盖 */
  V.segmentOf = function (p) {
    var segs = [];
    if (!p) return segs;
    var orders = V.MOCKDB.orders.filter(function (o) {
      return o.patientId === p.id && o.status !== '已退款';
    });
    var sum = orders.reduce(function (a, o) { return a + o.amount; }, 0);
    var appts = V.MOCKDB.appointments.filter(function (a) { return a.patientId === p.id; });
    var lastVisit = null;
    appts.forEach(function (a) { if (!lastVisit || a.date > lastVisit) lastVisit = a.date; });
    var sinceVisit = lastVisit ? V.daysUntil(lastVisit) : null;

    if (sum >= 100000) segs.push('value');
    if (V.lcSi(p.lifecycle) >= 6) segs.push('maintain');
    if (sinceVisit !== null && sinceVisit < -180) segs.push('sleep');
    else if (sinceVisit !== null && sinceVisit >= -90) segs.push('active');
    if (V.lcSi(p.lifecycle) <= 1 && !orders.length) segs.push('new');

    /* 流失提醒：有未完整流程异常 / 计划失联 / 投诉记录 */
    var risk = (V.MOCKDB.fuPlans || []).some(function (pl) {
      return pl.patientId === p.id && pl.exception &&
        (pl.exception.k === 'unreachable' || pl.exception.k === 'lost');
    }) || (V.MOCKDB.compliance || []).some(function (c) {
      return /投诉|纠纷/.test(String(c.title) + String(c.desc)) && c.ownerId === p.consultantId;
    });
    if (risk) segs.push('risk');
    if (!segs.length) segs.push('active');
    return segs;
  };
  V.segPatients = function (k) {
    return V.visiblePatients().filter(function (p) { return V.segmentOf(p).indexOf(k) >= 0; });
  };

  /* ================= 7. 聚合视图（各台首页/驾驶舱共用） ================= */
  V.stats = function () {
    var m = V.MOCKDB, s = {};
    s.patients = m.patients.length;
    s.byLc = {}; V.LC8.forEach(function (lc) { s.byLc[lc] = 0; });
    m.patients.forEach(function (p) { s.byLc[p.lifecycle] += 1; });
    s.paid = m.orders.filter(function (o) { return o.status !== '待支付' && o.status !== '已退款'; })
      .reduce(function (a, o) { return a + o.amount; }, 0);
    s.pending = m.orders.filter(function (o) { return o.status === '待支付'; })
      .reduce(function (a, o) { return a + o.amount; }, 0);
    s.approvals = m.approvals.filter(function (a) { return a.status === '待处理'; }).length;
    s.alerts = m.aiInsights.filter(function (i) { return i.status === '待确认' && (i.type === 'risk' || i.type === 'gap'); }).length;
    s.fuOpen = m.followups.filter(function (f) { return f.status === '待执行'; }).length;
    s.inTreat = m.patients.filter(function (p) { return p.lifecycle === 'P5'; }).length;
    s.visits = m.appointments.filter(function (a) { return a.date === V.TODAY && a.status !== 'cancelled'; }).length;
    return s;
  };
  /* ================= 6.9 AI 建议三态卡（Rev4 功能2） =================
     三台工作台与灵犀面板共用同一份渲染，避免「同一桶数据两种说法」。
     动作按钮一律 .bt / .bt tint —— 不用 .bt.pri，否则会占掉
     「每屏实心主色 ≤2」的名额（工作台本身已有 1 个 pri）。 */
  V.aiList = function (list, opts) {
    opts = opts || {};
    if (!list || !list.length) return '<div class="ai-none">' + V.esc(opts.empty || '暂无 AI 建议') + '</div>';
    return '<div class="ai-wrap">' + list.map(function (i) {
      var ty = V.AI_TYPES[i.type] || { t: i.type || '建议', cls: 'tg-gray' };
      var land = V.aiLanding(i), st = i.status || '待确认';
      var p = i.patientId ? V.getPatientById(i.patientId) : null;
      var acts;
      if (st === '待确认') {
        acts = '<button class="bt tint" data-act="aiYes" data-id="' + V.esc(i.id) + '">采纳</button>' +
          '<button class="bt" data-act="aiNo" data-id="' + V.esc(i.id) + '">忽略</button>';
      } else if (st === '已采纳') {
        acts = '<button class="bt tint" data-act="aiLand" data-id="' + V.esc(i.id) + '">' + V.esc(land.verb) + '</button>' +
          '<button class="bt" data-act="aiUndo" data-id="' + V.esc(i.id) + '">撤销</button>';
      } else {
        acts = '<button class="bt" data-act="aiYes" data-id="' + V.esc(i.id) + '">重新采纳</button>';
      }
      return '<div class="ai-c" data-id="' + V.esc(i.id) + '">' +
        '<div class="ai-t"><span class="tg ' + ty.cls + '">' + V.esc(ty.t) + '</span>' +
        (p ? '<span class="ai-p">' + V.esc(p.name) + '</span>' : '') +
        '<span class="sp"></span>' + V.aiTag(st) + '</div>' +
        '<p class="ai-x">' + V.esc(i.text) + '</p>' +
        (i.evidence && i.evidence.length ? '<div class="ai-ev"><b>依据</b>' +
          i.evidence.map(function (x, k) { return '<span>' + (k + 1) + '. ' + V.esc(x) + '</span>'; }).join('') +
          '</div>' : '') +
        (st === '已采纳' ? '<div class="ai-ev"><b>落库</b><span>已生成任务，可在任务列表查看</span></div>' : '') +
        (st === '已忽略' && i.ignored ? '<div class="ai-ev"><b>忽略原因</b><span>' + V.esc(i.ignored.why) + '</span></div>' : '') +
        '<div class="ai-ac">' + acts + '</div></div>';
    }).join('') + '</div>';
  };

  /* 就地换掉某张卡，不重画整块。灵犀面板若整体重画，被点的节点会脱离
     #popover，文档级 click 监听随即判定「点了外面」→ 面板被关掉。 */
  V.aiSwap = function (id) {
    var ins = V.aiFind(id);
    if (!ins) return;
    var olds = V.$$('.ai-c[data-id="' + id + '"]');
    if (!olds.length) {
      /* 静默失败必须留痕：换了却没找到节点，说明选择器或容器变了 */
      window.__V9_AISWAP_MISS = window.__V9_AISWAP_MISS || [];
      if (window.__V9_AISWAP_MISS.indexOf(id) < 0) window.__V9_AISWAP_MISS.push(id);
      return;
    }
    var box = document.createElement('div');
    box.innerHTML = V.aiList([ins]);
    var fresh = box.firstChild;
    olds.forEach(function (o) {
      var copy = fresh.cloneNode(true);
      o.parentNode.replaceChild(copy, o);
      V.bindActs(copy);
    });
  };
  V.ACTS.aiYes = function (el) {
    /* 必须先算「在不在面板里」再调 aiSwap：aiSwap 会把被点的节点
       replaceChild 掉，之后 el.closest('#popover') 恒为 null，
       会被误判成「在 #main 里」→ renderShell() → 连带重画面板把面板顶掉。
       这不是理论风险，是探针 AI-40/41/42 实测抓到的。 */
    var inPop = !!el.closest('#popover');
    var r = V.aiAdopt(el.getAttribute('data-id'));
    if (!r.ok) { V.toast(r.reason, r.dup ? 'warn' : 'err'); return; }
    V.aiSwap(r.insight.id);
    V.toast('已采纳，并生成「' + r.land.label + '」任务', 'ok');
    /* 灵犀面板内不能刷外壳：renderShell 会连带重画面板，把面板顶掉 */
    if (!inPop) V.renderShell();
  };
  V.ACTS.aiUndo = function (el) {
    /* 必须先算「在不在面板里」再调 aiSwap：aiSwap 会把被点的节点
       replaceChild 掉，之后 el.closest('#popover') 恒为 null，
       会被误判成「在 #main 里」→ renderShell() → 连带重画面板把面板顶掉。
       这不是理论风险，是探针 AI-40/41/42 实测抓到的。 */
    var inPop = !!el.closest('#popover');
    var r = V.aiRevert(el.getAttribute('data-id'));
    if (!r.ok) { V.toast(r.reason, 'err'); return; }
    V.aiSwap(r.insight.id);
    V.toast('已撤销采纳，执行任务已删除', 'warn');
    if (!inPop) V.renderShell();
  };
  /* 不做二次确认：忽略本身可逆（卡片会变成「重新采纳」），
     而弹窗会遮挡灵犀面板、破坏「面板内就地更新」的约定。 */
  V.ACTS.aiNo = function (el) {
    /* 必须先算「在不在面板里」再调 aiSwap：aiSwap 会把被点的节点
       replaceChild 掉，之后 el.closest('#popover') 恒为 null，
       会被误判成「在 #main 里」→ renderShell() → 连带重画面板把面板顶掉。
       这不是理论风险，是探针 AI-40/41/42 实测抓到的。 */
    var inPop = !!el.closest('#popover');
    var r = V.aiIgnore(el.getAttribute('data-id'), '人工判断无需处理');
    if (!r.ok) { V.toast(r.reason, 'err'); return; }
    V.aiSwap(el.getAttribute('data-id'));
    V.toast('已忽略并留痕，可重新采纳', 'warn');
    if (!inPop) V.renderShell();
  };
  V.ACTS.aiLand = function (el) {
    var ins = V.aiFind(el.getAttribute('data-id'));
    if (!ins) return;
    var land = V.aiLanding(ins), role = V.getRole();
    V.closePopover();
    if (V.VIEWS[role] && V.VIEWS[role][land.mod]) V.go(land.mod);
    else V.go('workbench');
  };


  /* ================= 6.95 Rev7 改造 6 · AI 今日摘要条 =================
     三条说明全部现算，一个数字都不写死（§6.3）。
     选说明时守两条：
       ① 只取「本角色可见范围」—— 与导航徽标同一套 visiblePatients / getUid，
          否则会出现「摘要说 6 条、点进去只有 3 条」的自相矛盾；
       ② 只报「可被点开核对的量」（待跟进 / 待诊 / 待处理…），
          不编「已自动处理 43 条对话」这类无出处的成绩单。 */
  V.aiSummary = function (role) {
    role = role || V.getRole();
    var m = V.MOCKDB, uid = V.getUid();
    var pids = V.visiblePatients().map(function (p) { return p.id; });
    function mine(id) { return pids.indexOf(id) >= 0; }
    var nAi = m.aiInsights.filter(function (i) {
      return i.patientId && mine(i.patientId) && i.status === '待确认';
    }).length;
    var parts = [], tail;
    if (role === 'consultant') {
      var nFu = m.followups.filter(function (f) { return f.status === '待执行' && mine(f.patientId); }).length;
      var nAp = m.appointments.filter(function (a) {
        return a.consultantId === uid && a.date === V.TODAY && a.status !== 'cancelled';
      }).length;
      var nOrd = m.orders.filter(function (o) { return o.status === '待支付' && mine(o.patientId); }).length;
      parts = ['今日 ' + nAp + ' 个预约', nFu + ' 位客户待随访', nOrd + ' 笔订单待收款'];
      tail = '已按客户生命周期与随访节点排好优先级。';
    } else if (role === 'doctor') {
      var nQ = V.visiblePatients().filter(function (p) { return p.lifecycle === 'P4'; }).length;
      var nRisk = m.aiInsights.filter(function (i) { return mine(i.patientId) && i.type === 'risk' && i.status === '待确认'; }).length;
      var nGap = m.aiInsights.filter(function (i) { return mine(i.patientId) && i.type === 'gap' && i.status === '待确认'; }).length;
      parts = ['今日待诊 ' + nQ + ' 位', nRisk + ' 条风险信号', nGap + ' 条缺项待补录'];
      tail = '四要素结论与术前缺项已汇总到待诊队列。';
    } else {
      var nApv = m.approvals.filter(function (a) { return a.status === '待处理'; }).length;
      var nAl = m.aiInsights.filter(function (i) {
        return (i.type === 'risk' || i.type === 'gap') && i.status === '待确认';
      }).length;
      var nComp = m.compliance.filter(function (c) { return c.status !== '已办结'; }).length;
      parts = [nApv + ' 项待处理', nAl + ' 条需要关注', nComp + ' 项合规待办'];
      tail = '审批与提醒已按信息对不上优先排序。';
    }
    return {
      n: nAi,
      text: '已自动汇总' + parts.join('、') + '；' + tail +
        '另有 ' + nAi + ' 条 AI 建议等待人工确认。'
    };
  };

  /* AI 摘要条外壳：只用于三个工作台首页（由各台 workbench 视图调用） */
  V.aiSummaryHTML = function (role) {
    var s = V.aiSummary(role || V.getRole());
    return '<div class="ai-summary"><span class="ai-badge">✦ AI 今日摘要</span>' +
      '<span class="ai-text">' + V.esc(s.text) + '</span></div>';
  };

  /* ================= 6.96 Rev7 改造 8 · AI 主动工作卡 =================
     两块内容各取一个真实来源：
       · 经营提醒 = aiInsights 中 type='biz' 的一条（§8.4 指定）；
         biz 类目前只有 1 条且属全局经营说明，故三台共用同一条，
         不按角色伪造「本角色专属发现」。
       · 今日自动任务 = MOCKDB.tasks 里本角色的待处理项现算。 */
  V.aiPickBiz = function () {
    var all = V.MOCKDB.aiInsights;
    var pending = all.filter(function (i) { return i.type === 'biz' && i.status === '待确认'; })[0];
    return pending || all.filter(function (i) { return i.type === 'biz'; })[0] || null;
  };
  V.aiPickCare = function () {
    return V.MOCKDB.aiInsights.filter(function (i) {
      return i.type === 'timing' && i.status === '待确认';
    })[0] || null;
  };
  V.aiMyTasks = function (role) {
    role = role || V.getRole();
    if (role === 'director') {
      return V.MOCKDB.tasks.filter(function (t) {
        return t.role === 'director' && t.status === '待处理';
      });
    }
    return V.MOCKDB.tasks.filter(function (t) {
      return t.assigneeId === V.getUid() && t.status === '待处理';
    });
  };
  V.aiWorkCardHTML = function (role) {
    role = role || V.getRole();
    var biz = V.aiPickBiz();
    var bizDone = biz && biz.status !== '待确认';
    var ts = V.aiMyTasks(role);
    var overdue = ts.filter(function (t) { return t.due && t.due < V.TODAY; }).length;
    var care = V.aiPickCare();
    var b1x = biz ? V.esc(biz.text) : '当前没有待处理的经营类提醒。';
    b1x += bizDone ? '（已处理，可撤销）' : '';
    var b2x = '本角色待办 ' + ts.length + ' 项' +
      (overdue ? '，其中 ' + overdue + ' 项已逾期' : '') + '。' +
      (care ? '另有 1 条复购窗口建议可一键生成关怀任务。' : '');
    return '<div class="ai-card">' +
      '<div class="ai-card-h"><span class="ai-badge-sq">AI</span><span>AI 数字员工 · 主动工作</span></div>' +
      '<div class="ai-block"><div class="ai-block-t">经营提醒</div>' +
      '<div class="ai-block-x">' + b1x + '</div>' +
      '<div class="ai-block-acts">' +
      '<button class="bt sm" data-act="aiAsk">继续追问</button>' +
      '<button class="bt sm tint" data-act="aiTask"' + (biz ? ' data-id="' + V.esc(biz.id) + '"' : '') + '>生成任务</button>' +
      '</div></div>' +
      '<div class="ai-block"><div class="ai-block-t">今日自动任务</div>' +
      '<div class="ai-block-x">' + b2x + '</div>' +
      '<div class="ai-block-acts">' +
      '<button class="bt sm" data-act="aiGo">查看任务</button>' +
      '<button class="bt sm tint" data-act="aiCare">生成关怀</button>' +
      '</div></div></div>';
  };

  /* ================= 6.97 Rev7 改造 10 · 顶栏搜索过滤 =================
     只隐藏「行级列表节点」，不动容器：容器一并隐藏的话，表头与操作列会跟着消失，
     恢复时还得逐层撤销，容易留下 hidden 残留。 */
  V.SEARCH_ROW = '#main .tbl tbody tr,#main .tl-i,#main .pick-r,#main .bar-r,#main .mp-li';
  V.tbFilter = function (kw) {
    var main = document.getElementById('main');
    if (!main) return;
    var old = main.querySelector('#tbNoHit');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var rows = Array.prototype.slice.call(main.querySelectorAll(V.SEARCH_ROW));
    var k = String(kw == null ? '' : kw).trim().toLowerCase();
    /* 用 inline display 隐藏，不用 el.hidden：
       [hidden] 靠 UA 的 display:none 生效，而作者样式优先级更高 ——
       .bar-r（阶段分布条）这类自带 display:grid 的节点会把 hidden 压掉，
       表现为「界面说没找到、那几条还在」。只清自己动过的节点（__txHid 标记），
       以免误伤模板里本来就写着 inline display 的元素。 */
    function show(r) { if (r.__txHid) { r.style.display = ''; r.__txHid = 0; } }
    if (!k) {
      rows.forEach(show);
      return;
    }
    var hit = 0;
    rows.forEach(function (r) {
      var ok = (r.innerText || '').toLowerCase().indexOf(k) >= 0;
      if (ok) { show(r); hit += 1; }
      else { r.style.display = 'none'; r.__txHid = 1; }
    });
    if (hit === 0) {
      var d = document.createElement('div');
      d.id = 'tbNoHit';
      d.className = 'empty';
      d.innerHTML = '<b>·</b>未找到相关结果';
      var hd = main.querySelector('.mn-hd');
      if (hd && hd.parentNode) hd.parentNode.insertBefore(d, hd.nextSibling);
      else main.appendChild(d);
    }
  };

  /* ================= 6.98 Rev7 改造 4 · 顶栏两个入口 =================
     都复用既有 V.openDrawer，不新增页面 / 对象；抽屉内容全部现算。 */
  V.tbBellCount = function (role) {
    role = role || V.getRole();
    var m = V.MOCKDB;
    if (role === 'director') {
      return m.approvals.filter(function (a) { return a.status === '待处理'; }).length +
        m.compliance.filter(function (c) { return c.status !== '已办结'; }).length;
    }
    if (role === 'doctor') {
      return m.tasks.filter(function (t) { return t.assigneeId === V.getUid() && t.status === '待处理'; }).length;
    }
    return V.aiMyTasks(role).length;
  };
  V.tbBellGo = function (role) {
    role = role || V.getRole();
    return { consultant: 'followup', doctor: 'queue', director: 'todos' }[role] || 'workbench';
  };


  /* ================= 6.98b Rev7 改造 4 · 关键指标 卡工厂 + 真实趋势 =================
     两条纪律：
       ① 比上期只算「同一指标在不同时间段」的真实差值 —— 数据源必须是 MOCKDB 里
          自带日期的字段（appointments.date / *.ts / patients.createdAt），
          并且按当前角色的可见患者范围收窄（与导航徽标、AI 摘要同源，
          否则会出现「关键指标 说 5 条、点进去只有 2 条」的自相矛盾）。
       ② 没有日期方面的「当日快照」指标（今日待诊 / 检查齐备 / 平均等待 / 治疗中患者）
          一律不编比上期，改挂一个同样真实的构成比 chip（由本卡自己的分子分母算出）。
          宁可少一个数字，也不给一个查不到出处的数字。 */
  V.关键指标_TREND_SRC = {
    appt: function (m, mine) {
      return m.appointments.filter(function (a) { return mine(a.patientId); })
        .map(function (a) { return a.date; });
    },
    followup: function (m, mine) {
      return m.followups.filter(function (f) { return mine(f.patientId); })
        .map(function (f) { return f.ts; });
    },
    order: function (m, mine) {
      return m.orders.filter(function (o) { return mine(o.patientId); })
        .map(function (o) { return o.ts; });
    },
    patient: function (m, mine) {
      return m.patients.filter(function (p) { return mine(p.id); })
        .map(function (p) { return p.createdAt; });
    },
    record: function (m, mine) {
      return m.records.filter(function (r) { return mine(r.patientId); })
        .map(function (r) { return r.ts; });
    },
    treatment: function (m, mine) {
      return m.treatments.filter(function (t) { return mine(t.patientId); })
        .map(function (t) { return t.ts; });
    },
    approval: function (m) { return m.approvals.map(function (a) { return a.ts; }); },
    insight: function (m, mine) {
      return m.aiInsights.filter(function (i) { return mine(i.patientId); })
        .map(function (i) { return i.ts; });
    },
    audit: function (m) { return m.auditLog.map(function (a) { return a.ts; }); }
  };
  /* 返回 null 表示「没有可比的日期序列」——调用方据此不渲染 chip，而不是显示 0 */
  V.kpiTrend = function (kind) {
    var fn = V.关键指标_TREND_SRC[kind];
    if (!fn) return null;
    var m = V.MOCKDB;
    var pids = V.visiblePatients().map(function (p) { return p.id; });
    var mine = function (id) { return pids.indexOf(id) >= 0; };
    var ds = fn(m, mine).filter(function (x) { return !!x; });
    if (!ds.length) return null;
    var cur = 0, prev = 0;
    ds.forEach(function (d) {
      var n = V.daysBetween(d, V.TODAY);      /* 距今几天，正数 = 过去 */
      if (n >= 0 && n < 7) cur += 1;
      else if (n >= 7 && n < 14) prev += 1;
    });
    if (cur === 0 && prev === 0) return null;
    var diff = cur - prev;
    return {
      dir: diff > 0 ? 'up' : (diff < 0 ? 'dn' : 'flat'),
      cur: cur, prev: prev, diff: diff,
      txt: (diff > 0 ? '↗ +' + diff : (diff < 0 ? '↘ ' + diff : '→ 0')),
      tip: '近 7 日 ' + cur + ' 条 / 前 7 日 ' + prev + ' 条（' + V.TODAY + ' 往前滚动 14 天）'
    };
  };
  V.kpiChip = function (o) {
    var s = '';
    if (o.trend) {
      var t = V.kpiTrend(o.trend);
      if (t) s = '<span class="kpi-tr" title="' + V.esc(t.tip) + '">' + t.txt + '</span>';
    }
    if (!s && o.chip) s = '<span class="kpi-tr">' + V.esc(o.chip) + '</span>';
    return s;
  };
  /* 关键指标 卡统一出口：图标 + 标题 + 右侧 chip + 数值 + 说明。
     全部走这里渲染，改一处即可全站生效，避免三台各写一份越改越歪。 */
  V.kpiCard = function (o) {
    return '<div class="kpi"><div class="kpi-l">' +
      (o.ico ? '<span class="kpi-ico">' + o.ico + '</span>' : '') +
      '<span>' + o.l + '</span><span class="sp"></span>' + V.kpiChip(o) +
      '</div><div class="kpi-v ' + (o.cls || '') + '">' + o.v + '</div>' +
      '<div class="kpi-d">' + o.d + '</div></div>';
  };

  /* ================= 6.99 Rev7 改造 4/8 · 新增动作 ================= */
  V.ACTS.aiAsk = function () {
    V.openLxPanel(false);
    var i = document.getElementById('lxInput');
    if (i) { i.value = '这条经营提醒我该怎么跟进？'; i.focus(); }
    V.toast('已把问题带进灵犀，直接回车即可', '');
  };
  V.ACTS.aiTask = function (el) {
    var id = el && el.getAttribute('data-id');
    if (!id) { V.toast('当前没有可采纳的经营类建议', 'warn'); return; }
    var r = V.aiAdopt(id);
    if (!r.ok) { V.toast(r.reason, r.dup ? 'warn' : 'err'); return; }
    V.renderMain(V.getRole(), V.ctx.mod, V.ctx.pid);
    V.toast('已采纳，并生成「' + r.land.label + '」任务', 'ok');
  };
  V.ACTS.aiCare = function () {
    var ins = V.aiPickCare();
    if (!ins) { V.toast('当前没有待确认的复购窗口建议，无法生成关怀任务', 'warn'); return; }
    var r = V.aiAdopt(ins.id);
    if (!r.ok) { V.toast(r.reason, r.dup ? 'warn' : 'err'); return; }
    V.renderMain(V.getRole(), V.ctx.mod, V.ctx.pid);
    V.toast('已生成关怀（随访）任务：' + V.pName(ins.patientId), 'ok');
  };
  V.ACTS.aiGo = function () { V.go(V.tbBellGo()); };
  V.ACTS.tbGear = function () {
    var role = V.getRole(), u = V.currentUser(), m = V.MOCKDB;
    function row(k, val) {
      return '<div class="row g8" style="padding:8px 0"><span class="cd-n">' + k +
        '</span><span class="sp"></span><b>' + val + '</b></div>';
    }
    /* Rev8 · 平台全景：取自《医美系统界面参考》§3「四层 + 一条贯穿线」。
       只摘「适合本系统」的 —— 参考文档里的 W1–W4 线框图、前台/护士/分诊端
       不在本项目 3 台范围内，不搬；导航 12/7/7 是红线，故不新增导航项，
       而是放进「关于本系统」的这个抽屉，三个角色都能打开。 */
    var LV = [
      ['0', 'L0 消费者端 · 小程序 / H5',
        '只做三件事：让客户自己完成预约、让客户看到进度、让客户收到关怀；不暴露任何机构内部信息。'],
      ['1', 'L1 角色工作台 · 咨询师 / 医生 / 运营院长',
        '按角色而非按功能组织。每个角色进系统第一眼看到的是「今天我该做什么」。'],
      ['2', 'L2 机构运营后台',
        '不是日常操作界面，是配置与监管界面；日常高频操作全部沉降到 L1。先做排班号源与权限操作日志。'],
      ['3', 'L3 数据底座',
        '对外只做一件事：保证同一份数据只有一个写入点。78% 重复录入的根治在这里，不是界面优化。'],
      ['◆', '贯穿线 · AI 助手 + 任务中心',
        'AI 助手是入口（所有角色都能问）；任务中心是连接器（所有跨角色动作都落成 Task）。']
    ];
    V.openDrawer({
      title: '系统信息',
      tag: '只读',
      tagCls: 'tg-gray',
      mainTitle: '当前会话',
      main: row('当前角色', V.esc(V.ROLE_CN[role]) + (m.session.locked ? '（已锁定）' : '（未锁定）')) +
        row('当前身份', V.esc(u ? (u.name + ' · ' + u.dept) : '—')) +
        row('数据日期', V.esc(V.TODAY)),
      /* 用抽屉自带的 secondary 折叠区：.dw-sec-b 默认 display:none，
         展开开关只认 .dw-sec-h[data-dwsec] —— 手工拼 .dw-sec 只会得到一片空白。
         红线 21：Secondary 同时最多 1 个展开。现有两段，只有「数据规模」带 open:1，
         「平台全景」保持收起 —— 也顺带保住探针 18.11 的前提：
         q('#dwBody .dw-sec-b') 取第一个，必须是展开、height > 0 的那一段。 */
      secondary: [{
        t: '数据规模', hint: '点击展开', open: true,
        body: row('在档客户', m.patients.length + ' 位') +
          row('任务 / 随访', m.tasks.length + ' / ' + m.followups.length) +
          row('AI 建议', m.aiInsights.length + ' 条（待确认 ' + m.aiInsights.filter(function (i) {
            return i.status === '待确认'; }).length + '）') +
          row('操作日志记录', m.auditLog.length + ' 条')
      }, {
        /* 红线 21：Secondary 同时最多 1 个展开，
           故新增段不给 open —— 「数据规模」保持默认展开。 */
        t: '平台全景 · 四层框架', hint: '点击展开',
        body: LV.map(function (x) {
          return '<div class="fr e1"><h4><i class="fr-i">' + x[0] + '</i>' + x[1] +
            '</h4><p>' + x[2] + '</p></div>';
        }).join('')
      }],
      buttons: [{ t: '关闭', cls: 'pri', fn: function () { V.closeDrawer(); } }]
    });
  };
  V.ACTS.tbBell = function () {
    var role = V.getRole();
    var ts = V.aiMyTasks(role);
    var items = ts.slice(0, 8).map(function (t) {
      var late = !!(t.due && t.due < V.TODAY);
      return '<div class="row g8" style="padding:8px 0">' +
        '<span class="tg ' + (late ? 'tg-red' : 'tg-blue') + '">' + (late ? '已逾期' : '待处理') + '</span>' +
        '<span class="f12">' + V.esc(t.title) + '</span><span class="sp"></span>' +
        '<span class="cd-n">' + V.esc(V.relDay(t.due)) + '</span></div>';
    }).join('');
    /* 只列前 8 项就必须在标题里说清「只列了前 8 项」，
       否则用户会以为待办就这么点 —— 少报比不报更糟。 */
    V.openDrawer({
      title: '待处理提醒',
      tag: V.ROLE_CN[role] + ' · ' + ts.length + ' 项',
      tagCls: ts.length ? 'tg-orange' : 'tg-gray',
      mainTitle: ts.length ? (ts.length > 8 ? '最近 8 项（共 ' + ts.length + ' 项）' : '全部 ' + ts.length + ' 项')
        : '当前无待办',
      main: items || '<div class="empty"><b>·</b>当前没有待处理事项</div>',
      buttons: [{ t: '去处理', cls: 'pri', fn: function () { V.closeDrawer(); V.go(V.tbBellGo()); } },
        { t: '关闭', fn: function () { V.closeDrawer(); } }]
    });
  };

})();
