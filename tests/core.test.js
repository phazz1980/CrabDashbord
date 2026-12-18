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
  for (const name of ['core.js', 'widgets.js', 'demo.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', name), 'utf8'), sandbox, { filename: name });
  }
  return sandbox.CL;
}

describe('CrabLogic Widgets core & manifests', () => {
  const CL = loadCore();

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
