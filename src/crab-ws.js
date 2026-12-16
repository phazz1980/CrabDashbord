/* CrabLogic command transport: one WebSocket (/ws) to the local server, with a fallback to
 * POST /api/<command> when the socket cannot be opened (e.g. the Tauri crab:// scheme).
 * window.crabCall(name, args) -> Promise of the command result. */
(function () {
  'use strict';
  var sock = null, connecting = null, everOpened = false, failed = false, nextId = 1;
  var pending = {};

  function failAll() {
    var p = pending; pending = {};
    Object.keys(p).forEach(function (id) { p[id]({ id: +id, ok: false, error: 'Связь с сервером потеряна', lost: true }); });
  }

  function connect() {
    if (sock && sock.readyState === 1) return Promise.resolve(sock);
    if (connecting) return connecting;
    connecting = new Promise(function (resolve, reject) {
      var s;
      try {
        s = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
      } catch (e) { connecting = null; failed = !everOpened; reject(e); return; }
      var opened = false;
      s.onopen = function () { opened = everOpened = true; sock = s; connecting = null; resolve(s); };
      s.onmessage = function (e) {
        var m; try { m = JSON.parse(e.data); } catch (_) { return; }
        var p = pending[m.id];
        if (p) { delete pending[m.id]; p(m); }
      };
      s.onclose = s.onerror = function () {
        if (sock === s) sock = null;
        connecting = null;
        if (!opened) { failed = !everOpened; reject(new Error('ws')); }
        failAll();
      };
    });
    return connecting;
  }

  function viaHttp(name, args) {
    return fetch('/api/' + name, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args || {})
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  window.crabCall = function (name, args) {
    var start = failed || typeof WebSocket === 'undefined' ? Promise.reject(new Error('ws')) : connect();
    return start.then(function (s) {
      return new Promise(function (resolve) {
        var id = nextId++;
        pending[id] = resolve;
        try { s.send(JSON.stringify({ id: id, cmd: name, args: args || {} })); }
        catch (e) { delete pending[id]; resolve({ ok: false, error: 'Связь с сервером потеряна', lost: true }); }
      });
    }, function () { return viaHttp(name, args); }).then(function (j) {
      if (j && j.lost) throw new Error(j.error);   // may have been applied: never repeat it over HTTP
      if (!j || !j.ok) throw new Error((j && j.error) || 'Ошибка команды ' + name);
      return j.result;
    });
  };
})();
