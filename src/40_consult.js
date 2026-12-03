/* ============================================================
   40_consult.js · 咨询师台（12 项导航）+ 患者 360 共用视图
   完整流程：C-1 建档 / C-2 预约 / C-3 改约 / C-4 取消 / C-5 进 360
        C-6 编辑 / C-7 随访 / C-8 录音 / C-9 咨询记录 / C-10 方案讲解
        C-11 收款（→P4）/ C-12 报告
   ============================================================ */
(function () {
  'use strict';
  var V = window.__V9;
  var esc = V.esc, $ = V.$;
  var VIEWS = (V.VIEWS.consultant = V.VIEWS.consultant || {});

  /* ---------- 小工具 ---------- */
  function tbl(head, rows, emptyTxt) {
    if (!rows.length) return V.empty(emptyTxt || '暂无数据');
    return '<table class="tbl"><thead><tr>' + head.map(function (h) {
      return '<th' + (h.r ? ' style="text-align:right"' : '') + '>' + h.t + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  }
  function mine() { return V.visiblePatients(); }
  function myPids() { return mine().map(function (p) { return p.id; }); }
  /* 我的今日预约：只看本人名下、未取消的当日档期（原来直接取 s.visits 是全院说明，已修正） */
  function myAppts() {
    return V.MOCKDB.appointments.filter(function (a) {
      return a.date === V.TODAY && a.status !== 'cancelled' && a.consultantId === V.getUid();
    });
  }
  function byPid(list) { var m = {}; list.forEach(function (o) { (m[o.patientId] = m[o.patientId] || []).push(o); }); return m; }
  function pName(id) { var p = V.getPatientById(id); return p ? p.name : '—'; }
  function pLink(id) {
    var p = V.getPatientById(id);
    if (!p) return '—';
    return '<button class="lk" data-act="c360" data-pid="' + id + '">' + esc(p.name) + '</button>';
  }
  function myTasks() {
    return V.MOCKDB.tasks.filter(function (t) { return t.assigneeId === V.getUid() && t.status === '待处理'; });
  }
  V.pName = pName; V.pLink = pLink; V.byPid = byPid; V.mine = mine;

  /* ---------- Rev11 批2：看板视图（按生命周期 P1–P8 分栏，仅展示）----------
     只读视图：卡片刻意不带任何「改阶段」动作，避免出现绕过统一写入点的第二条路径。
     卡片本体是 data-act="c360"，点进 360 档案；阶段推进仍在各自流程里完成。 */
  V.kbBoard = function (list) {
    return '<div class="kb">' + V.LC8.map(function (lc) {
      var col = list.filter(function (p) { return p.lifecycle === lc; });
      return '<div class="kb-c"><div class="kb-h">' + V.lcTag(lc) +
        '<span class="sp"></span><span class="cd-n">' + V.lcSt7(lc) + '</span>' +
        '<span class="tg tg-gray">' + col.length + '</span></div><div class="kb-b">' +
        (col.length ? col.map(function (p) {
          var d = V.getDoctorById(p.doctorId);
          return '<button class="kb-i" data-act="c360" data-pid="' + p.id + '">' +
            '<span class="kb-t">' + esc(p.name) + '</span>' +
            '<span class="kb-s">' + esc(V.mask('f_phone', p.phone, 'consultant')) + ' · ' + esc(p.source) + '</span>' +
            '<span class="kb-s">主诊 ' + esc(d ? d.name : '未分配') +
            (p.risk === 'high' ? ' · 高风险' : '') + '</span></button>';
        }).join('') : '<div class="kb-e">本阶段暂无客户</div>') + '</div></div>';
    }).join('') + '</div>';
  };

  /* ============================================================
     患者 360（咨询师 / 医生共用同一实现）
     ============================================================ */
  V.p360 = function (pid, role, seg) {
    role = role || V.getRole();
    var p = V.scopedPatient(pid);
    if (!p) {
      return { title: '患者 360', desc: '不在当前角色的可见范围内', body: V.empty('该患者不在你的负责范围内（角色隔离生效）'), actions: [] };
    }
    var c = V.getConsultantById(p.consultantId), d = V.getDoctorById(p.doctorId);
    var recs = V.getRecordsByPatient(pid), tls = V.getTimelineByPatient(pid);
    var tfs = V.getTreatmentsByPatient(pid), ods = V.getOrdersByPatient(pid);
    var fus = V.getFollowupsByPatient(pid), ins = V.getAiInsightsByPatient(pid);

    /* Rev11 · C1：Tab 化 + 角色可见性 */
    var TABS = V.P360_TABS(role);
    var cur = V.segPick('patients', seg, TABS);

    var actions = role === 'doctor'
      ? [{ t: '录音', k: 'cAudio', attr: ' data-pid="' + pid + '"' }, { t: '不良反应上报', k: 'dComplication', attr: ' data-pid="' + pid + '"' }]
      : [{ t: '录音', k: 'cAudio', attr: ' data-pid="' + pid + '"' },
      { t: '发起随访', k: 'cFollowup', attr: ' data-pid="' + pid + '"' }];

    var head = '<div class="dw-ctx" style="margin-bottom:12px">' + V.patientLine(p, role) + '</div>';
    var body = '';

    if (cur === 'info') {
      /* 医生不看价值分层（§6-5）：从标签里剔除「高价值」 */
      var tags = (p.tags || []).filter(function (t) { return role !== 'doctor' || t.indexOf('高价值') < 0; });
      var info = '<div class="cd"><div class="cd-h"><span>基本信息</span><span class="cd-n">' + p.id + '</span><span class="sp"></span>' +
        (role === 'consultant'
          ? '<button class="bt" data-act="cEdit" data-pid="' + pid + '">编辑</button>'
          : '<span class="tg tg-gray">只读</span>') +
        '</div><div class="cd-b"><div class="gr g4">' +
        kv('姓名', p.name) + kv('电话', V.mask('f_phone', p.phone, role)) +
        kv('生日', p.birthday ? (p.birthday + '（' + age(p.birthday) + ' 岁）') : '—') + kv('来源', p.source) +
        kv('患者编号', p.id) + kv('咨询师', c ? c.name : '—') + kv('主诊医生', d ? d.name : '未分配') +
        kv('客户住址', V.mask('f_addr', p.addr || '—', role)) +
        '</div></div>' +
        '<div class="cd-f" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;border-radius:0 0 var(--r10) var(--r10)">' +
        '<span class="cd-n">用户标签</span>' +
        tags.map(function (t) { return '<span class="tg tg-blue">' + esc(t) + '</span>'; }).join('') +
        (p.risk ? '<span class="tg ' + (p.risk === 'high' ? 'tg-red' : 'tg-orange') + '">风险等级 ' + (p.risk === 'high' ? '高' : '中') + '</span>' : '<span class="tg tg-gray">风险等级 低</span>') +
        '<span class="sp"></span>' + V.lcBar(p.lifecycle) +
        (p.inConsult ? '<span class="tg tg-teal">诊疗中</span>' : '') +
        '</div></div>';
      var tlCard = '<div class="cd"><div class="cd-h"><span>操作记录</span><span class="cd-n">' + tls.length + ' 条</span></div><div class="cd-b">' +
        (tls.length ? '<div class="tl">' + tls.map(function (t) {
          return '<div class="tl-i" data-k="' + (/不良反应|上报|风险/.test(t.event) ? 'risk' : /收款|开始治疗|完成治疗|随访完成/.test(t.event) ? 'key' : '') + '">' +
            '<div class="tl-t">' + t.ts + ' · ' + esc((V.getUserById(t.by) || {}).name || t.by) + '</div>' +
            '<div class="tl-c">' + esc(t.event) + '</div></div>';
        }).join('') + '</div>' : V.empty('暂无事件')) + '</div></div>';
      body = head + '<div class="gr g23"><div class="col g12">' + info + V.tlHTML(p, role) + '</div>' +
        '<div class="col g12">' + tlCard + '</div></div>';

    } else if (cur === 'buy') {
      var total = ods.reduce(function (a, o) { return a + o.amount; }, 0);
      var paid = ods.filter(function (o) { return o.status !== '待支付'; }).reduce(function (a, o) { return a + o.amount; }, 0);
      var odRows = ods.map(function (o) {
        return '<tr><td class="mono thin">' + o.id + '</td><td>' + esc(o.items.join('、')) + '</td>' +
          '<td class="num">' + V.mask('f_amount', V.money(o.amount), role) + '</td>' +
          '<td class="thin">' + esc(o.method) + '</td><td>' + odTag(o.status) + '</td>' +
          '<td class="thin mono">' + o.ts + '</td></tr>';
      });
      body = head + '<div class="gr g4" style="margin-bottom:12px">' +
        '<div class="kpi"><div class="kpi-l">累计消费</div><div class="kpi-v">' + V.mask('f_amount', V.money(total), role) + '</div><div class="kpi-d">' + ods.length + ' 笔订单</div></div>' +
        '<div class="kpi"><div class="kpi-l">已收款</div><div class="kpi-v">' + V.mask('f_amount', V.money(paid), role) + '</div><div class="kpi-d">不含待支付</div></div>' +
        '<div class="kpi"><div class="kpi-l">待支付</div><div class="kpi-v">' + V.mask('f_amount', V.money(total - paid), role) + '</div><div class="kpi-d">需催收跟进</div></div>' +
        '<div class="kpi"><div class="kpi-l">分期笔数</div><div class="kpi-v">' + ods.filter(function (o) { return o.status === '已分期'; }).length + '<small>笔</small></div><div class="kpi-d">按合同履约</div></div></div>' +
        '<div class="cd"><div class="cd-h"><span>订单明细</span><span class="cd-n">金额单位：人民币</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '订单号' }, { t: '项目' }, { t: '金额', r: 1 }, { t: '方式' }, { t: '状态' }, { t: '时间' }], odRows, '暂无订单') + '</div>' +
        '<div class="cd-f">金额受「敏感字段权限」管控：院长在「合规中心 · 敏感字段权限」里关掉开关后，全站该字段显示 ***。</div></div>';

    } else if (cur === 'srv') {
      var canWrite = role === 'doctor';
      var tfRows = tfs.map(function (t) {
        return '<tr><td>' + esc(t.project) + '</td>' +
          '<td class="thin mono">' + (canWrite ? esc(t.batchNo) : '已归档') + '</td>' +
          '<td>' + tfTag(t.stage) + '</td>' +
          '<td class="thin">' + esc((V.getDoctorById(t.doctorId) || {}).name || '—') + '</td>' +
          '<td class="thin mono">' + t.ts + '</td></tr>';
      });
      var diag = '';
      if (role === 'doctor') {
        var last = recs.filter(function (r) { return r.type === 'diagnosis'; })[0];
        var el = (last && last.data && last.data.elem) || {
          basis: '（候选）超声示真皮浅层回声均匀，未见明显异常',
          uncertainty: '（候选）个体愈合差异，效果窗口 ±2 周',
          gap: '（候选）缺手术后 72h 皮温记录',
          counter: '（候选）若出现持续灼热需排除热损伤'
        };
        diag = '<div class="cd"><div class="cd-h"><span>AI 结论（四要素）</span>' +
          '<span class="cd-n">' + (last ? '最近更新 ' + last.ts : '尚未采纳') + '</span><span class="sp"></span>' +
          '<button class="bt" data-act="dElemEdit" data-pid="' + pid + '">采纳 / 修改</button></div><div class="cd-b">' +
          V.ELEMS.map(function (e2) {
            return '<div class="fr ' + e2.cls + '"><h4><i class="fr-i">' + e2.i + '</i>' + e2.t + '</h4><p>' + esc(el[e2.k] || '—') + '</p></div>';
          }).join('') +
          '<div class="mm-note">四要素缺任意一项，就不能下结论；采纳后会写入诊断记录并留下痕迹。</div></div></div>';
      }
      /* D3 疗效追踪时间轴：按复测时间铺开（医生唯一可录入复测的角色） */
      var ef = V.effOf(pid), effCard = '';
      if (ef.length) {
        effCard = '<div class="cd"><div class="cd-h"><span>疗效追踪时间轴</span>' +
          '<span class="cd-n">VISIA 四维，分数越低越好</span><span class="sp"></span>' +
          '<button class="bt tint" data-act="cGoEff">看全部疗效档案</button></div><div class="cd-b">' +
          ef.map(function (e) {
            var pts = [{ at: e.baseAt, t: '术前基线' }].concat((e.checks || []).map(function (ck, i) {
              return { at: ck.at, t: '第 ' + (i + 1) + ' 次复测', ck: ck };
            }));
            return '<div class="row g8"><span class="b6">' + esc(e.project) + '</span>' +
              '<span class="sp"></span><span class="cd-n">' + esc(e.status) + '</span></div>' +
              '<div class="tl">' + pts.map(function (x) {
                var rate = null;
                if (x.ck) {
                  var t2 = 0;
                  V.EFF_DIMS.forEach(function (dd) { t2 += V.effRate(e.base[dd.k], x.ck[dd.k]); });
                  rate = Math.round(t2 / V.EFF_DIMS.length * 10) / 10;
                }
                return '<div class="tl-i"' + (rate === null ? '' : (rate < 0 ? ' data-k="risk"' : ' data-k="key"')) + '>' +
                  '<div class="tl-t">' + esc(String(x.at).slice(5, 16)) + ' · ' + esc(x.t) + '</div>' +
                  '<div class="tl-c">' + (rate === null
                    ? '基线：' + V.EFF_DIMS.map(function (dd) { return dd.t + ' ' + e.base[dd.k]; }).join(' / ')
                    : '平均改善 ' + (rate > 0 ? '+' : '') + rate + '% · ' + esc(x.ck.satisfaction ? ('满意度 ' + x.ck.satisfaction) : '未填满意度')) +
                  '</div></div>';
              }).join('') + '</div>';
          }).join('') + '</div>' +
          '<div class="cd-f">复测只有医生能录入（' + (role === 'doctor' ? '本角色可录' : '本角色只读') + '）；缺术前基线的档案算不出改善率。</div></div>';
      }
      body = head + '<div class="gr g23"><div class="col g12">' + diag + V.mmHTML(pid, true) + '</div>' +
        '<div class="col g12">' + effCard +
        '<div class="cd"><div class="cd-h"><span>治疗记录</span><span class="cd-n">' + tfs.length + ' 条</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '项目' }, { t: '批次号' }, { t: '阶段' }, { t: '医生' }, { t: '时间' }], tfRows, '暂无治疗记录') + '</div>' +
        '<div class="cd-f">' + (canWrite
          ? '批次号是手术前检查的双闸门之一，仅主诊医生可见。'
          : '术前资料（批次号等）仅主诊医生可见：咨询师侧只显示「已归档」，不显示具体批号。') + '</div></div></div></div>';

    } else if (cur === 'fu') {
      var openNodes = fus.filter(function (f) { return f.status === '待执行'; });
      var canWriteFu = role === 'consultant';
      var slaRows = openNodes.map(function (f) {
        return '<tr><td class="thin">' + esc(fuScene(f.scene)) + '</td><td class="num mono">D' + f.day + '</td>' +
          '<td class="thin">' + esc(f.channel) + '</td><td class="thin mono">' + esc(String(f.ts).slice(5, 16)) + '</td>' +
          '<td>' + V.slaHTML(f.ts, 0) + '</td>' +
          '<td><div class="ops">' + (canWriteFu
            ? '<button class="bt tint" data-act="cFuExec" data-id="' + f.id + '">执行随访</button>'
            : '<span class="thin">只读</span>') + '</div></td></tr>';
      });
      var fuRows = fus.map(function (f) {
        return '<tr><td>' + esc(fuScene(f.scene)) + '</td><td class="num mono">D' + f.day + '</td>' +
          '<td class="thin">' + esc(f.channel) + '</td><td class="thin">' + esc(f.content) + '</td>' +
          '<td>' + fuTag(f.status) + '</td><td class="thin mono">' + f.ts + '</td></tr>';
      });
      var myComp = (V.MOCKDB.complaints || []).filter(function (x) { return x.patientId === pid; });
      var openComp = myComp.filter(function (x) { return x.status !== '已关闭' && x.status !== '已驳回'; }).length;
      body = head + '<div class="cd"><div class="cd-h"><span>待执行随访与 SLA</span>' +
        '<span class="tg ' + (openNodes.length ? 'tg-orange' : 'tg-green') + '">' + openNodes.length + ' 条</span>' +
        '<span class="sp"></span><span class="cd-n">每次渲染现算，不设定时器</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '场景' }, { t: '天数' }, { t: '渠道' }, { t: '计划时间' }, { t: 'SLA' }, { t: '操作' }],
          slaRows, '暂无待执行节点') + '</div>' +
        '<div class="cd-f">SLA = 计划时间距现在的小时数：>4h 灰 / 1–4h 橙 / &lt;1h 或超时 红。</div></div>' +
        '<div class="cd"><div class="cd-h"><span>客诉工单</span>' +
        '<span class="tg ' + (openComp ? 'tg-red' : 'tg-gray') + '">' + myComp.length + ' 单</span><span class="sp"></span>' +
        (role === 'consultant'
          ? '<button class="bt tint" data-act="cCompNew" data-pid="' + pid + '">发起客诉</button>'
          : '<span class="cd-n">仅咨询师可代录</span>') + '</div>' +
        '<div class="cd-b p0">' + (myComp.length ? V.compTable(myComp) : V.empty('暂无客诉')) + '</div>' +
        '<div class="cd-f">流程：咨询师代录 → 按类型自动分派 → 归口角色处理 → <b>院长关闭</b>。「信息来源」必填。</div></div>' +
        '<div class="cd"><div class="cd-h"><span>随访记录</span><span class="cd-n">' + fus.length + ' 条</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '场景' }, { t: '天数' }, { t: '渠道' }, { t: '内容' }, { t: '状态' }, { t: '时间' }], fuRows, '暂无随访记录') + '</div></div>';

    } else {
      /* 画像：四个方面对三种角色都渲染 —— 基线本就是 4 个，
         权限矩阵里没有「某角色不得看某一方面」这一条（只限制消费金额/价值分层）。 */
      var dims = [
        { k: 'talk', t: '需求发现', cls: 'e1', i: '①' },
        { k: 'risk', t: '风险提示', cls: 'e2', i: '②' },
        { k: 'timing', t: '时机建议', cls: 'e3', i: '③' },
        { k: 'gap', t: '话术建议', cls: 'e4', i: '④' }
      ];
      var aiHTML = '<div class="cd"><div class="cd-h"><span>AI 辅助判断</span>' +
        '<span class="cd-n">' + dims.length + ' 个方面 · 都带可信度，只作参考，不替代医生判断</span><span class="sp"></span>' +
        '<button class="bt" data-act="cAi' + (role === 'doctor' ? 'Re' : '') + 'gen" data-pid="' + pid + '">重新生成</button></div><div class="cd-b">' +
        dims.map(function (dim, i) {
          var hit = ins.filter(function (x) { return x.type === dim.k; })[0];
          var txt = hit ? hit.text : (dim.k === 'risk' && p.risk
            ? '当前标记为' + (p.risk === 'high' ? '高风险' : '中风险') + '，建议治疗前复核禁忌'
            : '暂无该项发现，可点击右上角生成');
          var cf = hit ? hit.confidence : 0.55;
          return '<div class="fr ' + dim.cls + '"><h4><i class="fr-i">' + dim.i + '</i>' + dim.t + '</h4>' +
            '<p>' + esc(txt) + '</p>' +
            '<div class="row g8 mt8"><span class="cd-n">可信度</span><span class="lx-cf"><i style="width:' + Math.round(cf * 100) + '%"></i></span>' +
            '<span class="cd-n">' + Math.round(cf * 100) + '%</span></div></div>';
        }).join('') + '</div>' +
        '<div class="cd-f">' + (role === 'consultant'
          ? '四个方面都可参考；临床判断以医生的诊断记录为准，本页不替代诊断。'
          : role === 'doctor'
            ? '四个方面都可参考；消费金额与价值分层不在本页（权限矩阵）。'
            : '院长可见全部 4 个方面（只读监督）。') + '</div></div>';
      var talk = role === 'doctor' ? '' : '<div class="cd"><div class="cd-h"><span>可用话术</span>' +
        '<span class="cd-n">按客户当前分类匹配 · 常量模板，不新增数据表</span></div><div class="cd-b">' +
        V.TALK_TPL.filter(function (t) { return V.segmentOf(p).indexOf(t.seg) >= 0; })
          .map(V.talkCard).join('') + '</div></div>';
      body = head + '<div class="gr g23"><div class="col g12">' + aiHTML + '</div>' +
        '<div class="col g12">' + talk + '</div></div>';
    }

    return {
      title: p.name + ' · 患者 360',
      desc: 'C-5 / D-2 仅显示该患者 · 当前角色 ' + V.ROLE_CN[role] + ' · Tab 按角色可见',
      actions: actions, tabs: TABS, seg: cur, body: body
    };
  };
  function age(b) { var d = new Date(String(b).replace(/-/g, '/')); return new Date().getFullYear() - d.getFullYear(); }
  function kv(k, v) { return '<div><div class="cd-n">' + esc(k) + '</div><div class="f12 b6">' + esc(v) + '</div></div>'; }
  function tfTag(s) {
    var m = { '待排期': 'tg-gray', '进行中': 'tg-teal', '已完成': 'tg-green', '已取消': 'tg-red' };
    return '<span class="tg ' + (m[s] || 'tg-gray') + '">' + esc(s) + '</span>';
  }
  function odTag(s) {
    var m = { '待支付': 'tg-orange', '已支付': 'tg-green', '已分期': 'tg-blue', '已退款': 'tg-red' };
    return '<span class="tg ' + (m[s] || 'tg-gray') + '">' + esc(s) + '</span>';
  }
  function fuTag(s) {
    var m = { '未开始': 'tg-gray', '待执行': 'tg-orange', '已完成': 'tg-green',
      '已跳过': 'tg-blue', '已取消': 'tg-gray' };
    return '<span class="tg ' + (m[s] || 'tg-gray') + '">' + esc(s) + '</span>';
  }
  function fuScene(k) { var s = V.FUP.scene(k); return s ? s.t : k; }
  /* 提醒场景文案：FU_SCENES 之外还有术前 / 预约两类提醒场景，
     必须给出中文标签，不能把 preop / booking 这类英文枚举直接渲染到页面上。 */
  function rmScene(k) {
    var s = V.FUP.scene(k);
    if (s) return s.t;
    return ({ preop: '术前提醒', booking: '预约提醒' })[k] || k;
  }
  V.tfTag = tfTag; V.odTag = odTag; V.fuTag = fuTag; V.fuScene = fuScene; V.rmScene = rmScene;

  /* ============================================================
     1 · 工作台
     ============================================================ */
  VIEWS.workbench = function () {
    var s = V.stats(), ts = myTasks();
    var kpi = [
      { l: '今日我的预约', ico: '\u{1F4C5}', trend: 'appt', v: myAppts().length, d: '含待确认 ' + myAppts().filter(function (a) { return a.status === 'pending'; }).length + ' 条' },
      { l: '待跟进随访', ico: '\u{1F514}', trend: 'followup', v: V.MOCKDB.followups.filter(function (f) {
          return f.status === '待执行' && myPids().indexOf(f.patientId) >= 0; }).length, d: '手术后节点触达' },
      { l: '待收款订单', ico: '\u{1F4B3}', trend: 'order', v: V.MOCKDB.orders.filter(function (o) {
          return o.status === '待支付' && myPids().indexOf(o.patientId) >= 0; }).length, d: V.money(V.MOCKDB.orders.filter(function (o) {
            return o.status === '待支付' && myPids().indexOf(o.patientId) >= 0; }).reduce(function (a, o) { return a + o.amount; }, 0)) },
      { l: '我的客户', ico: '\u{1F465}', trend: 'patient', v: mine().length, d: '仅本人负责' }
    ];
    var body = V.aiSummaryHTML('consultant') +
      '<div class="gr g4" style="margin-bottom:12px">' + kpi.map(function (k) {
      return V.kpiCard(k);
    }).join('') + '</div>' +
      /* MainTask：永远展开 */
      /* Rev7 改造 6：主内容区分为左 2/3（原有内容不动） + 右 1/3（AI 主动工作卡）。
         左栏用 .col（flex column，无 gap）承接：内部各卡自带 mt12，
         与原先「直排 + mt12」的纵向节奏逐像素一致，不引入新的间距档。 */
      '<div class="gr g23"><div class="col">' +
      '<div class="cd"><div class="cd-h"><span>待我处理</span><span class="tg tg-red">' + ts.filter(function (t) {
        return !V.isTodoDone('consultant/workbench', t.id); }).length + ' 项未完成</span>' +
      '<span class="sp"></span><span class="cd-n">勾选即完成，系统自动记录</span></div><div class="cd-b p0">' +
      tbl([{ t: '' }, { t: '事项' }, { t: '客户' }, { t: '截止' }, { t: '操作' }],
        ts.map(function (t) {
          var done = V.isTodoDone('consultant/workbench', t.id);
          return '<tr' + (done ? ' data-done="1"' : '') + '><td style="width:26px">' + V.todoBox('consultant/workbench', t.id, done) + '</td>' +
            '<td class="td-name">' + esc(t.title) + '</td>' +
            '<td>' + (t.patientId ? pLink(t.patientId) : '—') + '</td>' +
            '<td class="thin">' + V.relDay(t.due) + '</td>' +
            '<td><div class="ops">' +
            (t.patientId ? '<button class="bt" data-act="c360" data-pid="' + t.patientId + '">进 360</button>' : '') +
            (t.type === 'followup' && t.patientId ? '<button class="bt" data-act="cFollowup" data-pid="' + t.patientId + '">发起随访</button>' : '') +
            (t.type === 'order' && t.patientId ? '<button class="bt" data-act="cPay" data-pid="' + t.patientId + '">去收款</button>' : '') +
            '</div></td></tr>';
        }), '今日无待办') + '</div><div class="cd-f">勾选即完成，系统会自动写入操作记录，可在「客户全程记录」中查阅。</div></div>' +
      '<div class="cd mt12"><div class="cd-h"><span>我的客户阶段分布</span><span class="cd-n">阶段信息的唯一来源</span></div><div class="cd-b"><div class="bars">' +
      V.LC8.map(function (lc) {
        var n = mine().filter(function (p) { return p.lifecycle === lc; }).length;
        return '<div class="bar-r"><span class="bar-t">' + lc + ' ' + V.lcSt7(lc) + '</span><span class="bar"><i style="width:' + (n / Math.max(1, mine().length) * 100) + '%"></i></span><span class="num">' + n + ' 人</span></div>';
      }).join('') + '</div></div></div>' +
      '</div><div class="col g12">' +
      /* 右 1/3：AI 主动工作卡在上（首屏第一眼），接待标准流程在下。 */
      V.aiWorkCardHTML('consultant') +
      '<div class="cd"><div class="cd-h"><span>接待标准流程</span><span class="cd-n">4 步</span></div><div class="cd-b">' +
      ['① 建档与需求确认', '② 面诊与记录（可录音）', '③ 方案讲解并标记已讲解', '④ 收款 → 转待治疗'].map(function (x, i) {
        return '<div class="row g8" style="padding:8px 0' + (i ? ';border-top:1px solid var(--bd2)' : '') + '">' +
          '<span class="tg tg-blue">' + (i + 1) + '</span><span class="f12">' + esc(x) + '</span>' +
          '<span class="sp"></span><span class="cd-n">' + ['C-1', 'C-8/C-9', 'C-10', 'C-11'][i] + '</span></div>';
      }).join('') + '</div></div></div></div>';

    /* AI 建议三态区（Rev4 功能2）：只看本人负责客户；已采纳 / 已忽略一并列出，
       撤销入口就落在这张卡里。按钮用 .bt / .bt tint，不占实心主色名额。 */
    var aiMine = V.MOCKDB.aiInsights.filter(function (i) {
      return myPids().indexOf(i.patientId) >= 0;
    }).sort(function (a, b) {
      return (a.status === '待确认' ? 0 : 1) - (b.status === '待确认' ? 0 : 1);
    }).slice(0, 5);
    body += '<div class="cd mt12"><div class="cd-h"><span>AI 建议</span>' +
      '<span class="tg tg-orange">' + aiMine.filter(function (i) { return i.status === '待确认'; }).length +
      ' 条待确认</span><span class="sp"></span>' +
      '<span class="cd-n">采纳后自动生成任务，采纳过可撤销</span></div>' +
      '<div class="cd-b">' + V.aiList(aiMine, { empty: '暂无 AI 建议' }) + '</div></div>';
    return {
      title: '咨询师工作台', desc: '首屏即待办 · 主轴：客户推进与随访', actions: [
        { t: '新建患者', k: 'cNewPatient', cls: 'pri' }, { t: '新建预约', k: 'cNewAppt' }], body: body
    };
  };
  V.BADGE.badgeSchedule = function () {
    return V.MOCKDB.appointments.filter(function (a) {
      return a.consultantId === V.getUid() && a.date === V.TODAY && a.status === 'pending';
    }).length || null;
  };
  V.BADGE.badgeFollowup = function () {
    var pids = V.visiblePatients().map(function (p) { return p.id; });
    return V.MOCKDB.followups.filter(function (f) { return f.status === '待执行' && pids.indexOf(f.patientId) >= 0; }).length || null;
  };
  V.BADGE.badgeBilling = function () {
    var pids = V.visiblePatients().map(function (p) { return p.id; });
    return V.MOCKDB.orders.filter(function (o) { return o.status === '待支付' && pids.indexOf(o.patientId) >= 0; }).length || null;
  };

  /* ============================================================
     2 · 患者 360
     ============================================================ */
  /* Rev11：必须转发 seg —— 否则 360 的 Tab 点了不生效（回落 info） */
  VIEWS.patients = function (pid, seg) {
    if (pid) return V.p360(pid, 'consultant', seg);
    /* Rev11 批2：列表级子标签（客户列表 / 看板视图）。
       与 360 详情共用同一把 V.SEG['patients'] 钥匙 —— 靠 segPick 归一化：
       从详情退回列表时传进来的可能是 'info'/'srv'，非法值自动回落到 'list'。 */
    var LIST_TABS = [{ k: 'list', t: '客户列表' }, { k: 'board', t: '看板视图' }];
    var lcur = V.segPick('patients', seg, LIST_TABS);
    /* Rev11 · 多筛选组合：状态存 V.FILTER['patients']（内存态，不进 hash） */
    var FLT = [
      { k: 'lc', t: '阶段', opts: V.LC8.map(function (k) { return { v: k, t: k + ' ' + V.LC_ST7[k] }; }) },
      { k: 'src', t: '来源', opts: V.SOURCES.map(function (x) { return { v: x, t: x }; }) },
      { k: 'risk', t: '风险', opts: [{ v: 'high', t: '高' }, { v: 'mid', t: '中' }, { v: 'low', t: '低' }] },
      { k: 'doc', t: '主诊', opts: V.MOCKDB.users.filter(function (u) { return u.role === 'doctor'; })
        .map(function (u) { return { v: u.id, t: u.name }; }) }
    ];
    var f = V.flt('patients', FLT);
    var all = mine().filter(function (p) {
      return V.hit(p.lifecycle, f.lc) && V.hit(p.source, f.src)
        && V.hit(p.risk === 'high' ? 'high' : (p.risk ? 'mid' : 'low'), f.risk)
        && V.hit(p.doctorId, f.doc);
    });
    V.pruneSel('patients', all.map(function (p) { return p.id; }));
    var rows = all.map(function (p) {
      var d = V.getDoctorById(p.doctorId);
      var lastTl = V.getTimelineByPatient(p.id)[0];
      return '<tr><td class="p0">' + V.selBox('patients', p.id) + '</td>' +
        '<td>' + pLink(p.id) + ' <span class="cd-n mono">' + p.id + '</span></td>' +
        '<td class="thin mono">' + esc(V.mask('f_phone', p.phone, 'consultant')) + '</td>' +
        '<td>' + V.lcTag(p.lifecycle) + '</td>' +
        '<td class="thin">' + esc(p.source) + '</td>' +
        '<td class="thin">' + esc(d ? d.name : '未分配') + '</td>' +
        '<td class="thin">' + esc(lastTl ? lastTl.event : '—') + '</td>' +
        '<td><div class="ops"><button class="bt" data-act="c360" data-pid="' + p.id + '">查看 360</button>' +
        '<button class="bt" data-act="cEdit" data-pid="' + p.id + '">编辑</button>' +
        '<button class="bt" data-act="cFollowup" data-pid="' + p.id + '">随访</button></div></td></tr>';
    });
    if (lcur === 'board') {
      return {
        title: '患者 360',
        desc: '看板视图 · 按生命周期 P1–P8 分栏 · 仅展示（不支持拖动改阶段）· ' + all.length + ' 位客户',
        actions: [{ t: '新建患者', k: 'cNewPatient', cls: 'pri' }],
        tabs: LIST_TABS, seg: lcur,
        body: V.fltBar('patients', FLT) + V.kbBoard(all) +
          '<div class="cd-n" style="margin-top:12px">共 ' + all.length + ' 位客户，分 ' + V.LC8.length +
          ' 个阶段；点卡片进入 360 档案。本视图只读，不会改变客户数据。</div>'
      };
    }
    return {
      title: '患者 360', desc: '仅本人负责客户 · 筛后 ' + all.length + ' / 共 ' + mine().length + ' 位',
      actions: [{ t: '新建患者', k: 'cNewPatient', cls: 'pri' }],
      tabs: LIST_TABS, seg: lcur,
      body: V.fltBar('patients', FLT) +
        '<div class="cd"><div class="cd-h"><span>我的客户</span><span class="cd-n">勾选行首方框可批量操作</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '' }, { t: '姓名' }, { t: '电话' }, { t: '阶段' }, { t: '来源' },
          { t: '主诊' }, { t: '最近事件' }, { t: '操作' }], rows, '暂无客户') + '</div>' +
        V.bulkBar('patients', all.length, [
          { k: 'cBulkFu', t: '批量发起随访' },
          { k: 'cBulkBook', t: '批量预约', cls: 'pri' }
        ]) + '</div>'
    };
  };

  /* ============================================================
     3 · 预约排程
     ============================================================ */
  VIEWS.schedule = function () {
    var ap = V.MOCKDB.appointments.filter(function (a) {
      return a.consultantId === V.getUid();
    }).sort(function (a, b) { return (a.date + a.startTime).localeCompare(b.date + b.startTime); });
    var rows = ap.map(function (a) {
      var conf = a.status !== 'cancelled' ? V.checkConflict(a.consultantId, a.date, a.startTime, a.duration, a.id) : [];
      return '<tr' + (a.status === 'cancelled' ? ' data-done="1"' : '') + '><td class="mono thin">' + a.date + '</td>' +
        '<td class="mono">' + a.startTime + '–' + V.fromMinutes(V.minutes(a.startTime) + a.duration) + '</td>' +
        '<td>' + pLink(a.patientId) + '</td><td>' + esc(a.project) + '</td><td class="thin">' + esc(a.room) + '</td>' +
        '<td>' + apTag(a.status) + '</td>' +
        '<td>' + (conf.length ? '<span class="tg tg-red">冲突 ' + conf.length + '</span>' : '<span class="tg tg-green">无冲突</span>') + '</td>' +
        '<td><div class="ops">' +
        (a.status === 'cancelled' ? '<span class="thin">已释放</span>' :
          '<button class="bt" data-act="cReschedule" data-id="' + a.id + '">改期</button>' +
          '<button class="bt dgr" data-act="cCancelAppt" data-id="' + a.id + '">取消</button>') +
        '</div></td></tr>';
    });
    return {
      title: '预约排程', desc: '新建 / 改期 / 取消 · 冲突检测 + 最近 3 个可用时段建议',
      actions: [{ t: '新建预约', k: 'cNewAppt', cls: 'pri' }],
      body: '<div class="cd"><div class="cd-h"><span>我的档期</span><span class="cd-n">' + ap.length + ' 条</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '日期' }, { t: '时段' }, { t: '客户' }, { t: '项目' }, { t: '房间' }, { t: '状态' }, { t: '冲突检测' }, { t: '操作' }], rows, '暂无预约') + '</div></div>'
    };
  };
  function apTag(s) {
    var m = { pending: 'tg-orange', confirmed: 'tg-green', cancelled: 'tg-gray' };
    var t = { pending: '待确认', confirmed: '已确认', cancelled: '已取消' };
    return '<span class="tg ' + m[s] + '">' + t[s] + '</span>';
  }

  /* ============================================================
     4 · 咨询记录
     ============================================================ */
  VIEWS.consults = function () {
    var pids = myPids();
    var recs = V.MOCKDB.records.filter(function (r) { return pids.indexOf(r.patientId) >= 0; })
      .sort(function (a, b) { return b.ts.localeCompare(a.ts); });
    var rows = recs.map(function (r) {
      return '<tr><td>' + pLink(r.patientId) + '</td><td>' + recType(r.type) + '</td>' +
        '<td class="thin">' + esc((r.data && r.data.chief) || (r.data && r.data.title) || '—') + '</td>' +
        '<td class="thin">' + esc((V.getUserById(r.by) || {}).name || r.by) + '</td>' +
        '<td class="thin mono">' + r.ts + '</td></tr>';
    });
    return {
      title: '咨询记录', desc: '面诊前记录（C-9）· 新增即写 records + auditLog',
      actions: [{ t: '记录咨询', k: 'cRecord', cls: 'pri' }],
      body: '<div class="cd"><div class="cd-h"><span>记录列表</span><span class="cd-n">' + recs.length + ' 条</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '客户' }, { t: '类型' }, { t: '主诉 / 标题' }, { t: '记录人' }, { t: '时间' }], rows, '暂无记录') + '</div></div>'
    };
  };
  function recType(t) {
    var m = { consult: ['咨询', 'tg-blue'], exam: ['检查', 'tg-teal'], consent: ['知情同意', 'tg-green'], diagnosis: ['诊断', 'tg-purple'] };
    var x = m[t] || ['其他', 'tg-gray'];
    return '<span class="tg ' + x[1] + '">' + x[0] + '</span>';
  }

  /* ============================================================
     5 · 方案讲解（只读方案 + 记录讲解）
     ============================================================ */
  VIEWS.plans = function () {
    var cand = mine().filter(function (p) { return V.lcSi(p.lifecycle) >= 3 && V.lcSi(p.lifecycle) <= 4; });
    var rows = cand.map(function (p) {
      var ods = V.getOrdersByPatient(p.id);
      var plan = ods.length ? ods[0].items.join('、') : (V.PROJECTS[0] + '（待定）');
      var tls = V.getTimelineByPatient(p.id);
      var told = tls.filter(function (t) { return /方案已讲解/.test(t.event); })[0];
      return '<tr><td>' + pLink(p.id) + '</td><td>' + V.lcTag(p.lifecycle) + '</td>' +
        '<td><span class="tg tg-line">只读方案</span> ' + esc(plan) + '</td>' +
        '<td>' + (told ? '<span class="tg tg-green">已讲解</span> <span class="thin">' + told.ts + '</span>' : '<span class="tg tg-orange">未讲解</span>') + '</td>' +
        '<td><div class="ops"><button class="bt tint" data-act="cPlan" data-pid="' + p.id + '">记录讲解</button></div></td></tr>';
    });
    return {
      title: '方案讲解', desc: '只读方案 + 记录讲解（C-10）· 咨询师不可改医学方案；套餐价目来自院长的套餐配置',
      actions: [],
      body: '<div class="cd"><div class="cd-h"><span>待讲解客户</span><span class="cd-n">方案为只读，本页只写讲解记录</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '客户' }, { t: '阶段' }, { t: '方案（只读）' }, { t: '讲解状态' }, { t: '操作' }], rows, '暂无待讲解客户') + '</div><div class="cd-f">方案由医生出具、本页为只读；记录讲解后会写入客户全程记录，可追溯讲解时间。</div></div>' +
        '<div class="cd" style="margin-top:12px"><div class="cd-h"><span>套餐价目</span>' +
        '<span class="cd-n">' + V.MOCKDB.packageDefs.filter(V.pkgEnabled).length + ' 个在售套餐 · 由院长在「项目资产 → 套餐配置」维护</span>' +
        '<span class="sp"></span><span class="cd-n">本页只读</span></div>' +
        '<div class="cd-b p0">' + V.pkgTable(V.MOCKDB.packageDefs.filter(V.pkgEnabled), false) + '</div></div>'
    };
  };

  /* ============================================================
     6 · 随访中心（Rev4 · 规则 → 计划 → 执行 → 回收）
     四个子标签 = 一条流程。每一步都回答两件事：
       「刚刚发生了什么」（状态反馈） / 「接下来能做什么」（下一步动作）
     导航不加项：全部收在本模块内，守住 12/7/7 的 26 项契约。
     ============================================================ */
  function fuKpi(l, v, d) {
    return '<div class="kpi"><div class="kpi-l">' + esc(l) + '</div><div class="kpi-v">' + v +
      '</div><div class="kpi-d">' + esc(d) + '</div></div>';
  }
  function fuPlanTag(s) {
    var m = { '待启动': 'tg-gray', '进行中': 'tg-blue', '已完成': 'tg-green', '已终止': 'tg-red' };
    return '<span class="tg ' + (m[s] || 'tg-gray') + '">' + esc(s) + '</span>';
  }
  function fuBar(st) {
    return '<div class="pg"><i style="width:' + st.pct + '%"></i></div>' +
      '<div class="cd-n mt8">已完成 ' + st.done + '/' + st.total + ' 个节点' +
      (st.open ? ' · 待执行 ' + st.open : '') +
      (st.overdue ? ' · <b style="color:var(--red)">逾期 ' + st.overdue + '</b>' : '') +
      (st.skip ? ' · 已跳过 ' + st.skip : '') +
      (st.cancel ? ' · 已取消 ' + st.cancel : '') + '</div>';
  }
  /* 计划卡：把「一个客户的整条随访链」摊平，省得用户跨页拼信息 */
  function fuPlanCard(pl) {
    var p = V.getPatientById(pl.patientId);
    var rule = V.fuRule(pl.ruleId);
    var st = V.fuPlanStat(pl);
    var rows = V.fuNodesOf(pl.id).map(function (f) {
      var fl = V.fuNodeFlags(f);
      return '<tr><td class="thin mono">D' + f.day + '</td><td class="thin">' + esc(fuScene(f.scene)) + '</td>' +
        '<td>' + fuTag(f.status) + (fl.length ? ' ' + fl.map(V.fuFlagTag).join('') : '') + '</td>' +
        '<td class="thin mono">' + esc(String(f.ts).slice(5, 16)) + '</td>' +
        '<td class="thin">' + (f.result ? esc(f.result) : '—') + '</td>' +
        '<td><div class="ops">' + (f.status === '待执行'
          ? '<button class="bt tint" data-act="cFuExec" data-id="' + f.id + '">执行</button>'
          : '<span class="thin">' + esc(f.status) + '</span>') + '</div></td></tr>';
    });
    var foot = [];
    if (pl.status === '进行中' || pl.status === '待启动') {
      foot.push('<button class="bt" data-act="cFuPlanTerm" data-id="' + pl.id + '">终止计划</button>');
    }
    if (pl.exception) {
      foot.push('<button class="bt tint" data-act="cFuPlanResume" data-id="' + pl.id + '">清除异常并恢复</button>');
    }
    return '<div class="cd">' +
      '<div class="cd-h"><span>' + esc(p ? p.name : '—') + ' · ' + esc(pl.project) + '</span>' +
      fuPlanTag(pl.status) + (pl.exception ? ' ' + V.fuFlagTag(pl.exception.k) : '') +
      '<span class="sp"></span><span class="cd-n">规则：' + esc(rule ? rule.name : '临时随访') + '</span></div>' +
      '<div class="cd-b"><div style="padding:12px 12px 2px">' + fuBar(st) + '</div>' +
      (pl.exception ? '<div class="f12" style="padding:0 12px 8px;color:var(--orange)">异常说明：' +
        esc(pl.exception.note || '—') + '</div>' : '') +
      tbl([{ t: '天数' }, { t: '场景' }, { t: '状态' }, { t: '计划时间' }, { t: '结果' }, { t: '操作' }],
        rows, '该计划暂无节点（规则未配置节点时不会生成计划）') +
      '</div><div class="cd-f">' + (foot.length ? foot.join(' ') + ' ' : '') +
      '<span class="muted">节点全部办结后，计划会自动转为「已完成」，不需要手工收尾。</span></div></div>';
  }
  /* 异常卡：一张卡 = 一个异常 + 对应的分流动作（异常不独占用计划状态，只是叠加标记） */
  function fuExcCard(pl) {
    var p = V.getPatientById(pl.patientId);
    var k = pl.exception.k;
    var st = V.fuPlanStat(pl);
    var acts = {
      unreachable: '<button class="bt tint" data-act="cFuRetry" data-id="' + pl.id + '">改企微渠道重试</button>' +
        '<button class="bt" data-act="cFuDowngrade" data-id="' + pl.id + '">按降频跳过 1 个节点</button>',
      overdue: '<button class="bt tint" data-act="cFuNudge" data-id="' + pl.id + '">催办并生成待办</button>' +
        (st.next ? '<button class="bt" data-act="cFuExec" data-id="' + st.next.id + '">立即执行</button>' : ''),
      deferred: '<button class="bt tint" data-act="cFuPlanResume" data-id="' + pl.id + '">恢复计划</button>',
      recheck: '<button class="bt tint" data-act="cFuRecheck" data-pid="' + pl.patientId + '">开复诊预约</button>' +
        (st.next ? '<button class="bt" data-act="cFuExec" data-id="' + st.next.id + '">继续随访</button>' : ''),
      lost: '<button class="bt" data-act="c360" data-pid="' + pl.patientId + '">查看客户 360</button>'
    }[k] || '';
    return '<div class="fr ' + ((k === 'overdue' || k === 'unreachable') ? 'e3' : 'e2') + '">' +
      '<h4><i class="fr-i">' + ((k === 'overdue' || k === 'unreachable') ? '③' : '②') + '</i>' +
      esc(p ? p.name : '—') + ' · ' + esc(pl.project) + ' ' + V.fuFlagTag(k) + '</h4>' +
      '<p>' + esc(pl.exception.note || '—') +
      '<span class="muted">（' + esc(String(pl.exception.at || '').slice(5, 16)) + '）</span></p>' +
      '<div class="cd-n mt8">' + (st.next
        ? '下一步节点：D' + st.next.day + ' ' + esc(fuScene(st.next.scene)) + ' · 计划时间 ' + esc(String(st.next.ts).slice(5, 16))
        : '该计划已无待执行节点，可清除异常后收尾') + '</div>' +
      '<div class="ops mt8">' + acts + '</div></div>';
  }

  VIEWS.followup = function (pid, seg) {
    var TABS = [
      { k: 'plan', t: '随访计划' },
      { k: 'queue', t: '待执行' },
      { k: 'rule', t: '规则库' },
      { k: 'recycle', t: '异常回收' }
    ];
    var pids = myPids();
    var plans = V.MOCKDB.fuPlans.filter(function (x) { return pids.indexOf(x.patientId) >= 0; })
      .sort(function (a, b) { return String(b.ts).localeCompare(String(a.ts)); });
    var openNodes = V.MOCKDB.followups.filter(function (f) {
      return pids.indexOf(f.patientId) >= 0 && f.status === '待执行';
    }).sort(function (a, b) { return String(a.ts).localeCompare(String(b.ts)); });
    var flagged = openNodes.filter(function (f) { return V.fuNodeFlags(f).length; });
    var exc = plans.filter(function (pl) { return !!pl.exception; });
    TABS[1].n = openNodes.length;
    TABS[2].n = V.MOCKDB.fuRules.filter(function (r) { return r.status === '启用'; }).length;
    TABS[3].n = exc.length + flagged.length;
    if (TABS[3].n) TABS[3].warn = 1;
    /* 键必须与 V.renderMain 读的 V.SEG[mod] 一致：mod 是裸模块名（followup）。
       写 'consultant/followup' 会得到一个永远没人读的影子键 —— 直调 ACTS.seg
       切标签时完全不生效（界面上只是侥幸能跑，因为 data-mod 用的是 mod）。 */
    var cur = V.segPick('followup', seg, TABS);

    var overDueCnt = openNodes.filter(function (f) {
      return V.fuNodeFlags(f).indexOf('overdue') >= 0;
    }).length;
    var body = '';

    if (cur === 'plan') {
      body = '<div class="gr g4" style="margin-bottom:12px">' +
        fuKpi('进行中的计划', plans.filter(function (x) { return x.status === '进行中'; }).length + '<small>个</small>', '按规则生成，自动推进') +
        fuKpi('待执行节点', openNodes.length + '<small>条</small>', '含未到时间已到期的') +
        fuKpi('逾期节点', overDueCnt + '<small>条</small>', '计划时间已过仍未执行') +
        fuKpi('异常计划', exc.length + '<small>个</small>', '失联 / 逾期 / 暂缓 / 需复诊 / 流失') + '</div>' +
        (plans.length ? plans.map(fuPlanCard).join('')
          : V.empty('还没有随访计划，点右上角「新建随访计划」按规则生成'));
    } else if (cur === 'queue') {
      var qrows = openNodes.map(function (f) {
        var fl = V.fuNodeFlags(f);
        var pl = V.fuPlan(f.planId);
        return '<tr><td>' + pLink(f.patientId) + '</td><td class="thin">' + esc(fuScene(f.scene)) + '</td>' +
          '<td class="num mono">D' + f.day + '</td><td class="thin">' + esc(f.channel) + '</td>' +
          '<td class="thin mono">' + esc(String(f.ts).slice(5, 16)) + '</td>' +
          '<td>' + (fl.length ? fl.map(V.fuFlagTag).join(' ') : '<span class="tg tg-orange">待执行</span>') + '</td>' +
          '<td class="thin">' + esc(pl ? ((V.fuRule(pl.ruleId) || {}).name || '临时随访') : '临时随访') + '</td>' +
          '<td class="num mono">' + (f.attempt || 0) + '</td>' +
          '<td><div class="ops"><button class="bt tint" data-act="cFuExec" data-id="' + f.id + '">执行随访</button>' +
          '<button class="bt" data-act="cFuCancel" data-id="' + f.id + '">取消</button></div></td></tr>';
      });
      body = '<div class="cd"><div class="cd-h"><span>待执行随访</span>' +
        (flagged.length ? '<span class="tg tg-red">' + flagged.length + ' 条需要优先处理</span>' : '<span class="tg tg-green">暂无异常</span>') +
        '<span class="sp"></span><span class="cd-n">按计划时间由近到远排序 · 逾期节点自动标红</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '客户' }, { t: '场景' }, { t: '天数' }, { t: '渠道' },
          { t: '计划时间' }, { t: '标记' }, { t: '所属规则' }, { t: '已尝试' }, { t: '操作' }], qrows,
          '暂无待执行随访') + '</div>' +
        '<div class="cd-f">「未开始」的节点会在计划时间到达当天自动进入本列表；连续 3 次未接通会自动标记为失联并回流。</div></div>';
    } else if (cur === 'rule') {
      var rrows = V.MOCKDB.fuRules.map(function (r) {
        var hits = V.fuRuleHits(r);
        var made = V.MOCKDB.fuPlans.filter(function (pl) { return pl.ruleId === r.id; }).length;
        return '<tr><td class="b6">' + esc(r.name) + '</td><td class="thin">' + esc(r.kind) + '</td>' +
          '<td class="thin">' + esc((r.scopes || []).join('、')) + '</td>' +
          '<td class="thin">' + esc(r.audience) + '</td>' +
          '<td class="num">' + (r.nodes || []).length + '</td>' +
          '<td class="num">' + hits.length + '</td><td class="num">' + made + '</td>' +
          '<td>' + (r.status === '启用' ? '<span class="tg tg-green">启用</span>' : '<span class="tg tg-gray">暂停</span>') + '</td>' +
          '<td><div class="ops">' +
          '<button class="bt tint" data-act="cFuRuleRun" data-id="' + r.id + '">生成计划</button>' +
          '<button class="bt" data-act="cFuRuleTg" data-id="' + r.id + '">' +
          (r.status === '启用' ? '暂停' : '启用') + '</button></div></td></tr>';
      });
      body = '<div class="cd"><div class="cd-h"><span>随访规则库</span>' +
        '<span class="tg tg-blue">' + V.MOCKDB.fuRules.filter(function (r) { return r.status === '启用'; }).length + ' 条启用</span>' +
        '<span class="sp"></span><span class="cd-n">规则决定「谁、在手术后第几天、用什么渠道被触达」</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '规则名' }, { t: '类型' }, { t: '覆盖项目' }, { t: '适用人群' },
          { t: '节点数' }, { t: '命中客户' }, { t: '已生成' }, { t: '状态' }, { t: '操作' }], rrows,
          '暂无规则') + '</div>' +
        '<div class="cd-f">「命中客户」= 我的客户里符合该规则适用人群的人数；「生成计划」会为这些客户批量建立随访计划，已存在计划的客户不会重复生成。</div></div>';
    } else {
      var pendFlags = flagged.filter(function (f) { return !V.fuPlan(f.planId) || !V.fuPlan(f.planId).exception; });
      body = '<div class="gr g2">' +
        '<div class="cd"><div class="cd-h"><span>计划级异常</span>' +
        '<span class="tg ' + (exc.length ? 'tg-red' : 'tg-green') + '">' + exc.length + ' 个</span>' +
        '<span class="sp"></span><span class="cd-n">按异常类型给出对应处置动作</span></div>' +
        '<div class="cd-b">' + (exc.length ? exc.map(fuExcCard).join('')
          : V.empty('暂无异常计划，随访都在正常推进')) + '</div></div>' +
        '<div class="cd"><div class="cd-h"><span>节点级异常</span>' +
        '<span class="tg ' + (pendFlags.length ? 'tg-orange' : 'tg-green') + '">' + pendFlags.length + ' 条</span>' +
        '<span class="sp"></span><span class="cd-n">节点逾期或多次未接通</span></div>' +
        '<div class="cd-b">' + (pendFlags.length ? pendFlags.map(function (f) {
          var fl = V.fuNodeFlags(f);
          return '<div class="row g8" style="padding:8px 12px;border-bottom:1px solid var(--bd2)">' +
            '<span class="sp">' + esc(pName(f.patientId)) + ' · ' + esc(fuScene(f.scene)) + ' · D' + f.day + '</span>' +
            fl.map(V.fuFlagTag).join(' ') +
            '<button class="bt tint" data-act="cFuExec" data-id="' + f.id + '">执行</button></div>';
        }).join('') : V.empty('暂无节点级异常')) + '</div>' +
        '<div class="cd-f">失联 = 连续 3 次未接通（回流主管并降频）；逾期 = 计划时间已过仍未执行（标红催办）。两者都是叠加标记，不会覆盖计划本身的状态。</div></div>' +
        '</div>';
    }

    return {
      title: '随访中心',
      desc: '规则 → 计划 → 执行 → 异常回收 · 完成随访后客户阶段自动变为 P7 随访中',
      tabs: TABS, seg: cur,
      actions: cur === 'queue'
        ? [{ t: '发起临时随访', k: 'cFollowupPick' }]
        : cur === 'plan'
          ? [{ t: '新建随访计划', k: 'cFuPlanNew', cls: 'pri' }]
          : [],
      body: body
    };
  };

  /* ============================================================
     7 · 费用结算
     ============================================================ */
  VIEWS.billing = function () {
    var pids = myPids();
    var ods = V.MOCKDB.orders.filter(function (o) { return pids.indexOf(o.patientId) >= 0; })
      .sort(function (a, b) { return b.ts.localeCompare(a.ts); });
    var paid = ods.filter(function (o) { return o.status !== '待支付'; }).reduce(function (a, o) { return a + o.amount; }, 0);
    var pend = ods.filter(function (o) { return o.status === '待支付'; }).reduce(function (a, o) { return a + o.amount; }, 0);
    var rows = ods.map(function (o) {
      return '<tr><td class="mono thin">' + o.id + '</td><td>' + pLink(o.patientId) + '</td>' +
        '<td class="thin">' + esc(o.items.join('、')) + '</td><td class="num">' + V.money(o.amount) + '</td>' +
        '<td class="thin">' + esc(o.method) + '</td><td>' + odTag(o.status) + '</td><td class="thin mono">' + o.ts + '</td>' +
        '<td><div class="ops">' + (o.status === '待支付'
          ? '<button class="bt tint" data-act="cPay" data-pid="' + o.patientId + '" data-oid="' + o.id + '">收款</button>' +
          '<button class="bt" data-act="cOrderCancel" data-id="' + o.id + '">作废</button>'
          : '<button class="bt" data-act="cRefund" data-id="' + o.id + '">退款</button>') + '</div></td></tr>';
    });
    return {
      title: '费用结算', desc: '收款 / 分期 / 退款（C-11）· 收款到账后阶段变为 P4',
      actions: [{ t: '办理收款', k: 'cPayPick', cls: 'pri' }],
      body: '<div class="gr g3" style="margin-bottom:12px">' +
        '<div class="kpi"><div class="kpi-l">已收款</div><div class="kpi-v">' + V.money(paid) + '</div><div class="kpi-d">不含待支付</div></div>' +
        '<div class="kpi"><div class="kpi-l">待收款</div><div class="kpi-v">' + V.money(pend) + '</div><div class="kpi-d">需催收跟进</div></div>' +
        '<div class="kpi"><div class="kpi-l">订单笔数</div><div class="kpi-v">' + ods.length + '<small>笔</small></div><div class="kpi-d">含分期 ' +
        ods.filter(function (o) { return o.status === '已分期'; }).length + ' 笔</div></div></div>' +
        '<div class="cd"><div class="cd-h"><span>订单列表</span><span class="cd-n">金额单位：人民币</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '订单号' }, { t: '客户' }, { t: '项目' }, { t: '金额', r: 1 }, { t: '方式' }, { t: '状态' }, { t: '时间' }, { t: '操作' }], rows, '暂无订单') + '</div></div>'
    };
  };

  /* ============================================================
     8 · 提醒记录管理
     ============================================================ */
  VIEWS.reminders = function () {
    var pids = myPids();
    var rms = V.MOCKDB.reminders.filter(function (r) { return pids.indexOf(r.patientId) >= 0; })
      .sort(function (a, b) { return b.ts.localeCompare(a.ts); });
    var rows = rms.map(function (r) {
      return '<tr><td>' + pLink(r.patientId) + '</td><td class="thin">' + esc(rmScene(r.scene)) + '</td>' +
        '<td class="thin">' + esc(r.channel) + '</td><td class="thin">' + esc(r.content) + '</td>' +
        '<td>' + (r.status === '已发送' ? '<span class="tg tg-green">已发送</span>' : '<span class="tg tg-orange">待发送</span>') + '</td>' +
        '<td class="thin mono">' + r.ts + '</td>' +
        '<td><div class="ops">' + (r.status !== '已发送'
          ? '<button class="bt tint" data-act="cRemSend" data-id="' + r.id + '">发送</button>' : '<span class="thin">—</span>') + '</div></td></tr>';
    });
    return {
      title: '提醒记录管理', desc: '提醒发送记录 · 每次发送都会留痕',
      actions: [{ t: '新建提醒', k: 'cRemNew', cls: 'pri' }],
      body: '<div class="cd"><div class="cd-h"><span>提醒记录</span><span class="cd-n">' + rms.length + ' 条</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '客户' }, { t: '场景' }, { t: '渠道' }, { t: '内容' }, { t: '状态' }, { t: '时间' }, { t: '操作' }], rows, '暂无提醒') + '</div></div>'
    };
  };

  /* ============================================================
     9 · 诊疗执行（只读）
     ============================================================ */
  VIEWS.execution = function () {
    var pids = myPids();
    var tfs = V.MOCKDB.treatments.filter(function (t) { return pids.indexOf(t.patientId) >= 0; })
      .sort(function (a, b) { return b.ts.localeCompare(a.ts); });
    var rows = tfs.map(function (t) {
      return '<tr><td>' + pLink(t.patientId) + '</td><td>' + esc(t.project) + '</td>' +
        '<td class="mono thin">' + esc(t.batchNo) + '</td><td>' + tfTag(t.stage) + '</td>' +
        '<td class="thin">' + esc((V.getDoctorById(t.doctorId) || {}).name || '—') + '</td>' +
        '<td class="thin mono">' + t.ts + '</td><td class="thin">只读</td></tr>';
    });
    return {
      title: '诊疗执行', desc: '只读查看（咨询师不参与治疗执行）· 本页不提供任何写操作',
      actions: [],
      body: '<div class="cd"><div class="cd-h"><span>执行记录</span><span class="tg tg-gray">只读</span>' +
        '<span class="sp"></span><span class="cd-n">评估 / 手术前检查 / 执行均由医生台完成</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '客户' }, { t: '项目' }, { t: '批次号' }, { t: '阶段' }, { t: '医生' }, { t: '时间' }, { t: '权限' }], rows, '暂无执行记录') + '</div></div>'
    };
  };

  /* ============================================================
     10 · 客户全程记录
     ============================================================ */
  VIEWS.lifecycle = function (pid, seg) {
    var TABS = [
      { k: 'stage', t: '阶段视图' },
      { k: 'segment', t: '客户分类' },
      { k: 'eff', t: '疗效追踪' }
    ];
    var ps = mine();
    var pids = ps.map(function (p) { return p.id; });
    var eff = V.MOCKDB.efficacy.filter(function (e) { return pids.indexOf(e.patientId) >= 0; });
    var withBase = eff.filter(function (e) { return !!e.base; });
    var worse = withBase.filter(function (e) { return V.effAvgRate(e) < 0; }).length;
    var avgAll = withBase.length
      ? Math.round(withBase.reduce(function (a, e) { return a + V.effAvgRate(e); }, 0) / withBase.length * 10) / 10
      : 0;
    var riskN = V.segPatients('risk').length;
    TABS[1].n = riskN; if (riskN) TABS[1].warn = 1;
    TABS[2].n = eff.length;
    var cur = V.segPick('lifecycle', seg, TABS);
    var body = '';
    var pItem = function (p) {
      return '<div class="row g8" style="padding:8px 12px;border-bottom:1px solid var(--bd2)">' +
        '<button class="lk" data-act="c360" data-pid="' + p.id + '">' + esc(p.name) + '</button>' +
        '<span class="sp"></span><span class="cd-n mono">' + p.id + '</span></div>';
    };

    if (cur === 'stage') {
      var cols = V.LC8.map(function (lc) {
        var list = ps.filter(function (p) { return p.lifecycle === lc; });
        return '<div class="cd"><div class="cd-h"><span>' + lc + '</span><span class="cd-n">' + V.lcSt7(lc) + '</span>' +
          '<span class="sp"></span><span class="tg tg-blue">' + list.length + '</span></div><div class="cd-b p0">' +
          (list.length ? list.map(pItem).join('')
            : '<div class="empty" style="padding:12px 0;font-size:11px">—</div>') + '</div></div>';
      }).join('');
      body = '<div class="gr g4" style="margin-bottom:12px">' +
        '<div class="kpi"><div class="kpi-l">我的客户</div><div class="kpi-v">' + ps.length + '<small>人</small></div></div>' +
        '<div class="kpi"><div class="kpi-l">咨询期（P1–P3）</div><div class="kpi-v">' +
        ps.filter(function (p) { return V.lcSi(p.lifecycle) <= 3; }).length + '<small>人</small></div></div>' +
        '<div class="kpi"><div class="kpi-l">治疗期（P4–P5）</div><div class="kpi-v">' +
        ps.filter(function (p) { return V.lcSi(p.lifecycle) === 4 || V.lcSi(p.lifecycle) === 5; }).length + '<small>人</small></div></div>' +
        '<div class="kpi"><div class="kpi-l">维护期（P6–P8）</div><div class="kpi-v">' +
        ps.filter(function (p) { return V.lcSi(p.lifecycle) >= 6; }).length + '<small>人</small></div></div></div>' +
        '<div class="gr g4">' + cols + '</div>';
    } else if (cur === 'segment') {
      var cards = V.SEGMENTS.map(function (sg) {
        var list = ps.filter(function (p) { return V.segmentOf(p).indexOf(sg.k) >= 0; });
        return '<div class="cd"><div class="cd-h"><span>' + esc(sg.t) + '</span><span class="sp"></span>' +
          '<span class="tg ' + (sg.k === 'risk' ? 'tg-red' : 'tg-blue') + '">' + list.length + '</span></div>' +
          '<div class="cd-b p0">' + (list.length ? list.map(pItem).join('')
            : '<div class="empty" style="padding:12px 0;font-size:11px">—</div>') + '</div>' +
          '<div class="cd-f">' + esc(sg.desc) + '</div></div>';
      }).join('');
      body = '<div class="cd-n" style="margin-bottom:12px">一人可命中多类；「流失提醒」优先级最高，' +
        '不会被「活跃客户」掩盖。分类说明与随访异常、疗效追踪同源。</div>' +
        '<div class="gr g3">' + cards + '</div>';
    } else {
      var effCards = eff.map(function (e) {
        var p = V.getPatientById(e.patientId);
        var head = (p ? '<button class="lk" data-act="c360" data-pid="' + p.id + '">' + esc(p.name) + '</button>' : '—') +
          '<span class="cd-n">' + esc(e.project) + '</span>';
        if (!e.base) {
          return '<div class="cd"><div class="cd-h">' + head + '<span class="sp"></span>' +
            '<span class="tg tg-orange">缺术前基线</span></div>' +
            '<div class="cd-b p0"><div class="empty" style="padding:12px 0;font-size:11px">' +
            '没有术前基线就算不出改善率，也不允许新增复测。</div></div>' +
            '<div class="cd-f">请在治疗台补录术前基线后再复测</div></div>';
        }
        var avg = V.effAvgRate(e);
        var last = V.effLatest(e);
        var dimRows = V.EFF_DIMS.map(function (d) {
          var b = e.base[d.k], c = V.effCur(e)[d.k], r = V.effDimRate(e, d.k);
          var cls = r > 0 ? 'tg-green' : (r < 0 ? 'tg-red' : 'tg-gray');
          return '<tr><td class="thin">' + esc(d.t) + '</td><td class="num mono">' + b + '</td>' +
            '<td class="num mono">' + c + '</td>' +
            '<td><span class="tg ' + cls + '">' + (r > 0 ? '+' : '') + r + '%</span></td></tr>';
        });   /* tbl() 收「行数组」，这里绝不能 .join('') */
        return '<div class="cd"><div class="cd-h">' + head + '<span class="sp"></span>' +
          '<span class="tg ' + (avg < 0 ? 'tg-red' : 'tg-green') + '">平均改善 ' +
          (avg > 0 ? '+' : '') + avg + '%</span>' +
          '<span class="tg ' + (e.status === '已完成' ? 'tg-green' : 'tg-blue') + '">' + esc(e.status) + '</span></div>' +
          '<div class="cd-b p0">' + tbl([{ t: '方面' }, { t: '术前基线' }, { t: '最近一次' }, { t: '改善率' }],
            dimRows, '暂无复测数据') + '</div>' +
          '<div class="cd-f">' + (last
            ? '最近复测 ' + esc(String(last.at).slice(5, 16)) + ' · 满意度 ' + esc(last.satisfaction || '—')
            : '尚无复测记录，先按基线对比') +
          ' <button class="bt tint" data-act="cEffCheck" data-id="' + e.id + '">新增复测</button></div></div>';
      }).join('');
      body = '<div class="gr g4" style="margin-bottom:12px">' +
        '<div class="kpi"><div class="kpi-l">疗效档案</div><div class="kpi-v">' + eff.length + '<small>份</small></div></div>' +
        '<div class="kpi"><div class="kpi-l">平均改善</div><div class="kpi-v">' + (avgAll > 0 ? '+' : '') + avgAll +
        '<small>%</small></div><div class="kpi-d">四维均值，较术前基线</div></div>' +
        '<div class="kpi"><div class="kpi-l">较基线变差</div><div class="kpi-v">' + worse +
        '<small>份</small></div><div class="kpi-d">会自动回流「需复诊」</div></div>' +
        '<div class="kpi"><div class="kpi-l">缺术前基线</div><div class="kpi-v">' + (eff.length - withBase.length) +
        '<small>份</small></div><div class="kpi-d">无基线无法算改善率</div></div></div>' +
        (eff.length ? effCards : V.empty('还没有疗效档案：治疗完成并录入术前基线后才会出现在这里'));
    }

    return {
      title: '客户全程记录',
      desc: '阶段分类 P1–P8 · 客户分类 · 疗效追踪（VISIA 四维，分数越低越好）',
      actions: [],
      tabs: TABS, seg: cur, body: body
    };
  };
  /* ============================================================
     11 · 报告与归档
     ============================================================ */
  VIEWS.reports = function () {
    var pids = myPids();
    var recs = V.MOCKDB.records.filter(function (r) {
      return pids.indexOf(r.patientId) >= 0 && (r.type === 'exam' || r.type === 'consent' || r.type === 'diagnosis');
    }).sort(function (a, b) { return b.ts.localeCompare(a.ts); });
    var rows = recs.map(function (r) {
      var label = r.type === 'exam' ? (V.EXAM_KIND[r.examType] || '检查') : r.type === 'consent' ? '同意书' : '诊断报告';
      var done = V.isTodoDone('consultant/reports', r.id);
      return '<tr' + (done ? ' data-done="1"' : '') + '><td style="width:26px">' + V.todoBox('consultant/reports', r.id, done) + '</td>' +
        '<td>' + pLink(r.patientId) + '</td><td>' + label + '</td>' +
        '<td class="thin">' + esc((r.data && r.data.finding) || (r.data && r.data.title) || '—') + '</td>' +
        '<td class="thin mono">' + r.ts + '</td>' +
        '<td><div class="ops"><button class="bt" data-act="c360" data-pid="' + r.patientId + '">查看</button></div></td></tr>';
    });
    return {
      title: '报告与归档', desc: '仅本人负责患者的报告 · 勾选即归档',
      actions: [{ t: '新建患者', k: 'cNewPatient', cls: 'pri' }],
      body: '<div class="cd"><div class="cd-h"><span>报告列表</span><span class="cd-n">' + recs.length + ' 份</span></div>' +
        '<div class="cd-b p0">' + tbl([{ t: '' }, { t: '客户' }, { t: '报告类型' }, { t: '摘要' }, { t: '生成时间' }, { t: '操作' }], rows, '暂无报告') + '</div><div class="cd-f">仅收录本人负责患者的检查、同意书与诊断报告；勾选即视为已归档。</div></div>'
    };
  };

  /* ============================================================
     12 · 系统设置
     ============================================================ */
  VIEWS.settings = function () {
    var u = V.currentUser();
    var snap = V.PERSIST.snapshot();
    var v = V.validateMockDB();
    /* Rev8 · 建设依据：取自《医美系统界面参考》§2「痛点的实证数据（不用猜，有出处）」。
       9 条里筛出与本原型四个模块直接相关的 6 条，
       说明与来源照原文写全。不可溯源的数据不进原型。 */
    var EV = [
      ['1', '25.58% · 候诊等待仍被点名要改善',
        '门诊病人认为「候诊、排队、等待时间」需要改善；部分病人反映「虽有分时段预约，但实际进入诊室的时间与预约时段存在较大滞后」。<span class="muted">来源：上海市公立医疗机构病人满意度调查（2026-03 发布）</span>'],
      ['2', '78% · 医护人员在多个系统重复填写同一份信息',
        '同一报告还指出 71% 的医护人员需要使用的系统过多，并用「18 个标签页的医生」形容这种状态。<span class="muted">来源：CCW Digital《2025 科技 VS 人性：医疗行业患者体验研究报告》</span>'],
      ['3', '72% / 69% · 患者长等待与重复告知',
        '72% 的患者面临长等待，69% 被要求重复提供已给过的信息。报告原话：「每次患者被迫重述病史、重述用药清单时，他们感受到的不是『系统复杂性』，而是『你并不真正了解我』。」<span class="muted">来源：CCW Digital《2025 科技 VS 人性：医疗行业患者体验研究报告》</span>'],
      ['4', '80.71% · 三级医院门诊预约率',
        '预约早就普及了，问题不在「能不能约」。故本原型不重做预约入口，而是把「滞后量」对患者可见化。<span class="muted">来源：上海市公立医疗机构病人满意度调查（2026-03 发布）</span>'],
      ['5', '诊疗人员侧碎片化 → 患者等待变长',
        '结论链条：员工端碎片化 → 员工效率低 → 患者等待变长 → 患者被重复提问。说明「一次录入、多处复用」是根因级修复，优先级应高于任何单点功能。<span class="muted">来源：CCW Digital《2025 科技 VS 人性》报告结论段</span>'],
      ['6', '85% · 排队时间超过 15 分钟',
        '安康市「看病难」调查（50 份问卷）中 85% 的群众反映排队超过 15 分钟，最长超过 30 分钟。在医美场景下转化为「前台→咨询师→诊断室→医生→收费」的室内流转，等待段不能是纯损耗。<span class="muted">来源：安康市人民政府《关于安康「看病难」问题的调查》</span>']
    ];
    var evBody = EV.map(function (x) {
      return '<div class="fr e1"><h4><i class="fr-i">' + x[0] + '</i>' + x[1] +
        '</h4><p>' + x[2] + '</p></div>';
    }).join('');
    return {
      title: '系统设置', desc: '个人设置 · 存储状态 · 数据自检',
      actions: [],
      body: '<div class="gr g2">' +
        '<div class="cd"><div class="cd-h"><span>个人设置</span></div><div class="cd-b"><div class="fm">' +
        V.f.text('su_name', '姓名', { value: u.name, req: 1 }) +
        V.f.text('su_dept', '部门', { value: u.dept }) +
        V.f.text('su_phone', '联系电话', { value: u.phone }) +
        V.f.select('su_channel', '默认随访渠道', V.CHANNELS, { value: '企微' }) +
        '<div class="ops"><button class="bt pri lg" data-act="cSaveSettings">保存设置</button>' +
        '<button class="bt lg" data-act="cResetLocal">清空本地快照并重建</button></div>' +
        '</div></div></div>' +
        '<div class="cd"><div class="cd-h"><span>存储与校验</span></div><div class="cd-b">' +
        '<div class="gr g2">' +
        '<div><div class="cd-n">快照键</div><div class="f12 mono">' + V.PERSIST.key + '</div></div>' +
        '<div><div class="cd-n">会话键</div><div class="f12 mono">' + V.PERSIST.sKey + '</div></div>' +
        '<div><div class="cd-n">版本</div><div class="f12 mono">' + V.PERSIST.ver + '（不匹配自动丢弃重建）</div></div>' +
        '<div><div class="cd-n">实体数</div><div class="f12">' + V.PERSIST.entities.length + ' 张表</div></div>' +
        '<div><div class="cd-n">快照时间</div><div class="f12 mono">' + snap.at + '</div></div>' +
        '<div><div class="cd-n">配额降级</div><div class="f12">' + (V.PERSIST.lastErr ? V.PERSIST.lastErr : '正常') + '</div></div>' +
        '</div><div class="sep"></div>' +
        '<div class="row g8"><span class="tg ' + (v.ok ? 'tg-green' : 'tg-red') + '">validateMockDB ' + (v.ok ? 'OK' : 'FAIL') + '</span>' +
        '<span class="cd-n">校验项 ' + v.checked + ' · 问题 ' + v.issues.length + ' · 提示 ' + (v.notes || []).length + '</span></div>' +
        ((v.issues.length || (v.notes || []).length) ? '<div class="mt8">' +
          v.issues.map(function (x) { return '<div class="f12" style="color:var(--red)">• ' + esc(x) + '</div>'; }).join('') +
          (v.notes || []).map(function (x) { return '<div class="f12 muted">• ' + esc(x) + '</div>'; }).join('') + '</div>' : '') +
        '</div></div></div>' +
        /* 放在 .gr.g2 之外：若放进去会占第三个格子，
           而网格行高 = max(左右)，右格就会留一块空洞。 */
        '<div class="cd mt12"><div class="cd-h"><span>建设依据 · 实证数据</span>' +
        '<span class="cd-n">逐条可溯源</span></div>' +
        '<div class="cd-b">' + evBody + '</div>' +
        '<div class="cd-f">下面这些数据不是拍脑袋，也不是拿来装饰的——它们对应的正是本系统已实现的「预约进度透明化、客户 360 客户信息、一次录入多处复用、任务中心」四个模块。</div></div>'
    };
  };

  /* ============================================================
     动作表（C-1 ~ C-12）
     ============================================================ */
  var A = V.ACTS;
  A.c360 = function (el) { V.go('patients', el.getAttribute('data-pid')); };

  /* C-13 新增疗效复测：唯一写入点 V.effNewCheck，四维必须填全且必须是有限数 */
  A.cEffCheck = function (el) {
    var id = el.getAttribute('data-id');
    var ef = null;
    V.MOCKDB.efficacy.forEach(function (e) { if (e.id === id) ef = e; });
    if (!ef) return;
    if (!ef.base) return V.toast('该档案缺少术前基线，请先补录基线', 'warn');
    var p = V.getPatientById(ef.patientId);
    var body = '<div class="fm">' +
      '<div class="mm-note">VISIA 四维分数<b>越低越好</b>：改善率 =（基线 − 本次）/ 基线。' +
      '本次分数高于基线即为「变差」，保存后会自动回流「需复诊」。</div>' +
      '<div class="fm-2">' + V.EFF_DIMS.map(function (d) {
        return V.f.text(d.k, d.t, { req: 1, type: 'number', value: V.effCur(ef)[d.k] });
      }).join('') + '</div>' +
      '<div class="fm-2">' + V.f.select('satisfaction', '客户满意度', ['很满意', '满意', '一般', '不满意'], { req: 1, ph: '请选择' }) +
      V.f.text('note', '备注', { ph: '可不填' }) + '</div></div>';
    V.openModal({
      title: '新增疗效复测（C-13）',
      body: body,
      tag: p ? p.name + ' · ' + ef.project : ef.project,
      buttons: [
        { t: '取消', fn: function () { V.closeModal(); } },
        { t: '保存复测', cls: 'pri', fn: function (root) {
          var d = V.readForm(root), errors = {}, vals = {};
          V.EFF_DIMS.forEach(function (x) {
            var v = parseFloat(d[x.k]);
            /* 空输入会被 parseFloat 变成 NaN，而 typeof NaN === 'number'，
               所以必须显式判 isFinite，否则 NaN 会一路算成改善率并静默入库。 */
            if (!isFinite(v)) errors[x.k] = '请填写' + x.t + '分数';
            else vals[x.k] = v;
          });
          if (!d.satisfaction) errors.satisfaction = '请选择客户满意度';
          if (Object.keys(errors).length) {
            V.applyErrors(root, errors);
            V.toast('四维分数必须填全且为数字（越低越好）', 'err');
            return;
          }
          vals.satisfaction = d.satisfaction;
          vals.note = d.note || '';
          var r = V.effNewCheck(id, vals);
          if (!r.ok) { V.toast(r.reason, 'err'); return; }
          V.closeModal();
          V.toast(r.warn ? r.warn : '已录入复测：平均改善 ' + r.avg + '%', r.warn ? 'warn' : 'ok');
          V.rerender();
        } }
      ]
    });
  };

  /* 从 360 页跳到「疗效追踪」子标签（子标签状态只放内存，不进 hash） */
  A.cGoEff = function () { V.SEG['lifecycle'] = 'eff'; V.go('lifecycle'); };

  /* Rev11：原先「360 页补一块疗效追踪」的包装层已删除 ——
     360 改成 Tab 化之后，追加到 o.body 的内容会跑到所有 Tab 外面；
     该内容（含「看全部疗效档案」入口）已并入「服务」Tab 的疗效追踪时间轴。 */

  /* C-1 新建患者 */
  A.cNewPatient = function () {
    var body = '<div class="fm">' +
      '<div class="fm-2">' + V.f.text('name', '姓名', { req: 1, ph: '请输入真实姓名' }) + V.f.text('phone', '电话', { req: 1, ph: '11 位手机号', attr: ' maxlength="11"' }) + '</div>' +
      '<div class="fm-2">' + V.f.text('birthday', '生日', { type: 'date' }) + V.f.select('source', '来源', V.SOURCES, { req: 1, ph: '请选择来源' }) + '</div>' +
      '<div class="fm-2">' + V.f.select('project', '意向项目', V.PROJECTS, { ph: '可不选' }) + V.f.text('note', '备注', { ph: '其他补充信息' }) + '</div>' +
      '<div class="mm-note">校验：姓名必填 · 电话唯一且格式正确 · 来源必选。4 处入口共用同一实现（工作台 / 预约排程 / 随访中心 / 报告与归档）。</div></div>';
    V.openModal({
      title: '新建患者（C-1）', body: body, buttons: [
        { t: '取消', fn: function () { V.closeModal(); } },
        {
          t: '保存并建档', cls: 'pri', fn: function (root) {
            var d = V.readForm(root), r = V.createPatient(d);
            if (!r.ok) { V.applyErrors(root, r.errors); V.toast('校验未通过：' + Object.keys(r.errors).map(function (k) { return r.errors[k]; }).join('；'), 'err'); return; }
            V.closeModal();
            V.toast('已建档：' + r.patient.name + '（' + r.patient.id + '）· 当前 P1 待咨询', 'ok');
            V.rerender();
          }
        }]
    });
  };

  /* C-6 编辑患者（白名单字段） */
  A.cEdit = function (el) {
    var p = V.scopedPatient(el.getAttribute('data-pid'));
    if (!p) return V.toast('无权编辑该患者', 'err');
    var body = '<div class="fm">' +
      '<div class="fm-2">' + V.f.text('name', '姓名', { req: 1, value: p.name }) + V.f.text('phone', '电话', { req: 1, value: p.phone, attr: ' maxlength="11"' }) + '</div>' +
      '<div class="fm-2">' + V.f.text('birthday', '生日', { type: 'date', value: p.birthday || '' }) +
      V.f.select('source', '来源', V.SOURCES, { req: 1, value: p.source }) + '</div>' +
      '<div class="mm-note">不可修改：患者编号 ' + p.id + ' · 咨询师 ' + esc(p.consultantId) + ' · 主诊医生 ' + esc(p.doctorId || '未分配') +
      ' · 当前阶段 ' + p.lifecycle + '（阶段只能由业务动作推进，不能手动改）</div></div>';
    V.openModal({
      title: '编辑患者信息（C-6）', body: body, buttons: [
        { t: '取消', fn: function () { V.closeModal(); } },
        {
          t: '保存', cls: 'pri', fn: function (root) {
            var r = V.updatePatient(p.id, V.readForm(root));
            if (!r.ok) { V.applyErrors(root, r.errors); V.toast(r.errors ? Object.keys(r.errors).map(function (k) { return r.errors[k]; }).join('；') : r.reason, 'err'); return; }
            V.closeModal(); V.toast('已保存并留痕（' + (r.changed.join('，') || '无字段变化') + '）', 'ok'); V.rerender();
          }
        }]
    });
  };

  /* C-2 新建预约 / C-3 改约 */
  function apptForm(pre) {
    var ps = mine();
    return '<div class="fm">' +
      V.f.select('patientId', '患者', ps.map(function (p) { return { v: p.id, t: p.name + '（' + p.id + ' · ' + p.lifecycle + '）' }; }), { req: 1, ph: '请选择患者', value: pre.patientId }) +
      '<div class="fm-2">' + V.f.select('project', '项目', V.PROJECTS, { req: 1, value: pre.project }) +
      V.f.select('room', '房间', V.ROOMS, { req: 1, value: pre.room }) + '</div>' +
      '<div class="fm-2">' + V.f.text('date', '日期', { type: 'date', req: 1, value: pre.date }) +
      V.f.text('startTime', '开始时间', { type: 'time', req: 1, value: pre.startTime }) + '</div>' +
      '<div class="fm-2">' + V.f.select('duration', '时长（分钟）', [{ v: 15, t: '15' }, { v: 30, t: '30' }, { v: 45, t: '45' }, { v: 60, t: '60' }, { v: 90, t: '90' }, { v: 120, t: '120' }], { value: pre.duration || 45 }) +
      V.f.text('note', '备注', { value: pre.note || '' }) + '</div>' +
      '<div id="confBox"></div></div>';
  }
  A.cNewAppt = function () {
    V.openModal({
      title: '新建预约（C-2）', body: apptForm({ date: V.TODAY, startTime: '10:00', duration: 45 }), buttons: [
        { t: '取消', fn: function () { V.closeModal(); } },
        {
          t: '检测冲突并提交', cls: 'pri', fn: function (root) {
            var d = V.readForm(root);
            d.consultantId = V.getUid();
            var r = V.saveAppointment(d);
            if (r.ok) { V.closeModal(); V.toast('预约已保存：' + r.appt.date + ' ' + r.appt.startTime, 'ok'); V.rerender(); return; }
            V.applyErrors(root, r.errors || {});
            if (r.conflict) {
              var html = '<div class="fr e3"><h4><i class="fr-i">!</i>检测到 ' + r.conflict.length + ' 个冲突档期，未提交</h4>' +
                r.conflict.map(function (a) {
                  return '<p>· ' + a.startTime + '–' + V.fromMinutes(V.minutes(a.startTime) + a.duration) + ' ' +
                    esc(pName(a.patientId)) + ' ' + esc(a.project) + '（' + esc(a.room) + '）</p>';
                }).join('') +
                '<p class="mt8">最近 3 个可用时段：<b>' + (r.suggest.length ? r.suggest.join(' / ') : '当日已无可用时段') + '</b></p></div>';
              V.openModal({
                title: '档期冲突（C-2）',
                body: '<div class="fm">' + html + apptForm({
                  date: d.date, startTime: r.suggest[0] || d.startTime, duration: d.duration,
                  project: d.project, room: d.room, patientId: d.patientId
                }) + '</div>',
                buttons: [
                  { t: '关闭', fn: function () { V.closeModal(); } },
                  {
                    t: '按建议时段提交', cls: 'pri', fn: function (root2) {
                      var d2 = V.readForm(root2); d2.consultantId = V.getUid();
                      var r2 = V.saveAppointment(d2);
                      if (!r2.ok) { V.applyErrors(root2, r2.errors || {}); V.toast('仍冲突，请改用其它时段', 'err'); return; }
                      V.closeModal(); V.toast('已按 ' + r2.appt.startTime + ' 保存预约', 'ok'); V.rerender();
                    }
                  }]
              });
            } else {
              V.toast('请检查必填项', 'err');
            }
          }
        }]
    });
  };
  A.cReschedule = function (el) {
    var a = V.findAppointment(el.getAttribute('data-id'));
    if (!a) return;
    V.openModal({
      title: '改期（C-3）', body: apptForm({ date: a.date, startTime: a.startTime, duration: a.duration, project: a.project, room: a.room, note: a.note, patientId: a.patientId }), buttons: [
        { t: '取消', fn: function () { V.closeModal(); } },
        {
          t: '保存改期', cls: 'pri', fn: function (root) {
            var d = V.readForm(root); d.id = a.id; d.consultantId = a.consultantId;
            var r = V.saveAppointment(d);
            if (!r.ok) { V.applyErrors(root, r.errors || {}); V.toast(r.conflict ? '目标时段与 ' + r.conflict.length + ' 个档期冲突，建议：' + r.suggest.join(' / ') : '请检查必填项', 'err'); return; }
            V.closeModal(); V.toast('改期成功并留痕', 'ok'); V.rerender();
          }
        }]
    });
  };
  A.cCancelAppt = function (el) {
    var a = V.findAppointment(el.getAttribute('data-id'));
    if (!a) return;
    V.confirm({
      title: '取消预约（C-4）', danger: true,
      body: '将取消 <b>' + a.date + ' ' + a.startTime + '</b> · ' + esc(pName(a.patientId)) + ' · ' + esc(a.project) + '<br>取消后档期立即释放，操作会写入操作日志日志。',
      okText: '确认取消', onOk: function () {
        V.cancelAppointment(a.id); V.toast('已取消并释放档期', 'ok'); V.rerender();
      }
    });
  };

  /* C-9 记录咨询 */
  A.cRecord = function () {
    var ps = mine().filter(function (p) { return V.lcSi(p.lifecycle) <= 3; });
    if (!ps.length) return V.toast('当前没有处于咨询期的客户', 'warn');
    V.openModal({
      title: '记录咨询（C-9）',
      body: '<div class="fm">' +
        V.f.select('patientId', '患者', ps.map(function (p) { return { v: p.id, t: p.name + '（' + p.lifecycle + '）' }; }), { req: 1, ph: '请选择' }) +
        V.f.area('chief', '主诉', { req: 1, ph: '客户自述的诉求与期望' }) +
        V.f.area('history', '既往史', { ph: '既往医美 / 治疗史' }) +
        V.f.text('allergy', '过敏史', { ph: '无 / 具体过敏源' }) +
        '<div id="confBox"></div></div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '保存记录', cls: 'pri', fn: function (root) {
          var d = V.readForm(root), errs = {};
          if (!d.patientId) errs.patientId = '请选择患者';
          if (!d.chief) errs.chief = '主诉必填';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); V.toast('请检查必填项', 'err'); return; }
          V.addRecord({
            patientId: d.patientId, type: 'consult', act: '记录咨询',
            data: { chief: d.chief, history: d.history || '—', allergy: d.allergy || '无' },
            timeline: '记录咨询：' + d.chief
          });
          V.closeModal(); V.toast('咨询记录已保存（records + auditLog + timeline）', 'ok'); V.rerender();
        }
      }]
    });
  };

  /* C-10 方案讲解 */
  A.cPlan = function (el) {
    var p = V.scopedPatient(el.getAttribute('data-pid'));
    if (!p) return;
    var ods = V.getOrdersByPatient(p.id);
    var plan = ods.length ? ods[0].items.join('、') : '（方案待医生确认）';
    V.openModal({
      title: '记录方案讲解（C-10）',
      body: '<div class="fm">' +
        '<div class="fr e1"><h4><i class="fr-i">①</i>只读方案</h4><p>' + esc(p.name) + ' · ' + esc(plan) + '</p>' +
        '<p class="muted f12 mt8">方案由医生制定，咨询师仅可记录讲解过程，不可修改方案内容。</p></div>' +
        V.f.select('grade', '客户反馈', ['认可，同意推进', '有顾虑，需再答疑', '需要与家人商量', '价格待确认'], { req: 1, value: '认可，同意推进' }) +
        V.f.area('note', '讲解要点记录', { req: 1, ph: '讲解了哪些内容、客户关注点' }) +
        V.f.select('next', '下一步动作', ['安排收款', '再约一次沟通', '转医生评估'], { value: '安排收款' }) +
        '<div id="confBox"></div></div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '标记已讲解', cls: 'pri', fn: function (root) {
          var d = V.readForm(root), errs = {};
          if (!d.note) errs.note = '讲解要点必填';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); V.toast('请填写讲解要点', 'err'); return; }
          V.track({ patientId: p.id, event: '方案已讲解：' + d.grade + ' · ' + d.note + ' · 下一步：' + d.next });
          V.audit('方案讲解', p.id + ' ' + p.name + ' · ' + d.grade, V.getUid());
          V.aiInsight({ patientId: p.id, type: 'talk', act: '生成方案讲解要点', text: '讲解后反馈「' + d.grade + '」，建议下一步：' + d.next, confidence: 0.72 });
          V.save();
          V.closeModal(); V.toast('已标记「已讲解」并留痕', 'ok'); V.rerender();
        }
      }]
    });
  };

  /* C-7 发起随访 */
  A.cFollowupPick = function () {
    var ps = mine();
    V.openModal({
      title: '发起随访（C-7）',
      body: '<div class="fm">' + V.f.select('patientId', '患者', ps.map(function (p) {
        return { v: p.id, t: p.name + '（' + p.lifecycle + '）' };
      }), { req: 1, ph: '请选择患者' }) + '<div class="mm-note">选择患者后，从 360 或列表行点击「发起随访」可按客户信息匹配场景并生成话术。</div></div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '下一步', cls: 'pri', fn: function (root) {
          var d = V.readForm(root);
          if (!d.patientId) { V.applyErrors(root, { patientId: '请选择患者' }); return; }
          V.closeModal(); A.cFollowup({ getAttribute: function () { return d.patientId; } });
        }
      }]
    });
  };
  A.cFollowup = function (el) {
    var pid = el.getAttribute('data-pid');
    var p = V.scopedPatient(pid);
    if (!p) return V.toast('无权操作该患者', 'err');
    var opts = V.FU_SCENES.map(function (s) { return { v: s.k, t: s.t + ' · ' + s.desc }; });
    V.openDrawer({
      title: '发起随访（C-7）', tag: p.lifecycle + ' ' + V.lcSt7(p.lifecycle), tagCls: 'tg-blue',
      ctx: V.patientLine(p),
      mainTitle: '本页完成，不跳页',
      main: '<div class="fm">' +
        V.f.select('scene', '随访场景', opts, { req: 1, value: 'd3' }) +
        V.f.select('channel', '触达渠道', V.CHANNELS, { value: '企微' }) +
        '<button class="bt lg pri" data-act="cFuGen" data-pid="' + pid + '">按客户信息生成话术</button>' +
        '<div id="fuBox" class="mt8"></div></div>',
      secondary: [{
        t: '患者客户信息（用于匹配话术）', hint: '只读', body:
          '<div class="f12">阶段 <b>' + p.lifecycle + ' ' + V.lcSt7(p.lifecycle) + '</b> · 来源 ' + esc(p.source) +
          '<br>标签：' + (p.tags || []).map(function (t) { return esc(t); }).join('、') + '<br>' +
          '最近治疗：' + (V.getTreatmentsByPatient(pid)[0] ? esc(V.getTreatmentsByPatient(pid)[0].project) : '无') + '</div>'
      }, {
        t: '话术规则', hint: '适用范围', body: '<div class="f12 muted">按客户信息匹配场景 · 携带「修复 / 改善 / 维护 / 复评」建议词 · <b>不直接出现产品名</b> · 避免绝对化表述</div>'
      }],
      buttons: [
        { t: '关闭', fn: function () { V.closeDrawer(); } },
        {
          t: '发起并生成任务', fn: function () {
            var box = $('#fuBox');
            if (!box.getAttribute('data-ready')) return V.toast('请先生成话术', 'warn');
            var scene = $('#f_scene').value, channel = $('#f_channel').value;
            var gen = V.FUP.gen(pid, scene);
            /* 临时单点随访（不挂规则）：planId 明确置 null，走唯一写入点 */
            V.fuAddNode({
              planId: null, patientId: pid, scene: scene,
              day: (V.FUP.scene(scene) || {}).day || 7,
              channel: channel, content: gen.content, status: '待执行', ts: V.ts()
            });
            V.MOCKDB.tasks.unshift({
              id: V.uid('tk'), patientId: pid, type: 'followup', title: '随访触达：' + gen.sceneName,
              due: V.TODAY, status: '待处理', assigneeId: V.getUid(), role: 'consultant'
            });
            V.audit('发起随访', pid + ' ' + gen.sceneName + ' · ' + channel, V.getUid());
            V.track({ patientId: pid, event: '发起随访：' + gen.sceneName + '（' + channel + '）' });
            V.aiInsight({ patientId: pid, type: 'timing', act: '生成随访话术', text: gen.title + ' 话术已生成并采纳', confidence: 0.75 });
            V.save();
            V.closeDrawer(); V.toast('随访任务已创建（followups +1、tasks +1、留痕 3 处）', 'ok'); V.rerender();
          }
        }]
    });
  };
  A.cFuGen = function (el) {
    var pid = el.getAttribute('data-pid');
    var scene = $('#f_scene').value;
    var g = V.FUP.gen(pid, scene);
    var box = $('#fuBox');
    box.setAttribute('data-ready', '1');
    box.innerHTML = '<div class="fr e1"><h4><i class="fr-i">①</i>' + esc(g.title) + '</h4>' +
      '<p>' + esc(g.content) + '</p><div class="mt8">' + g.points.map(function (x) {
        return '<div class="f12 muted">· ' + esc(x) + '</div>';
      }).join('') + '</div></div>' +
      '<div class="fm"><label class="fm-l">可改写（采纳前可编辑）</label>' +
      '<textarea id="fuEdit" style="min-height:78px;padding:8px 12px;border:1px solid var(--bd);border-radius:var(--r6)">' + esc(g.content) + '</textarea></div>' +
      '<div class="mm-note">话术不含任何产品名，建议用词仅限「修复 / 改善 / 维护 / 复评」。</div>';
  };
  /* 旧入口保留为别名：70_lingxi 的卡片仍在调它。
     实现只留一份（cFuExec），否则又是一条绕过状态机的后门。 */
  A.cFuRun = function (el) { return A.cFuExec(el); };
  A.cFuCancel = function (el) {
    var f = fuNode(el.getAttribute('data-id'));
    if (!f) return;
    V.confirm({
      title: '取消随访', danger: true,
      body: '取消 <b>' + esc(fuScene(f.scene)) + '</b> · ' + esc(pName(f.patientId)) + '？<br>' +
        '<span class="muted">取消后节点置为「已取消」，若这是最后一个未办结节点，所属计划会自动收尾。</span>',
      okText: '确认取消', onOk: function () {
        f.status = '已取消';
        f.at = V.ts();
        /* 取消也必须过一遍计划回收，否则计划会永远停在「进行中」 */
        var plan = V.fuPlan(f.planId);
        if (plan) V.fuSettle(plan);
        V.audit('取消随访', f.id + ' ' + fuScene(f.scene), V.getUid());
        V.save();
        V.toast('随访已取消' + (plan ? '，计划状态 ' + plan.status : ''), 'ok');
        V.rerender();
      }
    });
  };
  /* ============================================================
     6.x 随访完整流程动作（Rev4）
     每个动作都保证「有反馈 + 有下一步」，不留悬空状态
     ============================================================ */
  function fuNode(id) {
    var hit = null;
    V.MOCKDB.followups.forEach(function (x) { if (x.id === id) hit = x; });
    return hit;
  }
  /* 执行结果反馈：把「刚发生了什么」与「接下来能做什么」放同一屏 */
  function fuResult(p, f, r) {
    var plan = r.plan;
    var st = plan ? V.fuPlanStat(plan) : null;
    var next = [];
    if (r.needRecheck) {
      next.push('<button class="bt pri" data-act="cFuRecheck" data-pid="' + p.id + '">开复诊预约</button>');
    }
    if (plan && r.attempt >= 3 && f.status === '待执行') {
      next.push('<button class="bt pri" data-act="cFuRetry" data-id="' + plan.id + '">改企微渠道重试</button>');
      next.push('<button class="bt" data-act="cFuDowngrade" data-id="' + plan.id + '">按降频跳过 1 个节点</button>');
    }
    if (plan && f.status === '已跳过') {
      next.push('<button class="bt pri" data-act="cFuPlanResume" data-id="' + plan.id + '">恢复计划</button>');
    }
    if (!next.length) next.push('<button class="bt" data-act="cFuGoQueue">看下一个待执行节点</button>');
    V.openDrawer({
      title: '随访已提交',
      tag: f.status, tagCls: f.status === '已完成' ? 'tg-green' : f.status === '已跳过' ? 'tg-gray' : 'tg-orange',
      ctx: V.patientLine(p),
      mainTitle: '刚才发生了什么',
      main: '<div class="fr e1"><h4><i class="fr-i">①</i>' + esc(fuScene(f.scene)) + ' · ' + esc(f.result) + '</h4>' +
        '<p>' + esc(r.next) + '</p></div>' +
        '<div class="cd mt12"><div class="cd-b"><div class="f12">' +
        '· 随访节点状态 → <b>' + esc(f.status) + '</b>（第 ' + f.attempt + ' 次尝试）<br>' +
        '· 已写入提醒记录与客户操作记录<br>' +
        (plan ? '· 所属计划 → <b>' + esc(plan.status) + '</b>，已完成 ' + st.done + '/' + st.total + ' 个节点<br>' : '') +
        (r.advanced ? '· 客户阶段 ' + esc(r.advanced) + '（随访完成自动推进）<br>' : '') +
        '</div></div></div>' +
        '<div class="mt12"><div class="cd-n">下一步可执行</div>' +
        '<div class="ops mt8">' + next.join('') + '</div></div>',
      buttons: [{ t: '返回随访中心', cls: 'pri', fn: function () { V.closeDrawer(); V.rerender(); } }]
    });
  }
  A.cFuGoQueue = function () {
    V.SEG['consultant/followup'] = 'queue';
    V.closeDrawer();
    if (V.ctx.mod === 'followup') V.rerender(); else V.go('followup');
  };
  /* 新建随访计划：客户 + 规则 → 实例化节点 */
  A.cFuPlanNew = function () {
    var ps = mine();
    V.openModal({
      title: '新建随访计划',
      body: '<div class="fm">' +
        V.f.select('patientId', '客户', ps.map(function (p) {
          return { v: p.id, t: p.name + '（' + p.lifecycle + ' ' + V.lcSt7(p.lifecycle) + '）' };
        }), { req: 1, ph: '请选择客户' }) +
        V.f.select('project', '本次项目', V.PROJECTS, { req: 1, value: '黄金微针' }) +
        V.f.select('ruleId', '随访规则', V.MOCKDB.fuRules.map(function (r) {
          return { v: r.id, t: r.name + ' · ' + (r.nodes || []).length + ' 个节点' + (r.status === '启用' ? '' : '（已暂停）') };
        }), { req: 1, ph: '请选择规则' }) +
        '<div class="mm-note">生成后按规则节点建出待办；节点到计划时间当天自动进入「待执行」；若客户不符合规则适用人群或项目不在覆盖范围，会直接拦下并说明原因。</div></div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '生成计划', cls: 'pri', fn: function (root) {
          var d = V.readForm(root);
          var errs = {};
          if (!d.patientId) errs.patientId = '请选择客户';
          if (!d.ruleId) errs.ruleId = '请选择规则';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); return; }
          var r = V.fuGenPlan(d.patientId, d.ruleId, d.project);
          if (!r.ok) { V.toast(r.reason, 'err'); return; }
          V.closeModal();
          V.SEG['consultant/followup'] = 'plan';
          V.toast('已生成随访计划：' + r.rule.name + ' · ' + r.nodes + ' 个节点', 'ok');
          V.rerender();
        }
      }]
    });
  };
  /* 执行节点（唯一入口） */
  A.cFuExec = function (el) {
    var f = fuNode(el.getAttribute('data-id'));
    if (!f) return;
    var p = V.scopedPatient(f.patientId);
    if (!p) return V.toast('无权操作该随访', 'err');
    if (f.status !== '待执行') return V.toast('该节点状态为「' + f.status + '」，无需执行', 'warn');
    var plan = V.fuPlan(f.planId);
    var st = plan ? V.fuPlanStat(plan) : null;
    var fl = V.fuNodeFlags(f);
    V.openDrawer({
      title: '执行随访',
      tag: fuScene(f.scene), tagCls: 'tg-orange',
      ctx: V.patientLine(p),
      mainTitle: '本次随访',
      main: '<div class="fr e1"><h4><i class="fr-i">①</i>' + esc(fuScene(f.scene)) + ' · ' + esc(f.channel) +
        ' · D' + f.day + '</h4><p>' + esc(f.content) + '</p>' +
        (fl.length ? '<div class="ops mt8">' + fl.map(V.fuFlagTag).join(' ') + '</div>' : '') + '</div>' +
        (plan ? '<div class="cd-n mt8">所属计划：' + esc((V.fuRule(plan.ruleId) || {}).name || '临时随访') +
          ' · 已完成 ' + st.done + '/' + st.total + ' 个节点 · 已尝试 ' + (f.attempt || 0) + ' 次</div>' : '') +
        '<div class="fm mt12">' +
        V.f.select('result', '随访结果', V.FU_RESULTS, { req: 1, value: '已触达，状态正常' }) +
        V.f.area('note', '客户反馈要点', { ph: '例如：泛红已消退，对效果满意' }) +
        '</div>',
      secondary: [{
        t: '提交后会发生什么', hint: '写回说明', body:
          '<div class="f12 muted">' +
          '· <b>已触达，状态正常</b>：节点→已完成，进入下一节点<br>' +
          '· <b>已触达，需复诊</b>：节点→已完成，并标记「需复诊」，可直接开预约<br>' +
          '· <b>未接通</b>：记一次尝试；满 3 次自动标记「失联」并回流<br>' +
          '· <b>客户要求暂缓</b>：节点→已跳过，计划暂缓处理，可随时恢复<br>' +
          '· <b>已流失</b>：节点→已取消，计划终止<br>' +
          '以上都会写提醒记录 + 客户操作记录 + 操作日志留痕。</div>'
      }],
      buttons: [{ t: '取消', fn: function () { V.closeDrawer(); } }, {
        t: '提交结果', cls: 'pri', fn: function () {
          var d = V.readForm($('#dwBody'));
          var r = V.fuRun(f.id, d.result, d.note);
          if (!r.ok) { V.toast(r.reason, 'err'); return; }
          V.toast('随访结果已提交', 'ok');
          V.renderMain(V.getRole(), V.ctx.mod, V.ctx.pid);
          fuResult(p, f, r);
        }
      }]
    });
  };
  /* 需复诊 → 直接开一条复诊预约（把异常变成可执行的下一步，而不是只留个标记） */
  A.cFuRecheck = function (el) {
    var pid = el.getAttribute('data-pid');
    var p = V.scopedPatient(pid);
    if (!p) return V.toast('无权操作该患者', 'err');
    var date = V.dayAfter(3).slice(0, 10);
    var slots = V.suggestSlots(p.consultantId, date, 30, 3);
    if (!slots.length) return V.toast('3 天后已排满，请到「预约排程」手动安排', 'warn');
    V.openModal({
      title: '开复诊预约',
      body: '<div class="fm">' +
        '<div class="fr e1"><h4><i class="fr-i">①</i>' + esc(p.name) + ' · 复诊</h4>' +
        '<p>随访发现需要复诊，按客户归属与空闲档期给出建议时间。</p></div>' +
        V.f.text('date', '复诊日期', { value: date, req: 1 }) +
        V.f.select('startTime', '建议档期', slots, { req: 1, value: slots[0] }) +
        V.f.select('project', '复诊项目', V.PROJECTS, { req: 1, value: '黄金微针' }) +
        V.f.select('room', '房间', V.ROOMS, { req: 1, value: V.ROOMS[0] }) +
        V.f.text('duration', '时长（分钟）', { value: '30', req: 1 }) +
        '</div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '确认创建', cls: 'pri', fn: function (root) {
          var d = V.readForm(root);
          var r = V.saveAppointment({
            patientId: pid, consultantId: p.consultantId, date: d.date, startTime: d.startTime,
            duration: d.duration, project: d.project, room: d.room,
            note: '随访发现异常后开具的复诊'
          });
          if (!r.ok) {
            if (r.conflict) {
              V.applyErrors(root, { startTime: '该档期冲突，建议改选：' + (r.suggest || []).join(' / ') });
              V.toast('档期冲突，已给出可替代时间', 'warn');
            } else V.toast((r.errors && Object.values(r.errors)[0]) || r.reason || '创建失败', 'err');
            return;
          }
          V.closeModal();
          V.toast('复诊预约已创建：' + d.date + ' ' + d.startTime + '（已同步到预约排程与待办）', 'ok');
          V.rerender();
        }
      }]
    });
  };
  /* 失联 → 改渠道重试：清掉计划级失联标记，改触达渠道，并留痕 */
  A.cFuRetry = function (el) {
    var plan = V.fuPlan(el.getAttribute('data-id'));
    if (!plan) return;
    var ns = V.fuNodesOf(plan.id).filter(function (f) { return f.status === '待执行'; });
    if (!ns.length) return V.toast('该计划已无待执行节点', 'warn');
    ns.forEach(function (f) { f.channel = '企微'; f.note = (f.note ? f.note + '；' : '') + '改企微渠道重试'; });
    plan.exception = null;
    V.audit('随访改渠道重试', plan.id + ' → 企微，共 ' + ns.length + ' 个待执行节点', V.getUid());
    V.save();
    V.toast('已改为企微触达并清除失联标记，' + ns.length + ' 个节点可重新执行', 'ok');
    V.rerender();
  };
  /* 失联 → 降频：跳过最近一个未开始节点（降频不是删计划，只是降低触达频次） */
  A.cFuDowngrade = function (el) {
    var plan = V.fuPlan(el.getAttribute('data-id'));
    if (!plan) return;
    var wait = V.fuNodesOf(plan.id).filter(function (f) { return f.status === '未开始'; });
    if (!wait.length) return V.toast('该计划已无未开始节点，降频没有对象', 'warn');
    var skip = wait[0];
    V.confirm({
      title: '按降频处理', body: '跳过 <b>D' + skip.day + ' ' + esc(fuScene(skip.scene)) + '</b>？<br>' +
        '<span class="muted">该节点会标记为「已跳过」并留原因，计划本身继续。</span>',
      okText: '确认降频', onOk: function () {
        skip.status = '已跳过';
        skip.note = (skip.note ? skip.note + '；' : '') + '降频策略跳过（客户连续未接通）';
        V.fuSettle(plan);
        V.audit('随访降频', plan.id + ' 跳过 D' + skip.day, V.getUid());
        V.save();
        V.toast('已按降频跳过 D' + skip.day + '，计划状态 ' + plan.status, 'ok');
        V.rerender();
      }
    });
  };
  /* 逾期 → 催办：生成一条待办并留痕（催办对象是执行人，不是客户） */
  A.cFuNudge = function (el) {
    var plan = V.fuPlan(el.getAttribute('data-id'));
    if (!plan) return;
    var st = V.fuPlanStat(plan);
    var p = V.getPatientById(plan.patientId);
    V.MOCKDB.tasks.unshift({
      id: V.uid('tk'), patientId: plan.patientId, type: 'followup',
      title: '催办：' + (p ? p.name : '—') + ' 的 ' + plan.project + ' 随访已逾期',
      due: V.TODAY, status: '待处理', assigneeId: p ? p.consultantId : V.getUid(), role: 'consultant'
    });
    V.audit('随访逾期催办', plan.id + ' 逾期 ' + st.overdue + ' 个节点', V.getUid());
    V.save();
    V.toast('已生成催办待办（逾期 ' + st.overdue + ' 个节点）', 'ok');
    V.rerender();
  };
  A.cFuPlanResume = function (el) {
    var r = V.fuResume(el.getAttribute('data-id'));
    V.toast(r.ok ? '计划已恢复，异常标记已清除' : r.reason, r.ok ? 'ok' : 'err');
    if (r.ok) V.rerender();
  };
  A.cFuPlanTerm = function (el) {
    var plan = V.fuPlan(el.getAttribute('data-id'));
    if (!plan) return;
    V.confirm({
      title: '终止随访计划', danger: true,
      body: '终止 <b>' + esc(pName(plan.patientId)) + ' · ' + esc(plan.project) + '</b> 的随访计划？<br>' +
        '<span class="muted">未完成的节点会一并置为「已取消」，计划不再出现在待执行列表。</span>',
      okText: '确认终止', onOk: function () {
        V.fuTerminate(plan.id, '人工终止');
        V.toast('随访计划已终止', 'ok');
        V.rerender();
      }
    });
  };
  /* 规则 → 计划：批量生成（已经存在计划的客户不再重复生成，避免一键点出重复数据） */
  A.cFuRuleRun = function (el) {
    var rule = V.fuRule(el.getAttribute('data-id'));
    if (!rule) return;
    var hits = V.fuRuleHits(rule);
    if (rule.status !== '启用') return V.toast('规则「' + rule.name + '」已暂停，请先启用', 'warn');
    var todo = hits.filter(function (p) {
      return !V.MOCKDB.fuPlans.some(function (pl) { return pl.patientId === p.id && pl.ruleId === rule.id; });
    });
    if (!todo.length) return V.toast('命中 ' + hits.length + ' 位客户，都已生成过该规则的计划', 'warn');
    V.confirm({
      title: '按规则生成随访计划',
      body: '规则 <b>' + esc(rule.name) + '</b>（' + (rule.nodes || []).length + ' 个节点）<br>' +
        '命中客户 <b>' + hits.length + '</b> 位，其中 <b>' + todo.length + '</b> 位尚无该规则的计划。<br>' +
        '<span class="muted">将为这 ' + todo.length + ' 位客户各生成 1 条计划，共 ' +
        (todo.length * (rule.nodes || []).length) + ' 个随访节点。</span>',
      okText: '确认生成', onOk: function () {
        var ok = 0, fail = 0, nodes = 0, why = [];
        todo.forEach(function (p) {
          var proj = (rule.scopes || [])[0] === '*' ? V.PROJECTS[0] : (rule.scopes || [])[0];
          var r = V.fuGenPlan(p.id, rule.id, proj);
          if (r.ok) { ok += 1; nodes += r.nodes; }
          else { fail += 1; if (why.indexOf(r.reason) < 0) why.push(r.reason); }
        });
        V.toast('已为 ' + ok + ' 位客户生成计划、共 ' + nodes + ' 个节点' +
          (fail ? '；' + fail + ' 位被拦下：' + why.join('；') : ''), ok ? 'ok' : 'err');
        V.rerender();
      }
    });
  };
  A.cFuRuleTg = function (el) {
    var rule = V.fuRule(el.getAttribute('data-id'));
    if (!rule) return;
    rule.status = rule.status === '启用' ? '暂停' : '启用';
    V.audit('随访规则启停', rule.id + ' ' + rule.name + ' → ' + rule.status, V.getUid());
    V.save();
    V.toast('规则「' + rule.name + '」已' + rule.status +
      (rule.status === '暂停' ? '（已生成的计划不受影响）' : ''), 'ok');
    V.rerender();
  };

  /* C-8 录音：分段渐进 + 进度条 + 权限降级 + 失败重试/取消/保留部分 */
  A.cAudio = function (el) {
    var pid = el.getAttribute('data-pid');
    var p = V.scopedPatient(pid);
    if (!p) return V.toast('无权操作该患者', 'err');
    V._rec = { pid: pid, segs: [], timer: null, sec: 0, stopped: false };
    var segs = [
      { t: '00:03', c: '这次主要想改善一下面部的松弛感，尤其是下颌缘这块看起来有点模糊。' },
      { t: '00:12', c: '之前没有做过光电类的项目，有点担心会不会疼、要恢复多久。' },
      { t: '00:24', c: '预算大概在一万出头，希望做完能看到明显的改善。' },
      { t: '00:38', c: '平时有在健身，每周三次，作息还算规律。' }
    ];
    V.openDrawer({
      title: '面诊录音（C-8）', tag: '演示模式', tagCls: 'tg-gray', ctx: V.patientLine(p),
      mainTitle: '录音与转写',
      main: '<div class="row g8"><button class="rec-btn" id="recBtn" data-on="0">●</button>' +
        '<b class="f12" id="recState">待开始</b><span class="sp"></span><span class="mono f12" id="recClock">00:00</span></div>' +
        '<div class="pg mt8" id="recPg"><i style="width:0%"></i></div>' +
        '<div class="cd-n mt8" id="recHint">Mock 转写：分段渐进输出，最长 60 秒自动停止；不调用真实麦克风</div>' +
        '<div class="mt12" id="recSegs"></div>' +
        '<div id="recDegrade"></div>',
      secondary: [{
        t: '提取诉求（转写完成后可用）', hint: '写入 360', body:
          '<div id="recExtract" class="f12 muted">转写完成后自动提取主诉与关键诉求，勾选后写回患者档案与咨询记录。</div>'
      }],
      buttons: [
        { t: '取消（保留已转写部分）', fn: function () { stopRec(true); } },
        { t: '保存并写回', cls: 'pri', fn: function () {
          if (!V._rec.segs.length) return V.toast('还没有转写内容，请先录音', 'warn');
          var txt = V._rec.segs.map(function (s) { return s.c; }).join('');
          V.addRecord({
            patientId: pid, type: 'consult', act: '录音写回',
            data: { chief: V._rec.segs[1] ? V._rec.segs[1].c : txt.slice(0, 60), transcript: txt, from: '录音演示' },
            timeline: '录音转写写回：' + txt.slice(0, 40) + '…'
          });
          if (!(p.tags || []).length) p.tags = ['录音已转写'];
          else if (p.tags.indexOf('录音已转写') < 0) p.tags.push('录音已转写');
          V.aiInsight({ patientId: pid, type: 'talk', act: '从录音提取诉求', text: '从录音提取诉求：' + txt.slice(0, 42) + '…', confidence: 0.79 });
          V.save();
          V.closeDrawer(); V.toast('转写结果已写回 records + patients 标签 + AIAction', 'ok'); V.rerender();
        } }
      ]
    });
    var btn = $('#recBtn');
    btn.addEventListener('click', function () {
      if (V._rec.timer) return stopRec(false);
      startRec();
    });
    $('#recSegs').innerHTML = '<div class="cd-n">转写分段将在此逐条出现</div>';

    function startRec() {
      V._rec.stopped = false; V._rec.sec = 0;
      btn.setAttribute('data-on', '1');
      $('#recState').textContent = '录音中…（演示）';
      $('#recHint').textContent = 'Mock 转写：分段渐进输出，最长 60 秒自动停止';
      /* 权限降级：演示随机命中一次「权限被拒」路径由按钮触发，这里默认授权 */
      var idx = 0;
      V._rec.timer = setInterval(function () {
        V._rec.sec += 1;
        $('#recClock').textContent = '00:' + (V._rec.sec < 10 ? '0' : '') + V._rec.sec;
        $('#recPg').firstChild.style.width = Math.min(100, V._rec.sec / 45 * 100) + '%';
        if (V._rec.sec === 6 && idx < segs.length) pushSeg(segs[idx++]);
        if (V._rec.sec === 14 && idx < segs.length) pushSeg(segs[idx++]);
        if (V._rec.sec === 25 && idx < segs.length) pushSeg(segs[idx++]);
        if (V._rec.sec === 38 && idx < segs.length) pushSeg(segs[idx++]);
        if (V._rec.sec >= 60) stopRec(false);
      }, 1000);
    }
    function pushSeg(s) {
      V._rec.segs.push(s);
      var html = V._rec.segs.map(function (x, i) {
        return '<div class="seg' + (i === V._rec.segs.length - 1 ? ' on' : '') + '"><div class="seg-t">' + x.t + '</div>' +
          '<div class="seg-c">' + esc(x.c).replace(/松弛感|模糊|担心|预算/g, function (m) { return '<em>' + m + '</em>'; }) + '</div></div>';
      }).join('');
      $('#recSegs').innerHTML = html;
      $('#recExtract').innerHTML = '<div class="fr e1"><h4><i class="fr-i">①</i>已提取候选诉求</h4>' +
        V._rec.segs.map(function (x) { return '<p>· ' + esc(x.c.slice(0, 30)) + '…</p>'; }).join('') + '</div>';
    }
    function stopRec(cancelled) {
      if (V._rec.timer) clearInterval(V._rec.timer);
      V._rec.timer = null;
      btn.setAttribute('data-on', '0');
      $('#recState').textContent = cancelled ? '已取消（保留 ' + V._rec.segs.length + ' 段）' : '已停止';
      $('#recHint').innerHTML = cancelled
        ? '已取消录音，已转写的 ' + V._rec.segs.length + ' 段仍保留，可点「保存并写回」入库，或再次点击圆钮重试。'
        : '转写完成：共 ' + V._rec.segs.length + ' 段，可点右下角保存写回。';
    }
  };

  /* C-11 收款 */
  A.cPayPick = function () {
    var cand = mine().filter(function (p) { return V.lcSi(p.lifecycle) === 3; });
    var all = mine();
    V.openModal({
      title: '办理收款（C-11）',
      body: '<div class="fm">' + V.f.select('patientId', '患者', (cand.length ? cand : all).map(function (p) {
        return { v: p.id, t: p.name + '（' + p.lifecycle + ' ' + V.lcSt7(p.lifecycle) + '）' };
      }), { req: 1, ph: '请选择患者' }) +
        V.f.text('amount', '收款金额（元）', { type: 'number', req: 1, ph: '如 12800' }) +
        V.f.select('method', '支付方式', V.PAY_METHODS, { req: 1, value: '微信支付' }) +
        '<div class="mm-note">收款到账后，客户阶段自动推进到 <b>P4 待治疗</b>，并留下操作记录与操作记录。</div></div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '下一步', cls: 'pri', fn: function (root) {
          var d = V.readForm(root), errs = {};
          if (!d.patientId) errs.patientId = '请选择患者';
          if (!d.amount || Number(d.amount) <= 0) errs.amount = '金额必须大于 0';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); V.toast('请检查必填项', 'err'); return; }
          V.closeModal();
          A.cPay({ getAttribute: function (k) { return k === 'data-pid' ? d.patientId : null; }, _pre: d });
        }
      }]
    });
  };
  A.cPay = function (el) {
    var pid = el.getAttribute('data-pid');
    var pre = el._pre || {};
    var p = V.scopedPatient(pid);
    if (!p) return V.toast('无权操作该患者', 'err');
    var ods = V.getOrdersByPatient(pid);
    var pend = ods.filter(function (o) { return o.status === '待支付'; });
    if (!pend.length) {
      pend = [{
        id: '新订单', items: [V.PROJECTS[0] + '（本单）'], amount: Number(pre.amount || 0),
        method: pre.method || '微信支付', status: '待支付'
      }];
    }
    V.openDrawer({
      title: '费用结算（C-11）', tag: p.lifecycle + ' ' + V.lcSt7(p.lifecycle), tagCls: 'tg-orange', ctx: V.patientLine(p),
      mainTitle: '本单收款',
      main: '<div class="fm">' +
        V.f.select('orderId', '待收订单', pend.map(function (o) {
          return { v: o.id, t: o.items.join('、') + ' · ' + V.money(o.amount) + '（' + o.id + '）' };
        }), { req: 1, value: (el.getAttribute('data-oid') || pend[0].id) }) +
        '<div class="fm-2">' + V.f.text('amount', '实收金额（元）', { type: 'number', req: 1, value: pre.amount || pend[0].amount }) +
        V.f.select('method', '支付方式', V.PAY_METHODS, { req: 1, value: pre.method || '微信支付' }) + '</div>' +
        V.f.area('note', '备注', { ph: '折扣、赠项等说明' }) +
        '<div class="mm-note">校验：金额要大于 0，且不能超过订单金额。确认后自动记入订单，并把客户阶段从 <b>' + p.lifecycle + '</b> 推进到 <b>P4 待治疗</b>。</div>' +
        '<div id="payBox"></div></div>',
      secondary: [{
        t: '订单明细', hint: pend.length + ' 笔待收', body: ods.length ? ods.map(function (o) {
          return '<div class="row g8" style="padding:8px 0"><span class="mono thin">' + o.id + '</span><span class="sp">' + esc(o.items.join('、')) + '</span>' +
            '<b>' + V.money(o.amount) + '</b>' + odTag(o.status) + '</div>';
        }).join('') : '<div class="f12 muted">该患者暂无历史订单</div>'
      }, {
        t: '两步不可合并', hint: '规则', body: '<div class="f12 muted">C-5 生成方案不改阶段；确认方案进 P3；<b>缴费确认进 P4</b>。收款与治疗开始是两次独立写入。</div>'
      }],
      buttons: [{ t: '取消', fn: function () { V.closeDrawer(); } }, {
        t: '确认收款', cls: 'pri', fn: function () {
          var box = $('#dwBody');
          var d = V.readForm(box), errs = {};
          var amt = Number(d.amount);
          if (!amt || amt <= 0) errs.amount = '金额必须大于 0';
          var target = pend.filter(function (o) { return o.id === d.orderId; })[0];
          if (target && amt > target.amount) errs.amount = '不能超过订单金额 ' + V.money(target.amount);
          if (Object.keys(errs).length) { V.applyErrors(box, errs); V.toast('请检查金额', 'err'); return; }
          if (target && target.id !== '新订单') {
            target.status = /分期/.test(d.method) ? '已分期' : '已支付';
            target.method = d.method;
          } else {
            V.MOCKDB.orders.unshift({
              id: V.uid('od'), patientId: pid, amount: amt, method: d.method,
              status: /分期/.test(d.method) ? '已分期' : '已支付',
              items: [V.PROJECTS[0]], ts: V.ts()
            });
          }
          V.audit('收款', pid + ' ' + V.money(amt) + ' · ' + d.method + (d.note ? '（' + d.note + '）' : ''), V.getUid());
          var adv = '';
          if (V.lcSi(p.lifecycle) === 3) {
            V.setLifecycle(pid, 'P4', '收款 ' + V.money(amt), '收款');
            adv = '，阶段 P3→P4 待治疗';
          } else V.save();
          V.closeDrawer(); V.toast('收款成功' + adv + '，医生待诊队列将出现该客户', 'ok'); V.rerender();
        }
      }]
    });
  };
  A.cOrderCancel = function (el) {
    var o = V.MOCKDB.orders.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!o) return;
    V.confirm({
      title: '作废订单', danger: true, body: '作废 <b>' + o.id + '</b> · ' + V.money(o.amount) + '？作废后不可恢复。',
      okText: '确认作废', onOk: function () {
        o.status = '已退款';
        V.audit('作废订单', o.id + ' ' + V.money(o.amount), V.getUid());
        V.save(); V.toast('订单已作废', 'ok'); V.rerender();
      }
    });
  };
  A.cRefund = function (el) {
    var o = V.MOCKDB.orders.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!o) return;
    V.openModal({
      title: '退款申请（走审批链）',
      body: '<div class="fm">' + V.f.text('amount', '退款金额（元）', { type: 'number', req: 1, value: o.amount }) +
        V.f.area('reason', '退款原因', { req: 1, ph: '必填，将同步至院长审批' }) +
        '<div class="mm-note">退款需院长审批：提交后院长待处理列表出现该条。</div></div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '提交审批', cls: 'pri', fn: function (root) {
          var d = V.readForm(root), errs = {};
          if (!d.reason) errs.reason = '原因必填';
          if (!Number(d.amount) || Number(d.amount) <= 0) errs.amount = '金额必须大于 0';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); return; }
          V.MOCKDB.approvals.unshift({
            id: V.uid('ap'), type: '退款申请', patientId: o.patientId, amount: Number(d.amount),
            applicant: V.getUid(), status: '待处理', reason: d.reason, conflict: null, ts: V.ts()
          });
          V.audit('提交退款申请', o.id + ' ' + V.money(d.amount), V.getUid());
          V.save(); V.closeModal(); V.toast('已提交院长审批', 'ok'); V.rerender();
        }
      }]
    });
  };

  /* 提醒 */
  A.cRemNew = function () {
    V.openModal({
      title: '新建提醒',
      body: '<div class="fm">' + V.f.select('patientId', '患者', mine().map(function (p) { return { v: p.id, t: p.name }; }), { req: 1, ph: '请选择' }) +
        V.f.text('scene', '场景', { req: 1, value: '手术后护理' }) +
        V.f.select('channel', '渠道', V.CHANNELS, { value: '企微' }) +
        V.f.area('content', '提醒内容', { req: 1, ph: '将发送给客户的内容' }) + '</div>',
      buttons: [{ t: '取消', fn: function () { V.closeModal(); } }, {
        t: '保存（待发送）', cls: 'pri', fn: function (root) {
          var d = V.readForm(root), errs = {};
          if (!d.patientId) errs.patientId = '请选择患者';
          if (!d.content) errs.content = '内容必填';
          if (Object.keys(errs).length) { V.applyErrors(root, errs); return; }
          V.MOCKDB.reminders.unshift({
            id: V.uid('rm'), patientId: d.patientId, scene: d.scene, channel: d.channel,
            content: d.content, status: '待发送', ts: V.ts()
          });
          V.audit('新建提醒', d.patientId + ' · ' + d.scene + ' · ' + d.channel, V.getUid());
          V.save(); V.closeModal(); V.toast('提醒已创建', 'ok'); V.rerender();
        }
      }]
    });
  };
  A.cRemSend = function (el) {
    var r = V.MOCKDB.reminders.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
    if (!r) return;
    r.status = '已发送'; r.ts = V.ts();
    V.audit('发送提醒', r.id + ' ' + r.patientId + ' · ' + r.channel, V.getUid());
    V.track({ patientId: r.patientId, event: '提醒已发送（' + r.channel + '）：' + r.content });
    V.save(); V.toast('提醒已发送并留痕', 'ok'); V.rerender();
  };

  /* AI 面板重生成 */
  A.cAigen = function (el) {
    var pid = el.getAttribute('data-pid');
    var p = V.scopedPatient(pid);
    if (!p) return;
    var n = 0;
    ['talk', 'risk', 'timing', 'gap'].forEach(function (ty) {
      V.MOCKDB.aiInsights = V.MOCKDB.aiInsights.filter(function (i) { return !(i.patientId === pid && i.type === ty); });
      n += 1;
    });
    var texts = {
      talk: '轻医美意向、首次到店，建议先做预期管理再落方案，避免后续落差',
      risk: p.risk ? '风险等级 ' + p.risk + '，治疗前需复核禁忌与过敏史' : '未发现明显风险信号，维持常规告知即可',
      timing: (V.lcSi(p.lifecycle) >= 6 ? '已进入维护期，可衔接维护疗程' : '当前阶段不宜催单，优先推进体验与信任'),
      gap: (V.lcSi(p.lifecycle) >= 4 ? '缺术前评估项，核对前无法通过' : '需补充既往医美史与过敏史')
    };
    Object.keys(texts).forEach(function (ty) {
      V.MOCKDB.aiInsights.unshift({
        id: V.uid('in'), patientId: pid, type: ty, text: texts[ty],
        confidence: 0.6 + Math.round(Math.random() * 25) / 100, ts: V.ts(), status: '待确认'
      });
    });
    V.audit('AI 发现重生成', pid + ' 4 方面', V.getUid());
    V.save(); V.toast('4 方面发现已重生成', 'ok'); V.rerender();
  };
  A.cAiRegen = A.cAigen;   /* 键名须与 40_consult.js:83 发出方一致（cAi+Re+gen），否则医生端是死按钮 */

  /* 系统设置 */
  A.cSaveSettings = function () {
    var u = V.currentUser();
    var d = V.readForm($('#main'));
    if (!d.su_name) return V.toast('姓名不能为空', 'err');
    u.name = d.su_name; u.dept = d.su_dept; u.phone = d.su_phone;
    V.audit('保存个人设置', u.id + ' ' + u.name + '/' + u.dept, V.getUid());
    V.save(); V.toast('设置已保存', 'ok'); V.rerender();
  };
  A.cResetLocal = function () {
    V.confirm({
      title: '清空本地快照并重建', danger: true,
      body: '将删除 localStorage 中的业务快照与会话键，重建为种子数据（不可恢复）。<br>当前改动如未导出将全部丢失。',
      okText: '确认清空', onOk: function () {
        V.PERSIST.clear();
        try { localStorage.removeItem(V.PERSIST.sKey); } catch (e) {}
        V.toast('本地快照已清空，正在重建…', 'warn');
        setTimeout(function () { location.reload(); }, 600);
      }
    });
  };
  /* ============================================================
     Rev11 · 咨询师台新增能力（C1–C6 + 看板 + 套餐只读 + 客诉代录）
     落点纪律：全部挂「Tab / 页内动作 / 浮层」，不新增导航项（守 12/7/7 与主操作 ≤2）。
     ============================================================ */

  /* ---------- 360 子标签 + 角色可见性（C1）----------
     医生看不到「消费」——注意是【整个 Tab 不渲染】，不是 Tab 内过滤：
     §6-4 的判据是「医生看不到消费」，Tab 内过滤仍会留下入口。 */
  V.P360_TABS = function (role) {
    return [
      { k: 'info', t: '信息', roles: ['consultant', 'doctor', 'director'] },
      { k: 'buy', t: '消费', roles: ['consultant', 'director'] },
      { k: 'srv', t: '服务', roles: ['consultant', 'doctor', 'director'] },
      { k: 'fu', t: '回访', roles: ['consultant', 'doctor', 'director'] },
      { k: 'prof', t: '画像', roles: ['consultant', 'doctor', 'director'] }
    ].filter(function (x) { return x.roles.indexOf(role) >= 0; });
  };

  /* ---------- 生命周期时间轴（C5）----------
     5 节点；医生只看「治疗阶段编号」，不显示「高价值客户」等价值分层（§5.4）。 */
  V.tlHTML = function (p, role) {
    var si = V.lcSi(p.lifecycle), doc = (role || V.getRole()) === 'doctor';
    return '<div class="cd"><div class="cd-h"><span>生命周期时间轴</span>' +
      '<span class="cd-n">' + (doc ? '临床视角：只到阶段编号' : '5 节点 · P1–P8 映射') + '</span>' +
      '<span class="sp"></span>' + V.lcTag(p.lifecycle) + '</div><div class="cd-b">' +
      V.TL_NODES.map(function (nd) {
        var first = nd.lcs[0], last = nd.lcs[nd.lcs.length - 1];
        var reached = V.lcSi(first) <= si;
        var now = nd.lcs.indexOf(p.lifecycle) >= 0;
        var label = doc ? (nd.lcs.length > 1 ? (first + '–' + last) : first) : nd.t;
        return '<div class="tl-i"' + (now ? ' data-k="key"' : '') + '>' +
          '<div class="tl-t">' + (reached ? '✓ ' : '○ ') + esc(label) + '</div>' +
          '<div class="tl-c">' + esc(nd.lcs.join(' / ')) +
          (now ? ' · 当前' : (reached ? ' · 已达成' : ' · 未达成')) + '</div></div>';
      }).join('') + '</div>' +
      '<div class="cd-f">' + (doc
        ? '医生视角只看阶段编号：价值分层（高价值客户等）不在临床职责范围内。'
        : '节点由业务动作推进（收款 → P4 / 完成治疗 → P6 / 完成随访 → P7），本页不提供手工改阶段入口。') +
      '</div></div>';
  };

  /* ---------- 客诉工单表格（M6，40/60 两台共用） ---------- */
  V.compTag = function (s) {
    var m = { '待受理': 'tg-orange', '处理中': 'tg-blue', '待确认': 'tg-purple', '已关闭': 'tg-green', '已驳回': 'tg-gray' };
    return '<span class="tg ' + (m[s] || 'tg-gray') + '">' + esc(s) + '</span>';
  };
  V.compTable = function (list) {
    var rows = list.map(function (c) {
      var p = V.getPatientById(c.patientId);
      var lv = V.compLevel(c.level);
      var done = c.status === '已关闭' || c.status === '已驳回';
      return '<tr><td class="mono thin">' + c.id + '</td>' +
        '<td>' + (p ? '<button class="lk" data-act="c360" data-pid="' + p.id + '">' + esc(p.name) + '</button>' : '—') + '</td>' +
        '<td class="thin">' + esc(c.type) + '</td>' +
        '<td><span class="tg ' + lv.cls + '">' + esc(c.level) + '</span></td>' +
        '<td class="thin">' + esc(c.source) + '</td>' +
        '<td>' + V.compTag(c.status) + '</td>' +
        '<td>' + (done ? '<span class="tg tg-gray">已办结</span>' : V.slaHTML(c.openedAt, lv.sla)) + '</td>' +
        '<td class="thin">' + esc((V.getUserById(c.recorder) || {}).name || c.recorder) + '</td>' +
        '<td class="thin">' + esc(c.handler ? ((V.getUserById(c.handler) || {}).name || c.handler) : '待分派') + '</td>' +
        '<td><div class="ops"><button class="bt" data-act="cCompOpen" data-id="' + c.id + '">查看</button></div></td></tr>';
    });
    return tbl([{ t: '单号' }, { t: '客户' }, { t: '类型' }, { t: '等级' }, { t: '信息来源' },
      { t: '状态' }, { t: 'SLA' }, { t: '代录' }, { t: '处理人' }, { t: '操作' }], rows, '暂无客诉工单');
  };

  /* ---------- 多筛选组合的筛选栏（§4 批 1 第 3 项）----------
     状态存 V.FILTER[mod]（只放内存）；defs = [{k,t,opts:[{v,t}]}] */
  V.fltBar = function (mod, defs) {
    var cur = V.flt(mod, defs.map(function (d) { return { k: d.k }; }));
    var used = defs.filter(function (d) { return cur[d.k]; }).length;
    var chip = function (d, v, t) {
      var on = String(cur[d.k] || '') === String(v);
      return '<button class="bt' + (on ? ' tint' : '') + '" data-act="fltSet" data-mod="' + mod +
        '" data-f="' + d.k + '" data-v="' + esc(v) + '">' + esc(t) + '</button>';
    };
    return '<div class="cd"><div class="cd-h"><span>筛选</span>' +
      '<span class="cd-n">' + defs.length + ' 个维度可组合 · 已用 ' + used + ' 个</span>' +
      '<span class="sp"></span>' +
      (used ? '<button class="bt" data-act="fltClear" data-mod="' + mod + '">清空筛选</button>' : '') +
      '</div><div class="cd-b"><div class="col g8">' +
      defs.map(function (d) {
        return '<div class="row g8" style="flex-wrap:wrap"><span class="cd-n">' + esc(d.t) + '</span>' +
          chip(d, '', '全部') + d.opts.map(function (o) { return chip(d, o.v, o.t); }).join('') + '</div>';
      }).join('') + '</div></div></div>';
  };

  /* ---------- 批量操作底栏（C6 / M1）----------
     ≤3 按钮（不算页级主操作）。勾选态存 V.SEL[mod]。
     注意：**不能**用真的 <input type="checkbox"> —— bindActs 会对点击做
     preventDefault()，而复选框的 checked 是「默认动作」，会被一并撤销；
     故沿用既有 .todo 按钮勾选模式（与待办勾选同一套契约）。 */
  V.selOf = function (mod) {
    if (!V.SEL[mod]) V.SEL[mod] = { ids: {} };
    return V.SEL[mod];
  };
  V.selBox = function (mod, id) {
    var sel = V.selOf(mod);
    return '<button class="todo" data-act="selRow" data-mod="' + mod + '" data-id="' + id + '"' +
      (sel.ids[id] ? ' data-done="1"' : '') + ' title="选择">✓</button>';
  };
  V.selCount = function (mod) { return Object.keys(V.selOf(mod).ids).length; };
  V.bulkBar = function (mod, total, buttons) {
    var n = V.selCount(mod);
    if (!n) {
      return '<div class="cd-n" style="margin-top:12px">勾选行首的选择框即可批量操作（批量底栏最多 3 个按钮）。</div>';
    }
    return '<div class="bulk"><span class="tg tg-blue">已选 ' + n + ' / ' + total + ' 项</span>' +
      '<span class="sp"></span>' +
      buttons.slice(0, 2).map(function (b) {
        return '<button class="bt ' + (b.cls || '') + '" data-act="' + b.k + '">' + esc(b.t) + '</button>';
      }).join('') +
      '<button class="bt" data-act="selClear" data-mod="' + mod + '">取消选择</button></div>';
  };

  /* ---------- 套餐（读侧） ---------- */
  /* enabled 字段：Rev11 批2 新增的软开关。
     种子数据里没有这一列，故判据一律用 `enabled === false`（缺省 = 上架），
     避免「往旧数据里补字段」这种会碰坏快照的写法。 */
  V.pkgEnabled = function (pk) { return pk.enabled !== false; };
  V.pkgTable = function (list, canEdit) {
    var rows = list.map(function (pk) {
      return '<tr><td class="mono thin">' + pk.id + '</td><td class="b6">' + esc(pk.name) + '</td>' +
        '<td class="thin">' + esc(pk.category) + '</td><td>' + esc(pk.project) + '</td>' +
        '<td class="num">' + pk.sessions + '</td><td class="num">' + pk.validity + '</td>' +
        '<td class="num">' + V.money(pk.price) + '</td>' +
        '<td class="thin">' + esc((pk.suitable || []).join('、')) + '</td>' +
        '<td><div class="ops">' + (canEdit
          ? '<button class="bt tint" data-act="mPkgEdit" data-id="' + pk.id + '">编辑</button>' +
            '<button class="bt' + (pk.enabled === false ? '' : ' dgr') + '" data-act="mPkgToggle" data-id="' + pk.id + '">' +
            (pk.enabled === false ? '上架' : '下架') + '</button>'
          : '<button class="bt" data-act="cPkgView" data-id="' + pk.id + '">查看</button>') + '</div></td></tr>';
    });
    /* 宽表兜底：9 列在 1300px 主区里余量很小，容器内横滑好过撑破整页。
       与既有响应式做法一致（窄屏本就是 .cd-b{overflow-x:auto}）。 */
    return '<div style="overflow-x:auto">' + tbl([{ t: '编号' }, { t: '套餐名' }, { t: '分类' },
      { t: '项目' }, { t: '次数' }, { t: '有效期(天)' }, { t: '价格', r: 1 }, { t: '适用阶段' },
      { t: '操作' }], rows, '暂无套餐定义') + '</div>';
  };

  /* ---------- 话术模板（C3）---------- */
  V.talkCard = function (t) {
    var seg = null;
    V.SEGMENTS.forEach(function (s) { if (s.k === t.seg) seg = s; });
    return '<div class="fr e1"><h4><i class="fr-i">·</i>' + esc(t.title) +
      ' <span class="tg tg-blue">' + esc(t.scene) + '</span>' +
      (seg ? ' <span class="tg tg-gray">面向 ' + esc(seg.t) + '</span>' : '') + '</h4>' +
      '<p>' + esc(t.body) + '</p>' +
      '<div class="ops mt8"><button class="bt tint" data-act="cTalkUse" data-k="' + t.k + '">生成随访任务</button></div></div>';
  };

  /* ---------- 附件：客诉工单的五态推进 ---------- */
  V.compLogHTML = function (c) {
    return '<div class="tl">' + (c.log || []).map(function (l) {
      var who = l.by === 'sys' ? '系统' : ((V.getUserById(l.by) || {}).name || l.by);
      return '<div class="tl-i"><div class="tl-t">' + esc(String(l.at).slice(5, 16)) + ' · ' + esc(who) + ' · ' + esc(l.act) + '</div>' +
        '<div class="tl-c">' + esc(l.note || '—') + '</div></div>';
    }).join('') + '</div>';
  };

  /* ============================================================
     动作注册（咨询师台 Rev11）
     ============================================================ */
  /* 发起客诉：只有咨询师能代录，且只能录自己客户（§5.7） */
  A.cCompNew = function (el) {
    if (V.getRole() !== 'consultant') return V.denyRole('代录客诉', '仅咨询师可代录');
    var pid = el.getAttribute('data-pid');
    var p = V.scopedPatient(pid);
    if (!p) return V.denyRole('代录客诉', '该客户不在你的负责范围内');
    var body = '<div class="fm">' +
      '<div class="fm-2">' + V.f.select('source', '信息来源', V.COMPLAINT_SOURCES, { req: 1, ph: '请选择（必填）' }) +
      V.f.select('type', '客诉类型', V.COMPLAINT_TYPES, { req: 1, ph: '请选择' }) + '</div>' +
      '<div class="fm-2">' + V.f.select('level', '等级（决定 SLA）', V.COMPLAINT_LEVELS.map(function (l) {
        return { v: l.k, t: l.k + '（' + l.sla + ' 小时内响应）' };
      }), { req: 1, ph: '请选择' }) + V.f.text('title', '一句话摘要', { req: 1, ph: '如：手术后持续灼热' }) + '</div>' +
      V.f.area('desc', '详细描述', { req: 1, ph: '客户原话 / 发生时间 / 已做处理' }) +
      '<div class="mm-note">流程：代录建单 → <b>按类型自动分派</b>（医疗类→主诊医生 / 服务类→咨询师 / 价格与合同类→院长）→ 归口处理 → <b>院长关闭</b>。' +
      '系统里没有前台/客服账号，所以「信息来源」必填 —— 半年后要能查出是谁先接到的。</div></div>';
    V.openModal({
      title: '发起客诉（代录 · ' + p.name + '）', body: body, width: 600, buttons: [
        { t: '取消', fn: function () { V.closeModal(); } },
        {
          t: '建单并分派', cls: 'pri', fn: function (root) {
            var d = V.readForm(root), errors = {};
            if (!d.source) errors.source = '信息来源必填';
            if (!d.type) errors.type = '客诉类型必选';
            if (!d.level) errors.level = '等级必选';
            if (!d.title) errors.title = '一句话摘要必填';
            if (!d.desc) errors.desc = '详细描述必填';
            if (Object.keys(errors).length) {
              V.applyErrors(root, errors);
              V.toast('校验未通过：' + Object.keys(errors).map(function (k) { return errors[k]; }).join('；'), 'err');
              return;
            }
            var r = V.compNew(pid, d);
            if (!r.ok) { V.toast(r.reason, 'err'); return; }
            V.closeModal();
            V.toast('已建单 ' + r.comp.id + ' · 自动分派给' + V.ROLE_CN[V.COMPLAINT_ROUTE[d.type]], 'ok');
            V.rerender();
          }
        }]
    });
  };

  /* 查看工单：抽屉里推进状态（谁能推进由 V.compCanEdit 把关） */
  A.cCompOpen = function (el) {
    var c = null;
    (V.MOCKDB.complaints || []).forEach(function (x) { if (x.id === el.getAttribute('data-id')) c = x; });
    if (!c) return;
    if (!V.compVisible(c)) return V.denyRole('查看客诉工单', '该工单不在你的可见范围内');
    var p = V.getPatientById(c.patientId), lv = V.compLevel(c.level);
    var canEdit = V.compCanEdit(c), canClose = V.isDirector();
    var buttons = [];
    if (canEdit && c.status === '待受理') buttons.push({ t: '受理并开始处理', cls: 'pri', fn: function () { V.compStep(c.id, '处理中'); } });
    if (canEdit && c.status === '处理中') buttons.push({ t: '提交待确认', cls: 'pri', fn: function () { V.compStep(c.id, '待确认'); } });
    if (canClose) buttons.push({ t: '关闭工单', cls: 'pri', fn: function () { V.compStep(c.id, '已关闭'); } });
    if (canClose && (c.status === '待受理' || c.status === '处理中')) buttons.push({ t: '驳回', cls: 'dgr', fn: function () { V.compStep(c.id, '已驳回'); } });
    buttons.push({ t: '返回', fn: function () { V.closeDrawer(); V.rerender(); } });
    /* 主操作 ≤2：抽屉页脚只放前 2 个实心动作 + 返回 */
    V.openDrawer({
      title: '客诉工单 · ' + c.id,
      tag: c.status, tagCls: V.compTag(c.status).indexOf('tg-green') > 0 ? 'tg-green' : 'tg-orange',
      ctx: '<b>' + esc(c.title) + '</b><span class="tg ' + lv.cls + '">' + esc(c.level) + '</span>' +
        '<span class="tg tg-line">' + esc(c.type) + '</span><span class="cd-n">SLA ' + lv.sla + ' 小时</span>',
      mainTitle: '当前状态：' + c.status + ' · ' + (c.status === '已关闭' ? '已办结' : V.slaTxt(V.slaMins(c.openedAt, lv.sla))),
      main: '<div class="gr g4">' +
        kv('客户', p ? p.name : '—') + kv('信息来源', c.source) + kv('代录人', (V.getUserById(c.recorder) || {}).name || c.recorder) +
        kv('处理人', c.handler ? ((V.getUserById(c.handler) || {}).name || c.handler) : '待分派') + '</div>' +
        '<div class="mm-note mt8">' + esc(c.desc) + '</div>' +
        '<div class="mm-note">权限：' + (canEdit ? '本角色是该类型的归口角色，可推进状态' : '本角色不是该类型的归口角色，只能查看') +
        (canClose ? ' · 院长可关闭' : ' · 关闭仅院长可执行') + '</div>',
      buttons: buttons,
      secondary: [
        { t: '处理日志', open: true, hint: (c.log || []).length + ' 条', body: V.compLogHTML(c) },
        { t: '权限说明', hint: '按类型归口', body: '<div class="fr e2"><h4><i class="fr-i">②</i>谁能做什么</h4>' +
          '<p>咨询师：只看自己客户的工单、代录建单。<br>医生：处理医疗类工单。<br>院长：处理价格类/合同类、并可关闭或驳回任何工单。</p></div>' +
          '<div class="mm-note">咨询师与医生的可见范围都靠 V.compVisible 逐条判定，不是靠入口隐藏。</div>' }
      ]
    });
  };

  /* 话术模板 → 生成随访任务（真实写回：tasks + auditLog + timeline） */
  A.cTalkUse = function (el) {
    var k = el.getAttribute('data-k'), tp = null;
    V.TALK_TPL.forEach(function (x) { if (x.k === k) tp = x; });
    if (!tp) return;
    var opts = mine();
    if (!opts.length) return V.toast('你名下还没有客户，无法生成随访任务', 'err');
    var body = '<div class="fm">' +
      V.f.select('pid', '选择客户', opts.map(function (p) { return { v: p.id, t: p.name + '（' + p.id + ' · ' + p.lifecycle + '）' }; }), { req: 1, ph: '请选择本人负责客户' }) +
      V.f.text('due', '计划日期', { type: 'date', value: V.TODAY, req: 1 }) +
      '<div class="mm-note"><b>' + esc(tp.scene) + ' · ' + esc(tp.title) + '</b><br>' + esc(tp.body) + '</div>' +
      '<div class="mm-note">生成后写入「待我处理」与操作记录；客户阶段不会被本动作改变（阶段只能由业务动作推进）。</div></div>';
    V.openModal({
      title: '套用话术并生成随访任务', body: body, width: 600, buttons: [
        { t: '取消', fn: function () { V.closeModal(); } },
        {
          t: '生成任务', cls: 'pri', fn: function (root) {
            var d = V.readForm(root), errors = {};
            if (!d.pid) errors.pid = '请选择客户';
            var p = d.pid ? V.scopedPatient(d.pid) : null;
            if (d.pid && !p) errors.pid = '该客户不在你的负责范围内';
            if (!d.due) errors.due = '请选择计划日期';
            if (Object.keys(errors).length) {
              V.applyErrors(root, errors);
              V.toast('校验未通过：' + Object.keys(errors).map(function (x) { return errors[x]; }).join('；'), 'err');
              return;
            }
            var r = V.talkToTask(p.id, tp, d.due);
            if (!r.ok) { V.toast(r.reason, 'err'); return; }
            V.closeModal();
            V.toast('已生成随访任务（' + r.id + '），可在「待我处理」查看', 'ok');
            V.rerender();
          }
        }]
    });
  };

  /* 套餐详情（咨询师只读） */
  A.cPkgView = function (el) {
    var pk = V.pkgById(el.getAttribute('data-id'));
    if (!pk) return;
    V.openModal({
      title: '套餐详情（只读）· ' + pk.name,
      body: '<div class="gr g4">' + kv('编号', pk.id) + kv('分类', pk.category) + kv('项目', pk.project) +
        kv('次数', pk.sessions + ' 次') + kv('有效期', pk.validity + ' 天') + kv('价格', V.money(pk.price)) +
        kv('适用阶段', (pk.suitable || []).join('、')) + '</div>' +
        '<div class="mm-note mt12">套餐由院长在「项目资产 · 套餐配置」维护，咨询师只读、医生不可见（权限矩阵）。</div>',
      buttons: [{ t: '关闭', fn: function () { V.closeModal(); } }]
    });
  };

  /* ============================================================
     Rev11 · C6 批量预约 / 批量发起随访
     注意：批量预约必须【错峰排时段】—— 同一时间给多位客户建预约会自己和自己撞档，
     这里按「时长 + 间隔」依次后移，并对越界与冲突给出逐条结果（异常有出口）。
     ============================================================ */
  A.cBulkBook = function () {
    if (V.getRole() !== 'consultant') return V.denyRole('批量预约', '仅咨询师可批量预约（医生台无此入口）');
    var ids = Object.keys(V.selOf('patients').ids);
    if (!ids.length) return V.toast('请先勾选客户', 'err');
    var body = '<div class="fm">' +
      '<div class="fm-2">' + V.f.text('date', '日期', { type: 'date', value: V.TODAY, req: 1 }) +
      V.f.text('startTime', '首段时间', { type: 'time', value: '10:00', req: 1 }) + '</div>' +
      '<div class="fm-2">' + V.f.text('duration', '单人时长（分钟）', { type: 'number', value: 30, req: 1 }) +
      V.f.text('room', '房间', { req: 1, ph: '如：光电室' }) + '</div>' +
      V.f.text('project', '项目', { req: 1, ph: '如：超声炮' }) +
      '<div class="mm-note">将对勾选的 <b>' + ids.length + '</b> 位客户<b>错峰</b>建预约（每位间隔 15 分钟）。' +
      '与既有档期冲突、或超出当日排期的，会逐条列出原因，不会静默跳过。</div></div>';
    V.openModal({
      title: '批量预约（' + ids.length + ' 位客户）', body: body, width: 600, buttons: [
        { t: '取消', fn: function () { V.closeModal(); } },
        {
          t: '生成预约', cls: 'pri', fn: function (root) {
            var d = V.readForm(root), errs = {};
            if (!d.date) errs.date = '请选择日期';
            if (!d.startTime) errs.startTime = '请选择首段时间';
            if (!d.project) errs.project = '项目必填';
            if (!d.room) errs.room = '房间必填';
            if (Object.keys(errs).length) { V.applyErrors(root, errs); return; }
            var dur = parseInt(d.duration, 10) || 30;
            var base = V.minutes(d.startTime), step = dur + 15;
            var okIds = [], confIds = [], overIds = [];
            ids.forEach(function (pid, i) {
              var st = base + i * step;
              if (st + dur > 24 * 60) { overIds.push(pid); return; }
              var r = V.saveAppointment({
                patientId: pid, consultantId: V.getUid(), date: d.date,
                startTime: V.fromMinutes(st), duration: dur, project: d.project,
                room: d.room, note: '批量预约', status: 'pending'
              });
              if (r.ok) okIds.push(V.fromMinutes(st));
              else if (r.conflict) confIds.push(pid);
              else overIds.push(pid);
            });
            V.closeModal();
            V.selClearAll('patients');
            var nm = function (list) {
              return list.map(function (x) {
                var p = V.getPatientById(x);
                return p ? p.name : x;
              }).join('、');
            };
            var html = '<div class="cd"><div class="cd-b"><div class="cd-n">成功 ' + okIds.length +
              ' 条 · 冲突 ' + confIds.length + ' 条 · 未建 ' + overIds.length + ' 条</div>' +
              (okIds.length ? '<div class="fr e4 mt8"><h4><i class="fr-i">✓</i>已生成预约</h4><p>' + nm(okIds) + '</p></div>' : '') +
              (confIds.length ? '<div class="fr e2 mt8"><h4><i class="fr-i">!</i>与既有档期冲突（未建）</h4><p>' + nm(confIds) + '</p></div>' : '') +
              (overIds.length ? '<div class="fr e3 mt8"><h4><i class="fr-i">!</i>超出当日排期（未建）</h4><p>' + nm(overIds) + '</p></div>' : '') +
              '</div><div class="cd-f">已建预约可在「预约排程」查看或改期；冲突的请先调整时间再重试。</div></div>';
            V.openModal({
              title: '批量预约结果', body: html,
              buttons: [{ t: '知道了', cls: 'pri', fn: function () { V.closeModal(); V.rerender(); } }]
            });
            V.toast('批量预约完成：成功 ' + okIds.length + ' 条', okIds.length ? 'ok' : 'warn');
          }
        }]
    });
  };

  A.cBulkFu = function () {
    if (V.getRole() !== 'consultant') return V.denyRole('批量发起随访', '仅咨询师可批量发起随访');
    var ids = Object.keys(V.selOf('patients').ids);
    if (!ids.length) return V.toast('请先勾选客户', 'err');
    var body = '<div class="fm">' +
      V.f.select('scene', '随访场景', V.FU_SCENES.map(function (s) {
        return { v: s.k, t: 'D' + s.day + ' ' + s.t };
      }), { req: 1, ph: '请选择场景' }) +
      V.f.select('channel', '触达渠道', V.CHANNELS.map(function (x) { return { v: x, t: x }; }), { value: '企微' }) +
      '<div class="mm-note">将对勾选的 <b>' + ids.length + '</b> 位客户各建一条随访节点（走随访唯一写入点，带状态与渠道）。' +
      '节点会出现在「随访中心 · 待执行」，并按计划时间算 SLA。</div></div>';
    V.openModal({
      title: '批量发起随访（' + ids.length + ' 位客户）', body: body, width: 600, buttons: [
        { t: '取消', fn: function () { V.closeModal(); } },
        {
          t: '生成随访', cls: 'pri', fn: function (root) {
            var d = V.readForm(root), errs = {};
            if (!d.scene) errs.scene = '请选择随访场景';
            if (Object.keys(errs).length) { V.applyErrors(root, errs); return; }
            var n = 0;
            ids.forEach(function (pid) {
              var node = V.fuAddNode({
                patientId: pid, scene: d.scene, channel: d.channel || '企微', status: '待执行'
              });
              V.audit('批量发起随访', node.id + ' · ' + pid + ' · ' + d.scene, V.getUid());
              V.track({ patientId: pid, event: '批量发起随访：' + d.scene });
              n += 1;
            });
            V.save();
            V.closeModal();
            V.selClearAll('patients');
            V.toast('已为 ' + n + ' 位客户生成随访节点', 'ok');
            V.rerender();
          }
        }]
    });
  };

})();
