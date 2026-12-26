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

  async function commit(p) {
    var keys = Object.keys(p.files), done = [], st = stamp(), i, f;
    for (i = 0; i < keys.length; i++) { f = p.files[keys[i]]; f.out = await f.book.save(); await open(f.out); }          // 저장본이 제대로 열리는지 먼저 확인
    for (i = 0; i < keys.length; i++) { f = p.files[keys[i]]; if (f.id && (await D.meta(f.id)).eTag !== f.eTag) throw new Error('CHANGED'); }
    for (i = 0; i < keys.length; i++) { f = p.files[keys[i]]; if (f.id) await D.writePath(CFG.BACKUP_FOLDER + '/' + st.slice(0, 8) + '/' + st + '_' + f.name, f.orig); }
    try {
      for (i = 0; i < keys.length; i++) {
        f = p.files[keys[i]];
        if (f.id) { done.push({ id: f.id, orig: f.orig, name: f.name }); await D.write(f.id, f.out, f.name); }
        else { var n = await D.writePath(CFG.LIST_FOLDER + '/' + f.name, f.out, null, true); done.push({ id: n.id, orig: null, name: f.name }); }
      }
    } catch (e) {
      if (e.message === 'LOCKED' && done.length && done[done.length - 1].name === e.file) done.pop();   // 잠긴 파일은 안 바뀌었으니 그대로 둠
      var bad = [];
      for (i = done.length - 1; i >= 0; i--) { try { if (done[i].orig) await D.write(done[i].id, done[i].orig, done[i].name); else await D.del(done[i].id); } catch (x) { bad.push(done[i].name); } }
      if (bad.length) throw new Error('저장하다 끊겨서 ' + bad.join(', ') + '을(를) 되돌리지 못했습니다. 원드라이브 「' + CFG.BACKUP_FOLDER + '/' + st.slice(0, 8) + '」 폴더의 원본으로 바꿔 주세요.');
      throw e;
    }
  }
  async function journal() { return (await D.readJson(JFILE)) || { records: [] }; }
  async function saveJournal(oldRec, newRec) {
    var j = await journal();
    j.records = j.records.filter(function (r) { return !(oldRec && r.id === oldRec.id) && !(newRec && r.id === newRec.id); });
    if (newRec) j.records.push(newRec);
    j.records.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.at || 0) - (a.at || 0); });
    await D.writePath(JFILE, new TextEncoder().encode(JSON.stringify(j, null, 1)), 'application/json'); return j;
  }

  /* 자동완성에 쓸 이름들: 일지, 리스트, 통계표에서 읽음 */
  async function loadNames(cache) {
    var loc = await locate(), o = { theaters: {}, who: [], branches: [], vias: {}, seen: {} }, tags = {}, k;
    var fs = [loc.log, loc.stat, loc.full].concat(Object.keys(loc.lists).map(function (y) { return loc.lists[y]; })).filter(Boolean);
    var sig = fs.map(function (f) { return f.id + f.eTag; }).join('|');
    if (cache && cache.sig === sig) return cache;
    var sb = await open((await D.read(loc.stat.id)).buf);
    o.who = MV.names(sb, MV.T_WHO).filter(function (x) { return x.name !== '혼자'; }); o.branches = MV.names(sb, MV.T_TH);
    var bn = o.branches.map(function (x) { return x.name; });
    function addTheater(t, w, d) {
      if (!t) return; t = String(t).trim().replace(/GCV|CVG/g, 'CGV').replace(/\s+/g, ' ');
      var b = MV.matchBranch(t, bn), h = MV.splitHall(t), nm = b && h.hall && MV.sq(t).indexOf(MV.sq(b)) === 0 ? b + ' ' + h.hall : t, q = MV.sq(nm);
      var x = o.theaters[q] || (o.theaters[q] = { n: 0, w: 0, name: nm }); x.n++; x.w += w;
    }
    function see(t, d) { var q = MV.titleKey(t); if (q && (!o.seen[q] || o.seen[q] < d)) o.seen[q] = d; }
    async function log(f, w) { var b = await open((await D.read(f.id)).buf), c = MV.logCols(b), e = MV.logLast(b, c); for (var r = 2; r <= e; r++) { var d = MV.parseLogDate(b.get(r, c.date)); addTheater(b.get(r, c.theater), w); see(String(b.get(r, c.title)).replace(/^\((외|방|단|기타)\)\s*/, '').replace(/\s*\([^)]*\)\s*$/, ''), d); } }
    await log(loc.log, 3); if (loc.full) await log(loc.full, 1);
    for (k of Object.keys(loc.lists).sort()) {
      var b = await open((await D.read(loc.lists[k].id)).buf), c = MV.listCols(b), e = MV.listLast(b, c);
      for (var r = 2; r <= e; r++) {
        var v = String(b.get(r, c.via) || '').trim(), m = MV.md(b.get(r, c.date)); if (!v) continue;
        see(b.get(r, c.title), m ? k + '-' + ('0' + Math.floor(m / 100)).slice(-2) + '-' + ('0' + m % 100).slice(-2) : k);
        if (!o.theaters[MV.sq(v)] && !MV.matchBranch(v, bn) && !/CGV|메가박스|롯데시네마/i.test(v)) { var vk = MV.sq(v), vo = o.vias[vk] || (o.vias[vk] = { n: 0, name: v }); vo.n += k === Object.keys(loc.lists).sort().pop() ? 3 : 1; vo.name = v; }
      }
    }
    bn.forEach(function (n) { if (!o.theaters[MV.sq(n)]) o.theaters[MV.sq(n)] = { n: 0, w: 0, name: n }; });
    return { sig: sig, theaters: Object.keys(o.theaters).map(function (q) { return o.theaters[q]; }).sort(function (a, b) { return b.w - a.w; }),
      who: o.who, branches: bn, vias: Object.keys(o.vias).map(function (q) { return o.vias[q]; }).sort(function (a, b) { return b.n - a.n; }).map(function (x) { return x.name; }), seen: o.seen };
  }
  window.MV_STORE = { plan: plan, commit: commit, journal: journal, saveJournal: saveJournal, loadNames: loadNames };
})();
