/* 기록 하나를 세 파일에 넣고 빼는 순서. 하나라도 실패하면 전부 원래대로 되돌립니다. */
(function () {
  'use strict';
  var D = window.MV_DRIVE, CFG = window.MV_CONFIG, open = function (b) { return MV.Book.open(b, JSZip); };
  var JFILE = CFG.BACKUP_FOLDER + '/영화기록.json';
  function one(list, re, what) {
    var m = list.filter(function (f) { return f.key.indexOf('~$') !== 0 && re.test(f.key.replace(/[\s_]/g, '')); });
    if (m.length === 1) return m[0];
    if (!m.length) throw new Error('원드라이브에서 ' + what + ' 파일을 찾지 못했습니다');
    throw new Error(what + ' 파일이 ' + m.length + '개 있습니다. 하나만 남겨 주세요: ' + m.map(function (f) { return f.key; }).join(', '));
  }
  async function locate() {
    await mend();
    var a = await D.folder(CFG.LOG_FOLDER), b = await D.folder(CFG.LIST_FOLDER), lists = {};
    var full = a.filter(function (f) { return /^극장영화관람일지.*통합.*\.xlsx$/i.test(f.key.replace(/[\s_]/g, '')); })[0] || null;
    b.forEach(function (f) { var m = f.key.replace(/[\s_]/g, '').match(/^(\d{4})영화감상리스트\.xlsx$/i); if (m) { if (lists[m[1]]) throw new Error(m[1] + ' 감상 리스트 파일이 두 개 있습니다. 하나만 남겨 주세요.'); lists[m[1]] = f; } });
    if (!Object.keys(lists).length) throw new Error('「' + CFG.LIST_FOLDER + '」 폴더에 연도별 감상 리스트가 없습니다');
    return { log: one(a, /^극장영화관람일지.*760.*\.xlsx$/i, '극장영화관람일지(760번부터)'), stat: one(a, /^영화영화영화.*\.xlsx$/i, '영화영화영화'), full: full, lists: lists };
  }
  function stamp() { var d = new Date(), p = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }

  /* 고칠 내용을 계산만 함 (저장은 안 함). oldRec: 빼는 기록, newRec: 넣는 기록 */
  async function plan(oldRec, newRec) {
    var loc = await locate(), files = {}, info = { log: null, list: null, stat: [], years: [], created: null, warn: [] };
    var recs = [oldRec, newRec].filter(Boolean), th = recs.some(function (r) { return r.kind === 'theater'; });
    async function get(key, f) { if (!files[key]) { var x = await D.read(f.id); files[key] = { id: f.id, name: f.key, eTag: x.eTag, orig: x.buf, book: await open(x.buf) }; } return files[key].book; }
    async function list(rec) {
      var y = rec.date.slice(0, 4), key = 'list' + y;
      if (files[key]) return files[key].book;
      if (loc.lists[y]) return get(key, loc.lists[y]);
      var ys = Object.keys(loc.lists).sort(), last = ys[ys.length - 1];
      if (y < last) throw new Error(y + '년 감상 리스트가 없습니다. 날짜를 확인해 주세요.');
      var x = await D.read(loc.lists[last].id);
      files[key] = { id: null, name: loc.lists[last].name.replace(last, y), orig: null, book: MV.listNewYear(await open(x.buf)) };
      info.created = files[key].name; return files[key].book;
    }
    var lb = th ? await get('log', loc.log) : null, sb = th ? await get('stat', loc.stat) : null, before = {};
    if (oldRec) {
      if (oldRec.kind === 'theater') { MV.logDel(lb, oldRec); MV.statApply(sb, oldRec, -1).changes.forEach(function (c) { before[c.what] = c.from; info.stat.push({ what: c.what, from: c.from, to: c.to }); }); }
      MV.listDel(await list(oldRec), oldRec);
    }
    if (newRec) {
      if (newRec.kind === 'theater') {
        if (MV.logFind(lb, newRec)) info.warn.push('같은 날 같은 극장에서 본 「' + newRec.title + '」이(가) 이미 일지에 있습니다.');
        info.log = MV.logAdd(lb, newRec); info.log.name = files.log.name;
        var s = MV.statApply(sb, newRec, 1); info.years = s.years;
        s.changes.forEach(function (c) { var h = info.stat.filter(function (x) { return x.what === c.what; })[0]; if (h) h.to = c.to; else info.stat.push(c); });
        info.total = MV.statTotal(sb);
      } else if (MV.listFind(await list(newRec), newRec)) info.warn.push('같은 날 본 「' + newRec.title + '」이(가) 이미 리스트에 있습니다.');
      var bk = await list(newRec); info.list = MV.listAdd(bk, newRec); info.list.name = files['list' + newRec.date.slice(0, 4)].name;
      if (info.list.noReview) info.warn.push('이 리스트에는 단평 칸이 없어 단평은 빠집니다.');
    } else if (sb) info.total = MV.statTotal(sb);
    info.stat = info.stat.filter(function (c) { return c.from !== c.to; });
    return { files: files, info: info, oldRec: oldRec, newRec: newRec };
  }

  /* 저장: 있던 파일 위에 덮어쓰지 않고, 새 파일을 다 올린 뒤 자리를 바꿉니다.
     PC의 원드라이브가 덮어쓴 엑셀을 못 받아 가는 일이 있어서입니다. 있던 파일은 백업 폴더로 옮겨집니다. */
  var SK = 'mv_swap', chain = Promise.resolve();
  function alone(fn) {
    if (navigator.locks && navigator.locks.request) return navigator.locks.request(SK, fn);
    var r = chain.then(fn); chain = r.catch(function () { }); return r;
  }
  function note(v) { if (v) localStorage.setItem(SK, JSON.stringify(v)); else localStorage.removeItem(SK); }
  async function where(id) { try { return (await D.meta(id)).parentReference.id; } catch (e) { if (/\(404\)/.test(e.message)) return null; throw e; } }
  async function place(id, w, tag) {                       // 그 자리에 PC가 옛 파일을 다시 올려놨으면 백업 폴더로 치우고 놓음
    for (var n = 0; ; n++) {
      try { return await D.move(id, w.dir, w.name); }
      catch (e) {
        if (!e.taken || n > 2) throw e;
        var o = await D.at(w.dir, w.name); if (!o) continue; if (o.id === id) return o;
        await D.move(o.id, w.bdir, w.st + '_' + tag + (n + 1) + '_' + w.name);
      }
    }
  }
  async function undo(list) {
    for (var i = list.length - 1; i >= 0; i--) {
      var w = list[i];
      if (await where(w.neu) === w.dir) await D.move(w.neu, w.bdir, w.tmp);
      if (w.old && await where(w.old) === w.bdir) await place(w.old, w, 'PC');
      await D.del(w.neu);
    }
    note(null);
  }
  /* 저장하다 앱이 꺼졌거나 인터넷이 끊긴 것이 있으면 마저 정리함 */
  function mend() {
    var v = null; try { v = localStorage.getItem(SK); } catch (e) { }
    if (!v) return Promise.resolve();
    return alone(async function () {
      var q = JSON.parse(localStorage.getItem(SK) || 'null'), i; if (!q) return;
      for (i = 0; i < q.length; i++) if (await where(q[i].neu) !== q[i].dir) return undo(q);
      note(null);
    });
  }
  function commit(p) { return alone(function () { return swap(p); }); }
  async function swap(p) {
    var keys = Object.keys(p.files), st = stamp() + '_' + ('00' + Date.now() % 1000).slice(-3) + Math.random().toString(36).slice(2, 4), day = CFG.BACKUP_FOLDER + '/' + st.slice(0, 8) + '/', q = [], i, f, w, u, m;
    if (localStorage.getItem(SK)) throw new Error('OFFLINE');                                                             // 앞의 저장이 아직 정리되지 않음
    for (i = 0; i < keys.length; i++) { f = p.files[keys[i]]; f.out = await f.book.save(); await open(f.out); }          // 저장본이 제대로 열리는지 먼저 확인
    try {
      for (i = 0; i < keys.length; i++) {
        f = p.files[keys[i]];
        w = { old: f.id || null, tmp: st + '_새것_' + f.name, st: st }; u = await D.writePath(day + w.tmp, f.out);
        w.neu = u.id; w.bdir = u.parentReference.id; f.w = w; q.push(w);
      }
      for (i = 0; i < keys.length; i++) {
        f = p.files[keys[i]]; if (!f.id) { f.w.dir = await D.dir(CFG.LIST_FOLDER); f.w.name = f.name; continue; }
        m = await D.meta(f.id); if (m.eTag !== f.eTag) throw new Error('CHANGED');
        f.w.dir = m.parentReference.id; f.w.name = m.name;
      }
    } catch (e) { for (i = 0; i < q.length; i++) { try { await D.del(q[i].neu); } catch (x) { } } throw e; }
    note(q);
    try {
      for (i = 0; i < keys.length; i++) {
        f = p.files[keys[i]];
        if (f.id) { await D.move(f.id, f.w.bdir, st + '_' + f.w.name, f.name); await place(f.w.neu, f.w, 'PC'); }
        else { try { await D.move(f.w.neu, f.w.dir, f.w.name, f.name); } catch (x) { if (x.taken) throw new Error('CHANGED'); throw x; } }      // 새해 리스트 (그사이 다른 기기가 만들었으면 다시 계산)
      }
    } catch (e) {
      try { await undo(q); } catch (x) { }                 // 못 되돌리면 기록이 남아 있어 다음에 이어서 정리함
      throw e;
    }
    note(null);
  }
  async function journal() { return (await D.readJson(JFILE)) || { records: [] }; }
  async function saveJournal(oldRec, newRec) {
    var j = await journal();
    j.records = j.records.filter(function (r) { return !(oldRec && r.id === oldRec.id) && !(newRec && r.id === newRec.id); });
    if (newRec) j.records.push(newRec);
    j.records.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0); });
    await D.writePath(JFILE, new TextEncoder().encode(JSON.stringify(j, null, 1)), 'application/json'); return j;
  }


  /* ── 앱으로 넣은 기록이 세 파일에 그대로 있는지 점검 ──
     PC의 옛 엑셀이 원드라이브의 새 엑셀을 덮어쓰면 앱이 넣은 줄과 숫자가 사라질 수 있음.
     통계표는 숫자뿐이라, 일지의 월별·요일별 편수와 견주어 모자란 만큼만 최근 기록부터 찾음 */
  function like(a, b) { a = MV.titleKey(cleanTitle(String(a))); b = MV.titleKey(b); return a === b || (a.length > 2 && b.length > 2 && (a.indexOf(b) === 0 || b.indexOf(a) === 0)); }
  function audit(C, recs) {
    if (!C || !C.f.log || !C.f.stat || !recs || !recs.length) return { items: [], odd: [] };
    var log = C.f.log.d, items = {}, order = recs.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0); });
    function mark(r, k) { (items[r.id] = items[r.id] || { rec: r })[k] = true; }
    if (!log.length) return { items: [], odd: [] };
    var all = (C.f.full ? C.f.full.d.filter(function (r) { return r[0] < log[0][0]; }) : []).concat(log).map(function (r) { return r[1]; }), years = {}, odd = [];
    order.forEach(function (r) {
      var y = r.date.slice(0, 4), key = +r.date.slice(5, 7) * 100 + +r.date.slice(8, 10), l = C.f['l' + y];
      if (!l || !l.d.some(function (x) { return x[0] === key && like(x[1], r.title); })) mark(r, 'list');
      if (r.kind !== 'theater') return; years[y] = 1;
      if (!log.some(function (x) { return x[1] === r.date && like(x[2], r.title); })) { mark(r, 'log'); all.push(r.date); }
    });
    if (C.f.full || +Object.keys(years).sort()[0] > +String(log[0][1]).slice(0, 4)) Object.keys(years).forEach(function (y) {
      var s = C.f.stat.d.y[y] || { m: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], d: [0, 0, 0, 0, 0, 0, 0] }, m = s.m.map(function (v) { return -v; }), d = s.d.map(function (v) { return -v; });
      all.forEach(function (x) { if (x && x.slice(0, 4) === y) { m[+x.slice(5, 7) - 1]++; d[MV.dowIdx(x)]++; } });
      order.forEach(function (r) { if (r.kind !== 'theater' || r.date.slice(0, 4) !== y) return; var a = +r.date.slice(5, 7) - 1, b = MV.dowIdx(r.date); if (m[a] > 0 && d[b] > 0) { m[a]--; d[b]--; mark(r, 'stat'); } });
      var n = m.reduce(function (a, b) { return a + b; }, 0); if (n) odd.push({ y: y, n: n });
    });
    return { items: order.filter(function (r) { return items[r.id]; }).map(function (r) { return items[r.id]; }).reverse(), odd: odd };
  }
  /* 고른 기록의 빠진 곳만 채움. 엑셀을 새로 읽어 이미 있는 것은 건너뜀 */
  async function planFix(items) {
    var loc = await locate(), files = {}, i, x, r, b, y, key;
    async function get(k, f) { if (!files[k]) { var q = await D.read(f.id); files[k] = { id: f.id, name: f.key, eTag: q.eTag, orig: q.buf, book: await open(q.buf) }; } return files[k].book; }
    for (i = 0; i < items.length; i++) {
      x = items[i]; r = x.rec;
      if (x.log) { b = await get('log', loc.log); if (!MV.logFind(b, r)) MV.logAdd(b, r); }
      if (x.stat) MV.statApply(await get('stat', loc.stat), r, 1);
      if (x.list) {
        y = r.date.slice(0, 4); key = 'list' + y;
        if (!files[key] && !loc.lists[y]) { var ys = Object.keys(loc.lists).sort(), last = ys[ys.length - 1]; if (y < last) throw new Error(y + '년 감상 리스트가 없습니다.'); var q2 = await D.read(loc.lists[last].id); files[key] = { id: null, name: loc.lists[last].name.replace(last, y), orig: null, book: MV.listNewYear(await open(q2.buf)) }; }
        b = files[key] ? files[key].book : await get(key, loc.lists[y]); if (!MV.listFind(b, r)) MV.listAdd(b, r);
      }
    }
    return { files: files };
  }

  /* ── 전체 읽기: 파일마다 필요한 것만 뽑아 두고, 바뀐 파일만 다시 읽음 ── */
  function pad(n) { return ('0' + n).slice(-2); }
  async function pullLog(id) {
    var b = await open((await D.read(id)).buf), c = MV.logCols(b), e = MV.logLast(b, c), o = [];
    for (var r = 2; r <= e; r++) {
      var tv = b.get(r, c.time), rate = b.get(r, c.rate);
      o.push([Number(b.get(r, c.no)), MV.parseLogDate(b.get(r, c.date)), String(b.get(r, c.title)).trim(), String(b.get(r, c.theater) || '').trim(), String(b.get(r, c.who) || '').trim(),
        typeof tv === 'number' ? Math.round(tv * 1440) : tv ? String(tv).trim() : null, typeof rate === 'number' ? rate : null, b.get(r, c.review) || '']);
    }
    return o;
  }
  async function pullList(id) {
    var b = await open((await D.read(id)).buf), c = MV.listCols(b), e = MV.listLast(b, c), o = [];
    for (var r = 2; r <= e; r++) { var m = MV.md(b.get(r, c.date)), rt = b.get(r, c.rate); o.push([m, String(b.get(r, c.title)).trim(), b.get(r, c.year), String(b.get(r, c.via) || '').trim(), typeof rt === 'number' ? rt : null, b.get(r, c.again) ? 1 : 0, c.review ? b.get(r, c.review) || '' : '']); }
    return o;
  }
  async function pullStat(id) { return MV.readStat(await open((await D.read(id)).buf)); }
  function stars(v) { v = String(v || ''); var n = parseFloat(v); if (!isNaN(n)) return n > 0 && n <= 5 ? n : null; n = (v.match(/★/g) || []).length + (v.match(/☆|½/g) || []).length * 0.5; return n || null; }
  async function pullDb() {
    var j = await D.readJson(CFG.HISTORY_DB), o = []; if (!j) return null;
    Object.keys(j).sort().forEach(function (d) { (j[d].movies || []).forEach(function (m) { o.push([0, d, String(m.title || '').trim(), m.theater || '', m.people || '', m.time || null, stars(m.rating), m.review || '']); }); });
    return o;
  }
  async function loadFiles(C, force) {
    var loc = await locate(), n = { v: 2, f: {}, db: C && !force ? C.db : null }, changed = !C, k;
    async function piece(key, f, fn) {
      var old = C && C.f[key]; if (old && !force && old.id === f.id && old.e === f.eTag) { n.f[key] = old; return; }
      n.f[key] = { id: f.id, e: f.eTag, d: await fn(f.id) }; changed = true;
    }
    await Promise.all([piece('stat', loc.stat, pullStat), piece('log', loc.log, pullLog), loc.full ? piece('full', loc.full, pullLog) : null].concat(Object.keys(loc.lists).map(function (y) { return piece('l' + y, loc.lists[y], pullList); })).filter(Boolean));
    if (C) for (k in C.f) if (!n.f[k]) changed = true;
    return changed ? n : C;
  }
  async function loadDb(C) { return Object.assign({}, C, { db: await pullDb() }); }

  function cleanTitle(t) { return t.replace(/^\((외|방|단|기타)\)\s*/, ''); }
  function keyOf(t) { var c = cleanTitle(t), k = MV.titleKey(c.replace(/\s*\([^)]*\)\s*/g, ' ')); return k || MV.titleKey(c); }
  /* 같은 날 기록 가운데 같은 영화 찾기 */
  function pick(day, key, place, tk, pk) {
    if (!day) return null; var a = day.filter(function (x) { return keyOf(x[tk]) === key; });
    if (!a.length) a = day.filter(function (x) { var q = keyOf(x[tk]); return q.slice(0, 4) === key.slice(0, 4) || q.indexOf(key) >= 0 || key.indexOf(q) >= 0; });
    if (!a.length) { a = day.filter(function (x) { return MV.sq(x[pk]) === MV.sq(place); }); if (a.length !== 1) a = []; }
    return a.filter(function (x) { return MV.sq(x[pk]) === MV.sq(place); })[0] || a[0] || null;
  }
  function group(rows, i) { var g = {}; rows.forEach(function (r) { (g[r[i]] = g[r[i]] || []).push(r); }); return g; }

  /* 뽑아 둔 것으로 목록, 통계, 자동완성 이름 만들기 */
  function build(C) {
    var st = C.f.stat.d, bn = st.th.map(function (x) { return x[0]; }), wn = st.who.map(function (x) { return x[0]; }), log = C.f.log.d, first = log[0][0], base = [], lib = [], years = [], k;
    if (C.f.full) base = C.f.full.d.filter(function (r) { return r[0] < first; }); else if (C.db) base = C.db.filter(function (r) { return r[1] < log[0][1]; });
    var all = base.concat(log), dbDay = group(C.db || [], 1), listDay = {}, isTh = {};
    all.forEach(function (r) { isTh[MV.sq(r[3])] = 1; });
    for (k in C.f) if (k.charAt(0) === 'l' && k !== 'log') years.push(k.slice(1)); years.sort();
    function theaterVia(v) { return isTh[MV.sq(v)] || MV.matchBranch(v, bn) || /CGV|메가박스|롯데시네마/i.test(v); }
    var T = {}, V = {}, seen = {}, homes = [];
    years.forEach(function (y) { C.f['l' + y].d.forEach(function (r) {
      if (!r[0]) return; var d = y + '-' + pad(Math.floor(r[0] / 100)) + '-' + pad(r[0] % 100), via = r[3];
      if (theaterVia(via)) (listDay[d] = listDay[d] || []).push(r);
      else { homes.push({ k: 'o', d: d, t: r[1], p: via, r: r[4], y: r[2], a: !!r[5], rv: r[6], who: [] });
        var q = MV.sq(via); if (q) { V[q] = V[q] || { n: 0 }; V[q].n += y === years[years.length - 1] ? 3 : 1; V[q].name = via; } }
      var s = keyOf(r[1]); if (!seen[s] || seen[s] < d) seen[s] = d;
    }); });
    all.forEach(function (r, i) {
      var key = keyOf(r[2]), l = pick(listDay[r[1]], key, r[3], 1, 3), b = MV.branchOf(r[3], bn), e = { k: 't', no: r[0] || i + 1, d: r[1], t: cleanTitle(r[2]), p: r[3], b: b, r: r[6], rv: r[7], y: l ? l[2] : null, a: !!(l && l[5]) };
      e.who = MV.whoOf(r[4], wn); e.wt = r[4];
      var tm = typeof r[5] === 'number' ? { h: Math.floor(r[5] / 60), m: r[5] % 60 } : null; e.tm = tm ? tm.h + '시' + (tm.m ? ' ' + tm.m + '분' : '') : r[5] || '';
      if (e.r === null && l) e.r = l[4];
      if (e.r === null || !e.rv) { var h = pick(dbDay[r[1]], key, r[3], 2, 3); if (h) { if (e.r === null && h[6]) { e.r = h[6]; e.br = 1; } if (!e.rv && h[7]) { e.rv = h[7]; e.bv = 1; } } }
      lib.push(e); if (!seen[key] || seen[key] < r[1]) seen[key] = r[1];
      var nm = String(r[3]).replace(/GCV|CVG/g, 'CGV').replace(/\s+/g, ' ').trim(), hs = MV.splitHall(nm), full = b && hs.hall && MV.sq(nm).indexOf(MV.sq(b)) === 0 ? b + ' ' + hs.hall : nm, q = MV.sq(full);
      if (q) { T[q] = T[q] || { n: 0, w: 0, name: full }; T[q].n++; T[q].w += r[0] >= first ? 3 : 1; }
    });
    bn.forEach(function (n) { if (!T[MV.sq(n)]) T[MV.sq(n)] = { n: 0, w: 0, name: n }; });
    lib = lib.concat(homes); homes.slice().sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; }).forEach(function (e, i) { e.no = i + 1; });   // OTT 번호: 오래된 것부터
    lib.slice().sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; }).forEach(function (e, i) { e.na = i + 1; });   // 통합 번호
    lib.forEach(function (e, i) { e.i = i; e.yy = e.d.slice(0, 4); e.f = MV.sq([e.t, e.p, e.wt || '', e.rv].join(' ')); });
    var vals = function (o) { return Object.keys(o).map(function (q) { return o[q]; }); };
    return { theaters: vals(T).sort(function (a, b) { return b.w - a.w; }), who: st.who.filter(function (x) { return x[0] !== '혼자'; }).map(function (x) { return { name: x[0], n: x[1] }; }), branches: bn,
      vias: vals(V).sort(function (a, b) { return b.n - a.n; }).map(function (x) { return x.name; }), seen: seen, lib: lib, stat: st, partial: !base.length, dbOk: !!(C.db && C.db.length) };
  }
  window.MV_STORE = { plan: plan, commit: commit, journal: journal, saveJournal: saveJournal, loadFiles: loadFiles, loadDb: loadDb, build: build, audit: audit, planFix: planFix };
})();
