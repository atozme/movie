/* 목록과 통계 화면 */
(function () {
  'use strict';
  var A = function () { return window.MV_APP; }, E = function (s) { return A().E(s); }, $ = function (q) { return document.querySelector(q); };
  var q = { kind: 'all', text: '', year: '', rate: '', again: false, app: false, sort: 'new' }, drill = null, open = {}, limit = 60, cur = 1, st = { year: '', all: { k: true }, heat: 'm' }, view = [], appIds = {};
  var MON = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  function opt(v, t, sel) { return '<option value="' + v + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + t + '</option>'; }
  function empty(m) { return '<div class="card"><p class="empty">' + m + '</p></div>'; }
  function wait() { return empty(A().connected() ? '엑셀을 읽는 중입니다…' : '원드라이브에 연결하면 여기에 나옵니다.'); }
  var seenLib = null;
  function markApp(lib) {   // 앱으로 적은 기록 찾기
    if (lib !== seenLib) { seenLib = lib; open = {}; }
    var by = {}; appIds = {}; A().journal().forEach(function (r) { (by[r.date] = by[r.date] || []).push(r); });
    lib.forEach(function (e) { (by[e.d] || []).forEach(function (r) { if (MV.titleKey(r.title) === MV.titleKey(e.t) && MV.sq(r.theater || r.via) === MV.sq(e.p)) appIds[e.i] = r.id; }); });
  }

  /* ── 목록 ── */
  function frame() {
    var N = A().data(); if (!N) { $('#list').innerHTML = wait(); return; }
    var ys = {}; N.lib.forEach(function (e) { ys[e.yy] = 1; });
    $('#list').innerHTML = '<div id="ldrill"></div><div class="seg">' + [['all', '통합'], ['t', '극장'], ['o', 'OTT']].map(function (a) { return '<button data-k="' + a[0] + '" class="' + (q.kind === a[0] ? 'on' : '') + '" aria-pressed="' + (q.kind === a[0]) + '">' + a[1] + '</button>'; }).join('') + '</div>' +
      '<input class="in" id="lq" type="search" style="margin-top:10px" placeholder="제목, 극장, 동행, 단평에서 찾기" aria-label="목록에서 찾기" value="' + E(q.text) + '">' +
      '<div class="bar2"><select id="ly" aria-label="연도">' + opt('', '모든 연도', q.year) + Object.keys(ys).sort().reverse().map(function (y) { return opt(y, y + '년', q.year); }).join('') + '</select>' +
      '<select id="lr" aria-label="별점">' + opt('', '모든 별점', q.rate) + [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map(function (n) { return opt(n, '★ ' + n.toFixed(1), q.rate); }).join('') + opt('none', '별점 없음', q.rate) + '</select>' +
      '<select id="ls" aria-label="정렬">' + opt('new', '최신순', q.sort) + opt('old', '오래된순', q.sort) + opt('rate', '별점순', q.sort) + '</select>' +
      '<button class="chip' + (q.again ? ' on' : '') + '" data-f="again" aria-pressed="' + q.again + '">재감상</button><button class="chip' + (q.app ? ' on' : '') + '" data-f="app" aria-pressed="' + q.app + '">앱으로 적은 것</button></div>' +
      '<div class="cnt" id="lcnt"></div><div class="card" id="lrows"></div>';
    list();
  }
  function calc() {
    var t = MV.sq(q.text);
    view = A().data().lib.filter(function (e) {
      return (q.kind === 'all' || e.k === q.kind) && (!q.year || e.yy === q.year) && (!q.rate || (q.rate === 'none' ? e.r === null : e.r === +q.rate)) && (!q.again || e.a) && (!q.app || appIds[e.i] !== undefined) && (!t || e.f.indexOf(t) >= 0) && (!drill || drill.test(e));
    });
    var up = function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i; };
    view.sort(q.sort === 'old' ? up : q.sort === 'rate' ? function (a, b) { return (b.r || 0) - (a.r || 0) || up(b, a); } : function (a, b) { return up(b, a); });
  }
  function row(e) {
    var ap = appIds[e.i], o = open[e.i], who = e.k === 't' ? e.who.join(', ') : '';
    var h = '<div class="mv"><button data-i="' + e.i + '" aria-expanded="' + !!o + '"><span class="no">' + (q.kind === 'all' ? e.na : e.no) + '</span><span class="tx"><span class="a"><span>' + (q.kind === 'all' ? '<span class="kd ' + e.k + '">' + (e.k === 't' ? '극장' : 'OTT') + '</span>' : '') + E(e.t) + (ap !== undefined ? '<span class="tag app">앱</span>' : '') + (e.a ? '<span class="tag">재감상</span>' : '') + '</span><em>' + (e.r ? '<i>★</i> ' + e.r.toFixed(1) : '') + '</em></span><span class="b">' + e.d.replace(/-/g, '.') + ' ' + MV.DOW[MV.dowIdx(e.d)] + ' · ' + E(e.p) + '</span></span></button>';
    if (!o) return h + '</div>';
    var d = [['시간', e.tm], ['동행', who], ['개봉년도', e.y || '']].filter(function (x) { return x[1]; });
    return h + '<div class="det"><dl>' + d.map(function (x) { return '<dt>' + x[0] + '</dt><dd>' + E(x[1]) + '</dd>'; }).join('') + '</dl>' + (e.rv ? '<p>' + E(e.rv) + '</p>' : '<p><small>단평이 없습니다.</small></p>') + (e.br || e.bv ? '<small>' + (e.br && e.bv ? '별점과 단평은' : e.br ? '별점은' : '단평은') + ' 역사관에서 가져와 보여줍니다.</small>' : '') + (ap !== undefined ? '<div><button class="chip" data-edit="' + E(ap) + '">고치기</button></div>' : '') + '</div></div>';
  }
  function list() {
    calc(); if ($('#lnote')) $('#lnote').remove(); var rs = view.filter(function (e) { return e.r; }), avg = rs.reduce(function (a, e) { return a + e.r; }, 0) / (rs.length || 1);
    $('#ldrill').innerHTML = drill ? '<div class="drill"><span>' + E(drill.label) + '</span><button data-d="back">통계로</button><button data-d="x">전체 목록</button></div>' : '';
    $('#lcnt').innerHTML = '<span>' + view.length.toLocaleString() + '편' + (rs.length ? ' · 평균 별점 ' + avg.toFixed(2) : '') + '</span><button data-d="reload" style="color:var(--sub)">다시 읽기</button>';
    if (q.rate === 'none') $('#lcnt').insertAdjacentHTML('afterend', '<p class="hint" id="lnote" style="padding:0 4px 8px">' + (A().data().dbOk ? '일지와 역사관 양쪽에 별점이 없는 영화입니다.' : '역사관 데이터를 아직 못 읽었습니다. 「다시 읽기」를 눌러 주세요.') + '</p>');
    if (!view.length) { $('#lrows').innerHTML = '<p class="empty">맞는 영화가 없습니다.</p>'; return; }
    var last = '', by = {}; if (q.sort !== 'rate') view.forEach(function (e) { var m = e.d.slice(0, 7); by[m] = (by[m] || 0) + 1; });
    $('#lrows').innerHTML = view.slice(0, limit).map(function (e) { var m = e.d.slice(0, 7), h = ''; if (q.sort !== 'rate' && m !== last) { last = m; h = '<div class="mh">' + m.slice(0, 4) + '년 ' + +m.slice(5) + '월 · ' + by[m] + '편</div>'; } return h + row(e); }).join('') + (view.length > limit ? '<button class="more" id="lmore">더 보기</button>' : '');
    var mo = $('#lmore'); if (mo && 'IntersectionObserver' in window) { var io = new IntersectionObserver(function (x) { if (x[0].isIntersecting) { io.disconnect(); limit += 80; list(); } }, { rootMargin: '500px' }); io.observe(mo); }
  }
  $('#list').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var d = b.dataset;
    if (d.edit) { open = {}; return A().edit(d.edit); }
    if (d.i) { open[d.i] = !open[d.i]; var n = A().data().lib[+d.i]; b.parentNode.outerHTML = row(n); return; }
    if (d.k) { q.kind = d.k; limit = 60; return frame(); }
    if (d.f) { q[d.f] = !q[d.f]; limit = 60; return frame(); }
    if (d.d === 'back') { drill = null; return A().tab(3); } if (d.d === 'x') { drill = null; q.kind = 'all'; limit = 60; return frame(); }
    if (d.d === 'reload') return A().reload(); if (b.id === 'lmore') { limit += 80; list(); }
  });
  $('#list').addEventListener('input', function (e) { if (e.target.id === 'lq') { q.text = e.target.value; limit = 60; list(); } });
  $('#list').addEventListener('change', function (e) { var m = { ly: 'year', lr: 'rate', ls: 'sort' }[e.target.id]; if (m) { q[m] = e.target.value; limit = 60; list(); } });
  function go(label, test, kind) { drill = { label: label, test: test }; q = { kind: kind || 't', text: '', year: '', rate: '', again: false, app: false, sort: 'new' }; limit = 60; open = {}; A().tab(2); }

  /* ── 통계 위쪽 바로가기 ── */
  var JUMP = [['y', '연도'], ['m', '월·요일'], ['h', '한눈에'], ['th', '극장'], ['who', '동행'], ['k', '종류']], held = null;
  function spy() {
    if ($('#stat').hidden || !$('.jump')) return; var id = held;
    if (!id) { var lim = $('.jump').offsetHeight + 40, top = -1e9; id = 'y'; JUMP.forEach(function (j) { var t = $('#s-' + j[0]).getBoundingClientRect().top; if (t <= lim && t > top + 5) { id = j[0]; top = t; } }); }
    document.querySelectorAll('.jump button').forEach(function (b) { var on = b.dataset.j === id; if (on !== b.classList.contains('on')) { b.classList.toggle('on', on); b.setAttribute('aria-current', on); } });
  }
  function jump(id) {
    held = id; spy(); var el = $('#s-' + id), y = el.getBoundingClientRect().top + window.scrollY - $('.jump').offsetHeight - 6;
    window.scrollTo({ top: Math.max(0, y), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  window.addEventListener('scroll', spy, { passive: true });
  ['wheel', 'touchmove', 'keydown'].forEach(function (n) { window.addEventListener(n, function () { held = null; }, { passive: true }); });   // 손으로 움직이면 지금 위치를 따라감

  /* ── 통계 (영화영화영화의 숫자) ── */
  function hbar(name, v, max, act) { return '<button class="hb" data-s="' + E(act) + '" title="' + E(name) + ' ' + v + '편"><span class="n">' + E(name) + '</span><span><i style="width:' + Math.max(0, v / max * 100) + '%"></i></span><span class="v">' + v + '</span></button>'; }
  function top(id, title, rows, act, lw) {
    var all = st.all[id], lim = id === 'y' && window.innerWidth >= 860 ? 21 : 10, a = all ? rows : rows.slice(0, lim), max = Math.max.apply(null, rows.map(function (x) { return x[1]; }).concat(1));
    return '<div class="sec" id="s-' + id + '" style="--lw:' + lw + '"><h2>' + title + '</h2><div style="margin-top:8px">' + a.map(function (x) { return hbar(x[0], x[1], max, act + '|' + x[0]); }).join('') + '</div>' + (rows.length > lim ? '<button class="more" data-all="' + id + '">' + (all ? '접기' : '전체 ' + rows.length + '곳 보기'.replace('곳', id === 'th' ? '곳' : id === 'who' ? '명' : '년')) + '</button>' : '') + '</div>';
  }
  function vbar(lab, v, act) { var max = Math.max.apply(null, v.concat(1)); return '<div class="vb">' + v.map(function (n, i) { return '<button data-s="' + act + '|' + i + '" title="' + lab[i] + ' ' + n + '편" aria-label="' + lab[i] + ' ' + n + '편"><b>' + (n || '') + '</b><i style="height:' + (n ? Math.max(2, n / max * 104) : 0) + 'px"></i><span>' + lab[i] + '</span></button>'; }).join('') + '</div>'; }
  function add(ys, k, S) { return ys.reduce(function (a, y) { return a.map(function (n, i) { return n + S.y[y][k][i]; }); }, S.y[ys[0]][k].map(function () { return 0; })); }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function stat() {
    var N = A().data(); if (!N) { $('#stat').innerHTML = wait(); return; }
    var S = N.stat, ys = Object.keys(S.y).sort().reverse(), now = new Date(), Y = String(now.getFullYear()), M = now.getMonth(), sel = st.year || ys[0], cy = sel === 'all' ? ys : [sel];
    var m = add(cy, 'm', S), d = add(cy, 'd', S), k1 = add(cy, 'k1', S), k2 = add(cy, 'k2', S), kn = sel === 'all' ? '전체 기간' : sel + '년', kmax = Math.max.apply(null, k1.concat(k2));
    var hk = st.heat, labs = hk === 'm' ? MON : MV.DOW.split(''), hmax = Math.max.apply(null, ys.map(function (y) { return Math.max.apply(null, S.y[y][hk]); }));
    var kr = function (n, v) { return '<div class="hb" style="--lw:64px"><span class="n">' + n + '</span><span><i style="width:' + v / (kmax || 1) * 100 + '%"></i></span><span class="v">' + v + '</span></div>'; };
    $('#stat').innerHTML = '<div class="jump" role="navigation" aria-label="통계 바로가기">' + JUMP.map(function (j) { return '<button data-j="' + j[0] + '">' + j[1] + '</button>'; }).join('') + '</div><div class="tiles"><button data-s="all"><span>극장에서 모두</span><b>' + S.total.toLocaleString() + '</b></button><button data-s="y|' + Y + '"><span>올해</span><b>' + (S.y[Y] ? sum(S.y[Y].m) : 0) + '</b></button><button data-s="ym|' + Y + '|' + M + '"><span>이번 달</span><b>' + (S.y[Y] ? S.y[Y].m[M] : 0) + '</b></button></div>' +
      '<div class="g2"><div>' + top('y', '연도별', ys.map(function (y) { return [y, sum(S.y[y].m)]; }), 'y', '44px') + '</div>' +
      '<div class="sec" id="s-m"><div class="hd"><h2>월·요일·종류</h2><select id="sy" aria-label="통계 연도">' + opt('all', '전체 기간', sel) + ys.map(function (y) { return opt(y, y + '년', sel); }).join('') + '</select></div>' + (sel !== 'all' && (S.y[sel].memo || S.y[sel].age) ? '<p class="hint">' + (S.y[sel].age ? S.y[sel].age + '세 ' : '') + E(S.y[sel].memo.replace(/^\(|\)$/g, '')) + '</p>' : '') +
        '<h3>월</h3>' + vbar(MON, m, 'cm') + '<h3>요일</h3>' + vbar(MV.DOW.split(''), d, 'cd') + '<div class="ln"></div>' + kr('외국', k1[0]) + kr('한국', k1[1]) + kr('단편묶음', k1[2]) + '<div class="ln"></div>' + kr('일반', k2[0]) + kr('애니', k2[1]) + kr('단편묶음', k2[2]) + '</div></div>' +
      '<div class="sec" id="s-h"><div class="hd"><h2>한눈에 보기</h2><div class="seg" style="width:170px"><button data-h="m" class="' + (hk === 'm' ? 'on' : '') + '">월별</button><button data-h="d" class="' + (hk === 'd' ? 'on' : '') + '">요일별</button></div></div><div class="scr"><table class="heat"><thead><tr><th></th>' + labs.map(function (l) { return '<th scope="col">' + l + '</th>'; }).join('') + '<th>계</th></tr></thead><tbody>' +
        ys.map(function (y) { return '<tr><th scope="row">' + y + '</th>' + S.y[y][hk].map(function (n, i) { if (!n) return '<td class="z">·</td>'; var a = Math.round(12 + 88 * Math.sqrt(n / hmax)); return '<td><button data-s="' + (hk === 'm' ? 'ym' : 'yd') + '|' + y + '|' + i + '" title="' + y + '년 ' + labs[i] + (hk === 'm' ? '월 ' : '요일 ') + n + '편" style="background:color-mix(in srgb, var(--accent) ' + a + '%, var(--card));color:' + (a > 72 ? 'var(--on)' : 'var(--text)') + '">' + n + '</button></td>'; }).join('') + '<td class="sum"><button data-s="y|' + y + '">' + sum(S.y[y].m) + '</button></td></tr>'; }).join('') +
        '<tr><th scope="row">계</th>' + add(ys, hk, S).map(function (n) { return '<td class="sum">' + n + '</td>'; }).join('') + '<td class="sum">' + S.total + '</td></tr></tbody></table></div></div>' +
      '<div class="g2"><div>' + top('th', '극장 순위', S.th, 'th', 'minmax(104px, 40%)') + '</div><div>' + top('who', '동행 순위', S.who, 'who', 'minmax(84px, 34%)') + '</div></div>' +
      '<div class="sec" id="s-k"><h2>연도별 종류</h2>' + (st.all.k ? '<table class="kt"><thead><tr><th>연도</th><th>외국</th><th>한국</th><th>단편</th><th>일반</th><th>애니</th><th>계</th></tr></thead><tbody>' + ys.map(function (y) { var v = S.y[y]; return '<tr><td>' + y + '</td>' + v.k1.concat(v.k2.slice(0, 2)).map(function (n) { return '<td>' + n + '</td>'; }).join('') + '<td><b>' + sum(v.k1) + '</b></td></tr>'; }).join('') + '</tbody></table>' : '') + '<button class="more" data-all="k">' + (st.all.k ? '접기' : '표로 보기') + '</button></div>'; spy();
  }
  $('#stat').addEventListener('change', function (e) { if (e.target.id === 'sy') { st.year = e.target.value; stat(); } });
  $('#stat').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; if (b.dataset.j) return jump(b.dataset.j); if (b.dataset.all) { st.all[b.dataset.all] = !st.all[b.dataset.all]; return stat(); } if (b.dataset.h) { st.heat = b.dataset.h; return stat(); }
    var s = b.dataset.s; if (!s) return; var p = s.split('|'), sel = $('#sy').value, inY = function (x) { return sel === 'all' || x.yy === sel; }, yl = sel === 'all' ? '' : sel + '년 ', D = MV.DOW;
    var mo = function (x) { return +x.d.slice(5, 7) - 1; };
    st.at = window.scrollY; held = null;
    if (p[0] === 'all') go('극장에서 본 영화 전체', function () { return true; });
    else if (p[0] === 'y') go(p[1] + '년', function (x) { return x.yy === p[1]; });
    else if (p[0] === 'ym') go(p[1] + '년 ' + (+p[2] + 1) + '월', function (x) { return x.yy === p[1] && mo(x) === +p[2]; });
    else if (p[0] === 'yd') go(p[1] + '년 ' + D[p[2]] + '요일', function (x) { return x.yy === p[1] && MV.dowIdx(x.d) === +p[2]; });
    else if (p[0] === 'cm') go(yl + (+p[1] + 1) + '월', function (x) { return inY(x) && mo(x) === +p[1]; });
    else if (p[0] === 'cd') go(yl + D[p[1]] + '요일', function (x) { return inY(x) && MV.dowIdx(x.d) === +p[1]; });
    else { var n = s.slice(p[0].length + 1); if (p[0] === 'th') go(n, function (x) { return x.b === n; }); else go(n === '혼자' ? '혼자 본 영화' : n + ' 함께', function (x) { return x.who.indexOf(n) >= 0; }); }
  });

  window.MV_VIEW = {
    show: function (n) { cur = n; if (A().data()) markApp(A().data().lib); if (n === 2) frame(); else { stat(); if (st.at) { var y = st.at; st.at = 0; setTimeout(function () { window.scrollTo(0, y); }, 0); } } },
    update: function () { if (!window.MV_APP || !A().data()) return; markApp(A().data().lib); if (!$('#list').hidden) { if ($('#lq') && document.activeElement === $('#lq')) list(); else frame(); } if (!$('#stat').hidden) stat(); },
    reset: function () { drill = null; q = { kind: 'all', text: '', year: '', rate: '', again: false, app: false, sort: 'new' }; open = {}; limit = 60; }
  };
})();
