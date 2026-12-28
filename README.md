# CrabLogic Widgets

Конструктор дашборд-панелей и лёгкая библиотека плоских веб-виджетов в стиле ISA-101. Работает на чистом JavaScript без фреймворков, сборщиков и CDN (в том числе офлайн из `file://`) и встраивается в сторонние программы через HTTP-мост, WebSocket, `postMessage`, `window.CrabDash` или готовый `CrabDashHost`.

## 1. Состав папки

| Путь | Назначение |
| --- | --- |
| `index.html` | Редактор панелей (поддерживает `?embed=1`, `?view=1`, `?show=<id>`, `?adapter=sim\|http\|ws\|post\|none`) |
| `view.html` | Просмотрщик готовой панели (открывает JSON и подключается к источнику данных) |
| `server.js` | Локальный HTTP-мост без зависимостей (слушает `127.0.0.1:8080` по умолчанию) |
| `src/core.js` | Ядро: модель, миграции `CL.migrate`, проверка `CL.validate`, защита записи `CL.guardWrite`, `CL.Panel`, 5 базовых виджетов и алиасы `CL.resolveType` |
| `src/widgets.js` | Расширенный набор: 12 дополнительных виджетов (`switch`, `slider`, `gauge`, `tank`, `text`, `text_input`, `label`, `clock`, `icon`, `shape`, `image`, `net`) |
| `src/core.css` | Плоские стили в духе ISA-101, тёмная тема подменой CSS-переменных, адаптивная сетка на Container Queries |
| `src/adapters.js` | Транспортные адаптеры (`sim`, `http`, `ws`, `post`), связка `CL.bind` и `CL.exposeApi` |
| `src/editor.js`, `src/editor.css` | Оболочка конструктора, модальное окно свойств, вкладки страниц, протокол `cl` v1 и совместимость с `crab-*` |
| `src/host-sdk.js` | Обёртка `CrabDashHost.mount()` для встраивания конструктора в другие программы |
| `src/demo.js` | Встроенная демо-панель на 2 страницы |
| `tools/export-manifests.js` | Выгрузка манифестов виджетов (включая SVG-иконки) в `widgets.manifest.json` |
| `widgets.manifest.json` | Манифесты всех 17 виджетов для ИИ, MCP и динамических палитр хоста |
| `examples/demo-panel.json` | Демо-панель в JSON |
| `examples/plc-sim.js` | Пример внешней программы: шлёт значения на мост и забирает команды записи |
| `examples/embed-host.html` | Живой пример хост-программы с `CrabDashHost.mount()` и динамической палитрой |
| `tests/core.test.js`, `tests/bridge.test.js` | Автотесты на встроенном `node:test` |

## 2. Запуск

### Локально из файла (офлайн)

Откройте [index.html](file:///D:/dashbord/index.html) двойным щелчком в браузере. По умолчанию включён адаптер **Симуляция** с тестовыми данными, правки сохраняются в `localStorage`, панель выгружается в файл кнопкой сохранения (иконка дискеты) и открывается в JSON.

### Через локальный HTTP-мост и с имитацией контроллера

```powershell
# Терминал 1: запуск моста (http://127.0.0.1:8080/)
$env:CL_WRITE_TOKEN = "my-secret-token"   # по умолчанию "crab" — обязательно смените!
node server.js

# Терминал 2: имитатор внешней программы (ПЛК / контроллер)
$env:CL_WRITE_TOKEN = "my-secret-token"
node examples/plc-sim.js
```

- Конструктор: `http://127.0.0.1:8080/` (переключите связь в режим **HTTP-опрос**, введите пароль записи и нажмите «Отправить панель на мост»).
- Отдельный просмотрщик: `http://127.0.0.1:8080/view.html` (параметры URL: `panel`, `adapter=http|ws|post|sim`, `base`, `url`, `interval`, `token`, `dark=1`, `stale=<мс>`).
- Пример встраивания в хост: `http://127.0.0.1:8080/examples/embed-host.html`.

Переменные окружения `server.js`: `HOST` (по умолчанию `127.0.0.1`), `PORT` (`8080`), `CL_WRITE_TOKEN` (`crab`), `CL_CORS` (`*`).

## 3. Формат панели JSON (`version: 1`)

Один JSON-файл описывает всю панель:

```json
{
  "version": 1,
  "title": "Панель управления",
  "theme": "light",
  "enabled": true,
  "pages": ["Главная", "Настройки"],
  "system": true,
  "password": "",
  "bg": "",
  "tiles": true,
  "tags": [
    { "name": "Pump1.Run", "type": "bool", "writable": true },
    { "name": "Temp", "type": "number", "writable": false, "min": 0, "max": 120 },
    { "name": "Status.Text", "type": "string", "writable": false }
  ],
  "widgets": [
    {
      "id": "lamp_run",
      "type": "lamp",
      "page": 0,
      "placed": true,
      "x": 0, "y": 0, "w": 2, "h": 2,
      "layer": 0, "color": "", "back": "",
      "bind": { "value": "Pump1.Run" },
      "props": { "label": "Насос 1", "onColor": "ok", "invert": false },
      "mobile": { "order": 1, "hide": false }
    }
  ]
}
```

- **Версионирование:** `CL.migrate(raw)` переводит старые черновики (например, `version: 0` с одиночным `w.tag` вместо `w.bind`), нормализует `web_*`-алиасы через `CL.resolveType`, заполняет недостающие поля v1 (`pages`, `system`, `tiles`, `layer`, `placed`) и аккуратно открывает файлы более новых версий с пометкой `__newer`.
- **Карточки:** `cardBg` на уровне панели задаёт фон карточек (контейнеров плиток). Значение `"inherit"` берёт фон панели (`bg`).
- **Тег:** `{ name, type: "number" | "bool" | "string", writable, min?, max? }`.
- **Виджет:** `placed: false` (или `y < 0`) оставляет виджет в списке «Не размещённые» без вывода в сетку.

## 4. Виджеты и манифесты (17 шт.)

| Тип (`type`) | Название | Размер | Слоты тегов (`bind`) | Основные свойства (`props`) |
| --- | --- | --- | --- | --- |
| `lamp` | Индикатор | 2×2 | `value` (`bool`, `number`) | `label`, `onColor`, `invert` |
| `button` | Кнопка | 2×1 | `value` (`bool`, запись) | `label`, `mode` (`toggle`/`momentary`/`set`/`reset`), `confirm` |
| `number` | Значение | 3×2 | `value` (`number`, `bool`) | `label`, `units`, `decimals`, `align`, `warnLow`/`High`, `alarmLow`/`High` |
| `setpoint` | Ввод числа | 5×2 | `value` (`number`, запись) | `label`, `units`, `integer`, `step`, `decimals`, `min`, `max` |
| `trend` | График | 12×5 | `value`, `value2`? (`number`, `bool`) | `label`, `units`, `window` (с), `min`, `max` |
| `switch` | Переключатель | 3×2 | `value` (`bool`, запись) | `label`, `onLabel`, `offLabel` |
| `slider` | Ползунок | 6×2 | `value` (`number`, запись) | `label`, `units`, `min`, `max`, `step`, `decimals`, `sendOnDrag` |
| `gauge` | Шкала | 4×3 | `value` (`number`, `bool`) | `label`, `units`, `min`, `max`, `decimals`, `warnHigh`, `alarmHigh`, `style` (`arc`/`bar`) |
| `tank` | Ёмкость | 3×4 | `value` (`number`, `bool`) | `label`, `units`, `min`, `max`, `decimals`, `warnLow`/`High`, `alarmLow`/`High` |
| `text` | Текст | 4×2 | `value`? (`string`, `number`, `bool`) | `label`, `text`, `align` |
| `text_input` | Ввод текста | 6×2 | `value` (`string`, запись) | `label`, `placeholder`, `secret`, `maxLen` |
| `label` | Заголовок страницы | 12×1 | — | `text`, `align`, `size` (`sm`/`md`/`lg`) |
| `clock` | Часы | 3×2 | — | `label`, `showSeconds`, `showDate` |
| `icon` | Значок | 2×2 | `value`? (`bool`, `number`) | `label`, `icon` (12 символов), `onColor` |
| `shape` | Фигура | 4×2 | — | `shape` (`rect`/`circle`/`line_h`/`line_v`/`pipe_h`/`pipe_v`), `label`, `thickness` |
| `image` | Картинка | 4×4 | — | `label`, `url`, `fit` (`contain`/`cover`) |
| `net` | Настройки сети | 6×5 | `ssid`?, `password`?, `dhcp`?, `ip`? (запись) | `label`, `showIp` |

Выгрузка манифестов для ИИ, MCP-сервера и хост-программ (с SVG-иконками):

```powershell
node tools/export-manifests.js            # создаст widgets.manifest.json
```

Чтобы добавить свой виджет, достаточно вызвать `CL.registerWidget({ type, title, icon, size, tags, props, create })` после `src/core.js`: он автоматически появится в палитре редактора, в манифестах и в хост-программах.

## 5. Поток значений, качество и запись

- **Качество данных (`quality`):** `good` (обычный цвет), `stale` (полупрозрачный), `bad` (серый цвет, прочерк `—`, органы ввода заблокированы). При потере связи `panel.setDisconnected()` сбрасывает значения и переводит все виджеты в `bad`.
- **Форматы данных (`CL.normalizeValues`):**
  - `[{ tag, value, quality }]` или `{ values: [...] }`
  - `{ "Temp": 42.5, "Pump1.Run": true }` или `{ values: { "Temp": { value: 42.5, quality: "stale" } } }`
- **Запись команд:** виджет ничего не записывает напрямую — он лишь генерирует событие `writerequest` (`{ tag, value, widget }`). Браузер проверяет право и пределы через `CL.guardWrite(model, tag, value)`, после чего **сервер или контроллер обязан повторно проверить токен, право записи, тип (`bool` / `number` / `string`) и пределы** (как это делает `checkWrite` в `server.js`).

## 6. Подключение к другим программам

### Вариант А: Встраивание в хост-программу (`?embed=1` и `CrabDashHost`)

Рекомендуемый способ для **CrabLogic**, **Flprog-Web-UI-Generator**, Electron, Tauri и WebView2 — встраивание через `iframe` со стабильным протоколом `cl` v1 (`src/host-sdk.js`). Хост строит палитру виджетов и настройки из массива `manifests`, который конструктор присылает при старте — при добавлении новых виджетов хост переписывать не нужно.

```html
<script src="src/host-sdk.js"></script>
<script>
  const host = CrabDashHost.mount(document.getElementById('container'), {
    url: 'http://127.0.0.1:8080/index.html?embed=1',
    onReady: ({ manifests, panel }) => { /* строим палитру из manifests */ },
    onChange: (panel) => { /* сохраняем JSON панели в проект хоста */ },
    onWrite: ({ tag, value }) => { /* пробрасываем команду в симуляцию/контроллер */ },
    onKey: ({ code, shift }) => { /* Ctrl+Z / Ctrl+Y */ }
  });
</script>
```

**Входящие сообщения `postMessage` (`хост -> конструктор`):**
- `{ cl: "load", panel }` — загрузить панель JSON; `{ cl: "get" }` — запросить текущий JSON.
- `{ cl: "values", values }` — передать живые значения в предпросмотр.
- `{ cl: "view", edit, width, page, theme }` — переключить «Правка», ширину (`"desktop"|"tablet"|"phone"` или `""|"768"|"390"`), страницу или тему.
- `{ cl: "add", type, x?, y? }` / `{ cl: "drop", type?, id?, x, y }` — добавить или сбросить виджет по координатам.
- `{ cl: "select", id, openProps? }` — выделить виджет (и открыть модальные свойства).
- `{ cl: "setPageProps", patch }` — обновить `enabled`, `title`, `pages`, `password`, `system`, `bg`, `tiles`, `theme`.

**Совместимость с CrabLogic (`designerLink` / `WebFrame.tsx`):** конструктор также принимает сообщения `{ type: "crab-designer", edit, width, add, place, drop, reload }` и `{ type: "crab-sim", ports }`, отвечает `{ type: "crab-palette", title, items }`, `{ type: "crab-sim-set", port, value }`, `{ type: "crab-key", code, shift }`, а `CL.resolveType()` понимает все имена `web_*` (`web_led`→`lamp`, `web_value`→`number`, `web_input`→`setpoint`, `web_chart`→`trend` и т.д.).

**Подключение в будущем к `CrabLogic` (`C:\🦀 Logic`) и `Flprog-Web-UI-Generator`:**
1. **CrabLogic:** замените статику конструктора (`crates/crab-web/src/designer.html`) на файлы `D:\dashbord` (`index.html`, `view.html`, `src/*`), добавив в `WebFrame.tsx` обработчик `{ cl: "ready", manifests }` и `{ cl: "panel", panel }` (либо адаптер `web.toml <-> panel.json` на стороне `crab-core`). После этого обновления виджетов в `D:\dashbord` будут подхватываться в палитре автоматически.
2. **Flprog-Web-UI-Generator:** смонтируйте `index.html?embed=1` через `CrabDashHost.mount()` внутри React-компонента; список виджетов берите из `onReady({ manifests })`, а итоговый JSON панели из `onChange(panel)` передавайте в генератор кода скетча/прошивки.

На том же домене также доступен прямой JS API `window.CrabDash`: `{ apiVersion, getPanel, loadPanel, getManifests, update, onWrite, onChange, setView, setPageProps, addWidget, openProps }`.

### Вариант Б: Локальный HTTP-мост (`server.js`)

| Метод и путь | Доступ | Назначение |
| --- | --- | --- |
| `GET /api/values` | открыт | Текущие значения тегов |
| `POST /api/values` | токен | Отправить значения (`{"Temp": 42}` или `{"values":[...]}`) |
| `POST /api/write` | токен | Запрос записи от панели (`{"tag", "value"}`), проверяется на сервере по `data/panel.json` |
| `GET /api/writes` | токен | Забрать и очистить очередь команд |
| `GET /api/panel` | открыт | Сохранённая панель (`data/panel.json`) |
| `POST /api/panel` | токен | Сохранить панель JSON на мост |

Токен передаётся в заголовке `x-write-token` (или `Authorization: Bearer <token>`).

```powershell
# Сохранить панель на мост
Invoke-WebRequest http://127.0.0.1:8080/api/panel -Method POST -Headers @{'x-write-token'='crab'} -ContentType 'application/json; charset=utf-8' -Body (Get-Content examples\demo-panel.json -Raw -Encoding UTF8)

# Передать значения тегов
Invoke-RestMethod http://127.0.0.1:8080/api/values -Method POST -Headers @{'x-write-token'='crab'} -ContentType 'application/json' -Body '{"Temp": 51.2, "Pump1.Run": true}'

# Забрать очередь команд от панели
Invoke-RestMethod http://127.0.0.1:8080/api/writes -Headers @{'x-write-token'='crab'}
```

### Вариант В: WebSocket (адаптер `ws`)

Входящие сообщения от сервера/платы: любой JSON-формат, принимаемый `CL.normalizeValues` (например, `{"type":"values","values":[{"tag":"Temp","value":42,"quality":"good"}]}`). Исходящие команды от виджетов: `{"type":"write","tag":"Setpoint.Temp","value":55,"token":"..."}`.

## 7. Адаптивность и страница «Система»

Разметка работает на CSS Grid и `@container cl-panel` без JS-библиотек:
- **> 1024 px (ПК):** 12 колонок с точными координатами из редактора.
- **600–1024 px (планшет):** 6 колонок с автоматической перекладкой.
- **≤ 600 px (телефон):** 2 колонки сверху вниз, виджеты управления/графики во всю ширину, поддержка ручного `mobile.order` и скрытия `mobile.hide`, кнопки и поля ввода не меньше 44×44 px.

Кнопка меню `≡` в шапке панели переключает страницы и, если включена опция «Страница „Система“», открывает сводку о панели и состоянии связи.

## 8. Ограничения

- В комплекте нет библиотеки `uPlot` и `gridstack.js` — используются встроенный лёгкий SVG-график и собственная сетка перетаскивания без внешних зависимостей.
- Прошивка ESP32 (mDNS, Wi-Fi AP/STA, NVS) и WebSocket-сервер на стороне бэкенда в этот пакет не входят.
- Правка на 12-колоночном холсте в редакторе ориентирована на ширину от планшета и выше; режим просмотра на телефоне (360 px) перестраивается в 2 колонки.

## Лицензия

Оригинальный код CrabDashbord распространяется под [MIT](LICENSE), Copyright (c) 2026 phazz1980. Допускается использование, изменение и встраивание в другие приложения, в том числе коммерческие, при сохранении текста лицензии и уведомления об авторстве. Сторонние материалы, если они используются в пользовательских панелях, сохраняют свои условия. Пользовательские панели и данные остаются под условиями их авторов.
