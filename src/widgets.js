/* CrabLogic Widgets - extended widget set (12 flat ISA-101 widgets).
 * Loaded after src/core.js. Does not touch `document` at load time (safe in Node). */
(function (g) {
  'use strict';
  var CL = g.CL;
  if (!CL) throw new Error('Load src/core.js before src/widgets.js');
  var u = CL.util;
  var el = u.el, isNum = u.isNum, fmt = u.fmt, setState = u.setState, labelEl = u.labelEl, level = u.level;

  function clamp01(x) { return Math.max(0, Math.min(1, x)); }

  // 6. Switch (Переключатель)
  CL.registerWidget({
    type: 'switch', title: 'Переключатель', icon: 'switch',
    description: 'Фиксируемый переключатель записи булева тега. Сам ничего не пишет в оборудование: шлёт событие «запрошена запись».',
    size: { w: 8, h: 3 }, minSize: { w: 4, h: 3 },
    tags: [{ key: 'value', label: 'Тег (запись)', types: ['bool'], writable: true }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Переключатель' }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-switch');
      var btn = el('button', 'cl-swbtn');
      btn.type = 'button';
      btn.setAttribute('role', 'switch');
      btn.setAttribute('aria-checked', 'false');
      btn.setAttribute('aria-label', p.label || 'Переключатель');
      if (p.label) btn.appendChild(el('span', 'cl-swlbl', p.label));
      else btn.classList.add('cl-sw-nolbl');
      var track = el('span', 'cl-swtrack');
      track.appendChild(el('span', 'cl-swknob'));
      btn.appendChild(track);
      root.appendChild(btn);
      var name = ctx.bind.value, cur = false, pending = null, timer = 0, lastQuality = 'good';
      var isWritable = false, touched = false;
      function render(quality) {
        var shown = pending !== null ? pending : cur;
        root.classList.toggle('cl-pending', pending !== null);
        btn.setAttribute('aria-checked', shown ? 'true' : 'false');
        setState(root, quality, quality !== 'bad' && shown ? 'ok' : 'off');
      }
      btn.addEventListener('click', function () {
        if (btn.disabled || !name) return;
        if (!isWritable) {
          touched = true;
          cur = !cur;
          pending = null;
          clearTimeout(timer);
          render(lastQuality);
          return;
        }
        var next = !(pending !== null ? pending : cur);
        pending = next;
        clearTimeout(timer);
        render(lastQuality);
        ctx.write(name, next);
        timer = setTimeout(function () {
          pending = null;
          render(lastQuality);
        }, 1500);
      });
      return {
        el: root,
        update: function (v) {
          var x = v.value, bad = x.quality === 'bad';
          lastQuality = x.quality;
          isWritable = !!(x.tag && x.tag.writable);
          btn.disabled = !x.tag || bad;
          if (!isWritable) {
            pending = null;
            clearTimeout(timer);
            if (!touched) cur = !!x.value;
            render(x.quality);
            return;
          }
          cur = !!x.value;
          if (bad || (pending !== null && cur === pending)) {
            pending = null;
            clearTimeout(timer);
          }
          render(x.quality);
        },
        destroy: function () {
          clearTimeout(timer);
        }
      };
    }
  });

  // 7. Slider (Ползунок)
  CL.registerWidget({
    type: 'slider', title: 'Ползунок', icon: 'slider',
    description: 'Плавный выбор числа в пределах диапазона с отправкой команды записи.',
    size: { w: 16, h: 4 }, minSize: { w: 8, h: 4 }, phoneFull: true,
    tags: [{ key: 'value', label: 'Тег (запись)', types: ['number'], writable: true }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Ползунок' },
      { key: 'units', label: 'Единицы', type: 'text', default: '' },
      { key: 'min', label: 'Минимум', type: 'number', default: 0 },
      { key: 'max', label: 'Максимум', type: 'number', default: 100 },
      { key: 'step', label: 'Шаг', type: 'number', default: 1, min: 0, step: 'any' },
      { key: 'decimals', label: 'Знаков после запятой', type: 'number', default: 0, min: 0, max: 6, step: 1 },
      { key: 'sendOnDrag', label: 'Отправлять при движении', type: 'bool', default: false }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-slider');
      var top = el('div', 'cl-sltop');
      var lab = el('span', 'cl-label', p.label || '');
      var valEl = el('span', 'cl-slval', '\u2014');
      top.appendChild(lab); top.appendChild(valEl);
      var range = el('input', 'cl-range');
      range.type = 'range';
      range.setAttribute('aria-label', p.label || 'Ползунок');
      root.appendChild(top); root.appendChild(range);
      var name = ctx.bind.value, dragging = false, tagDef = null;
      function bounds() {
        var lo = isNum(p.min) ? p.min : (tagDef && isNum(tagDef.min) ? tagDef.min : 0);
        var hi = isNum(p.max) ? p.max : (tagDef && isNum(tagDef.max) ? tagDef.max : 100);
        if (hi <= lo) hi = lo + 100;
        var st = isNum(p.step) && p.step > 0 ? p.step : 1;
        return { lo: lo, hi: hi, step: st };
      }
      function showVal(n, bad) {
        if (bad || n == null) { valEl.textContent = '\u2014'; return; }
        valEl.textContent = fmt(n, p.decimals) + (p.units ? ' ' + p.units : '');
      }
      range.addEventListener('pointerdown', function () { dragging = true; });
      range.addEventListener('pointerup', function () { dragging = false; });
      range.addEventListener('pointercancel', function () { dragging = false; });
      range.addEventListener('input', function () {
        var n = parseFloat(range.value);
        showVal(n, false);
        if (p.sendOnDrag && name && isFinite(n)) ctx.write(name, n);
      });
      range.addEventListener('change', function () {
        dragging = false;
        var n = parseFloat(range.value);
        if (name && isFinite(n)) ctx.write(name, n);
      });
      return {
        el: root,
        update: function (v) {
          var x = v.value, bad = x.quality === 'bad';
          tagDef = x.tag;
          var b = bounds();
          range.min = b.lo; range.max = b.hi; range.step = b.step;
          range.disabled = !(tagDef && tagDef.writable) || bad;
          var n = bad || x.value == null ? null : Number(x.value);
          if (!dragging && n != null && isFinite(n)) range.value = n;
          if (!dragging) showVal(isFinite(n) ? n : null, bad);
          setState(root, x.quality, !bad ? 'ok' : 'off');
        }
      };
    }
  });

  // 8. Gauge (Шкала)
  function arcPath(cx, cy, r, a0Deg, a1Deg) {
    var a0 = (a0Deg * Math.PI) / 180, a1 = (a1Deg * Math.PI) / 180;
    var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    var x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    var large = Math.abs(a1Deg - a0Deg) > 180 ? 1 : 0;
    return 'M' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1);
  }
  CL.registerWidget({
    type: 'gauge', title: 'Шкала', icon: 'gauge',
    description: 'Плоская дуговая или линейная шкала значения с порогами предупреждения и аварии.',
    size: { w: 8, h: 7 }, minSize: { w: 5, h: 4 },
    tags: [{ key: 'value', label: 'Тег', types: ['number', 'bool'], writable: false }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Шкала' },
      { key: 'units', label: 'Единицы', type: 'text', default: '' },
      { key: 'min', label: 'Минимум', type: 'number', default: 0 },
      { key: 'max', label: 'Максимум', type: 'number', default: 100 },
      { key: 'decimals', label: 'Знаков после запятой', type: 'number', default: 1, min: 0, max: 6, step: 1 },
      { key: 'warnHigh', label: 'Предупреждение: выше', type: 'number', default: null },
      { key: 'alarmHigh', label: 'Авария: выше', type: 'number', default: null },
      {
        key: 'style', label: 'Вид', type: 'select', default: 'arc',
        options: [{ value: 'arc', label: 'Дуга' }, { value: 'bar', label: 'Полоса' }]
      }
    ],
    create: function (ctx) {
      var p = ctx.props, isBar = p.style === 'bar';
      var root = el('div', 'cl-gauge' + (isBar ? ' cl-gauge-bar' : ''));
      labelEl(root, p.label);
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'cl-gauge-svg');
      var valEl = el('div', 'cl-gauge-val', '\u2014');
      if (isBar) {
        svg.setAttribute('viewBox', '0 0 120 18');
        svg.innerHTML = '<rect class="cl-g-bgbar" x="1" y="3" width="118" height="12" rx="3"/><rect class="cl-g-fgbar" x="1" y="3" width="0" height="12" rx="3"/>';
        root.appendChild(valEl);
        root.appendChild(svg);
      } else {
        svg.setAttribute('viewBox', '0 0 120 84');
        var bgD = arcPath(60, 56, 40, 150, 390);
        svg.innerHTML = '<path class="cl-g-bg" d="' + bgD + '"/><path class="cl-g-fg" d=""/>';
        var wrap = el('div', 'cl-gauge-wrap');
        wrap.appendChild(svg);
        wrap.appendChild(valEl);
        root.appendChild(wrap);
      }
      var fg = svg.querySelector(isBar ? '.cl-g-fgbar' : '.cl-g-fg');
      return {
        el: root,
        update: function (v) {
          var x = v.value, bad = x.quality === 'bad';
          var lo = isNum(p.min) ? p.min : 0, hi = isNum(p.max) ? p.max : 100;
          if (hi <= lo) hi = lo + 100;
          var n = bad || x.value == null ? null : (typeof x.value === 'boolean' ? +x.value : Number(x.value));
          var ratio = n != null && isFinite(n) ? clamp01((n - lo) / (hi - lo)) : 0;
          if (isBar) {
            fg.setAttribute('width', bad || n == null ? '0' : (118 * ratio).toFixed(1));
          } else {
            fg.setAttribute('d', !bad && n != null && ratio > 0.002 ? arcPath(60, 56, 40, 150, 150 + 240 * ratio) : '');
          }
          valEl.textContent = bad ? '\u2014' : fmt(x.value, p.decimals) + (p.units ? ' ' + p.units : '');
          var lv = bad || !isFinite(n) ? 'off' : level(n, p);
          setState(root, x.quality, lv === 'off' && !bad ? 'ok' : lv);
        }
      };
    }
  });

  // 9. Tank (Ёмкость)
  CL.registerWidget({
    type: 'tank', title: 'Ёмкость', icon: 'tank',
    description: 'Плоский индикатор уровня заполнения ёмкости.',
    size: { w: 6, h: 8 }, minSize: { w: 4, h: 5 },
    tags: [{ key: 'value', label: 'Тег', types: ['number', 'bool'], writable: false }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Уровень' },
      { key: 'units', label: 'Единицы', type: 'text', default: '%' },
      { key: 'min', label: 'Минимум', type: 'number', default: 0 },
      { key: 'max', label: 'Максимум', type: 'number', default: 100 },
      { key: 'decimals', label: 'Знаков после запятой', type: 'number', default: 0, min: 0, max: 6, step: 1 },
      { key: 'warnLow', label: 'Предупреждение: ниже', type: 'number', default: null },
      { key: 'warnHigh', label: 'Предупреждение: выше', type: 'number', default: null },
      { key: 'alarmLow', label: 'Авария: ниже', type: 'number', default: null },
      { key: 'alarmHigh', label: 'Авария: выше', type: 'number', default: null }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-tank');
      labelEl(root, p.label);
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'cl-tank-svg');
      svg.setAttribute('viewBox', '0 0 64 90');
      svg.innerHTML = '<rect class="cl-tank-fill" x="8" y="84" width="48" height="0"/><rect class="cl-tank-box" x="6" y="4" width="52" height="82" rx="4"/><line class="cl-tank-tick" x1="6" y1="25" x2="14" y2="25"/><line class="cl-tank-tick" x1="6" y1="45" x2="16" y2="45"/><line class="cl-tank-tick" x1="6" y1="65" x2="14" y2="65"/>';
      var valEl = el('div', 'cl-tank-val', '\u2014');
      root.appendChild(svg);
      root.appendChild(valEl);
      var fill = svg.querySelector('.cl-tank-fill');
      return {
        el: root,
        update: function (v) {
          var x = v.value, bad = x.quality === 'bad';
          var lo = isNum(p.min) ? p.min : 0, hi = isNum(p.max) ? p.max : 100;
          if (hi <= lo) hi = lo + 100;
          var n = bad || x.value == null ? null : Number(x.value);
          var ratio = n != null && isFinite(n) ? clamp01((n - lo) / (hi - lo)) : 0;
          var h = bad || n == null ? 0 : 78 * ratio;
          fill.setAttribute('y', (84 - h).toFixed(1));
          fill.setAttribute('height', h.toFixed(1));
          valEl.textContent = bad ? '\u2014' : fmt(x.value, p.decimals) + (p.units ? ' ' + p.units : '');
          var lv = bad || !isFinite(n) ? 'off' : level(n, p);
          setState(root, x.quality, lv === 'off' && !bad ? 'ok' : lv);
        }
      };
    }
  });

  // 10. Text (Текст)
  CL.registerWidget({
    type: 'text', title: 'Текст', icon: 'text',
    description: 'Показывает строковый тег или заданный текст. При потере связи показывает прочерк.',
    size: { w: 8, h: 4 }, minSize: { w: 4, h: 2 },
    tags: [{ key: 'value', label: 'Тег (необязательно)', types: ['string', 'number', 'bool'], writable: false, optional: true }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Текст' },
      { key: 'text', label: 'Текст по умолчанию', type: 'text', default: 'Состояние' },
      {
        key: 'align', label: 'Выравнивание', type: 'select', default: 'left',
        options: [{ value: 'left', label: 'Слева' }, { value: 'center', label: 'По центру' }, { value: 'right', label: 'Справа' }]
      },
      { key: 'fontSize', label: 'Размер шрифта, px', type: 'number', default: null, min: 8, max: 72, step: 1 }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-text cl-al-' + (p.align || 'left'));
      labelEl(root, p.label);
      var body = el('div', 'cl-text-v', ctx.bind.value ? '\u2014' : (p.text || ''));
      if (isNum(p.fontSize) && p.fontSize > 0) body.style.fontSize = Math.max(8, Math.min(72, p.fontSize)) + 'px';
      root.appendChild(body);
      return {
        el: root,
        update: function (v) {
          var x = v.value;
          if (!x.name) {
            body.textContent = p.text || '';
            setState(root, 'good', 'off');
            return;
          }
          var bad = x.quality === 'bad';
          body.textContent = bad || x.value == null ? '\u2014' : String(x.value);
          setState(root, x.quality, 'off');
        }
      };
    }
  });

  // 10b. Logger (Логгер)
  CL.registerWidget({
    type: 'logger', title: 'Логгер', icon: 'logger',
    description: 'Поочерёдный вывод входящих текстовых сообщений со скроллом и историей последних записей.',
    size: { w: 16, h: 12 }, minSize: { w: 6, h: 6 }, phoneFull: true,
    tags: [{ key: 'value', label: 'Тег (сообщение)', types: ['string', 'number', 'bool'], writable: false }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Логгер' },
      { key: 'maxLines', label: 'Макс. сообщений', type: 'number', default: 100, min: 10, max: 500, step: 10 },
      { key: 'showTime', label: 'Показывать время', type: 'bool', default: true },
      { key: 'fontSize', label: 'Размер шрифта, px', type: 'number', default: 12, min: 9, max: 24, step: 1 }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-logger');
      var head = el('div', 'cl-log-head');
      var lbl = el('div', 'cl-label', p.label || 'Логгер');
      var clr = el('button', 'cl-log-clr', '\u00d7');
      clr.type = 'button';
      clr.title = 'Очистить';
      head.appendChild(lbl);
      head.appendChild(clr);
      root.appendChild(head);

      var list = el('div', 'cl-log-list');
      if (isNum(p.fontSize) && p.fontSize > 0) list.style.fontSize = Math.max(9, Math.min(24, p.fontSize)) + 'px';
      root.appendChild(list);

      var maxLines = isNum(p.maxLines) ? Math.max(10, Math.min(500, p.maxLines | 0)) : 100;
      var lastVal = null;
      var emptyEl = null;

      function showEmpty() {
        list.textContent = '';
        emptyEl = el('div', 'cl-log-empty', 'Ожидание сообщений\u2026');
        list.appendChild(emptyEl);
      }
      function pad2(n) { return n < 10 ? '0' + n : String(n); }
      function append(msg, ts) {
        var stick = (list.scrollHeight - list.scrollTop - list.clientHeight) <= 24;
        if (emptyEl && emptyEl.parentNode === list) {
          list.removeChild(emptyEl);
          emptyEl = null;
        }
        var row = el('div', 'cl-log-row');
        if (p.showTime !== false) {
          var d = ts == null ? new Date() : new Date(ts);
          row.appendChild(el('span', 'cl-log-ts', pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds())));
        }
        row.appendChild(document.createTextNode(msg));
        list.appendChild(row);
        while (list.childNodes.length > maxLines) list.removeChild(list.firstChild);
        if (stick) list.scrollTop = list.scrollHeight;
      }

      showEmpty();
      clr.addEventListener('click', function () {
        lastVal = null;
        if (ctx.clearLog) ctx.clearLog();
        showEmpty();
      });

      return {
        el: root,
        appendEvents: function (events) { events.forEach(function (e) { append(e[1], e[0]); }); },
        update: function (v) {
          var x = v.value;
          if (!x || !x.name) { setState(root, 'good', 'off'); return; }
          if (x.quality === 'bad') { setState(root, 'bad', 'off'); return; }
          setState(root, x.quality, 'off');
          if (x.eventStream || x.value == null) return;
          var s = String(x.value);
          if (s === '') { lastVal = ''; return; }
          if (s === lastVal) return;
          lastVal = s;
          append(s);
        }
      };
    }
  });

  // 11. Text Input (Ввод текста)
  CL.registerWidget({
    type: 'text_input', title: 'Ввод текста', icon: 'text_input',
    description: 'Строковое поле ввода. Записывается по Enter или при потере фокуса.',
    size: { w: 16, h: 4 }, minSize: { w: 6, h: 4 }, phoneFull: true,
    tags: [{ key: 'value', label: 'Тег (запись)', types: ['string'], writable: true }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Ввод текста' },
      { key: 'placeholder', label: 'Подсказка', type: 'text', default: '' },
      { key: 'secret', label: 'Скрыть ввод (пароль)', type: 'bool', default: false },
      { key: 'maxLen', label: 'Макс. длина', type: 'number', default: 128, min: 1, max: 4096, step: 1 },
      { key: 'fontSize', label: 'Размер шрифта, px', type: 'number', default: null, min: 8, max: 48, step: 1 }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-textin');
      labelEl(root, p.label);
      var row = el('div', 'cl-tirow');
      var inp = el('input', 'cl-tiin');
      inp.type = p.secret ? 'password' : 'text';
      inp.placeholder = p.placeholder || '';
      if (isNum(p.maxLen) && p.maxLen > 0) inp.maxLength = p.maxLen | 0;
      if (isNum(p.fontSize) && p.fontSize > 0) inp.style.fontSize = Math.max(8, Math.min(48, p.fontSize)) + 'px';
      row.appendChild(inp);
      root.appendChild(row);
      var name = ctx.bind.value, dirty = false, cur = '', tagDef = null, timer = 0;
      function sync() {
        inp.classList.toggle('cl-pending', dirty);
      }
      function commit() {
        if (!dirty || !name || !(tagDef && tagDef.writable)) return;
        dirty = false;
        ctx.write(name, inp.value);
        clearTimeout(timer);
        timer = setTimeout(function () { if (!dirty && document.activeElement !== inp) inp.value = p.secret ? '' : cur; }, 3000);
        sync();
      }
      inp.addEventListener('input', function () { dirty = true; sync(); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { commit(); inp.blur(); } });
      inp.addEventListener('blur', function () { commit(); });
      return {
        el: root,
        destroy: function () { clearTimeout(timer); },
        update: function (v) {
          var x = v.value, bad = x.quality === 'bad';
          tagDef = x.tag;
          cur = x.value == null ? '' : String(x.value);
          var can = !!(tagDef && tagDef.writable) && !bad;
          inp.disabled = !can;
          if (bad) { dirty = false; inp.value = ''; inp.placeholder = '\u2014'; }
          else {
            inp.placeholder = p.placeholder || '';
            if (!p.secret && !dirty && document.activeElement !== inp) inp.value = cur;
          }
          setState(root, x.quality, 'off');
          sync();
        }
      };
    }
  });

  // 11b. Select (Выпадающий список)
  CL.registerWidget({
    type: 'select', title: 'Выпадающий список', icon: 'select',
    description: 'Выбор значения из выпадающего списка (число или строка) с отправкой записи.',
    size: { w: 12, h: 4 }, minSize: { w: 6, h: 3 }, phoneFull: true,
    tags: [{ key: 'value', label: 'Тег', types: ['number', 'string'], writable: false }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Режим' },
      { key: 'options', label: 'Пункты (значение=текст через ;)', type: 'text', default: '0=Выкл; 1=Авто; 2=Ручной' },
      { key: 'fontSize', label: 'Размер шрифта, px', type: 'number', default: null, min: 8, max: 48, step: 1 }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-select');
      labelEl(root, p.label);
      var sel = el('select', 'cl-sel');
      if (isNum(p.fontSize) && p.fontSize > 0) sel.style.fontSize = Math.max(8, Math.min(48, p.fontSize)) + 'px';
      var rawOpts = String(p.options || '').split(/[;\n]/);
      rawOpts.forEach(function (part) {
        var s = part.trim();
        if (!s) return;
        var eq = s.indexOf('=');
        var val = eq >= 0 ? s.slice(0, eq).trim() : s;
        var text = eq >= 0 ? s.slice(eq + 1).trim() : s;
        var o = el('option', '', text || val);
        o.value = val;
        sel.appendChild(o);
      });
      root.appendChild(sel);

      var name = ctx.bind.value, cur = '', pending = null, timer = 0, tagDef = null;
      var isWritable = false, touched = false;
      function render() {
        sel.classList.toggle('cl-pending', pending !== null);
        var target = pending !== null ? pending : cur;
        if (target !== '' && sel.value !== String(target)) sel.value = String(target);
      }
      sel.addEventListener('change', function () {
        if (sel.disabled || !name) return;
        var raw = sel.value;
        if (!isWritable) {
          touched = true;
          cur = raw;
          pending = null;
          clearTimeout(timer);
          render();
          return;
        }
        var outVal = tagDef && tagDef.type === 'number' && raw !== '' && isFinite(Number(raw)) ? Number(raw) : raw;
        pending = String(raw);
        clearTimeout(timer);
        render();
        ctx.write(name, outVal);
        timer = setTimeout(function () {
          pending = null;
          render();
        }, 1500);
      });
      return {
        el: root,
        destroy: function () { clearTimeout(timer); },
        update: function (v) {
          var x = v.value, bad = x.quality === 'bad';
          tagDef = x.tag;
          isWritable = !!(tagDef && tagDef.writable);
          sel.disabled = !tagDef || bad;
          if (!isWritable) {
            pending = null;
            clearTimeout(timer);
            if (!touched && x.value != null) cur = String(x.value);
            render();
            return;
          }
          cur = x.value == null ? '' : String(x.value);
          if (bad || (pending !== null && cur === pending)) {
            pending = null;
            clearTimeout(timer);
          }
          render();
        }
      };
    }
  });

  // 12. Label (Заголовок страницы)
  CL.registerWidget({
    type: 'label', title: 'Заголовок страницы', icon: 'label',
    description: 'Заголовок или разделитель раздела на панели.',
    size: { w: 16, h: 2 }, minSize: { w: 4, h: 2 }, phoneFull: true,
    tags: [],
    props: [
      { key: 'text', label: 'Текст', type: 'text', default: 'Заголовок раздела' },
      {
        key: 'align', label: 'Выравнивание', type: 'select', default: 'left',
        options: [{ value: 'left', label: 'Слева' }, { value: 'center', label: 'По центру' }, { value: 'right', label: 'Справа' }]
      },
      {
        key: 'size', label: 'Размер', type: 'select', default: 'md',
        options: [{ value: 'sm', label: 'Малый' }, { value: 'md', label: 'Обычный' }, { value: 'lg', label: 'Крупный' }]
      },
      { key: 'fontSize', label: 'Размер шрифта, px', type: 'number', default: null, min: 8, max: 72, step: 1 }
    ],
    create: function (ctx) {
      var p = ctx.props;
      var root = el('div', 'cl-hlabel cl-bare cl-al-' + (p.align || 'left') + ' cl-sz-' + (p.size || 'md'));
      var span = el('span', 'cl-hl-t', p.text || '');
      if (isNum(p.fontSize) && p.fontSize > 0) span.style.fontSize = Math.max(8, Math.min(72, p.fontSize)) + 'px';
      root.appendChild(span);
      return {
        el: root,
        update: function () { setState(root, 'good', 'off'); }
      };
    }
  });

  // 13. Clock (Часы)
  CL.registerWidget({
    type: 'clock', title: 'Часы', icon: 'clock',
    description: 'Локальное время и дата браузера.',
    size: { w: 8, h: 4 }, minSize: { w: 5, h: 3 },
    tags: [],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: '' },
      { key: 'showSeconds', label: 'Показывать секунды', type: 'bool', default: true },
      { key: 'showDate', label: 'Показывать дату', type: 'bool', default: true }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-clock');
      labelEl(root, p.label);
      var timeEl = el('div', 'cl-clock-t');
      var dateEl = el('div', 'cl-clock-d');
      if (!p.showDate) dateEl.style.display = 'none';
      root.appendChild(timeEl); root.appendChild(dateEl);
      function pad(n) { return n < 10 ? '0' + n : String(n); }
      function draw() {
        var d = new Date();
        timeEl.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + (p.showSeconds ? ':' + pad(d.getSeconds()) : '');
        if (p.showDate) dateEl.textContent = pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear();
      }
      draw();
      return {
        el: root,
        tick: draw,
        update: function () { setState(root, 'good', 'off'); draw(); }
      };
    }
  });

  // 14. Icon (Значок)
  var GLYPHS = {
    pump: '<circle cx="12" cy="12" r="8"/><path d="M12 4v8l6 4M12 12l-6 4"/>',
    valve: '<path d="M4 7l8 5-8 5V7zM20 7l-8 5 8 5V7zM12 12V5M8 5h8"/>',
    fan: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 3-6 4-4s-2 4-4 4zM14 12c4 0 6 3 4 4s-4-2-4-4zM12 14c0 4-3 6-4 4s2-4 4-4zM10 12c-4 0-6-3-4-4s4 2 4 4z"/>',
    heater: '<path d="M5 18h14M7 14c0-2 2-2 2-4s-2-2-2-4M12 14c0-2 2-2 2-4s-2-2-2-4M17 14c0-2 2-2 2-4s-2-2-2-4"/>',
    motor: '<circle cx="12" cy="12" r="8"/><path d="M8 16V8l4 5 4-5v8"/>',
    power: '<path d="M12 4v7M7.5 6.8a7 7 0 1 0 9 0"/>',
    alert: '<path d="M12 4l9 16H3zM12 10v4M12 17h.01"/>',
    bolt: '<path d="M13 3L5 14h6l-1 7 9-11h-6z"/>',
    drop: '<path d="M12 3s6 7 6 11a6 6 0 1 1-12 0c0-4 6-11 6-11z"/>',
    temp: '<path d="M14 14.76V5a2 2 0 1 0-4 0v9.76a4 4 0 1 0 4 0z"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>'
  };
  CL.registerWidget({
    type: 'icon', title: 'Значок', icon: 'icon',
    description: 'Плоский символ с состоянием по тегу или декоративный значок.',
    size: { w: 4, h: 4 }, minSize: { w: 2, h: 2 },
    tags: [{ key: 'value', label: 'Тег (необязательно)', types: ['bool', 'number'], writable: false, optional: true }],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: '' },
      {
        key: 'icon', label: 'Символ', type: 'select', default: 'pump',
        options: [
          { value: 'pump', label: 'Насос' }, { value: 'valve', label: 'Клапан' },
          { value: 'fan', label: 'Вентилятор' }, { value: 'heater', label: 'Нагрев' },
          { value: 'motor', label: 'Двигатель' }, { value: 'power', label: 'Питание' },
          { value: 'alert', label: 'Тревога' }, { value: 'bolt', label: 'Энергия' },
          { value: 'drop', label: 'Вода' }, { value: 'temp', label: 'Температура' },
          { value: 'lock', label: 'Замок' }, { value: 'check', label: 'Готово' }
        ]
      },
      {
        key: 'onColor', label: 'Цвет «включено»', type: 'select', default: 'ok',
        options: [{ value: 'ok', label: 'Зелёный' }, { value: 'alarm', label: 'Красный' }, { value: 'warn', label: 'Жёлтый' }]
      }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-icon');
      var g = GLYPHS[p.icon] || GLYPHS.pump;
      root.innerHTML = '<svg class="cl-icon-svg" viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet">' + g + '</svg>';
      labelEl(root, p.label);
      return {
        el: root,
        update: function (v) {
          var x = v.value;
          if (!x.name) { setState(root, 'good', p.onColor || 'ok'); return; }
          var on = x.quality !== 'bad' && !!x.value;
          setState(root, x.quality, x.quality === 'bad' ? 'off' : on ? (p.onColor || 'ok') : 'off');
        }
      };
    }
  });

  // 15. Shape (Фигура)
  CL.registerWidget({
    type: 'shape', title: 'Фигура', icon: 'shape', defaultLayer: -1,
    description: 'Рамка, круг или линия (труба) для группировки и мнемосхемы.',
    size: { w: 6, h: 4 }, minSize: { w: 1, h: 1 },
    tags: [],
    props: [
      {
        key: 'shape', label: 'Фигура', type: 'select', default: 'rect',
        options: [
          { value: 'rect', label: 'Прямоугольник' }, { value: 'circle', label: 'Круг' },
          { value: 'line_h', label: 'Линия горизонтальная' }, { value: 'line_v', label: 'Линия вертикальная' },
          { value: 'pipe_h', label: 'Труба горизонтальная' }, { value: 'pipe_v', label: 'Труба вертикальная' }
        ]
      },
      { key: 'label', label: 'Подпись', type: 'text', default: '' },
      { key: 'thickness', label: 'Толщина линии', type: 'number', default: 2, min: 1, max: 12, step: 1 }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-shape cl-bare');
      var sw = isNum(p.thickness) && p.thickness > 0 ? p.thickness : 2;
      var inner = '';
      if (p.shape === 'circle') inner = '<circle cx="50" cy="50" r="44"/>';
      else if (p.shape === 'line_h') inner = '<line x1="2" y1="50" x2="98" y2="50"/>';
      else if (p.shape === 'line_v') inner = '<line x1="50" y1="2" x2="50" y2="98"/>';
      else if (p.shape === 'pipe_h') inner = '<line x1="0" y1="36" x2="100" y2="36"/><line x1="0" y1="64" x2="100" y2="64"/>';
      else if (p.shape === 'pipe_v') inner = '<line x1="36" y1="0" x2="36" y2="100"/><line x1="64" y1="0" x2="64" y2="100"/>';
      else inner = '<rect x="3" y="3" width="94" height="94" rx="6"/>';
      root.innerHTML = '<svg class="cl-shape-svg" viewBox="0 0 100 100" preserveAspectRatio="none" style="stroke-width:' + sw + '">' + inner + '</svg>';
      labelEl(root, p.label);
      return {
        el: root,
        update: function () { setState(root, 'good', 'off'); }
      };
    }
  });

  // 16. Image (Картинка)
  CL.registerWidget({
    type: 'image', title: 'Картинка', icon: 'image', defaultLayer: -1,
    description: 'Изображение с локального пути или data URI.',
    size: { w: 8, h: 8 }, minSize: { w: 3, h: 3 },
    tags: [],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: '' },
      { key: 'url', label: 'Путь или data URI', type: 'text', default: '' },
      {
        key: 'fit', label: 'Масштаб', type: 'select', default: 'contain',
        options: [{ value: 'contain', label: 'Вписать' }, { value: 'cover', label: 'Заполнить' }]
      }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-image');
      var box = el('div', 'cl-imgbox');
      var ph = el('div', 'cl-imgph');
      ph.innerHTML = CL.ICONS.image;
      box.appendChild(ph);
      if (p.url) {
        var img = el('img', 'cl-img');
        img.alt = p.label || '';
        img.style.objectFit = p.fit === 'cover' ? 'cover' : 'contain';
        img.onload = function () { ph.style.display = 'none'; };
        img.onerror = function () { img.remove(); ph.style.display = ''; };
        img.src = p.url;
        box.appendChild(img);
      }
      root.appendChild(box);
      labelEl(root, p.label);
      return {
        el: root,
        update: function () { setState(root, 'good', 'off'); }
      };
    }
  });

  // 17. Net (Настройки сети)
  CL.registerWidget({
    type: 'net', title: 'Настройки сети', icon: 'net',
    description: 'Форма настройки Wi-Fi / IP через привязанные записываемые теги.',
    size: { w: 16, h: 12 }, minSize: { w: 12, h: 10 }, phoneFull: true,
    tags: [
      { key: 'ssid', label: 'SSID (запись)', types: ['string'], writable: true, optional: true },
      { key: 'password', label: 'Пароль Wi-Fi (запись)', types: ['string'], writable: true, optional: true },
      { key: 'dhcp', label: 'DHCP (запись)', types: ['bool'], writable: true, optional: true },
      { key: 'ip', label: 'IP (запись)', types: ['string'], writable: true, optional: true }
    ],
    props: [
      { key: 'label', label: 'Подпись', type: 'text', default: 'Настройки сети' },
      { key: 'showIp', label: 'Показывать поле IP', type: 'bool', default: true }
    ],
    create: function (ctx) {
      var p = ctx.props, root = el('div', 'cl-net');
      labelEl(root, p.label || 'Настройки сети');
      var form = el('div', 'cl-netgrid');
      function row(lbl, input) {
        var w = el('label', 'cl-netf');
        w.appendChild(el('span', '', lbl)); w.appendChild(input);
        form.appendChild(w);
        return input;
      }
      var iSsid = row('SSID', el('input')); iSsid.placeholder = 'Имя сети';
      var iPass = row('Пароль', el('input')); iPass.type = 'password'; iPass.placeholder = '••••••';
      var iDhcp = el('input'); iDhcp.type = 'checkbox'; iDhcp.checked = true;
      var dhcpWrap = el('label', 'cl-netchk'); dhcpWrap.appendChild(iDhcp); dhcpWrap.appendChild(document.createTextNode('Авто IP (DHCP)'));
      form.appendChild(dhcpWrap);
      var iIp = p.showIp !== false ? row('IP адрес', el('input')) : null;
      if (iIp) iIp.placeholder = '192.168.1.177';
      var saveBtn = el('button', 'cl-spok cl-netbtn', 'Сохранить сеть');
      saveBtn.type = 'button';
      root.appendChild(form);
      root.appendChild(saveBtn);
      var dirty = false, latest = {};
      [iSsid, iPass, iDhcp, iIp].forEach(function (inp) {
        if (inp) inp.addEventListener('input', function () { dirty = true; });
      });
      iDhcp.addEventListener('change', function () { if (iIp) iIp.disabled = iDhcp.checked; dirty = true; });
      // тег без разрешения записи — не ошибка: соответствующее поле просто отключено
      function canW(k) { return !!(ctx.bind[k] && latest[k] && latest[k].tag && latest[k].tag.writable); }
      saveBtn.addEventListener('click', function () {
        if (canW('ssid') && iSsid.value.trim()) ctx.write(ctx.bind.ssid, iSsid.value.trim());
        if (canW('password') && iPass.value) ctx.write(ctx.bind.password, iPass.value);
        if (canW('dhcp')) ctx.write(ctx.bind.dhcp, !!iDhcp.checked);
        if (canW('ip') && iIp && !iDhcp.checked && iIp.value.trim()) ctx.write(ctx.bind.ip, iIp.value.trim());
        dirty = false;
      });
      return {
        el: root,
        update: function (v) {
          latest = v;
          var anyBind = !!(ctx.bind.ssid || ctx.bind.password || ctx.bind.dhcp || ctx.bind.ip);
          var anyBad = ['ssid', 'password', 'dhcp', 'ip'].some(function (k) { return v[k] && v[k].name && v[k].quality === 'bad'; });
          if (!dirty) {
            if (v.ssid && v.ssid.name && v.ssid.quality !== 'bad' && document.activeElement !== iSsid) iSsid.value = v.ssid.value == null ? '' : String(v.ssid.value);
            if (v.dhcp && v.dhcp.name && v.dhcp.quality !== 'bad') iDhcp.checked = !!v.dhcp.value;
            if (iIp && v.ip && v.ip.name && v.ip.quality !== 'bad' && document.activeElement !== iIp) iIp.value = v.ip.value == null ? '' : String(v.ip.value);
          }
          var anyW = canW('ssid') || canW('password') || canW('dhcp') || canW('ip');
          if (iIp) iIp.disabled = iDhcp.checked || !canW('ip');
          iSsid.disabled = anyBind && !canW('ssid');
          iPass.disabled = anyBind && !canW('password');
          iDhcp.disabled = anyBind && !canW('dhcp');
          saveBtn.disabled = !anyW || anyBad;
          setState(root, anyBad ? 'bad' : 'good', 'off');
        }
      };
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
