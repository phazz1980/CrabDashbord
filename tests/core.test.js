'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

const norm = (x) => JSON.parse(JSON.stringify(x));

function loadCore() {
  const sandbox = { CustomEvent: class { constructor(t, i) { this.type = t; this.detail = i && i.detail; } } };
  vm.createContext(sandbox);
  for (const name of ['core.js', 'widgets.js', 'demo.js', 'widget-help.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', name), 'utf8'), sandbox, { filename: name });
  }
  return sandbox.CL;
}

describe('CrabLogic Widgets core & manifests', () => {
  const CL = loadCore();

  it('provides shared help for every registered widget from its actual schema', () => {
    const manifests = CL.getManifests();
    for (const def of manifests) {
      const help = CL.widgetHelp.get(def.type);
      assert.equal(help.title, def.title);
      assert.ok(help.description && help.example, def.type + ' has description and example');
      assert.equal(help.props.length, def.props.length, def.type + ' property count');
      assert.equal(help.tags.length, def.tags.length, def.type + ' tag count');
    }
    assert.equal(CL.widgetHelp.get('__proto__'), null);
    assert.equal(CL.widgetHelp.get(null), null);
    assert.match(CL.widgetHelp.get('trend').example, /полученные точки/);
  });

  it('registers all 19 widgets with valid manifests and SVG icons', () => {
    const manifests = CL.getManifests();
    const expected = [
      'lamp', 'button', 'number', 'setpoint', 'trend',
      'switch', 'slider', 'gauge', 'tank', 'text',
      'text_input', 'select', 'logger', 'label', 'clock', 'icon', 'shape', 'image', 'net',
    ];
    assert.equal(manifests.length, 19);
    const byType = new Map(manifests.map((m) => [m.type, m]));
    for (const t of expected) {
      const m = byType.get(t);
      assert.ok(m, `missing widget ${t}`);
      assert.ok(m.title && typeof m.title === 'string', `${t} title`);
      assert.ok(m.icon && typeof m.icon === 'string', `${t} icon`);
      assert.ok(m.iconSvg && m.iconSvg.includes('<svg'), `${t} iconSvg`);
      assert.ok(m.size && m.size.w >= 1 && m.size.h >= 1, `${t} size`);
      assert.ok(Array.isArray(m.tags), `${t} tags`);
      assert.ok(Array.isArray(m.props), `${t} props`);
    }
  });

  it('resolves all 19 CrabLogic web_* names via CL.resolveType', () => {
    const map = {
      web_led: 'lamp',
      web_button: 'button',
      web_value: 'number',
      web_input: 'setpoint',
      web_chart: 'trend',
      web_switch: 'switch',
      web_slider: 'slider',
      web_gauge: 'gauge',
      web_tank: 'tank',
      web_text: 'text',
      web_text_input: 'text_input',
      web_select: 'select',
      web_logger: 'logger',
      web_label: 'label',
      web_clock: 'clock',
      web_icon: 'icon',
      web_shape: 'shape',
      web_image: 'image',
      web_net: 'net',
    };
    for (const [raw, target] of Object.entries(map)) {
      assert.equal(CL.resolveType(raw), target);
      assert.equal(CL.resolveType(target), target);
    }
    assert.equal(CL.resolveType('unknown_xyz'), 'unknown_xyz');
  });

  it('migrates v0 drafts, resolves aliases, and fills v1 defaults', () => {
    const old = {
      version: 0,
      tags: [
        { name: 'T1', type: 'bool', writable: false, page: 9 },
        { name: 'T2', type: 'number', writable: true, page: -1 },
      ],
      widgets: [
        { id: 'w1', type: 'web_led', tag: 'T1', x: 0, y: 0, w: 2, h: 2 },
        { id: 'w2', type: 'shape', x: 1, y: -1, w: 3, h: 2 },
      ],
    };
    const m = CL.migrate(old);
    assert.equal(m.version, 1);
    assert.deepEqual(norm(m.pages), ['Главная']);
    assert.deepEqual(norm(m.grid), { cols: 16, rows: 30, cell: 20 });
    assert.equal(CL.migrate({ grid: { rows: 36 } }).grid.rows, 36);
    assert.deepEqual(norm(m.pageCards), [['Карточка 1']]);
    assert.equal(m.widgets[0].card, 0);
    assert.equal(m.tags[0].page, 0);
    assert.equal('page' in m.tags[1], false);
    assert.equal(m.enabled, true);
    assert.equal(m.system, true);
    assert.equal(m.tiles, true);
    assert.equal(m.widgets[0].type, 'lamp');
    assert.deepEqual(norm(m.widgets[0].bind), { value: 'T1' });
    assert.equal(m.widgets[0].placed, true);
    assert.equal(m.widgets[0].page, 0);
    assert.equal(m.widgets[1].placed, false);
    assert.equal(m.widgets[1].layer, -1);

    const frac = CL.migrate({ widgets: [{ id: 'f', type: 'lamp', x: 1.35, y: 2.05, w: 4.5, h: 3.25, bind: { value: 'T1' } }], tags: [{ name: 'T1', type: 'bool', writable: false }] });
    assert.deepEqual({ x: frac.widgets[0].x, y: frac.widgets[0].y, w: frac.widgets[0].w, h: frac.widgets[0].h }, { x: 1.35, y: 2.05, w: 4.5, h: 3.25 });
  });

  it('validates demo panel cleanly and reports missing tags, permissions, and out-of-grid bounds', () => {
    const demo = CL.migrate(CL.DEMO_PANEL);
    assert.deepEqual(norm(CL.validate(demo)), []);
    const fracValid = CL.migrate({ pages: ['P1'], tags: [{ name: 'T1', type: 'bool', writable: false }], widgets: [{ id: 'f', type: 'lamp', x: 11.95, y: 2, w: 4.05, h: 3, bind: { value: 'T1' } }] });
    assert.deepEqual(norm(CL.validate(fracValid)), []);

    const bad = CL.migrate({
      pages: ['P1'],
      tags: [{ name: 'RO', type: 'number', writable: false }],
      widgets: [
        { id: 'a', type: 'button', x: 0, y: 0, w: 2, h: 1, bind: { value: 'RO' } },
        { id: 'b', type: 'lamp', x: 15, y: 0, w: 3, h: 2, bind: {} },
        { id: 'd', type: 'lamp', x: 0, y: 29, w: 2, h: 3, bind: { value: 'RO' } },
      ],
    });
    bad.widgets.push({ id: 'c', type: 'lamp', page: 0, card: 5, placed: true, x: 0, y: 0, w: 2, h: 2, bind: { value: 'RO' }, props: {} });
    const errs = CL.validate(bad);
    assert.ok(!errs.some((e) => e.includes('не для записи')), 'read-only tag on an input widget is not an error');
    assert.ok(errs.some((e) => e.includes('выходит за сетку') && e.includes('b')));
    assert.ok(errs.some((e) => e.includes('выходит за сетку') && e.includes('d')));
    assert.ok(errs.some((e) => e.includes('не привязан тег')));
    assert.ok(errs.some((e) => e.includes('c') && e.includes('карточ')));
  });

  it('guards writes for bool, number bounds, and string length', () => {
    const model = {
      tags: [
        { name: 'B', type: 'bool', writable: true },
        { name: 'N', type: 'number', writable: true, min: 0, max: 10 },
        { name: 'S', type: 'string', writable: true },
        { name: 'R', type: 'string', writable: false },
      ],
    };
    assert.deepEqual(norm(CL.guardWrite(model, 'B', 1)), { ok: true, value: true });
    assert.deepEqual(norm(CL.guardWrite(model, 'N', 5)), { ok: true, value: 5 });
    assert.equal(CL.guardWrite(model, 'N', -1).ok, false);
    assert.equal(CL.guardWrite(model, 'N', 11).ok, false);
    assert.deepEqual(norm(CL.guardWrite(model, 'S', 'Привет')), { ok: true, value: 'Привет' });
    assert.equal(CL.guardWrite(model, 'S', 123).ok, false);
    assert.equal(CL.guardWrite(model, 'S', 'a'.repeat(4097)).ok, false);
    assert.equal(CL.guardWrite(model, 'R', 'x').ok, false);
  });

  it('mounts CrabDashHost, builds URL flags, queues messages before ready, and forwards status/load/write', () => {
    const posted = [];
    const listeners = [];
    const appended = [];
    const contentWin = { postMessage: (msg, org) => posted.push({ msg, org }) };
    const fakeIframe = {
      style: {},
      contentWindow: contentWin,
      parentNode: { removeChild: () => {} },
    };
    const fakeWin = {
      addEventListener: (ev, fn) => { if (ev === 'message') listeners.push(fn); },
      removeEventListener: (ev, fn) => {
        const i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      },
      document: { createElement: () => fakeIframe },
    };
    const sb = { window: fakeWin, globalThis: fakeWin, document: fakeWin.document, module: { exports: {} } };
    vm.createContext(sb);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', 'host-sdk.js'), 'utf8'), sb, { filename: 'host-sdk.js' });
    const hostApi = sb.window.CrabDashHost;
    assert.equal(hostApi.version, 2);

    let readyArg = null;
    let writeArg = null;
    const container = { appendChild: (n) => appended.push(n) };
    const host = hostApi.mount(container, {
      url: 'dashbord/index.html',
      embed: false,
      view: true,
      noStorage: true,
      adapter: 'none',
      onReady: (r) => { readyArg = r; },
      onWrite: (w) => { writeArg = w; },
    });

    assert.equal(appended.length, 1);
    assert.equal(fakeIframe.src, 'dashbord/index.html?view=1&nostorage=1&adapter=none');

    // Queued until ready arrives
    host.loadPanel({ version: 1, title: 'T', pages: ['P1'], tags: [], widgets: [] }, { resetHistory: true, silent: true });
    host.setStatus('connected', '192.168.1.2');
    host.updateValues({ A: 1 });
    assert.equal(posted.length, 0);

    listeners[0]({ source: contentWin, origin: '*', data: { cl: 'ready', apiVersion: 1, manifests: [{ type: 'lamp' }], panel: { title: 'Init' }, view: {} } });
    assert.equal(readyArg.manifests.length, 1);
    assert.equal(posted.length, 3);
    assert.deepEqual(norm(posted[0].msg), { cl: 'load', panel: { version: 1, title: 'T', pages: ['P1'], tags: [], widgets: [] }, resetHistory: true, silent: true });
    assert.deepEqual(norm(posted[1].msg), { cl: 'status', state: 'connected', message: '192.168.1.2' });
    assert.deepEqual(norm(posted[2].msg), { cl: 'values', values: { A: 1 } });

    listeners[0]({ source: contentWin, origin: '*', data: { cl: 'write', tag: 'Pump', value: true, widget: 'sw_1' } });
    assert.deepEqual(norm(writeArg), { tag: 'Pump', value: true, widget: 'sw_1' });

    host.destroy();
    assert.equal(listeners.length, 0);
  });
});

describe('Panel write hold', () => {
  it('ignores incoming values of a tag for writeHoldMs after a write', () => {
    const CL = loadCore();
    const P = CL.Panel.prototype;
    const refreshed = [];
    const self = {
      opts: { writeHoldMs: 200 }, states: {}, history: {}, subs: { t: ['w1'] }, _holdUntil: {},
      host: { dispatchEvent() {} }, _record() {}, _refresh: (id) => refreshed.push(id),
    };
    P.update.call(self, { t: 1 });
    assert.equal(self.states.t.value, 1);
    P._emitWrite.call(self, 't', 5, { id: 'w1' });
    P.update.call(self, { t: 0 });
    assert.equal(self.states.t.value, 1, 'held');
    self._holdUntil.t = Date.now() - 1;
    P.update.call(self, { t: 0 });
    assert.equal(self.states.t.value, 0, 'accepted after hold');
  });
});

describe('Source event stream', () => {
  it('keeps all timestamped samples and separates them from latest values', () => {
    const CL = loadCore(), P = CL.Panel.prototype;
    const self = { opts: { writeHoldMs: 0 }, states: {}, history: {}, subs: { a: ['w'] }, _holdUntil: {},
      _record: P._record, _refresh() {} };
    P.setEventStreams.call(self, { a: true }, {});
    P.update.call(self, { a: 99, b: 7 });
    assert.equal(self.history.a, undefined);
    assert.equal(self.history.b[0][1], 7);
    P.appendTrendSamples.call(self, 'a', [[1000, 1], [1020, 2], [1040, 3]], false);
    P.appendTrendSamples.call(self, 'a', [[1080, 5]], true);
    assert.deepEqual(norm(self.history.a), [[1000, 1], [1020, 2], [1040, 3], [1040, null], [1080, 5]]);
  });
  it('preserves distinct repeated logger events in order', () => {
    const CL = loadCore(), P = CL.Panel.prototype, rendered = [];
    const self = { model: { widgets: [{ id: 'l', type: 'logger', bind: { value: 'msg' }, props: { maxLines: 10 } }] },
      eventLog: {}, instances: { l: { appendEvents: (rows) => rendered.push(...rows) } } };
    P.appendLogEvents.call(self, 'msg', [[1000, 'A'], [1020, 'B'], [1040, 'B']]);
    assert.deepEqual(norm(rendered), [[1000, 'A'], [1020, 'B'], [1040, 'B']]);
    assert.deepEqual(norm(self.eventLog.l), norm(rendered));
  });
});

describe('Logger widget', () => {
  it('appends sequential messages, deduplicates repeats, allows re-log after empty, and trims to maxLines', () => {
    const makeNode = (tag, text = '') => {
      const n = {
        tagName: tag,
        className: '',
        style: {},
        childNodes: [],
        parentNode: null,
        scrollHeight: 100,
        scrollTop: 100,
        clientHeight: 100,
        _text: text,
        set textContent(v) {
          this._text = String(v);
          this.childNodes = [];
        },
        get textContent() {
          return this.childNodes.length ? this.childNodes.map((c) => c.textContent).join('') : this._text;
        },
        get firstChild() { return this.childNodes[0] || null; },
        appendChild(c) { c.parentNode = this; this.childNodes.push(c); return c; },
        removeChild(c) {
          const i = this.childNodes.indexOf(c);
          if (i >= 0) { this.childNodes.splice(i, 1); c.parentNode = null; }
          return c;
        },
        addEventListener() {},
        classList: {
          set: new Set(),
          add(...cls) { cls.forEach((c) => this.set.add(c)); },
          remove(...cls) { cls.forEach((c) => this.set.delete(c)); },
          toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); },
        },
      };
      return n;
    };
    const sandbox = {
      CustomEvent: class { constructor(t, i) { this.type = t; this.detail = i && i.detail; } },
      document: {
        createElement: (t) => makeNode(t),
        createTextNode: (txt) => makeNode('#text', txt),
      },
    };
    vm.createContext(sandbox);
    for (const name of ['core.js', 'widgets.js']) {
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', name), 'utf8'), sandbox, { filename: name });
    }
    const inst = sandbox.CL.widgets.logger.create({
      props: { label: 'Лог', maxLines: 10, showTime: false, fontSize: 12 },
      bind: { value: 'LogTag' },
    });
    const list = inst.el.childNodes[1];
    const send = (val, quality = 'good') => inst.update({ value: { name: 'LogTag', value: val, quality } });

    send('msg-1');
    send('msg-1'); // duplicate ignored
    send('msg-2');
    send(''); // empty resets lastVal without appending a row
    send('msg-2'); // re-logged after empty
    assert.deepEqual(list.childNodes.map((r) => r.textContent), ['msg-1', 'msg-2', 'msg-2']);

    for (let i = 1; i <= 12; i++) send(`line-${i}`);
    assert.equal(list.childNodes.length, 10);
    assert.equal(list.childNodes[0].textContent, 'line-3');
    assert.equal(list.childNodes[9].textContent, 'line-12');
  });
});

describe('Trend widget playback', () => {
  it('scrolls between received samples without recreating the plot, clips data and stops when destroyed', () => {
    let now = 100000, token = 0, builds = 0, observer;
    const pending = new Map(), listeners = new Map();
    const group = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
    let svg;
    const make = tag => {
      const n = {
        tag, children: [], attrs: {}, style: {},
        classList: { add() {}, remove() {} },
        appendChild(x) { this.children.push(x); },
        setAttribute(k, v) { this.attrs[k] = v; },
        getBoundingClientRect() { return { width: 650, height: 300 }; },
        querySelector() { return group; },
        set innerHTML(v) { this.html = v; if (tag === 'svg') { builds++; group.attrs = {}; } },
      };
      if (tag === 'svg') svg = n;
      return n;
    };
    const sandbox = {
      Date: { now: () => now },
      document: { hidden: false, createElement: make, createElementNS: (_, t) => make(t),
        addEventListener: (k, fn) => listeners.set(k, fn),
        removeEventListener: (k, fn) => { if (listeners.get(k) === fn) listeners.delete(k); } },
      requestAnimationFrame: fn => { pending.set(++token, fn); return token; },
      cancelAnimationFrame: id => pending.delete(id),
      IntersectionObserver: class {
        constructor(fn) { observer = fn; }
        observe() {}
        disconnect() {}
      },
    };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/core.js'), 'utf8'), sandbox);
    const history = { T: [[96000, 0], [98000, 10], [99750, null], [99800, 20], [99900, 25]] };
    const before = norm(history);
    const inst = sandbox.CL.widgets.trend.create({
      bind: { value: 'T' }, props: { window: 5, min: 0, max: 100 },
      panel: { opts: {}, history },
    });
    function frame(ms) {
      now += ms;
      const batch = [...pending.values()];
      pending.clear();
      batch.forEach(fn => fn(now - 100000));
    }
    frame(0);
    assert.equal(builds, 1);
    assert.match(svg.html, /clipPath/);
    assert.equal((svg.html.match(/<polyline/g) || []).length, 2, 'disconnect separates series');
    assert.deepEqual(norm(history), before);
    frame(16);
    const first = Number(group.attrs.transform.match(/translate\(([^ ]+)/)[1]);
    frame(16);
    const second = Number(group.attrs.transform.match(/translate\(([^ ]+)/)[1]);
    assert.ok(second < first && first < 0, 'smooth motion even without updates');
    assert.equal(builds, 1);
    history.T.push([now, 30]);
    inst.update({ value: { quality: 'good' } });
    frame(33);
    assert.equal(builds, 2);
    observer([{ isIntersecting: false }]);
    assert.equal(pending.size, 0);
    observer([{ isIntersecting: true }]);
    frame(16);
    assert.equal(pending.size, 1);
    inst.destroy();
    assert.equal(pending.size, 0);
    assert.equal(listeners.size, 0);
  });
});

describe('Dynamic trend tags', () => {
  const CL = loadCore();
  function model() {
    return CL.migrate({
      version: 1, pages: ['Page'], tags: [
        { name: 'plot', type: 'number', _crabId: 'original-plot' },
        { name: 'old2', type: 'bool', _crabId: 'original-second' },
        { name: 'plot_2', type: 'number' },
      ], widgets: [
        { type: 'trend', id: 'plot', bind: { value: 'plot', value2: 'old2' }, props: { integer: true }, w: 8, h: 6 }
      ]
    });
  }

  it('migrates a legacy two-tag trend, keeps identity, and supports all types', () => {
    const m = model(), w = m.widgets[0];
    assert.deepEqual(norm(CL.trendTagKeys(w.bind)), ['value', 'value2']);
    assert.equal(CL.trendTagType(m.tags[0]), 'int');
    assert.equal(CL.trendTagType(m.tags[1]), 'bool');
    const t = m.tags[1];
    CL.setTrendTagType(t, 'float');
    assert.equal(t.type, 'number');
    assert.equal(t.cType, 'float');
    CL.setTrendTagType(t, 'int');
    assert.equal(t.cType, 'int');
    CL.setTrendTagType(t, 'bool');
    assert.equal(t.type, 'bool');
    assert.equal('cType' in t, false);
    assert.equal(t._crabId, 'original-second');
    assert.equal(CL.getManifests().find(d => d.type === 'trend').dynamicTags, true);
    assert.deepEqual(norm(CL.validate(m)), []);
  });

  it('assigns pending schema identity only in CrabLogic single-id mode', () => {
    const m = model(), w = m.widgets[0];
    const generic = CL.addTrendTag(m, w);
    assert.equal(m.tags.find(t => t.name === w.bind[generic])._crabId, undefined);
    CL.singleIdTag = true;
    try {
      const key = CL.addTrendTag(m, w);
      const tag = m.tags.find(t => t.name === w.bind[key]);
      assert.equal(tag._crabId, tag.name);
    } finally { delete CL.singleIdTag; }
  });

  it('promotes the first remaining tag with its own identity and protects only the last', () => {
    const m = model(), w = m.widgets[0];
    CL.singleIdTag = true;
    try {
      const third = CL.addTrendTag(m, w), thirdName = w.bind[third];
      assert.equal(CL.removeTrendTag(m, w, 'value'), true);
      assert.equal(w.id, 'old2');
      assert.equal(w._crabId, 'original-second');
      assert.deepEqual(norm(w.bind), {value:'old2', [third]:thirdName});
      assert.equal(CL.trendTagType(m.tags.find(t => t.name === 'old2')), 'bool');
      assert.ok(!m.tags.some(t => t.name === 'plot'));
      assert.equal(CL.removeTrendTag(m, w, 'value'), true);
      assert.equal(w.id, thirdName);
      assert.equal(w._crabId, thirdName);
      assert.deepEqual(norm(w.bind), {value:thirdName});
      assert.equal(CL.removeTrendTag(m, w, 'value'), false);
    } finally { delete CL.singleIdTag; }
    const generic = model(), g = generic.widgets[0];
    assert.equal(CL.removeTrendTag(generic, g, 'value'), true);
    assert.equal(g.id, 'plot', 'generic widget identity remains independent');
    assert.deepEqual(norm(g.bind), {value:'old2'});
    assert.equal(CL.removeTrendTag(generic, g, 'value'), false);
    const legacy = model(), l = legacy.widgets[0];
    legacy.tags.find(t => t.name === 'old2').type = 'number';
    assert.equal(CL.removeTrendTag(legacy, l, 'value'), true);
    assert.equal(CL.trendTagType(CL.migrate(legacy).tags.find(t => t.name === 'old2')), 'float');
  });

  it('adds more than ten series, deletes a middle binding without renumbering or losing other tags', () => {
    const m = model(), w = m.widgets[0];
    for (let i = 3; i <= 12; i++) assert.equal(CL.addTrendTag(m, w), 'value' + i);
    const namesBefore = Object.assign({}, w.bind);
    assert.equal(new Set(Object.values(w.bind)).size, 12);
    assert.notEqual(w.bind.value3, 'plot_2', 'new tag must not collide with an unrelated tag');
    assert.deepEqual(norm(CL.tagSpecs(w).map(s => s.key)),
      ['value', ...Array.from({ length: 11 }, (_, i) => 'value' + (i + 2))]);
    assert.equal(CL.removeTrendTag(m, w, 'value4'), true);
    assert.equal(m.tags.some(t => t.name === namesBefore.value4), false);
    assert.equal(m.tags.some(t => t.name === 'plot_2'), true, 'unrelated tag retained');
    assert.equal(w.bind.value3, namesBefore.value3);
    assert.equal(w.bind.value5, namesBefore.value5);
    assert.equal(CL.addTrendTag(m, w), 'value13');
    const after = CL.migrate(m);
    assert.deepEqual(norm(after.widgets[0].bind), norm(w.bind));
    assert.deepEqual(norm(CL.validate(after)), []);
    // Validation and runtime value mapping also include late, sparse bindings.
    after.tags = after.tags.filter(t => t.name !== w.bind.value13);
    assert.ok(CL.validate(after).some(e => e.includes(w.bind.value13)));
    const viewed = CL.Panel.prototype._viewFor.call({
      tagMap: {}, _effective: name => ({ value: name, quality: 'good' })
    }, w);
    assert.equal(viewed.value13.name, w.bind.value13);
    assert.equal(viewed.value13.value, w.bind.value13);
  });

  it('retains a removed series tag when another widget still consumes it', () => {
    const m = model(), w = m.widgets[0];
    m.widgets.push({ id: 'lamp', type: 'lamp', bind: { value: 'old2' } });
    assert.equal(CL.removeTrendTag(m, w, 'value2'), true);
    assert.equal(m.tags.some(t => t.name === 'old2'), true);
  });
});

describe('Trend properties editor callbacks', () => {
  it('adds typed tags, renames only the primary widget identity and removes an extra tag', () => {
    const CL = loadCore(), m = {
      pages: ['P'], tags: [{ name: 'plot', type: 'number', cType: 'int', _crabId: 'plot' }],
      widgets: [{ id: 'plot', type: 'trend', bind: { value: 'plot' }, page: 0 }]
    };
    const w = m.widgets[0];
    CL.singleIdTag = true;
    function element(tag, cls, text) {
      return {
        tag, cls, text, children: [], dataset: {}, listeners: {},
        appendChild(x) { this.children.push(x); },
        setAttribute(k, v) { this[k] = v; },
        addEventListener(k, fn) { this.listeners[k] = fn; },
        focus() {}, select() {},
        querySelector(selector) {
          const key = selector.match(/"([^"]+)"/)[1];
          return this.children.flatMap(e => e.children.flatMap(c => c.children))
            .find(e => e.dataset.tagKey === key);
        },
        fire(k) { this.listeners[k](); }
      };
    }
    const body = element('div');
    let selected = 'plot', paints = 0;
    const sandbox = {
      CL, model: m, sel: w.id, propsId: w.id, el: element,
      findTag: n => m.tags.find(t => t.name === n), find: n => m.widgets.find(x => x.id === n),
      change(fn) { fn(); },
      renameTag(from, to) {
        for (const widget of m.widgets) for (const key of Object.keys(widget.bind)) {
          if (widget.bind[key] === from) widget.bind[key] = to;
        }
      },
      toast(msg) { assert.fail(msg); }, select(id) { selected = id; },
      field(label, input) { const field = element('label', '', label); field.children.push(input); return field; },
      $: () => body,
      renderPropsDialog() { body.children = []; sandbox.renderTrendTags(body, w, true); paints++; }
    };
    vm.createContext(sandbox);
    const editor = fs.readFileSync(path.join(ROOT, 'src/editor.js'), 'utf8');
    vm.runInContext(editor.substring(editor.indexOf('  function renderTrendTags('), editor.indexOf('  function renderPropsDialog()')), sandbox);
    sandbox.renderPropsDialog();
    function row(key) { return body.children.map(x => x.children[0]).find(x => x && x.children[0].dataset.tagKey === key); }
    function add() { body.children.find(x => x.cls === 'ed-mini ed-trend-add').fire('click'); }
    function setInput(control, value) { control.value = value; control.fire('change'); }
    assert.equal(row('value').children[1].value, 'int');
    assert.equal(row('value').children.length, 2, 'primary row has no delete button');
    add(); add(); add();
    const old = w.bind.value3, tag = m.tags.find(t => t.name === old);
    tag._crabId = 'original-series';
    setInput(row('value3').children[0], 'secondaryRenamed');
    assert.equal(w.id, 'plot', 'secondary rename cannot rename the widget');
    assert.equal(w.bind.value3, 'secondaryRenamed');
    assert.equal(tag._crabId, 'original-series');
    setInput(row('value3').children[1], 'bool');
    assert.equal(tag.type, 'bool');
    assert.equal(row('value3').children[1].value, 'bool');
    setInput(row('value4').children[1], 'int');
    assert.equal(m.tags.find(t => t.name === w.bind.value4).cType, 'int');
    row('value2').children[2].fire('click');
    assert.equal('value2' in w.bind, false);
    assert.ok(w.bind.value3 && w.bind.value4);
    setInput(row('value').children[0], 'renamedPlot');
    assert.equal(w.id, 'renamedPlot');
    assert.equal(selected, 'renamedPlot');
    assert.equal(w.bind.value, 'renamedPlot');
    assert.equal(m.tags.find(t => t.name === 'renamedPlot')._crabId, 'plot');
    row('value').children[2].fire('click');
    assert.equal(w.id, 'secondaryRenamed');
    assert.equal(w._crabId, 'original-series');
    assert.equal(sandbox.propsId, 'secondaryRenamed');
    assert.equal(selected, 'secondaryRenamed');
    assert.equal(row('value').children[1].value, 'bool');
    row('value').children[2].fire('click');
    assert.equal(row('value').children.length, 2, 'only last tag cannot be removed');
    assert.ok(paints >= 8);
  });
});

describe('Trend multi-series renderer', () => {
  it('draws every series including 9+ and cycles the palette without dropping lines', () => {
    let svg, callback;
    const fake = tag => {
      const n = {
        tag, children: [], attrs: {}, style: {},
        classList: { add() {}, remove() {} },
        appendChild(x) { this.children.push(x); },
        setAttribute(k, v) { this.attrs[k] = v; },
        getBoundingClientRect() { return { width: 650, height: 300 }; },
        querySelector() { return null; },
        set innerHTML(v) { this.html = v; },
      };
      if (tag === 'svg') svg = n;
      return n;
    };
    const sandbox = {
      Date: { now: () => 100000 },
      document: { hidden: false, createElement: fake, createElementNS: (_, t) => fake(t),
        addEventListener() {}, removeEventListener() {} },
      requestAnimationFrame: fn => { callback = fn; return 1; },
      cancelAnimationFrame() {},
    };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/core.js'), 'utf8'), sandbox);
    const bind = { value: 'T0' }, history = { T0: [[97000, 0], [98000, 1]] };
    for (let i = 2; i <= 12; i++) {
      bind['value' + i] = 'T' + i;
      history['T' + i] = [[97000, i], [98000, i + 1]];
    }
    const inst = sandbox.CL.widgets.trend.create({
      bind, props: { window: 10, min: 0, max: 20 },
      panel: { opts: { edit: true }, history }
    });
    callback(0);
    assert.equal((svg.html.match(/<polyline/g) || []).length, 12);
    assert.equal((svg.html.match(/cl-ln cl-ln1"/g) || []).length, 2, 'color1 wraps after line8');
    assert.match(svg.html, /cl-ln cl-ln8"/);
    const legend = inst.el.children[1];
    assert.equal(legend.children.length, 12);
    assert.equal(legend.children[11].title, 'T12');
    inst.destroy();
  });
});
