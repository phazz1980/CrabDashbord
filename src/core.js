/* CrabLogic Widgets - core: panel model, renderer, widgets (no dependencies, no CDN).
 * Plain script (no modules) so it works from file:// and inside any host program.
 * Does not touch `document` at load time, so it can be loaded in Node (see tools/export-manifests.js). */
(function (g) {
  'use strict';
  var CL = (g.CL = g.CL || {});
  CL.FORMAT_VERSION = 1;
  CL.API_VERSION = 2;
  CL.COLS = 16;
  CL.ROWS = 30;
  CL.CELL = 20;

  // ---------- helpers ----------
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function fmt(v, d) {
    if (v == null || v === '') return '\u2014';
    if (typeof v === 'boolean') v = +v;
    var n = Number(v);
    if (!isFinite(n)) return String(v);
    return isNum(d) ? n.toFixed(d) : String(Math.round(n * 1000) / 1000);
  }
  var STATE_CLASSES = ['q-good', 'q-stale', 'q-bad', 's-ok', 's-alarm', 's-warn', 's-off'];
  function setState(root, quality, st) {
    STATE_CLASSES.forEach(function (c) { root.classList.remove(c); });
    root.classList.add('q-' + quality);
    root.classList.add('s-' + st);
  }
  function labelEl(root, text) {
    var l = el('div', 'cl-label', text || '');
    if (!text) l.style.display = 'none';
    root.appendChild(l);
    return l;
  }
  function level(v, p) {
    if (v == null) return 'off';
    if ((isNum(p.alarmHigh) && v >= p.alarmHigh) || (isNum(p.alarmLow) && v <= p.alarmLow)) return 'alarm';
    if ((isNum(p.warnHigh) && v >= p.warnHigh) || (isNum(p.warnLow) && v <= p.warnLow)) return 'warn';
    return 'off';
  }
  CL.util = { el: el, isNum: isNum, clone: clone, fmt: fmt, setState: setState, labelEl: labelEl, level: level };

  // ---------- flat 16x16 icons (inline stroke SVG, no external requests) ----------
  var ICON_PATHS = {
    lamp: '<circle cx="12" cy="12" r="7"/>',
    button: '<rect x="4" y="8" width="16" height="8" rx="2"/><path d="M9 12h6"/>',
    number: '<path d="M9 4v16M15 4v16M4 9h16M4 15h16"/>',
    setpoint: '<path d="M9 4v16M15 4v16M4 9h16M4 15h16"/><circle cx="19" cy="19" r="2"/>',
    trend: '<path d="M3 3v18h18M6 15l4-5 4 3 5-7"/>',
    switch: '<rect x="3" y="7" width="18" height="10" rx="5"/><circle cx="16" cy="12" r="2.5"/>',
    slider: '<path d="M4 8h16M4 16h16"/><circle cx="10" cy="8" r="2"/><circle cx="15" cy="16" r="2"/>',
    gauge: '<path d="M5 17a8 8 0 1 1 14 0"/><path d="M12 13l4-4"/>',
    tank: '<rect x="6" y="4" width="12" height="16" rx="2"/><path d="M6 12h12"/>',
    text: '<path d="M5 6h14M12 6v13M9 19h6"/>',
    text_input: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10v4"/>',
    select: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M15 11l2 2 2-2M7 12h5"/>',
    label: '<path d="M5 5v14M19 5v14M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    icon: '<path d="M12 4l2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z"/>',
    shape: '<rect x="4" y="4" width="7" height="7"/><circle cx="16.5" cy="16.5" r="3.5"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 4"/><circle cx="8.5" cy="9.5" r="1.2"/>',
    net: '<path d="M3 9a13 13 0 0 1 18 0M6.5 13a8 8 0 0 1 11 0M10 17a3 3 0 0 1 4 0"/><circle cx="12" cy="19.5" r="1"/>',
    logger: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h6"/>'
  };
  CL.ICONS = {};
  Object.keys(ICON_PATHS).forEach(function (k) {
    CL.ICONS[k] = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ICON_PATHS[k] + '</svg>';
  });

  // ---------- widget registry + manifests + type aliases ----------
  CL.TYPE_ALIASES = {
    led: 'lamp', value: 'number', input: 'setpoint', chart: 'trend',
    lamp: 'lamp', button: 'button', number: 'number', setpoint: 'setpoint', trend: 'trend',
    switch: 'switch', slider: 'slider', gauge: 'gauge', tank: 'tank',
    text: 'text', text_input: 'text_input', select: 'select', dropdown: 'select', label: 'label', clock: 'clock',
    icon: 'icon', shape: 'shape', image: 'image', net: 'net', logger: 'logger'
  };
  CL.resolveType = function (t) {
    if (!t || typeof t !== 'string') return t;
    var k = t.replace(/^web_/, '');
    return CL.TYPE_ALIASES[k] || k;
  };
  CL.PAGE_PROPS = [
    { key: 'title', label: 'Заголовок', type: 'text', default: 'Панель управления', placeholder: 'Панель управления' },
    { key: 'password', label: 'Пароль', type: 'password', default: '', placeholder: 'Без пароля' },
    { key: 'system', label: 'Страница «Система»', type: 'bool', default: true },
    { key: 'bg', label: 'Фон', type: 'color', default: '', placeholder: 'авто' },
    { key: 'cardBg', label: 'Цвет карточек', type: 'color', default: '', placeholder: 'авто' },
    { key: 'cardInherit', label: 'Карточки как фон панели', type: 'bool', default: false },
    { key: 'tiles', label: 'Плитки под виджетами', type: 'bool', default: true },
    {
      key: 'rows', label: 'Высота (рядов)', type: 'number', default: 30, min: 16, max: 48, step: 1,
      hint: 'Высота сетки карточки в клетках (по умолчанию 30)'
    },
    {
      key: 'theme', label: 'Тема', type: 'select', default: 'light',
      options: [{ value: 'light', label: 'Светлая' }, { value: 'dark', label: 'Тёмная' }]
    },
    {
      key: 'soundTag', label: 'Тег вызова звука', type: 'text', default: '', placeholder: 'sound',
      hint: 'Булев тег: при переходе в true проигрывается звуковой сигнал'
    },
    {
      key: 'notifyTag', label: 'Тег уведомления', type: 'text', default: '', placeholder: 'push',
      hint: 'Строковый тег: при новом непустом значении показывается уведомление'
    }
  ];

  CL.VIEW_MODES = [
    {
      id: 'desktop', label: 'Ширина компьютера', width: 1370,
      iconSvg: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/></svg>'
    },
    {
      id: 'tablet', label: 'Ширина планшета, 768 px', width: 720,
      iconSvg: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M11 18h2"/></svg>'
    },
    {
      id: 'tablet-land', label: 'Планшет горизонтально', width: 1048,
      iconSvg: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M18 11v2"/></svg>'
    },
    {
      id: 'phone', label: 'Ширина телефона, 360 px', width: 360,
      iconSvg: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/></svg>'
    },
    {
      id: 'phone-land', label: 'Телефон горизонтально, 740×360 px', width: 740,
      iconSvg: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="7" width="18" height="10" rx="2"/><path d="M18 11v2"/></svg>'
    }
  ];

  CL.widgets = {};
  CL.registerWidget = function (def) { CL.widgets[def.type] = def; };

  // A trend's first binding is always value. Keep secondary keys stable on
  // deletion; order by numeric suffix, including keys past value9.
  CL.trendTagKeys = function (bind) {
    bind = bind || {};
    return ['value'].concat(Object.keys(bind).filter(function (key) {
      return /^value(?:[2-9]|[1-9][0-9]+)$/.test(key) && !!bind[key];
    }).sort(function (a, b) {
      return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
    }));
  };
  CL.tagSpecs = function (w) {
    var def = w && CL.widgets[w.type];
    if (!def) return [];
    if (!def.dynamicTags) return def.tags;
    return CL.trendTagKeys(w.bind).map(function (key, i) {
      return { key: key, label: 'Тег ' + (i + 1), types: ['number', 'bool'], writable: false, optional: i > 0 };
    });
  };
  CL.trendTagType = function (tag) {
    return tag && tag.type === 'bool' ? 'bool' : tag && tag.cType === 'int' ? 'int' : 'float';
  };
  CL.setTrendTagType = function (tag, type) {
    tag.type = type === 'bool' ? 'bool' : 'number';
    if (tag.type === 'bool') delete tag.cType;
    else tag.cType = type === 'int' ? 'int' : 'float';
  };
  CL.addTrendTag = function (model, w) {
    w.bind = w.bind || {};
    var keys = CL.trendTagKeys(w.bind);
    var n = keys.length > 1 ? Number(keys[keys.length - 1].slice(5)) + 1 : 2;
    if (!Number.isSafeInteger(n)) n = 2;
    var key;
    do { key = 'value' + n++; } while (w.bind[key]);
    var base = (w.id || 'trend') + '_';
    var used = new Set(model.tags.map(function (t) { return t.name; }).concat(
      model.widgets.map(function (widget) { return widget.id; })));
    var i = 2, name;
    do { name = base + i++; } while (used.has(name));
    var tag = { name: name, type: 'number', cType: 'float', writable: false, outputOnly: false, page: w.page };
    if (CL.singleIdTag) tag._crabId = name;
    model.tags.push(tag);
    w.bind[key] = name;
    return key;
  };
  CL.removeTrendTag = function (model, w, key) {
    var keys = CL.trendTagKeys(w.bind);
    if (keys.length <= 1 || !w.bind[key] || keys.indexOf(key) < 0) return false;
    var name = w.bind[key];
    if (key === 'value') {
      var promoted = w.bind[keys[1]];
      var promotedTag = model.tags.find(function (tag) { return tag.name === promoted; });
      if (CL.singleIdTag) {
        if (!promotedTag || model.widgets.some(function (other) { return other !== w && other.id === promoted; })) return false;
        w.id = promoted;
        w._crabId = promotedTag._crabId || promoted;
      }
      // Legacy integer describes the old primary, not the promoted tag.
      if (promotedTag && promotedTag.type === 'number' && !promotedTag.cType) promotedTag.cType = 'float';
      w.bind.value = promoted;
      delete w.bind[keys[1]];
    } else delete w.bind[key];
    if (name !== model.soundTag && name !== model.notifyTag && !model.widgets.some(function (widget) {
      return Object.values(widget.bind || {}).indexOf(name) !== -1;
    })) {
      model.tags = model.tags.filter(function (tag) { return tag.name !== name; });
    }
    return true;
  };
  CL.getManifests = function (opts) {
    var allowed = null;
    if (opts && Array.isArray(opts.allowedWidgets)) {
      allowed = {};
      opts.allowedWidgets.forEach(function (t) {
        var rt = CL.resolveType(t);
        if (rt) allowed[rt] = true;
      });
    }
    var aliasesByType = {};
    Object.keys(CL.TYPE_ALIASES).forEach(function (k) {
      var target = CL.TYPE_ALIASES[k];
      if (k !== target) {
        aliasesByType[target] = aliasesByType[target] || [];
        aliasesByType[target].push(k);
      }
    });
    return Object.keys(CL.widgets)
      .filter(function (t) { return !allowed || !!allowed[t]; })
      .map(function (t) {
        var d = CL.widgets[t];
        var iconKey = d.icon || d.type;
        return {
          type: d.type, title: d.title, description: d.description || '',
          aliases: aliasesByType[d.type] || [],
          icon: iconKey, iconSvg: CL.ICONS[iconKey] || '',
          defaultLayer: d.defaultLayer | 0,
          size: d.size, minSize: d.minSize || { w: 1, h: 1 }, phoneFull: !!d.phoneFull,
          tags: d.tags, props: d.props, ...(d.dynamicTags ? { dynamicTags: true } : {})
        };
      });
  };
  CL.getPageSchema = function (opts) {
    var hidden = null;
    if (opts && Array.isArray(opts.hiddenPageProps)) {
      hidden = {};
      opts.hiddenPageProps.forEach(function (k) { hidden[String(k)] = true; });
    }
    var list = CL.PAGE_PROPS
      .filter(function (p) { return !hidden || !hidden[p.key]; })
      .map(clone);
    if (opts && Array.isArray(opts.customPageProps)) {
      opts.customPageProps.forEach(function (p) {
        if (p && typeof p.key === 'string' && p.key) list.push(clone(p));
      });
    }
    return list;
  };
  CL.getViewModes = function () {
    return clone(CL.VIEW_MODES);
  };
  CL.getSchema = function (opts) {
    var g0 = opts && opts.grid;
    return {
      apiVersion: CL.API_VERSION,
      formatVersion: CL.FORMAT_VERSION,
      grid: {
        cols: (g0 && g0.cols) || CL.COLS,
        rows: (g0 && g0.rows) || CL.ROWS,
        cell: (g0 && g0.cell) || CL.CELL
      },
      widgets: CL.getManifests(opts),
      pageProps: CL.getPageSchema(opts),
      viewModes: CL.getViewModes()
    };
  };
  CL.defaultProps = function (type) {
    var o = {}, d = CL.widgets[type];
    if (d) d.props.forEach(function (p) { if (p.default != null) o[p.key] = p.default; });
    return o;
  };

  // ---------- model: migrate + validate ----------
  var MIGRATIONS = {
    // 0 -> 1: legacy drafts used `tag` (string) on a widget instead of `bind`.
    0: function (m) {
      m.widgets.forEach(function (w) {
        if (typeof w.tag === 'string' && !w.bind) { w.bind = { value: w.tag }; delete w.tag; }
      });
    }
  };
  function roundCoord(v, cell) { var c = cell || CL.CELL; return Math.round(v * c) / c; }
  CL.migrate = function (src) {
    var m = clone(src || {});
    m.tags = Array.isArray(m.tags) ? m.tags : [];
    m.widgets = Array.isArray(m.widgets) ? m.widgets : [];
    var v = m.version | 0;
    while (v < CL.FORMAT_VERSION) {
      if (MIGRATIONS[v]) MIGRATIONS[v](m);
      v++;
    }
    if ((m.version | 0) > CL.FORMAT_VERSION) { m.__newer = true; } // newer file: best effort
    else m.version = CL.FORMAT_VERSION;
    m.title = m.title || 'Панель управления';
    m.theme = m.theme === 'dark' ? 'dark' : 'light';
    // additive fields of format 1: pages, system page, page password, background colour, web on/off, tiles
    m.pages = Array.isArray(m.pages) && m.pages.length ? m.pages.map(String) : ['Главная'];
    var g0 = m.grid && typeof m.grid === 'object' ? m.grid : {};
    m.grid = {
      cols: Math.max(4, (g0.cols | 0) || CL.COLS),
      rows: Math.max(4, (g0.rows | 0) || CL.ROWS),
      cell: Math.max(8, (g0.cell | 0) || CL.CELL)
    };
    var rawPC = Array.isArray(m.pageCards) ? m.pageCards : [];
    m.pageCards = m.pages.map(function (_, pi) {
      return Array.isArray(rawPC[pi]) && rawPC[pi].length
        ? rawPC[pi].map(function (s) { return s == null ? '' : String(s); })
        : ['Карточка 1'];
    });
    m.tags.forEach(function (t) {
      if (t && isNum(t.page) && (t.page | 0) >= 0) t.page = Math.min(m.pages.length - 1, t.page | 0);
      else if (t) delete t.page;
    });
    m.enabled = m.enabled !== false;
    m.system = m.system !== false;
    m.password = typeof m.password === 'string' ? m.password : '';
    m.bg = typeof m.bg === 'string' ? m.bg : '';
    m.cardBg = typeof m.cardBg === 'string' ? m.cardBg : '';
    m.tiles = m.tiles !== false;
    m.soundTag = typeof m.soundTag === 'string' ? m.soundTag : '';
    m.notifyTag = typeof m.notifyTag === 'string' ? m.notifyTag : '';
    m.widgets.forEach(function (w) {
      w.type = CL.resolveType(w.type);
      var def = CL.widgets[w.type];
      w.props = w.props || {};
      w.bind = w.bind || {};
      if (def && def.dynamicTags && w.props.integer === true) {
        var tag = m.tags.find(function (t) { return t.name === w.bind.value; });
        if (tag && tag.type === 'number' && tag.cType !== 'int' && tag.cType !== 'float') tag.cType = 'int';
      }
      var cell = m.grid.cell || CL.CELL;
      var rawX = isNum(w.x) ? roundCoord(w.x, cell) : 0;
      var rawY = isNum(w.y) ? roundCoord(w.y, cell) : 0;
      w.x = Math.max(0, rawX);
      w.placed = w.placed === false || rawY < 0 ? false : true;
      w.y = w.placed ? rawY : 0;
      w.w = Math.max(1, isNum(w.w) && w.w > 0 ? roundCoord(w.w, cell) : 1);
      w.h = Math.max(1, isNum(w.h) && w.h > 0 ? roundCoord(w.h, cell) : 1);
      w.page = Math.max(0, Math.min(m.pages.length - 1, w.page | 0));
      var maxC = m.pageCards[w.page].length - 1;
      w.card = Math.max(0, Math.min(maxC, w.card | 0));
      w.layer = isNum(w.layer) ? (w.layer | 0) : (def && isNum(def.defaultLayer) ? def.defaultLayer : 0);
      w.color = typeof w.color === 'string' ? w.color : '';
      w.back = typeof w.back === 'string' ? w.back : '';
    });
    return m;
  };
  CL.validate = function (m) {
    var errs = [], ids = {}, tags = {};
    var cols = (m.grid && m.grid.cols) || CL.COLS;
    var rows = (m.grid && m.grid.rows) || CL.ROWS;
    m.tags.forEach(function (t) {
      if (!t.name) errs.push('Тег без имени');
      else if (tags[t.name]) errs.push('Повтор тега: ' + t.name);
      tags[t.name] = t;
    });
    m.widgets.forEach(function (w) {
      var def = CL.widgets[w.type];
      if (!w.id) errs.push('Виджет без id');
      else if (ids[w.id]) errs.push('Повтор id виджета: ' + w.id);
      ids[w.id] = 1;
      if (!def) { errs.push('Неизвестный тип «' + w.type + '» (' + w.id + ')'); return; }
      if (w.placed !== false && (w.x < -1e-6 || w.y < -1e-6 || w.x + w.w > cols + 1e-6 || w.y + w.h > rows + 1e-6)) errs.push('Виджет ' + w.id + ' выходит за сетку');
      if (w.page < 0 || w.page >= m.pages.length) errs.push('Виджет ' + w.id + ': нет страницы ' + w.page);
      else {
        var cards = (m.pageCards && m.pageCards[w.page]) || [];
        if ((w.card | 0) < 0 || (w.card | 0) >= cards.length) errs.push('Виджет ' + w.id + ': нет карточки ' + (w.card | 0));
      }
      CL.tagSpecs(w).forEach(function (s) {
        var n = w.bind[s.key];
        if (!n) { if (!s.optional) errs.push('Виджет ' + w.id + ': не привязан тег «' + s.label + '»'); }
        else if (!tags[n]) errs.push('Виджет ' + w.id + ': нет тега «' + n + '»');
        else if (def.dynamicTags && s.types.indexOf(tags[n].type) < 0) errs.push('Виджет ' + w.id + ': неподдерживаемый тип тега «' + n + '»');
      });
    });
    return errs;
  };

  // Browser-side guard for write requests. The controller/server MUST check again.
  CL.guardWrite = function (model, tag, value) {
    var t = null;
    model.tags.forEach(function (x) { if (x.name === tag) t = x; });
    if (!t) return { ok: false, error: 'Неизвестный тег: ' + tag };
    if (!t.writable) return { ok: false, error: 'Тег только для чтения: ' + tag };
    if (t.type === 'bool') return { ok: true, value: !!value };
    if (t.type === 'string') {
      if (typeof value !== 'string') return { ok: false, error: 'Ожидается строка: ' + tag };
      if (value.length > 4096) return { ok: false, error: 'Строка длиннее 4096 символов: ' + tag };
      return { ok: true, value: value };
    }
    var n = Number(value);
    if (!isFinite(n)) return { ok: false, error: 'Не число: ' + value };
    if (isNum(t.min) && n < t.min) return { ok: false, error: 'Ниже предела (' + t.min + '): ' + tag };
    if (isNum(t.max) && n > t.max) return { ok: false, error: 'Выше предела (' + t.max + '): ' + tag };
    return { ok: true, value: n };
  };

  // Accepts: [{tag,value,quality}], {values:[...]}, {values:{tag:v}}, {tag:v}, {tag:{value,quality}}
  CL.normalizeValues = function (d) {
    var out = [];
    if (!d) return out;
    if (Array.isArray(d)) d = { values: d };
    if (Array.isArray(d.values)) {
      d.values.forEach(function (x) {
        if (x && typeof x.tag === 'string') out.push({ tag: x.tag, value: x.value, quality: x.quality });
      });
      return out;
    }
    var map = d.values && typeof d.values === 'object' ? d.values : d;
    Object.keys(map).forEach(function (k) {
      if (map === d && (k === 'type' || k === 'cl')) return;
      var v = map[k];
      if (v && typeof v === 'object' && 'value' in v) out.push({ tag: k, value: v.value, quality: v.quality });
      else out.push({ tag: k, value: v });
    });
    return out;
  };

  // ---------- Panel ----------
  function Panel(host, model, opts) {
    this.host = host;
    this.opts = Object.assign({ edit: false, staleMs: 0, deadMs: 0, writeHoldMs: 1500, showHeader: false, page: 0 }, opts || {});
    if (this.opts.showTitle) this.opts.showHeader = true; // old option name
    this.page = this.opts.page | 0;
    this.activeCard = 0;
    this.grids = [];
    this.grid = null;
    this._cardWraps = [];
    this._cardEls = [];
    this._lastDeckW = 0;
    this._holdUntil = {};
    this.states = {};
    this.history = {};
    this.eventLog = {};
    this.streamTrendTags = {};
    this.streamLogTags = {};
    this.instances = {};
    this.subs = {};
    this.tagMap = {};
    host.classList.add('cl-panel');
    this.headEl = el('div', 'cl-head');
    this.menuBtn = el('button', 'cl-menu');
    this.menuBtn.type = 'button';
    this.menuBtn.setAttribute('aria-label', 'Страницы');
    this.menuBtn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    this.titleEl = el('div', 'cl-title');
    this.dotsEl = el('div', 'cl-dots');
    this.menuList = el('div', 'cl-menulist');
    this.menuList.hidden = true;
    this.headEl.appendChild(this.menuBtn);
    this.headEl.appendChild(this.titleEl);
    this.headEl.appendChild(this.dotsEl);
    this.headEl.appendChild(this.menuList);
    this.deck = el('div', 'cl-deck');
    host.appendChild(this.headEl);
    host.appendChild(this.deck);
    var me = this;
    this.menuBtn.addEventListener('click', function () { me.menuList.hidden = !me.menuList.hidden; if (!me.menuList.hidden) me._fillMenu(); });

    var scrollRaf = 0;
    this.deck.addEventListener('scroll', function () {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(function () {
        scrollRaf = 0;
        var w = me.deck.clientWidth;
        if (!w || me.deck.scrollWidth <= w + 4) return;
        var idx = Math.max(0, Math.min(me.grids.length - 1, Math.round(me.deck.scrollLeft / w)));
        if (idx !== me.activeCard) {
          me.activeCard = idx;
          me._syncDots();
          me.host.dispatchEvent(new CustomEvent('cardchange', { detail: { card: idx } }));
        }
      });
    }, { passive: true });

    // Mouse drag-to-swipe in mobile view mode (touch uses native scroll-snap)
    this.deck.addEventListener('pointerdown', function (e) {
      if (me.opts.edit || e.pointerType === 'touch' || e.button !== 0) return;
      if (me.deck.scrollWidth <= me.deck.clientWidth + 4) return;
      if (e.target.closest('button, input, select, textarea, a, .cl-range')) return;
      var x0 = e.clientX, y0 = e.clientY, sl0 = me.deck.scrollLeft, w = me.deck.clientWidth, moved = false;
      var prevSnap = me.deck.style.scrollSnapType;
      me.deck.style.scrollSnapType = 'none';
      function mv(ev) {
        var dx = ev.clientX - x0;
        if (!moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(ev.clientY - y0)) moved = true;
        if (moved) me.deck.scrollLeft = sl0 - dx;
      }
      function up(ev) {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        me.deck.style.scrollSnapType = prevSnap;
        if (!moved) return;
        var dx = ev.clientX - x0;
        var target = me.activeCard;
        if (dx < -40) target = Math.min(me.grids.length - 1, me.activeCard + 1);
        else if (dx > 40) target = Math.max(0, me.activeCard - 1);
        else target = Math.max(0, Math.min(me.grids.length - 1, Math.round(me.deck.scrollLeft / Math.max(1, w))));
        me.setCard(target, true);
      }
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });

    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(function () { me._fitScale(); });
      this._ro.observe(host);
    }
    this._onResize = function () { me._fitScale(); };
    if (typeof window !== 'undefined') window.addEventListener('resize', this._onResize);

    this.setEdit(this.opts.edit);
    this.setModel(model);
    var self = this;
    this._timer = setInterval(function () { self._tick(); }, 1000);
  }
  CL.Panel = Panel;

  Panel.prototype.setEdit = function (on) {
    var next = !!on;
    var changed = this.opts.edit !== next;
    this.opts.edit = next;
    this.host.classList.toggle('cl-edit', next);
    if (changed && this.model) this.render();
  };

  Panel.prototype._fillMenu = function () {
    var me = this;
    this.menuList.textContent = '';
    this.model.pages.forEach(function (name, i) {
      var b = el('button', 'cl-mi' + (i === me.page ? ' on' : ''), name);
      b.type = 'button';
      b.addEventListener('click', function () { me.menuList.hidden = true; me.setPage(i); });
      me.menuList.appendChild(b);
    });
    if (this.model.system) {
      var sb = el('button', 'cl-mi cl-mi-sys' + (me.page === -1 ? ' on' : ''), 'Система');
      sb.type = 'button';
      sb.addEventListener('click', function () { me.menuList.hidden = true; me.setPage(-1); });
      this.menuList.appendChild(sb);
    }
  };

  Panel.prototype.setPage = function (i) {
    i = i | 0;
    if (i === -1 && this.model.system) { /* system page */ }
    else i = Math.max(0, Math.min(this.model.pages.length - 1, i));
    if (i === this.page) return;
    this.page = i;
    this.activeCard = 0;
    this.render();
    this.host.dispatchEvent(new CustomEvent('pagechange', { detail: { page: i } }));
  };

  Panel.prototype.setCard = function (ci, smooth) {
    if (!this.grids.length) return;
    ci = Math.max(0, Math.min(this.grids.length - 1, ci | 0));
    this.activeCard = ci;
    this._syncDots();
    var w = this.deck.clientWidth;
    if (w && this.deck.scrollWidth > w + 4) {
      this.deck.scrollTo({ left: ci * w, behavior: 'auto' });
    }
    this.host.dispatchEvent(new CustomEvent('cardchange', { detail: { card: ci } }));
  };

  Panel.prototype._syncDots = function () {
    var me = this;
    var dots = this.dotsEl.querySelectorAll('.cl-dot');
    for (var i = 0; i < dots.length; i++) dots[i].classList.toggle('on', i === this.activeCard);
    var cnt = this.dotsEl.querySelector('.cl-dot-cnt');
    if (cnt) cnt.textContent = (this.activeCard + 1) + ' / ' + Math.max(1, this.grids.length);
    this._cardEls.forEach(function (c, i) { c.classList.toggle('is-active', i === me.activeCard); });
  };

  Panel.prototype._isPhoneLandscape = function () {
    if (this.host.classList.contains('cl-phone-land')) return true;
    if (this.opts.edit) return false;
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(orientation: landscape) and (max-height: 500px) and (max-width: 960px)').matches;
  };

  Panel.prototype._fitScale = function () {
    var wraps = this._cardWraps;
    if (!wraps || !wraps.length || !this.host.clientWidth) return;
    var isLand = this._isPhoneLandscape();
    this.host.classList.toggle('cl-land', isLand);
    var cs = getComputedStyle(this.host);
    var padL = parseFloat(cs.paddingLeft) || 0;
    var padR = parseFloat(cs.paddingRight) || 0;
    var avail = Math.max(160, this.host.clientWidth - padL - padR);
    for (var i = 0; i < wraps.length; i++) {
      var wrap = wraps[i], card = this._cardEls[i];
      if (!card) continue;
      var cw = card.offsetWidth || 332;
      var ch = card.offsetHeight || 634;
      var sc = 1;
      if (isLand) sc = Math.floor(Math.max(0.45, Math.min(1, (avail - 8) / (2 * cw))) * 10000) / 10000;
      else if (this.host.clientWidth <= 695) sc = Math.floor(Math.max(0.5, (avail - 4) / cw) * 10000) / 10000;
      else if (avail < cw) sc = Math.floor(Math.max(0.5, avail / cw) * 10000) / 10000;
      if (Math.abs(sc - 1) > 0.001) {
        card.style.transformOrigin = 'top left';
        card.style.transform = 'scale(' + sc.toFixed(4) + ')';
        wrap.style.width = Math.floor(cw * sc) + 'px';
        wrap.style.height = Math.ceil(ch * sc) + 'px';
      } else {
        card.style.transform = '';
        card.style.transformOrigin = '';
        wrap.style.width = '';
        wrap.style.height = '';
      }
    }
    var dw = this.deck.clientWidth;
    if (dw && dw !== this._lastDeckW && this.deck.scrollWidth > dw + 4) {
      this.deck.scrollLeft = this.activeCard * dw;
    }
    this._lastDeckW = dw;
  };

  Panel.prototype.setConnStatus = function (s) {
    this.connStatus = s || null;
    if (this.page === -1) this.render();
  };

  Panel.prototype.setModel = function (model) {
    this.model = CL.migrate(model);
    if (this.page === -1 && !this.model.system) this.page = 0;
    if (this.page >= this.model.pages.length) this.page = this.model.pages.length - 1;
    this.tagMap = {};
    var tm = this.tagMap;
    this.model.tags.forEach(function (t) { tm[t.name] = t; });
    this.render();
  };

  Panel.prototype.render = function () {
    var self = this, m = this.model;
    Object.keys(this.instances).forEach(function (id) {
      var i = self.instances[id];
      if (i.destroy) i.destroy();
    });
    this.instances = {}; this.subs = {};
    this.grids = []; this.grid = null;
    this._cardWraps = []; this._cardEls = [];
    this.deck.textContent = '';
    this.dotsEl.textContent = '';
    this.dotsEl.classList.remove('has-many');
    this.host.classList.toggle('cl-dark', m.theme === 'dark');
    this.host.classList.toggle('cl-notiles', m.tiles === false);
    this.titleEl.textContent = m.title;
    this.headEl.style.display = this.opts.showHeader ? '' : 'none';
    this.menuList.hidden = true;
    var gr = m.grid || { cols: CL.COLS, rows: CL.ROWS, cell: CL.CELL };
    this.host.style.setProperty('--cl-cols', gr.cols);
    this.host.style.setProperty('--cl-rows', gr.rows);
    this.host.style.setProperty('--cl-cell', gr.cell + 'px');
    if (m.bg && typeof CSS !== 'undefined' && CSS.supports('background-color', m.bg)) this.host.style.setProperty('--cl-bg', m.bg);
    else this.host.style.removeProperty('--cl-bg');

    var page = this.page;
    if (page === -1) {
      this._renderSystem();
      return;
    }
    var cards = (m.pageCards && m.pageCards[page]) || ['Карточка 1'];
    if (this.activeCard >= cards.length) this.activeCard = Math.max(0, cards.length - 1);

    cards.forEach(function (cardTitle, ci) {
      var slide = el('div', 'cl-slide');
      slide.dataset.card = String(ci);
      var wrap = el('div', 'cl-card-wrap');
      var card = el('section', 'cl-card');
      if (m.cardBg) card.style.setProperty('--cl-card-bg', m.cardBg === 'inherit' ? 'var(--cl-bg)' : m.cardBg);
      card.dataset.card = String(ci);
      var ch = el('div', 'cl-card-head');
      var titleText = cardTitle || (self.opts.edit ? ('Карточка ' + (ci + 1)) : '');
      ch.appendChild(el('span', 'cl-card-title', titleText));
      ch.appendChild(el('span', 'cl-card-tools'));
      if (!cardTitle && !self.opts.edit) ch.style.display = 'none';
      var grid = el('div', 'cl-grid');
      grid.dataset.card = String(ci);

      var onCard = m.widgets.filter(function (w) {
        return w.placed !== false && w.y >= 0 && (w.page | 0) === page && (w.card | 0) === ci;
      });
      onCard.forEach(function (w) {
        var def = CL.widgets[w.type];
        var item = el('div', 'cl-item');
        item.dataset.id = w.id;
        item.dataset.type = w.type;
        item.dataset.card = String(ci);
        var st = item.style;
        st.setProperty('--x', w.x); st.setProperty('--y', w.y);
        st.setProperty('--w', w.w); st.setProperty('--h', w.h);
        st.zIndex = w.layer | 0;
        if (w.color) { st.setProperty('--cl-w-color', w.color); st.setProperty('--cl-accent', w.color); st.setProperty('--cl-ok', w.color); }
        if (w.back) st.setProperty('--cl-surface', w.back);
        if (w.mobile && w.mobile.hide) item.setAttribute('data-hm', '');
        if (!def) {
          item.appendChild(el('div', 'cl-w cl-unknown', '? ' + w.type));
        } else {
          var ctx = {
            widget: w, bind: w.bind,
            props: Object.assign(CL.defaultProps(w.type), w.props),
            panel: self,
            tag: function (n) { return self.tagMap[n]; },
            clearLog: function () { delete self.eventLog[w.id]; },
            write: function (tag, value) { self._emitWrite(tag, value, w); }
          };
          var inst = def.create(ctx);
          inst.el.classList.add('cl-w');
          if (w.color) inst.el.classList.add('cl-has-color');
          if (w.back) inst.el.classList.add('cl-has-back');
          item.appendChild(inst.el);
          self.instances[w.id] = inst;
          if (inst.appendEvents && self.eventLog[w.id]) inst.appendEvents(self.eventLog[w.id]);
          CL.tagSpecs(w).forEach(function (s) {
            var n = w.bind[s.key];
            if (n) (self.subs[n] = self.subs[n] || []).push(w.id);
          });
        }
        grid.appendChild(item);
      });

      card.appendChild(ch);
      card.appendChild(grid);
      wrap.appendChild(card);
      slide.appendChild(wrap);
      self.deck.appendChild(slide);
      self.grids.push(grid);
      self._cardWraps.push(wrap);
      self._cardEls.push(card);
    });
    this.grid = this.grids[0] || null;

    if (cards.length > 1) {
      this.dotsEl.classList.add('has-many');
      cards.forEach(function (nm, ci) {
        var dot = el('button', 'cl-dot');
        dot.type = 'button';
        dot.title = nm || ('Карточка ' + (ci + 1));
        dot.setAttribute('aria-label', dot.title);
        dot.addEventListener('click', function () { self.setCard(ci, true); });
        self.dotsEl.appendChild(dot);
      });
      this.dotsEl.appendChild(el('span', 'cl-dot-cnt', '1 / ' + cards.length));
    }

    this._syncDots();
    this._fitScale();
    if (this.deck.clientWidth && this.deck.scrollWidth > this.deck.clientWidth + 4) {
      this.deck.scrollLeft = this.activeCard * this.deck.clientWidth;
    }
    Object.keys(this.instances).forEach(function (id) { self._refresh(id); });
  };

  Panel.prototype._renderSystem = function () {
    var m = this.model, card = el('div', 'cl-sys');
    card.appendChild(el('div', 'cl-sys-h', 'Система'));
    var cs = this.connStatus;
    var connText = cs ? ({ connected: 'На связи', connecting: 'Подключение…', disconnected: 'Нет связи', error: 'Ошибка' }[cs.state] || cs.state) + (cs.message ? ' (' + cs.message + ')' : '') : 'Локально';
    var rows = [
      ['Панель', m.title],
      ['Формат JSON', 'v' + CL.FORMAT_VERSION],
      ['Страниц', String(m.pages.length)],
      ['Виджетов', String(m.widgets.length)],
      ['Тегов', String(m.tags.length)],
      ['Связь', connText]
    ];
    rows.forEach(function (r) {
      var line = el('div', 'cl-sys-r');
      line.appendChild(el('span', 'cl-sys-k', r[0]));
      line.appendChild(el('span', 'cl-sys-v', r[1]));
      card.appendChild(line);
    });
    this.deck.appendChild(card);
  };

  Panel.prototype._effective = function (name) {
    var s = this.states[name];
    if (!s) return { value: null, quality: 'bad' };
    var q = s.quality, age = Date.now() - s.ts, o = this.opts;
    if (q === 'good' && o.deadMs > 0 && age > o.deadMs) q = 'bad';
    else if (q === 'good' && o.staleMs > 0 && age > o.staleMs) q = 'stale';
    return { value: q === 'bad' ? null : s.value, quality: q };
  };

  Panel.prototype._viewFor = function (w) {
    var view = {}, self = this;
    CL.tagSpecs(w).forEach(function (s) {
      var n = w.bind[s.key], e = n ? self._effective(n) : { value: null, quality: 'bad' };
      view[s.key] = { name: n || null, tag: n ? self.tagMap[n] : null, value: e.value, quality: e.quality, eventStream: !!(n && self.streamLogTags && self.streamLogTags[n]) };
    });
    return view;
  };

  Panel.prototype._refresh = function (id) {
    var inst = this.instances[id];
    if (!inst) return;
    var w = null;
    for (var i = 0; i < this.model.widgets.length; i++) if (this.model.widgets[i].id === id) w = this.model.widgets[i];
    if (w) inst.update(this._viewFor(w));
  };

  Panel.prototype._record = function (name, ts, value, quality) {
    var v = null;
    if (quality !== 'bad') {
      if (typeof value === 'boolean') v = +value;
      else if (isNum(Number(value)) && value !== null && value !== '') v = Number(value);
    }
    var h = (this.history[name] = this.history[name] || []);
    if (v === null && h.length && h[h.length - 1][1] === null) return;
    h.push([ts, v]);
    if (h.length > 6000) h.splice(0, 1500);
  };

  // Source timestamps, not browser receipt timestamps. Adapters opt in per tag.
  Panel.prototype.setEventStreams = function (trendTags, logTags) {
    this.streamTrendTags = trendTags || {};
    this.streamLogTags = logTags || {};
  };

  Panel.prototype.appendTrendSamples = function (tag, samples, gap) {
    var h = (this.history[tag] = this.history[tag] || []), self = this;
    if (gap && h.length) h.push([h[h.length - 1][0], null]);
    samples.forEach(function (p) {
      if (!Array.isArray(p) || !isNum(p[0])) return;
      if (h.length && p[0] < h[h.length - 1][0]) return;
      var v = p[1] === null ? null : Number(p[1]);
      if (v !== null && !isNum(v)) return;
      h.push([p[0], v]);
    });
    if (h.length > 6000) h.splice(0, h.length - 6000);
    (this.subs[tag] || []).forEach(function (id) { self._refresh(id); });
  };

  Panel.prototype.appendLogEvents = function (tag, events) {
    var self = this;
    this.model.widgets.forEach(function (w) {
      if (w.type !== 'logger' || !w.bind || w.bind.value !== tag) return;
      var cap = Math.max(10, Math.min(500, Number(w.props && w.props.maxLines) || 100));
      var list = (self.eventLog[w.id] = self.eventLog[w.id] || []);
      var valid = events.filter(function (e) { return Array.isArray(e) && isNum(e[0]) && typeof e[1] === 'string'; });
      list.push.apply(list, valid);
      if (list.length > cap) list.splice(0, list.length - cap);
      var inst = self.instances[w.id];
      if (inst && inst.appendEvents) inst.appendEvents(valid);
    });
  };

  /** values: see CL.normalizeValues. Quality: 'good' | 'stale' | 'bad'. */
  Panel.prototype.update = function (values) {
    var list = CL.normalizeValues(values), now = Date.now(), touched = {}, self = this;
    list.forEach(function (x) {
      // после записи из виджета не принимаем входящее значение этого тега writeHoldMs, чтобы устройство успело его применить
      if ((self._holdUntil[x.tag] || 0) > now) return;
      var q = x.quality === 'stale' || x.quality === 'bad' ? x.quality : 'good';
      self.states[x.tag] = { value: x.value, quality: q, ts: now };
      if (!self.streamTrendTags || !self.streamTrendTags[x.tag]) self._record(x.tag, now, x.value, q);
      (self.subs[x.tag] || []).forEach(function (id) { touched[id] = 1; });
    });
    Object.keys(touched).forEach(function (id) { self._refresh(id); });
  };

  /** Connection lost: every widget shows "no data" instead of the last value. */
  Panel.prototype.setDisconnected = function () {
    var now = Date.now(), self = this;
    Object.keys(this.states).forEach(function (n) { self._record(n, now, null, 'bad'); });
    this.states = {};
    Object.keys(this.instances).forEach(function (id) { self._refresh(id); });
  };

  Panel.prototype._tick = function () {
    var self = this, o = this.opts;
    Object.keys(this.instances).forEach(function (id) {
      var i = self.instances[id];
      if (o.staleMs > 0 || o.deadMs > 0) self._refresh(id);
      if (i.tick) i.tick();
    });
  };

  Panel.prototype._emitWrite = function (tag, value, w) {
    this._holdUntil[tag] = Date.now() + (this.opts.writeHoldMs | 0);
    this.host.dispatchEvent(new CustomEvent('writerequest', { detail: { tag: tag, value: value, widget: w.id } }));
  };
  Panel.prototype.onWrite = function (fn) {
    var h = function (e) { fn(e.detail); };
    this.host.addEventListener('writerequest', h);
    var host = this.host;
    return function () { host.removeEventListener('writerequest', h); };
  };

  Panel.prototype.destroy = function () {
    clearInterval(this._timer);
    if (this._ro) this._ro.disconnect();
    if (this._onResize && typeof window !== 'undefined') window.removeEventListener('resize', this._onResize);
    var self = this;
    Object.keys(this.instances).forEach(function (id) { if (self.instances[id].destroy) self.instances[id].destroy(); });
    this.instances = {};
    this.grids = [];
    this.grid = null;
    this.deck.textContent = '';
    this.dotsEl.textContent = '';
  };

  // ---------- 5 basic widgets ----------
  // 1. Lamp (Индикатор)
  CL.registerWidget({
    type: 'lamp', title: 'Индикатор', icon: 'lamp',
    description: 'Круг с рамкой: заливка зависит от булева значения тега.',
    size: { w: 4, h: 4 }, minSize: { w: 2, h: 2 },
    tags: [{ key: 'value', label: 'Тег', types: ['bool', 'number'], writable: false }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Индикатор' },
      {
        key: 'onColor', label: 'Цвет «включено»', type: 'select', default: 'ok',
        options: [{ value: 'ok', label: 'Зелёный' }, { value: 'alarm', label: 'Красный' }, { value: 'warn', label: 'Жёлтый' }]
      },
      { key: 'invert', label: 'Инвертировать', type: 'bool', default: false }
    ],
    create: function (ctx) {
      var root = el('div', 'cl-lamp');
      root.innerHTML = '<svg class="cl-lamp-svg" viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet"><circle cx="12" cy="12" r="10"/></svg>';
      var lab = labelEl(root, ctx.props.label);
      return {
        el: root,
        update: function (v) {
          var x = v.value, on = x.quality !== 'bad' && (!!x.value !== !!ctx.props.invert);
          setState(root, x.quality, x.quality === 'bad' ? 'off' : on ? ctx.props.onColor : 'off');
          root.title = lab.textContent;
        }
      };
    }
  });

  // 2. Button
  CL.registerWidget({
    type: 'button', title: 'Кнопка',
    description: 'Кнопка записи булева тега. Режимы: toggle, momentary (держать), set (true), reset (false). Сама ничего не пишет в оборудование: шлёт событие «запрошена запись».',
    size: { w: 6, h: 3 }, minSize: { w: 3, h: 3 },
    tags: [{ key: 'value', label: 'Тег (запись)', types: ['bool'], writable: true }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Кнопка' },
      {
        key: 'mode', label: 'Режим', type: 'select', default: 'toggle',
        options: [{ value: 'toggle', label: 'Переключатель' }, { value: 'momentary', label: 'Пока нажата' },
          { value: 'set', label: 'Включить' }, { value: 'reset', label: 'Выключить' }]
      },
      { key: 'confirm', label: 'Спрашивать подтверждение', type: 'bool', default: false }
    ],
    create: function (ctx) {
      var root = el('div', 'cl-button');
      var b = el('button', 'cl-btn');
      b.appendChild(el('span', 'cl-btn-t', ctx.props.label));
      b.type = 'button';
      root.appendChild(b);
      var name = ctx.bind.value, cur = false, pressed = false, pending = null, timer = 0, lastQuality = 'good';
      var mode = ctx.props.mode;
      function render(quality) {
        root.classList.toggle('cl-pending', pending !== null);
        setState(root, quality, pending === null && quality !== 'bad' && cur && mode !== 'set' && mode !== 'reset' ? 'ok' : 'off');
      }
      function send(v) {
        if (!name) return;
        pending = v;
        clearTimeout(timer);
        render(lastQuality);
        ctx.write(name, v);
        timer = setTimeout(function () {
          pending = null;
          render(lastQuality);
        }, 1500);
      }
      function ok() { return !ctx.props.confirm || window.confirm('Подтвердите: ' + (ctx.props.label || name)); }
      if (mode === 'momentary') {
        b.addEventListener('pointerdown', function (e) {
          if (b.disabled) return;
          pressed = true; try { b.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
          send(true);
        });
        var rel = function () { if (pressed) { pressed = false; send(false); } };
        b.addEventListener('pointerup', rel);
        b.addEventListener('pointercancel', rel);
        b.addEventListener('lostpointercapture', rel);
      } else {
        b.addEventListener('click', function () {
          if (b.disabled || !ok()) return;
          var base = pending !== null ? pending : cur;
          send(mode === 'set' ? true : mode === 'reset' ? false : !base);
        });
      }
      return {
        el: root,
        update: function (v) {
          var x = v.value, bad = x.quality === 'bad';
          lastQuality = x.quality;
          cur = !!x.value;
          var can = !!(x.tag && x.tag.writable) && !bad;
          b.disabled = !can;
          if (bad || (pending !== null && cur === pending)) {
            pending = null;
            clearTimeout(timer);
          }
          render(x.quality);
        }
      };
    }
  });

  // 3. Number (Значение)
  CL.registerWidget({
    type: 'number', title: 'Значение', icon: 'number',
    description: 'Крупное значение с единицами. Цвет рамки по порогам предупреждения и аварии. Нет связи: прочерк.',
    size: { w: 6, h: 4 }, minSize: { w: 4, h: 2 },
    tags: [{ key: 'value', label: 'Тег', types: ['number', 'bool'], writable: false }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Значение' },
      { key: 'units', label: 'Единицы', type: 'text', default: '' },
      { key: 'decimals', label: 'Знаков после запятой', type: 'number', default: 1, min: 0, max: 6, step: 1 },
      {
        key: 'align', label: 'Выравнивание', type: 'select', default: 'left',
        options: [{ value: 'left', label: 'Слева' }, { value: 'center', label: 'По центру' }, { value: 'right', label: 'Справа' }]
      },
      { key: 'warnLow', label: 'Предупреждение: ниже', type: 'number', default: null },
      { key: 'warnHigh', label: 'Предупреждение: выше', type: 'number', default: null },
      { key: 'alarmLow', label: 'Авария: ниже', type: 'number', default: null },
      { key: 'alarmHigh', label: 'Авария: выше', type: 'number', default: null }
    ],
    create: function (ctx) {
      var root = el('div', 'cl-num cl-al-' + (ctx.props.align || 'left'));
      labelEl(root, ctx.props.label);
      var row = el('div', 'cl-numrow');
      var val = el('span', 'cl-val', '\u2014'), unit = el('span', 'cl-unit', ctx.props.units || '');
      row.appendChild(val); row.appendChild(unit);
      root.appendChild(row);
      return {
        el: root,
        update: function (v) {
          var x = v.value, bad = x.quality === 'bad';
          val.textContent = bad ? '\u2014' : fmt(x.value, ctx.props.decimals);
          unit.style.display = bad || !ctx.props.units ? 'none' : '';
          var n = typeof x.value === 'boolean' ? +x.value : Number(x.value);
          setState(root, x.quality, bad ? 'off' : level(isFinite(n) ? n : null, ctx.props));
        }
      };
    }
  });

  // 4. Setpoint (Ввод числа)
  CL.registerWidget({
    type: 'setpoint', title: 'Ввод числа', icon: 'setpoint',
    description: 'Число с кнопками − и + и ручным вводом. Записывается сразу при нажатии − / +, по Enter или при потере фокуса.',
    size: { w: 12, h: 4 }, minSize: { w: 8, h: 4 }, phoneFull: true,
    tags: [{ key: 'value', label: 'Тег (запись)', types: ['number'], writable: true }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Уставка' },
      { key: 'units', label: 'Единицы', type: 'text', default: '' },
      { key: 'integer', label: 'Только целые', type: 'bool', default: false },
      { key: 'step', label: 'Шаг', type: 'number', default: 1, min: 0, step: 'any' },
      { key: 'decimals', label: 'Знаков после запятой', type: 'number', default: 1, min: 0, max: 6, step: 1 },
      { key: 'min', label: 'Минимум (иначе из тега)', type: 'number', default: null },
      { key: 'max', label: 'Максимум (иначе из тега)', type: 'number', default: null }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-sp');
      var lab = labelEl(root, p.label);
      if (p.units) lab.textContent = (p.label ? p.label + ', ' : '') + p.units;
      var row = el('div', 'cl-sprow');
      var minus = el('button', 'cl-spb', '\u2212'), plus = el('button', 'cl-spb', '+');
      var inp = el('input', 'cl-spin');
      minus.type = plus.type = 'button';
      inp.type = 'number'; inp.inputMode = p.integer ? 'numeric' : 'decimal'; inp.step = p.integer ? '1' : 'any';
      minus.setAttribute('aria-label', 'Меньше'); plus.setAttribute('aria-label', 'Больше');
      row.appendChild(minus); row.appendChild(inp); row.appendChild(plus);
      root.appendChild(row);
      var name = ctx.bind.value, cur = null, pending = null, dirty = false, tagDef = null, timer = 0;
      function lim() {
        var lo = isNum(p.min) ? p.min : tagDef && isNum(tagDef.min) ? tagDef.min : -Infinity;
        var hi = isNum(p.max) ? p.max : tagDef && isNum(tagDef.max) ? tagDef.max : Infinity;
        return [lo, hi];
      }
      function clamp(x) { var l = lim(); return Math.min(l[1], Math.max(l[0], x)); }
      function round(x) { return p.integer ? Math.round(x) : +x.toFixed(isNum(p.decimals) ? p.decimals : 3); }
      function base() { return pending != null ? pending : cur != null ? Number(cur) : 0; }
      function show() {
        inp.classList.toggle('cl-pending', dirty || pending != null);
        if (document.activeElement !== inp) inp.value = pending != null ? pending : cur == null ? '' : round(Number(cur));
      }
      function commit(rawVal) {
        if (!name || !(tagDef && tagDef.writable) || rawVal == null || !isFinite(rawVal)) return;
        var v = round(clamp(rawVal));
        pending = v;
        dirty = false;
        inp.value = v;
        ctx.write(name, v);
        clearTimeout(timer);
        timer = setTimeout(function () { pending = null; show(); }, 3000);
        show();
      }
      function nudge(dir) {
        var s = isNum(p.step) && p.step > 0 ? (p.integer ? Math.max(1, Math.round(p.step)) : p.step) : 1;
        commit(base() + dir * s);
      }
      function commitInput() {
        if (!dirty) return;
        dirty = false;
        var n = parseFloat(inp.value);
        if (!isFinite(n)) { pending = null; show(); return; }
        commit(p.integer ? Math.round(n) : n);
      }
      minus.addEventListener('click', function () { nudge(-1); });
      plus.addEventListener('click', function () { nudge(1); });
      inp.addEventListener('input', function () {
        dirty = true;
        inp.classList.add('cl-pending');
      });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { commitInput(); inp.blur(); } });
      inp.addEventListener('blur', function () { commitInput(); });
      return {
        el: root,
        destroy: function () { clearTimeout(timer); },
        update: function (v) {
          var x = v.value, bad = x.quality === 'bad';
          tagDef = x.tag; cur = x.value;
          if (pending != null && cur != null && Number(cur) === pending) { pending = null; clearTimeout(timer); }
          var can = !!(tagDef && tagDef.writable) && !bad;
          minus.disabled = plus.disabled = inp.disabled = !can;
          if (bad) { dirty = false; pending = null; inp.value = ''; inp.placeholder = '\u2014'; }
          setState(root, x.quality, 'off');
          show();
        }
      };
    }
  });

  // 5. Trend (График)
  var trendClipSerial = 0;
  var TREND_PLAYBACK_MS = 350;
  CL.registerWidget({
    type: 'trend', title: 'График', icon: 'trend',
    description: 'График нескольких линий за последние N секунд с плавной прокруткой.',
    size: { w: 16, h: 10 }, minSize: { w: 8, h: 6 }, phoneFull: true,
    dynamicTags: true,
    tags: [
      { key: 'value', label: 'Тег 1', types: ['number', 'bool'], writable: false }
    ],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'График' },
      { key: 'units', label: 'Единицы', type: 'text', default: '' },
      { key: 'window', label: 'Окно, секунд', type: 'number', default: 60, min: 5, max: 3600, step: 1 },
      { key: 'min', label: 'Минимум оси (пусто: авто)', type: 'number', default: null },
      { key: 'max', label: 'Максимум оси (пусто: авто)', type: 'number', default: null }
    ],
    create: function (ctx) {
      var root = el('div', 'cl-trend');
      var lab = el('div', 'cl-label');
      var keys = CL.trendTagKeys(ctx.bind);
      var names = keys.map(function (key) { return ctx.bind[key]; }).filter(Boolean);
      function colorClass(i) { return ((i % 8) + 1); }
      var t = document.createElement('span');
      t.textContent = (ctx.props.label || '') + (ctx.props.units ? ', ' + ctx.props.units : '');
      lab.appendChild(t);
      root.appendChild(lab);
      var legend = el('div', 'cl-trend-legend');
      names.forEach(function (n, i) {
        var item = el('span', 'cl-trend-legend-item');
        var s = el('span', 'cl-sw cl-sw' + colorClass(i));
        var tx = el('span', 'cl-swt', n);
        item.title = n;
        item.appendChild(s); item.appendChild(tx); legend.appendChild(item);
      });
      root.appendChild(legend);
      var wrap = el('div', 'cl-plot');
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      wrap.appendChild(svg); root.appendChild(wrap);
      var raf = 0, ro = null, io = null, quality = 'good';
      var clipId = 'cl-trend-clip-' + (++trendClipSerial);
      var dirty = true, visible = true, destroyed = false;
      var anchor = null, scale = 0, moving = null, lastDraw = 0;
      function ax(v) { return Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2); }
      function draw(now) {
        var r = wrap.getBoundingClientRect(), W = Math.max(60, r.width), H = Math.max(40, r.height);
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
        var L = 44, R = 6, T = 6, B = 14, pw = W - L - R, ph = H - T - B;
        var win = Math.max(1000, (isNum(ctx.props.window) ? ctx.props.window : 60) * 1000), t0 = now - win;
        var series = names.map(function (n) {
          var h = ctx.panel.history[n] || [], i = 0;
          while (i < h.length && h[i][0] < t0) i++;
          // Keep the sample before the left edge so the path is clipped, not truncated.
          return h.slice(Math.max(0, i - 1));
        });
        var lo = ctx.props.min, hi = ctx.props.max;
        if (!isNum(lo) || !isNum(hi)) {
          var a = Infinity, b = -Infinity;
          series.forEach(function (s) { s.forEach(function (p) { if (p[0] >= t0 && p[1] !== null) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); } }); });
          if (a === Infinity) { a = 0; b = 1; }
          if (a === b) { a -= 1; b += 1; }
          var pad = (b - a) * 0.05;
          if (!isNum(lo)) lo = a - pad;
          if (!isNum(hi)) hi = b + pad;
        }
        if (hi <= lo) hi = lo + 1;
        var out = '';
        for (var i = 0; i <= 2; i++) {
          var y = T + ph * i / 2, val = hi - (hi - lo) * i / 2;
          out += '<line class="cl-gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/>' +
            '<text class="cl-tx" x="' + (L - 4) + '" y="' + (y + 3) + '" text-anchor="end">' + ax(val) + '</text>';
        }
        out += '<text class="cl-tx" x="' + (W - R) + '" y="' + (H - 2) + '" text-anchor="end">' + Math.round(win / 1000) + ' с</text>';
        // The fixed clip stays in place. Only the data group moves between updates.
        out += '<defs><clipPath id="' + clipId + '"><rect x="' + L + '" y="' + T +
          '" width="' + pw + '" height="' + ph + '"/></clipPath></defs>' +
          '<g clip-path="url(#' + clipId + ')"><g class="cl-trend-moving">';
        series.forEach(function (s, k) {
          var seg = [];
          function flush() { if (seg.length > 1) out += '<polyline class="cl-ln cl-ln' + colorClass(k) + '" points="' + seg.join(' ') + '"/>'; seg = []; }
          s.forEach(function (p) {
            if (p[1] === null) { flush(); return; }
            var x = L + pw * (p[0] - t0) / win, yy = T + ph * (1 - (p[1] - lo) / (hi - lo));
            yy = Math.max(T, Math.min(T + ph, yy));
            seg.push(x.toFixed(1) + ',' + yy.toFixed(1));
          });
          flush();
        });
        svg.innerHTML = out + '</g></g>';
        moving = svg.querySelector('.cl-trend-moving');
        anchor = now;
        scale = pw / win;
        dirty = false;
      }
      function frame(t) {
        raf = 0;
        if (destroyed || !visible || document.hidden) return;
        // The browser's time axis moves independently of the arrival of packets.
        // Leave the same small playback headroom as the local graph; clip future
        // samples and never synthesize or modify the received values.
        var now = Date.now() - TREND_PLAYBACK_MS;
        if (anchor === null || Math.abs(now - anchor) >= 1000 ||
            (dirty && ((ctx.panel.opts && ctx.panel.opts.edit) || t - lastDraw >= 33))) {
          draw(now);
          lastDraw = t;
        } else if (moving) {
          moving.setAttribute('transform', 'translate(' + ((anchor - now) * scale).toFixed(3) + ' 0)');
        }
        // No network requests are made by this loop.
        if (names.length && !(ctx.panel.opts && ctx.panel.opts.edit)) raf = requestAnimationFrame(frame);
      }
      function schedule() {
        dirty = true;
        if (!raf && !destroyed && visible && !document.hidden) raf = requestAnimationFrame(frame);
      }
      function visibilityChanged() { if (!document.hidden) schedule(); }
      document.addEventListener('visibilitychange', visibilityChanged);
      if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(schedule); ro.observe(wrap); }
      if (typeof IntersectionObserver !== 'undefined') {
        io = new IntersectionObserver(function (entries) {
          visible = entries[0].isIntersecting;
          if (visible) schedule();
          else if (raf) { cancelAnimationFrame(raf); raf = 0; }
        });
        io.observe(wrap);
      }
      schedule();
      return {
        el: root,
        tick: schedule,
        destroy: function () {
          destroyed = true;
          if (ro) ro.disconnect();
          if (io) io.disconnect();
          if (raf) cancelAnimationFrame(raf);
          document.removeEventListener('visibilitychange', visibilityChanged);
        },
        update: function (v) {
          var qualities = keys.map(function (key) { return v[key] && v[key].quality; });
          quality = qualities.indexOf('good') !== -1 ? 'good' : qualities.indexOf('stale') !== -1 ? 'stale' : 'bad';
          setState(root, quality, 'off');
          schedule();
        }
      };
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
