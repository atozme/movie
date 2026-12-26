/* 목록과 통계 화면 */
(function () {
  'use strict';
  var A = function () { return window.MV_APP; }, E = function (s) { return A().E(s); }, $ = function (q) { return document.querySelector(q); };
  var q = { kind: 'all', text: '', year: '', rate: '', again: false, app: false, sort: 'new' }, drill = null, open = {}, limit = 60, cur = 1, st = { year: '', ty: 'all', oy: 'all', all: { k: true }, heat: 'm' }, view = [], appIds = {}, pick = null;
  var wide = window.matchMedia('(min-width: 1000px) and (min-height: 600px) and (pointer: coarse)');   // 아이패드 가로
  var MON = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  function opt(v, t, sel) { return '<option value="' + v + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + t + '</option>'; }
  function empty(m) { return '<div class="card"><p class="empty">' + m + '</p></div>'; }
  function wait() { return empty(A().connected() ? '엑셀을 읽는 중입니다…' : '원드라이브에 연결하면 여기에 나옵니다.'); }
  var seenLib = null;
  function markApp(lib) {   // 앱으로 적은 기록 찾기
    if (lib !== seenLib) { seenLib = lib; open = {}; pick = null; }
    var by = {}; appIds = {}; A().journal().forEach(function (r) { (by[r.date] = by[r.date] || []).push(r); });
    lib.forEach(function (e) { (by[e.d] || []).forEach(function (r) { if (MV.titleKey(r.title) === MV.titleKey(e.t) && MV.sq(r.theater || r.via) === MV.sq(e.p)) appIds[e.i] = r.id; }); });
  }

  /* ── 목록 ── */
  function frame() {
    var N = A().data(); if (!N) { $('#list').innerHTML = wait(); return; }
    var ys = {}; N.lib.forEach(function (e) { ys[e.yy] = 1; });
    $('#list').innerHTML = '<div class="duo"><div><div id="ldrill"></div><div class="seg">' + [['all', '통합'], ['t', '극장'], ['o', 'OTT']].map(function (a) { return '<button data-k="' + a[0] + '" class="' + (q.kind === a[0] ? 'on' : '') + '" aria-pressed="' + (q.kind === a[0]) + '">' + a[1] + '</button>'; }).join('') + '</div>' +
      '<input class="in" id="lq" type="search" style="margin-top:10px" placeholder="제목, 극장, 동행, 단평에서 찾기" aria-label="목록에서 찾기" value="' + E(q.text) + '">' +
      '<div class="bar2"><select id="ly" aria-label="연도">' + opt('', '모든 연도', q.year) + Object.keys(ys).sort().reverse().map(function (y) { return opt(y, y + '년', q.year); }).join('') + '</select>' +
      '<select id="lr" aria-label="별점">' + opt('', '모든 별점', q.rate) + [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map(function (n) { return opt(n, '★ ' + n.toFixed(1), q.rate); }).join('') + opt('none', '별점 없음', q.rate) + '</select>' +
      '<select id="ls" aria-label="정렬">' + opt('new', '최신순', q.sort) + opt('old', '오래된순', q.sort) + opt('rate', '별점순', q.sort) + '</select>' +
      '<button class="chip' + (q.again ? ' on' : '') + '" data-f="again" aria-pressed="' + q.again + '">재감상</button><button class="chip' + (q.app ? ' on' : '') + '" data-f="app" aria-pressed="' + q.app + '">앱으로 적은 것</button></div>' +
      '<div class="cnt" id="lcnt"></div><div class="card" id="lrows"></div></div>' + (wide.matches ? '<aside id="lpane" aria-label="고른 영화" aria-live="polite"></aside>' : '') + '</div>';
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
  function badge(e) { return '<span class="kd ' + e.k + '">' + (e.k === 't' ? '극장' : 'OTT') + '</span>'; }
  function where(e) { return e.d.replace(/-/g, '.') + ' ' + MV.DOW[MV.dowIdx(e.d)] + ' · ' + E(e.p); }
  function pane() {   // 아이패드 가로: 고른 영화를 오른쪽에
    var p = $('#lpane'); if (!p) return; var e = view.filter(function (x) { return x.i === pick; })[0] || view[0]; pick = e ? e.i : null;
    p.innerHTML = e ? '<div>' + badge(e) + '<small style="color:var(--sub)">' + (q.kind === 'all' ? e.na : e.no) + '</small>' + (appIds[e.i] !== undefined ? '<span class="tag app">앱</span>' : '') + (e.a ? '<span class="tag">재감상</span>' : '') + '</div><h2>' + E(e.t) + '</h2><div class="sb">' + where(e) + '</div>' + (e.r ? '<div class="rt">★ ' + e.r.toFixed(1) + '</div>' : '') + detail(e) : '<p class="empty">맞는 영화가 없습니다.</p>'; p.scrollTop = 0;
    document.querySelectorAll('#lrows .mv').forEach(function (r) { var b = r.firstChild, on = +b.dataset.i === pick; r.classList.toggle('sel', on); b.removeAttribute('aria-expanded'); b.setAttribute('aria-pressed', on); });
  }
  function row(e) {
    var ap = appIds[e.i], o = open[e.i] && !wide.matches;
    var h = '<div class="mv"><button data-i="' + e.i + '" aria-expanded="' + !!o + '"><span class="no">' + (q.kind === 'all' ? e.na : e.no) + '</span><span class="tx"><span class="a"><span>' + (q.kind === 'all' ? badge(e) : '') + E(e.t) + (ap !== undefined ? '<span class="tag app">앱</span>' : '') + (e.a ? '<span class="tag">재감상</span>' : '') + '</span><em>' + (e.r ? '<i>★</i> ' + e.r.toFixed(1) : '') + '</em></span><span class="b">' + where(e) + '</span></span></button>';
    return h + (o ? detail(e) : '') + '</div>';
  }
  function detail(e) {
    var ap = appIds[e.i], who = e.k === 't' ? e.who.join(', ') : '', d = [['시간', e.tm], ['동행', who], ['개봉년도', e.y || '']].filter(function (x) { return x[1]; });
    return '<div class="det"><dl>' + d.map(function (x) { return '<dt>' + x[0] + '</dt><dd>' + E(x[1]) + '</dd>'; }).join('') + '</dl>' + (e.rv ? '<p>' + E(e.rv) + '</p>' : '<p><small>단평이 없습니다.</small></p>') + (e.br || e.bv ? '<small>' + (e.br && e.bv ? '별점과 단평은' : e.br ? '별점은' : '단평은') + ' 역사관에서 가져와 보여줍니다.</small>' : '') + (ap !== undefined ? '<div><button class="chip" data-edit="' + E(ap) + '">고치기</button></div>' : '') + '</div>';
  }
  function list() {
    calc(); if ($('#lnote')) $('#lnote').remove(); var rs = view.filter(function (e) { return e.r; }), avg = rs.reduce(function (a, e) { return a + e.r; }, 0) / (rs.length || 1);
    $('#ldrill').innerHTML = drill ? '<div class="drill"><span>' + E(drill.label) + '</span><button data-d="back">통계로</button><button data-d="x">전체 목록</button></div>' : '';
    $('#lcnt').innerHTML = '<span>' + view.length.toLocaleString() + '편' + (rs.length ? ' · 평균 별점 ' + avg.toFixed(2) : '') + '</span><button data-d="reload" style="color:var(--sub)">다시 읽기</button>';
    if (q.rate === 'none') $('#lcnt').insertAdjacentHTML('afterend', '<p class="hint" id="lnote" style="padding:0 4px 8px">' + (A().data().dbOk ? '일지와 역사관 양쪽에 별점이 없는 영화입니다.' : '역사관 데이터를 아직 못 읽었습니다. 「다시 읽기」를 눌러 주세요.') + '</p>');
    if (!view.length) { $('#lrows').innerHTML = '<p class="empty">맞는 영화가 없습니다.</p>'; pane(); return; }
    var last = '', by = {}; if (q.sort !== 'rate') view.forEach(function (e) { var m = e.d.slice(0, 7); by[m] = (by[m] || 0) + 1; });
    $('#lrows').innerHTML = view.slice(0, limit).map(function (e) { var m = e.d.slice(0, 7), h = ''; if (q.sort !== 'rate' && m !== last) { last = m; h = '<div class="mh">' + m.slice(0, 4) + '년 ' + +m.slice(5) + '월 · ' + by[m] + '편</div>'; } return h + row(e); }).join('') + (view.length > limit ? '<button class="more" id="lmore">더 보기</button>' : ''); pane();
    var mo = $('#lmore'); if (mo && 'IntersectionObserver' in window) { var io = new IntersectionObserver(function (x) { if (x[0].isIntersecting) { io.disconnect(); limit += 80; list(); } }, { rootMargin: '500px' }); io.observe(mo); }
  }
  $('#list').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var d = b.dataset;
    if (d.edit) { open = {}; return A().edit(d.edit); }
    if (d.i && wide.matches) { pick = +d.i; return pane(); }
    if (d.i) { open[d.i] = !open[d.i]; if (open[d.i]) pick = +d.i; var n = A().data().lib[+d.i]; b.parentNode.outerHTML = row(n); return; }
    if (d.k) { q.kind = d.k; limit = 60; return frame(); }
    if (d.f) { q[d.f] = !q[d.f]; limit = 60; return frame(); }
    if (d.d === 'back') { drill = null; return A().tab(3); } if (d.d === 'x') { drill = null; q.kind = 'all'; limit = 60; return frame(); }
    if (d.d === 'reload') return A().reload(); if (b.id === 'lmore') { limit += 80; list(); }
  });
  $('#list').addEventListener('input', function (e) { if (e.target.id === 'lq') { q.text = e.target.value; limit = 60; list(); } });
  $('#list').addEventListener('change', function (e) { var m = { ly: 'year', lr: 'rate', ls: 'sort' }[e.target.id]; if (m) { q[m] = e.target.value; limit = 60; list(); } });
  function go(label, test, kind) { drill = { label: label, test: test }; q = { kind: kind || 't', text: '', year: '', rate: '', again: false, app: false, sort: 'new' }; limit = 60; open = {}; pick = null; A().tab(2); }

  /* ── 통계 위쪽 바로가기 ── */
  var JUMP = [['y', '연도'], ['m', '월·요일'], ['h', '한눈에'], ['t', '시간'], ['th', '극장'], ['who', '동행'], ['k', '종류'], ['o', 'OTT']], held = null;
  function spy() {
    if ($('#stat').hidden || !$('.jump')) return; var id = held;
    if (!id) { var lim = $('.jump').offsetHeight + 40, top = -1e9; id = 'y'; JUMP.forEach(function (j) { var t = $('#s-' + j[0]).getBoundingClientRect().top; if (t <= lim && t > top + 5) { id = j[0]; top = t; } }); }
    document.querySelectorAll('.jump button').forEach(function (b) { var on = b.dataset.j === id; if (on !== b.classList.contains('on')) { b.classList.toggle('on', on); b.setAttribute('aria-current', on); if (on) { var j = $('.jump'); j.scrollLeft = b.offsetLeft - (j.clientWidth - b.offsetWidth) / 2; } } });
  }
  function jump(id) {
    held = id; spy(); var el = $('#s-' + id), y = el.getBoundingClientRect().top + window.scrollY - $('.jump').offsetHeight - 6;
    window.scrollTo({ top: Math.max(0, y), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  window.addEventListener('scroll', spy, { passive: true });
  ['wheel', 'touchmove', 'keydown'].forEach(function (n) { window.addEventListener(n, function () { held = null; }, { passive: true }); });   // 손으로 움직이면 지금 위치를 따라감

  /* ── 관람 시간: 0~23시로 읽기. 모르면 null ── */
  function hourOf(e) {
    var s = String(e.tm || ''), m = s.match(/(\d{1,2})\s*[시:]/), t = s.match(/(\d{1,2})\s*회/); if (!m) return null;
    var h = +m[1]; t = t ? +t[1] : 0; if (h >= 24) return h - 24; if (h > 12) return h;
    if (/심야/.test(s)) return h === 12 ? 0 : h >= 8 ? h + 12 : h;
    if (/오후|저녁|밤/.test(s)) return h === 12 ? 12 : h + 12;
    if (/오전|아침|새벽/.test(s)) return h === 12 ? 0 : h;
    if (e.d < '2019' && h < 12) {   // 옛날 기록은 오전·오후 구분이 없어 회차로 가림 (5시 20분 4회 → 17시)
      if (h < 8) return h + 12;
      if (h === 8 ? !t || t > 3 : t > 4) return h + 12;
    }
    return h;
  }
  var SLOT = ['~8'].concat([9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22].map(String), ['23~']);
  function slot(h) { return h === null ? -1 : h >= 23 || h < 5 ? 15 : h <= 8 ? 0 : h - 8; }
  function slotName(i) { return i === 0 ? '오전 9시 전' : i === 15 ? '심야 (밤 11시부터)' : (i + 8 < 12 ? '오전 ' + (i + 8) : i + 8 === 12 ? '낮 12' : '오후 ' + (i - 4)) + '시대'; }
  var BAND = [['오전', '~12시', 0, 3], ['낮', '12~15시', 4, 6], ['오후', '15~18시', 7, 9], ['저녁', '18~21시', 10, 12], ['밤', '21시~', 13, 15]];
  function band(h) { var k = slot(h); for (var i = 0; i < BAND.length; i++) if (k >= BAND[i][2] && k <= BAND[i][3]) return i; return -1; }

  /* ── OTT 감상방법: 띄어쓰기만 다른 이름은 하나로 ── */
  function vias(rows) {
    var g = {}; rows.forEach(function (e) { var k = MV.sq(e.p), x = g[k] = g[k] || { n: 0, nm: {} }; x.n++; x.nm[e.p] = (x.nm[e.p] || 0) + 1; });
    return Object.keys(g).map(function (k) { var nm = g[k].nm; return [Object.keys(nm).sort(function (a, b) { return nm[b] - nm[a] || b.length - a.length; })[0] || '적지 않음', g[k].n, k]; }).sort(function (a, b) { return b[1] - a[1]; });
  }

  /* ── 통계 (영화영화영화의 숫자) ── */
  function hbar(name, v, max, act) { return '<button class="hb" data-s="' + E(act) + '" title="' + E(name) + ' ' + v + '편"><span class="n">' + E(name) + '</span><span><i style="width:' + Math.max(0, v / max * 100) + '%"></i></span><span class="v">' + v + '</span></button>'; }
  function top(id, title, rows, act, lw) {
    var all = st.all[id], lim = id === 'y' && window.innerWidth >= 700 ? 21 : 10, a = all ? rows : rows.slice(0, lim), max = Math.max.apply(null, rows.map(function (x) { return x[1]; }).concat(1));
    return '<div class="sec" id="s-' + id + '" style="--lw:' + lw + '"><h2>' + title + '</h2><div style="margin-top:8px">' + a.map(function (x) { return hbar(x[0], x[1], max, act + '|' + x[0]); }).join('') + '</div>' + (rows.length > lim ? '<button class="more" data-all="' + id + '">' + (all ? '접기' : '전체 ' + rows.length + '곳 보기'.replace('곳', id === 'th' ? '곳' : id === 'who' ? '명' : '년')) + '</button>' : '') + '</div>';
  }
  function vbar(lab, v, act) { var max = Math.max.apply(null, v.concat(1)); return '<div class="vb">' + v.map(function (n, i) { return '<button data-s="' + act + '|' + i + '" title="' + lab[i] + ' ' + n + '편" aria-label="' + lab[i] + ' ' + n + '편"><b>' + (n || '') + '</b><i style="height:' + (n ? Math.max(2, n / max * 104) : 0) + 'px"></i><span>' + lab[i] + '</span></button>'; }).join('') + '</div>'; }
  function add(ys, k, S) { return ys.reduce(function (a, y) { return a.map(function (n, i) { return n + S.y[y][k][i]; }); }, S.y[ys[0]][k].map(function () { return 0; })); }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function yearSel(id, ys, sel, name) { return '<select id="' + id + '" aria-label="' + name + ' 연도">' + opt('all', '전체 기간', sel) + ys.map(function (y) { return opt(y, y + '년', sel); }).join('') + '</select>'; }
  function tally(n, rows, f) { var a = Array.apply(null, Array(n)).map(function () { return 0; }); rows.forEach(function (e) { var i = f(e); if (i >= 0) a[i]++; }); return a; }
  function timeSec(lib, ys) {
    var R = lib.filter(function (e) { return e.k === 't' && (st.ty === 'all' || e.yy === st.ty); }), v = tally(16, R, function (e) { return slot(hourOf(e)); }), none = R.length - sum(v), D = MV.DOW.split('');
    var g = D.map(function (x, d) { return tally(5, R.filter(function (e) { return MV.dowIdx(e.d) === d; }), function (e) { return band(hourOf(e)); }); }), mx = Math.max.apply(null, [].concat.apply([1], g));
    var tot = BAND.map(function (b, i) { return g.reduce(function (a, r) { return a + r[i]; }, 0); });
    return '<div class="sec" id="s-t"><div class="hd"><h2>관람 시간</h2>' + yearSel('ty', ys, st.ty, '관람 시간') + '</div>' + vbar(SLOT, v, 'hh') +
      '<h3>요일마다 몇 시에</h3><div class="scr" style="margin-top:4px"><table class="heat"><thead><tr><th></th>' + BAND.map(function (b) { return '<th scope="col">' + b[0] + '<br><span style="font-weight:400;font-size:11px">' + b[1] + '</span></th>'; }).join('') + '</tr></thead><tbody>' +
      g.map(function (r, d) { return '<tr><th scope="row">' + D[d] + '</th>' + r.map(function (n, i) { if (!n) return '<td class="z">·</td>'; var a = Math.round(12 + 88 * Math.sqrt(n / mx)); return '<td><button data-s="hd|' + d + '|' + i + '" title="' + D[d] + '요일 ' + BAND[i][0] + ' ' + n + '편" style="background:color-mix(in srgb, var(--accent) ' + a + '%, var(--card));color:' + (a > 72 ? 'var(--on)' : 'var(--text)') + '">' + n + '</button></td>'; }).join('') + '</tr>'; }).join('') +
      '<tr><th scope="row">계</th>' + tot.map(function (n) { return '<td class="sum">' + n + '</td>'; }).join('') + '</tr></tbody></table></div>' + (none ? '<p class="hint">시간이 적혀 있지 않은 ' + none + '편은 뺐습니다.</p>' : '') + '</div>';
  }
  var RT = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  function ottSec(lib) {
    var all = lib.filter(function (e) { return e.k === 'o'; }), ys = {}; all.forEach(function (e) { ys[e.yy] = 1; }); ys = Object.keys(ys).sort().reverse(); if (st.oy !== 'all' && ys.indexOf(st.oy) < 0) st.oy = 'all';
    var R = all.filter(function (e) { return st.oy === 'all' || e.yy === st.oy; }), rs = R.filter(function (e) { return e.r; }), v = vias(R), o = st.all.ov, a = o ? v : v.slice(0, 8), mx = v.length ? v[0][1] : 1;
    return '<div class="sec" id="s-o" style="--lw:minmax(104px, 34%)"><div class="hd"><h2>OTT</h2>' + yearSel('oy', ys, st.oy, 'OTT') + '</div>' + (R.length ? '<p class="hint">' + R.length.toLocaleString() + '편' + (rs.length ? ' · 평균 별점 ' + (rs.reduce(function (x, e) { return x + e.r; }, 0) / rs.length).toFixed(2) : '') + (ys.length ? ' · ' + ys[ys.length - 1] + '년부터의 기록' : '') + '</p>' +
      '<div class="g2"><div><h3>감상방법</h3>' + a.map(function (x) { return hbar(x[0], x[1], mx, 'ov|' + x[2]); }).join('') + (v.length > 8 ? '<button class="more" data-all="ov">' + (o ? '접기' : '전체 ' + v.length + '가지 보기') + '</button>' : '') + '</div><div><h3>월</h3>' + vbar(MON, tally(12, R, function (e) { return +e.d.slice(5, 7) - 1; }), 'om') + '<h3>별점</h3>' + vbar(RT, tally(10, R, function (e) { return e.r ? RT.indexOf(e.r) : -1; }), 'or') + '</div></div>' : '<p class="empty">OTT 기록이 없습니다.</p>') + '</div>';
  }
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
      timeSec(N.lib, ys) +
      '<div class="g2"><div>' + top('th', '극장 순위', S.th, 'th', 'minmax(104px, 40%)') + '</div><div>' + top('who', '동행 순위', S.who, 'who', 'minmax(84px, 34%)') + '</div></div>' +
      '<div class="sec" id="s-k"><h2>연도별 종류</h2>' + (st.all.k ? '<table class="kt"><thead><tr><th>연도</th><th>외국</th><th>한국</th><th>단편</th><th>일반</th><th>애니</th><th>계</th></tr></thead><tbody>' + ys.map(function (y) { var v = S.y[y]; return '<tr><td>' + y + '</td>' + v.k1.concat(v.k2.slice(0, 2)).map(function (n) { return '<td>' + n + '</td>'; }).join('') + '<td><b>' + sum(v.k1) + '</b></td></tr>'; }).join('') + '</tbody></table>' : '') + '<button class="more" data-all="k">' + (st.all.k ? '접기' : '표로 보기') + '</button></div>' + ottSec(N.lib); spy();
  }
  $('#stat').addEventListener('change', function (e) { var k = { sy: 'year', ty: 'ty', oy: 'oy' }[e.target.id]; if (k) { st[k] = e.target.value; stat(); } });
  $('#stat').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; if (b.dataset.j) return jump(b.dataset.j); if (b.dataset.all) { st.all[b.dataset.all] = !st.all[b.dataset.all]; return stat(); } if (b.dataset.h) { st.heat = b.dataset.h; return stat(); }
    var s = b.dataset.s; if (!s) return; var p = s.split('|'), sel = $('#sy').value, inY = function (x) { return sel === 'all' || x.yy === sel; }, yl = sel === 'all' ? '' : sel + '년 ', D = MV.DOW;
    var mo = function (x) { return +x.d.slice(5, 7) - 1; };
    var ty = st.ty, oy = st.oy, inT = function (x) { return ty === 'all' || x.yy === ty; }, inO = function (x) { return oy === 'all' || x.yy === oy; }, yt = function (y) { return y === 'all' ? '' : y + '년 '; };
    st.at = window.scrollY; held = null;
    if (p[0] === 'all') go('극장에서 본 영화 전체', function () { return true; });
    else if (p[0] === 'y') go(p[1] + '년', function (x) { return x.yy === p[1]; });
    else if (p[0] === 'ym') go(p[1] + '년 ' + (+p[2] + 1) + '월', function (x) { return x.yy === p[1] && mo(x) === +p[2]; });
    else if (p[0] === 'yd') go(p[1] + '년 ' + D[p[2]] + '요일', function (x) { return x.yy === p[1] && MV.dowIdx(x.d) === +p[2]; });
    else if (p[0] === 'cm') go(yl + (+p[1] + 1) + '월', function (x) { return inY(x) && mo(x) === +p[1]; });
    else if (p[0] === 'cd') go(yl + D[p[1]] + '요일', function (x) { return inY(x) && MV.dowIdx(x.d) === +p[1]; });
    else if (p[0] === 'hh') go(yt(st.ty) + slotName(+p[1]), function (x) { return inT(x) && slot(hourOf(x)) === +p[1]; });
    else if (p[0] === 'hd') go(yt(st.ty) + D[p[1]] + '요일 ' + BAND[p[2]][0], function (x) { return inT(x) && MV.dowIdx(x.d) === +p[1] && band(hourOf(x)) === +p[2]; });
    else if (p[0] === 'ov') go(yt(st.oy) + b.querySelector('.n').textContent, function (x) { return inO(x) && MV.sq(x.p) === s.slice(3); }, 'o');
    else if (p[0] === 'om') go(yt(st.oy) + 'OTT ' + (+p[1] + 1) + '월', function (x) { return inO(x) && mo(x) === +p[1]; }, 'o');
    else if (p[0] === 'or') go(yt(st.oy) + 'OTT ★ ' + RT[p[1]].toFixed(1), function (x) { return inO(x) && x.r === RT[p[1]]; }, 'o');
    else { var n = s.slice(p[0].length + 1); if (p[0] === 'th') go(n, function (x) { return x.b === n; }); else go(n === '혼자' ? '혼자 본 영화' : n + ' 함께', function (x) { return x.who.indexOf(n) >= 0; }); }
  });

  var turn = function () { if (!wide.matches && pick !== null) open[pick] = true; if (!$('#list').hidden && A().data()) frame(); };   // 아이패드를 돌려도 보던 영화 그대로
  if (wide.addEventListener) wide.addEventListener('change', turn); else wide.addListener(turn);

  window.MV_VIEW = { hourOf: hourOf,
    show: function (n) { cur = n; if (A().data()) markApp(A().data().lib); if (n === 2) frame(); else { stat(); if (st.at) { var y = st.at; st.at = 0; setTimeout(function () { window.scrollTo(0, y); }, 0); } } },
    update: function () { if (!window.MV_APP || !A().data()) return; markApp(A().data().lib); if (!$('#list').hidden) { if ($('#lq') && document.activeElement === $('#lq')) list(); else frame(); } if (!$('#stat').hidden) stat(); },
    reset: function () { drill = null; q = { kind: 'all', text: '', year: '', rate: '', again: false, app: false, sort: 'new' }; open = {}; limit = 60; pick = null; }
  };
})();
