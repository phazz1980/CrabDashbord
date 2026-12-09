/* CrabLogic Widgets - thin transport adapters. The panel knows no transport; adapters feed
 * `panel.update()` and receive write requests. Every adapter has the same shape:
 *   new CL.adapters.<name>(opts); a.on('values'|'status', fn); a.connect(); a.disconnect(); a.write(tag, value)
 * Values: see CL.normalizeValues. Status: {state: 'connecting'|'connected'|'disconnected'|'error', message}. */
(function (g) {
  'use strict';
  var CL = (g.CL = g.CL || {});

  function Base(opts) { this.opts = opts || {}; this._h = { values: [], status: [] }; this.state = 'disconnected'; }
  Base.prototype.on = function (type, fn) {
    var list = this._h[type];
    list.push(fn);
    return function () { var i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); };
  };
  Base.prototype._emit = function (type, data) { this._h[type].slice().forEach(function (f) { f(data); }); };
  Base.prototype._status = function (state, message) {
    this.state = state;
    this._emit('status', { state: state, message: message || '' });
  };
  Base.prototype._token = function () {
    var t = this.opts.token;
    return typeof t === 'function' ? t() : t || '';
  };

  function inherit(C, name) {
    C.prototype = Object.create(Base.prototype);
    C.prototype.constructor = C;
    CL.adapters = CL.adapters || {};
    CL.adapters[name] = C;
  }

  // ---------- Simulation (fake tags for tests and the editor preview) ----------
  function Sim(opts) {
    Base.call(this, opts);
    this.vals = {}; this.t0 = Date.now(); this.n = 0;
  }
  inherit(Sim, 'sim');
  Sim.prototype.connect = function () {
    var self = this;
    this.disconnect(true);
    this._status('connected', 'Симуляция');
    this._tick();
    this._timer = setInterval(function () { self._tick(); }, this.opts.interval || 500);
  };
  Sim.prototype.disconnect = function (quiet) {
    clearInterval(this._timer); this._timer = 0;
    if (!quiet) this._status('disconnected');
  };
  Sim.prototype._tick = function () {
    var tags = (this.opts.getTags && this.opts.getTags()) || [], out = [], self = this, t = (Date.now() - this.t0) / 1000;
    this.n++;
    tags.forEach(function (tag, i) {
      var v = self.vals[tag.name];
      if (tag.type === 'string') {
        if (v === undefined) v = tag.writable ? 'OK' : 'Норма';
      } else if (tag.writable) {
        if (v === undefined) v = tag.type === 'bool' ? false : (isNum(tag.min) ? tag.min : 0) + ((isNum(tag.max) ? tag.max : 100) - (isNum(tag.min) ? tag.min : 0)) / 2;
      } else if (tag.type === 'bool') {
        if (v === undefined || Math.random() < 0.04) v = !(v === true);
      } else {
        var lo = isNum(tag.min) ? tag.min : 0, hi = isNum(tag.max) ? tag.max : 100;
        v = lo + (hi - lo) * (0.5 + 0.4 * Math.sin(t / (6 + i * 2.3) + i)) + (Math.random() - 0.5) * (hi - lo) * 0.01;
      }
      self.vals[tag.name] = v;
      out.push({ tag: tag.name, value: v, quality: 'good' });
    });
    this._emit('values', out);
  };
  Sim.prototype.write = function (tag, value) {
    this.vals[tag] = value;
    this._emit('values', [{ tag: tag, value: value, quality: 'good' }]);
    return Promise.resolve();
  };
  function isNum(x) { return typeof x === 'number' && isFinite(x); }

  // ---------- HTTP polling ----------
  // GET  <base>/api/values  -> any shape accepted by CL.normalizeValues
  // POST <base>/api/write   -> {tag, value}, header x-write-token
  function Http(opts) { Base.call(this, opts); this.fails = 0; }
  inherit(Http, 'http');
  Http.prototype._url = function (p) { return (this.opts.base || '').replace(/\/+$/, '') + p; };
  Http.prototype.connect = function () {
    var self = this;
    this.disconnect(true);
    this._status('connecting');
    this._stopped = false;
    var poll = function () {
      if (self._stopped) return;
      fetch(self._url('/api/values'), { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (d) {
          self.fails = 0;
          if (self.state !== 'connected') self._status('connected');
          self._emit('values', CL.normalizeValues(d));
        })
        .catch(function (e) {
          self.fails++;
          if (self.state !== 'error') self._status('error', String(e.message || e));
        })
        .then(function () { if (!self._stopped) self._timer = setTimeout(poll, self.opts.interval || 1000); });
    };
    poll();
  };
  Http.prototype.disconnect = function (quiet) {
    this._stopped = true; clearTimeout(this._timer);
    if (!quiet) this._status('disconnected');
  };
  Http.prototype.write = function (tag, value) {
    return fetch(this._url('/api/write'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-write-token': this._token() },
      body: JSON.stringify({ tag: tag, value: value })
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('HTTP ' + r.status + (t ? ': ' + t.slice(0, 120) : '')); });
    });
  };

  // ---------- WebSocket ----------
  // Incoming: JSON in any shape accepted by CL.normalizeValues (e.g. {"type":"values","values":[...]}).
  // Outgoing: {"type":"write","tag":"...","value":...,"token":"..."}
  function Ws(opts) { Base.call(this, opts); }
  inherit(Ws, 'ws');
  Ws.prototype.connect = function () {
    var self = this;
    this.disconnect(true);
    this._stopped = false;
    this._status('connecting');
    var ws;
    try { ws = new WebSocket(this.opts.url); } catch (e) { this._status('error', String(e.message || e)); return; }
    this.ws = ws;
    ws.onopen = function () { self._status('connected'); };
    ws.onmessage = function (m) {
      var d; try { d = JSON.parse(m.data); } catch (e) { return; }
      var v = CL.normalizeValues(d);
      if (v.length) self._emit('values', v);
    };
    ws.onerror = function () { /* onclose follows */ };
    ws.onclose = function () {
      if (self.ws !== ws) return;
      self._status('disconnected', 'Нет связи');
      if (!self._stopped) self._timer = setTimeout(function () { self.connect(); }, self.opts.retryMs || 2000);
    };
  };
  Ws.prototype.disconnect = function (quiet) {
    this._stopped = true; clearTimeout(this._timer);
    var ws = this.ws; this.ws = null;
    if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
    if (!quiet) this._status('disconnected');
  };
  Ws.prototype.write = function (tag, value) {
    if (!this.ws || this.ws.readyState !== 1) return Promise.reject(new Error('Нет связи'));
    this.ws.send(JSON.stringify({ type: 'write', tag: tag, value: value, token: this._token() }));
    return Promise.resolve();
  };

  // ---------- postMessage: dashboard inside an iframe / WebView of a host program ----------
  // Host -> dashboard: {cl:'values', values:[...]}   Dashboard -> host: {cl:'write', tag, value}
  function Post(opts) { Base.call(this, opts); }
  inherit(Post, 'post');
  Post.prototype.connect = function () {
    var self = this;
    this.disconnect(true);
    this._fn = function (e) {
      var o = self.opts.origin;
      if (o && o !== '*' && e.origin !== o) return;
      var d = e.data;
      if (!d || d.cl !== 'values') return;
      self._emit('values', CL.normalizeValues(d));
    };
    g.addEventListener('message', this._fn);
    this._status('connected', 'postMessage');
    try { (g.parent !== g ? g.parent : g).postMessage({ cl: 'ready' }, this.opts.origin || '*'); } catch (e) { /* ignore */ }
  };
  Post.prototype.disconnect = function (quiet) {
    if (this._fn) g.removeEventListener('message', this._fn);
    this._fn = null;
    if (!quiet) this._status('disconnected');
  };
  Post.prototype.write = function (tag, value) {
    var target = g.parent !== g ? g.parent : g;
    target.postMessage({ cl: 'write', tag: tag, value: value, token: this._token() }, this.opts.origin || '*');
    return Promise.resolve();
  };

  // ---------- glue ----------
  /** Wires panel <-> adapter. Write requests pass the browser-side guard first (the controller must check again). */
  CL.bind = function (panel, adapter, hooks) {
    hooks = hooks || {};
    var off1 = adapter.on('values', function (v) { panel.update(v); });
    var off2 = adapter.on('status', function (s) {
      if (panel.setConnStatus) panel.setConnStatus(s);
      if (s.state !== 'connected') panel.setDisconnected();
      if (hooks.onStatus) hooks.onStatus(s);
    });
    var off3 = panel.onWrite(function (d) {
      var r = CL.guardWrite(panel.model, d.tag, d.value);
      if (!r.ok) { if (hooks.onError) hooks.onError(r.error); return; }
      Promise.resolve().then(function () { return adapter.write(d.tag, r.value); })
        .catch(function (e) { if (hooks.onError) hooks.onError(String((e && e.message) || e)); });
    });
    return function () { off1(); off2(); off3(); };
  };

  /** Embedding API for host programs (WebView2, Electron, iframe): window.CrabDash. */
  CL.exposeApi = function (api) { g.CrabDash = api; };
})(typeof window !== 'undefined' ? window : globalThis);
