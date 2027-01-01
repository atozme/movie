/* 원드라이브 연결 (읽기 + 쓰기). 엑셀 세 개를 받아서 고친 뒤 다시 올립니다. */
(function () {
  'use strict';
  var CFG = window.MV_CONFIG, AUTH = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/', GRAPH = 'https://graph.microsoft.com/v1.0';
  var SCOPE = 'Files.ReadWrite offline_access', REDIRECT = location.origin + location.pathname.replace(/index\.html$/, ''), LS = 'mv_auth', PK = 'mv_pkce';

  function b64url(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function randStr() { var a = new Uint8Array(32); crypto.getRandomValues(a); return b64url(a); }
  async function login() {
    var v = randStr(), s = randStr(), ch = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
    localStorage.setItem(PK, JSON.stringify({ v: v, s: s }));
    location.href = AUTH + 'authorize?' + new URLSearchParams({ client_id: CFG.CLIENT_ID, response_type: 'code', redirect_uri: REDIRECT, response_mode: 'query', scope: SCOPE, state: s, code_challenge: ch, code_challenge_method: 'S256' });
    await new Promise(function () {});
  }
  async function tokenRequest(p) {
    p.client_id = CFG.CLIENT_ID; p.scope = SCOPE;
    var r = await fetch(AUTH + 'token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(p) }), j = await r.json();
    if (!r.ok) { var e = new Error(j.error_description || j.error || '로그인 오류'); e.auth = true; throw e; }
    var a = { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in - 120) * 1000 };
    localStorage.setItem(LS, JSON.stringify(a)); return a;
  }
  async function finishLogin() {
    var q = new URLSearchParams(location.search);
    if (!q.get('code') && !q.get('error')) return;
    history.replaceState(null, '', REDIRECT);
    if (q.get('error')) throw new Error('로그인이 취소되었거나 실패했습니다: ' + (q.get('error_description') || q.get('error')));
    var p = JSON.parse(localStorage.getItem(PK) || '{}'); localStorage.removeItem(PK);
    if (!p.v || p.s !== q.get('state')) throw new Error('로그인 확인에 실패했습니다. 다시 연결해 주세요.');
    await tokenRequest({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: REDIRECT, code_verifier: p.v });
  }
  function saved() { try { return JSON.parse(localStorage.getItem(LS)); } catch (e) { return null; } }
  var refreshing = null;
  async function token() {
    var a = saved();
    if (a && a.at && Date.now() < a.exp) return a.at;
    if (a && a.rt) {
      if (!refreshing) refreshing = tokenRequest({ grant_type: 'refresh_token', refresh_token: a.rt }).finally(function () { refreshing = null; });
      try { return (await refreshing).at; } catch (e) { if (!e.auth) throw new Error('OFFLINE'); localStorage.removeItem(LS); }
    }
    throw new Error('LOGIN_REQUIRED');
  }
  async function graph(path, o) {
    o = o || {}; var t = await token(), r;
    var h = { Authorization: 'Bearer ' + t }; if (o.type) h['Content-Type'] = o.type;
    try { r = await fetch(GRAPH + path, { method: o.method || 'GET', headers: h, body: o.body, cache: 'no-store' }); } catch (e) { throw new Error('OFFLINE'); }
    if (r.status === 401) { localStorage.removeItem(LS); throw new Error('LOGIN_REQUIRED'); }
    if (r.status === 403) throw new Error('원드라이브에 쓸 권한이 없습니다. 다시 연결해 주세요.');
    return r;
  }
  function enc(p) { return p.split('/').map(encodeURIComponent).join('/'); }
  async function folder(p) {
    var out = [], url = '/me/drive/root:/' + enc(p) + ':/children?$select=id,name,eTag,size,file,lastModifiedDateTime&$top=200';
    while (url) {
      var r = await graph(url);
      if (r.status === 404) throw new Error('원드라이브에서 「' + p + '」 폴더를 찾지 못했습니다. config.js의 폴더 이름을 확인해 주세요.');
      if (!r.ok) throw new Error('원드라이브 폴더를 읽지 못했습니다 (' + r.status + ')');
      var j = await r.json(); out = out.concat(j.value || []);
      url = j['@odata.nextLink'] ? j['@odata.nextLink'].replace(GRAPH, '') : null;
    }
    return out.filter(function (f) { return f.file; }).map(function (f) { return { id: f.id, name: f.name, key: f.name.normalize('NFC'), eTag: f.eTag }; });
  }
  async function meta(id) { var r = await graph('/me/drive/items/' + id); if (!r.ok) throw new Error('파일 정보를 읽지 못했습니다 (' + r.status + ')'); return r.json(); }
  async function read(id) {
    var m = await meta(id), url = m['@microsoft.graph.downloadUrl'] || m['@content.downloadUrl'], f = null;
    if (url) { try { f = await fetch(url, { cache: 'no-store' }); if (!f.ok) f = null; } catch (e) { f = null; } }
    if (!f) { f = await graph('/me/drive/items/' + id + '/content'); if (!f.ok) throw new Error(m.name + '을(를) 내려받지 못했습니다 (' + f.status + ')'); }
    return { buf: await f.arrayBuffer(), eTag: m.eTag, name: m.name, id: id };
  }
  function fail(r, name) {
    if (r.status === 423 || r.status === 409) return Object.assign(new Error('LOCKED'), { file: name });
    return new Error(name + '을(를) 저장하지 못했습니다 (' + r.status + ')');
  }
  var XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  async function write(id, data, name) { var r = await graph('/me/drive/items/' + id + '/content', { method: 'PUT', body: data, type: XLSX }); if (!r.ok) throw fail(r, name); return r.json(); }
  async function writePath(path, data, type, noReplace) {
    var r = await graph('/me/drive/root:/' + enc(path) + ':/content' + (noReplace ? '?@microsoft.graph.conflictBehavior=fail' : ''), { method: 'PUT', body: data, type: type || XLSX });
    if (!r.ok) throw fail(r, path.split('/').pop()); return r.json();
  }
  /* 파일을 다른 폴더(또는 이름)로 옮김. 내용은 건드리지 않음 */
  async function move(id, dir, name, label) {
    var r = await graph('/me/drive/items/' + id, { method: 'PATCH', type: 'application/json', body: JSON.stringify({ parentReference: { id: dir }, name: name }) });
    if (!r.ok) throw Object.assign(fail(r, label || name), { taken: r.status === 409 }); return r.json();
  }
  async function at(dir, name) { var r = await graph('/me/drive/items/' + dir + ':/' + encodeURIComponent(name)); if (r.status === 404) return null; if (!r.ok) throw new Error('파일 정보를 읽지 못했습니다 (' + r.status + ')'); return r.json(); }
  async function dir(path) { var r = await graph('/me/drive/root:/' + enc(path)); if (!r.ok) throw new Error('「' + path + '」 폴더를 읽지 못했습니다 (' + r.status + ')'); return (await r.json()).id; }
  async function readJson(path) {
    var r = await graph('/me/drive/root:/' + enc(path)); if (r.status === 404) return null; if (!r.ok) throw new Error('앱 기록을 읽지 못했습니다 (' + r.status + ')');
    var f = await read((await r.json()).id); return JSON.parse(new TextDecoder().decode(f.buf));
  }
  async function del(id) { var r = await graph('/me/drive/items/' + id, { method: 'DELETE' }); if (!r.ok && r.status !== 404) throw new Error('파일을 지우지 못했습니다 (' + r.status + ')'); }
  window.MV_DRIVE = { login: login, finishLogin: finishLogin, connected: function () { return !!saved(); }, folder: folder, meta: meta, read: read, write: write, writePath: writePath, readJson: readJson, del: del, move: move, at: at, dir: dir,
    logout: function () { localStorage.removeItem(LS); } };
})();
