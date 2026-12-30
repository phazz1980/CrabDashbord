/* Shared widget documentation and properties-dialog layout for every Dashboard host.
 * All text is rendered with DOM text nodes; no HTML or host messages are needed. */
(function (g) {
  'use strict';
  var CL = g.CL;

  var examples = {
    lamp: 'Привяжите состояние насоса: индикатор загорится при ненулевом значении. Инверсия меняет только отображение.',
    button: 'Выберите режим кнопки: переключение, удержание, включение или выключение. Для важных команд включите подтверждение.',
    number: 'Например, температура 23,5 °C. Задайте единицы, точность и границы предупреждения или аварии.',
    setpoint: 'Для уставки температуры 10–80 °C задайте допустимый диапазон и шаг. Изменять значение можно только при разрешённой записи.',
    select: 'Задайте пункты в формате значение=подпись, разделённые точкой с запятой. Например, 0=Выкл; 1=Авто; 2=Ручной. Выбор можно отправлять, если тег доступен для записи.',
    trend: 'Добавьте нужное число тегов, каждый типа Bool, Int или Float. Хотя бы один тег обязателен. Любой тег можно удалить, пока есть другие. Окно определяет интервал истории на экране; пустые границы включают автомасштаб. График отображает полученные точки, не изменяя сами значения.',
    switch: 'Привяжите логическое состояние. Переключатель отправляет новое значение только по действию пользователя.',
    slider: 'Например, регулировка мощности от 0 до 100 %. Если отправка при перетаскивании выключена, значение отправляется после отпускания ползунка.',
    gauge: 'Для давления или температуры задайте диапазон шкалы и пороги, при которых меняется индикация.',
    tank: 'Привяжите уровень жидкости и задайте диапазон, например 0–100 %. Пороговые значения изменяют цвет индикации.',
    text: 'Отображает строку или текущее значение тега. Подходит для статусов, режима работы и диагностических сообщений.',
    text_input: 'Позволяет ввести строковое значение, например имя режима. Ограничьте длину; секретный режим скрывает символы на экране.',
    logger: 'Показывает последовательность полученных сообщений. Размер журнала ограничивается числом строк, время можно показывать или скрывать.',
    label: 'Статическая надпись для названия группы или пояснения. Тег и подключение к контроллеру не требуются.',
    clock: 'Показывает часы браузера. Можно дополнительно отображать дату и секунды.',
    icon: 'Иконка меняет состояние по логическому или числовому тегу. Выберите символ и цвет активного состояния.',
    shape: 'Декоративная фигура для разделения областей панели. Не требует тега и не выполняет команд.',
    image: 'Укажите адрес изображения и режим размещения. Изображение загружается браузером; учитывайте доступность адреса.',
    net: 'Позволяет связать поля сети с соответствующими тегами. Какие настройки доступны для изменения, определяется источником данных.'
  };

  var definitions = {
    label: 'Подпись виджета.',
    units: 'Единица измерения рядом со значением.',
    decimals: 'Количество знаков после запятой при отображении.',
    integer: 'Ограничивает ввод целыми числами.',
    align: 'Выравнивание содержимого.',
    fontSize: 'Размер шрифта.',
    onColor: 'Цвет активного состояния.',
    invert: 'Инвертирует отображаемую индикацию.',
    options: 'Соответствие значений и подписей пунктов списка; разделитель — точка с запятой.',
    mode: 'Какое значение и в какой момент отправляет кнопка.',
    confirm: 'Запрашивает подтверждение перед отправкой команды.',
    min: 'Нижняя граница диапазона.',
    max: 'Верхняя граница диапазона.',
    step: 'Шаг изменения числа.',
    warnLow: 'Нижняя граница предупреждения.',
    warnHigh: 'Верхняя граница предупреждения.',
    alarmLow: 'Нижняя аварийная граница.',
    alarmHigh: 'Верхняя аварийная граница.',
    window: 'Длительность видимого интервала истории, секунды.',
    sendOnDrag: 'Отправлять значение в процессе перетаскивания, а не только после отпускания.',
    style: 'Внешний вид шкалы.',
    text: 'Статический текст виджета.',
    placeholder: 'Подсказка в пустом поле.',
    secret: 'Скрывает вводимые символы; это не заменяет шифрование связи.',
    maxLen: 'Предельная длина вводимой строки.',
    maxLines: 'Максимальное число строк журнала.',
    showTime: 'Показывать время сообщения.',
    size: 'Размер надписи.',
    showSeconds: 'Показывать секунды.',
    showDate: 'Показывать дату.',
    icon: 'Отображаемый символ.',
    shape: 'Тип декоративной фигуры.',
    thickness: 'Толщина линии.',
    url: 'Адрес изображения.',
    fit: 'Как изображение вписывается в выделенную область.',
    showIp: 'Показывать IP-адрес.'
  };

  var specific = {
    trend: { min: 'Нижняя граница оси Y. Пустое поле включает автоматический подбор.', max: 'Верхняя граница оси Y. Пустое поле включает автоматический подбор.' }
  };

  var typeNames = { bool: 'Логический', number: 'Число', string: 'Строка' };

  function node(tag, text) {
    var n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function table(headers, rows) {
    var t = node('table'), head = node('thead'), body = node('tbody'), tr = node('tr');
    headers.forEach(function (label) { tr.appendChild(node('th', label)); });
    head.appendChild(tr);
    rows.forEach(function (row) {
      var line = node('tr');
      row.forEach(function (value) { line.appendChild(node('td', value)); });
      body.appendChild(line);
    });
    t.appendChild(head); t.appendChild(body);
    return t;
  }

  function defaultText(p) {
    if (p.default === undefined || p.default === null || p.default === '') return 'Авто / пусто';
    if (typeof p.default === 'boolean') return p.default ? 'Да' : 'Нет';
    var option = (p.options || []).find(function (o) { return o.value === p.default; });
    return option ? option.label : String(p.default);
  }

  function getHelp(type) {
    if (typeof type !== 'string' || !Object.prototype.hasOwnProperty.call(CL.widgets, type)) return null;
    var def = CL.widgets[type], details = specific[type] || {};
    return {
      title: def.title,
      description: def.description || '',
      example: examples[type] || '',
      tags: (def.tags || []).map(function (tag) {
        return [def.dynamicTags ? 'Теги (1 и более)' : tag.label || tag.key, def.dynamicTags ? 'Bool / Int / Float' : (tag.types || []).map(function (t) { return typeNames[t] || t; }).join(' / '),
          (tag.writable || (type === 'select' && tag.key === 'value')) ? 'Чтение и запись (если разрешено источником)' : 'Чтение'];
      }),
      props: (def.props || []).map(function (p) {
        var explanation = details[p.key] || definitions[p.key] || 'Настройка отображения или поведения виджета.';
        if (Array.isArray(p.options) && p.options.length) explanation += ' Варианты: ' + p.options.map(function (o) { return o.label || String(o.value); }).join(', ') + '.';
        return [p.label || p.key, defaultText(p), explanation];
      })
    };
  }

  function render(pane, help) {
    pane.textContent = '';
    pane.appendChild(node('h3', help.title));
    if (help.description) pane.appendChild(node('p', help.description));
    pane.appendChild(node('h4', 'Сигналы и теги'));
    if (help.tags.length) pane.appendChild(table(['Тег', 'Тип', 'Доступ'], help.tags));
    else pane.appendChild(node('p', 'Теги не требуются.'));
    pane.appendChild(node('h4', 'Свойства'));
    if (help.props.length) pane.appendChild(table(['Параметр', 'По умолчанию', 'Назначение'], help.props));
    else pane.appendChild(node('p', 'Нет дополнительных свойств.'));
    pane.appendChild(node('h4', 'Внешний вид и расположение'));
    pane.appendChild(node('p', 'Цвет, фон, страница и слой определяют отображение. Флаг скрытия на телефоне меняет видимость, но не данные тега.'));
    if (help.example) {
      pane.appendChild(node('h4', 'Пример'));
      pane.appendChild(node('p', help.example));
    }
  }

  function show(dialog, def) {
    var pane = dialog.querySelector('#propsHelp');
    if (!pane) return;
    if (!dialog._widgetHelpBound) {
      dialog._widgetHelpBound = true;
      dialog.addEventListener('close', function () {
        if (!dialog.open) {
          dialog.classList.remove('ed-with-help');
          pane.hidden = true;
          pane.dataset.widgetType = '';
          pane.textContent = '';
        }
      });
    }
    var type = def && def.type, help = getHelp(type);
    if (!help) {
      dialog.classList.remove('ed-with-help'); pane.hidden = true;
      pane.dataset.widgetType = ''; pane.textContent = '';
      return;
    }
    dialog.classList.add('ed-with-help'); pane.hidden = false;
    if (pane.dataset.widgetType !== type) {
      render(pane, help);
      pane.dataset.widgetType = type;
      pane.scrollTop = 0;
    }
  }

  CL.widgetHelp = { get: getHelp, show: show };
})(typeof window !== 'undefined' ? window : globalThis);
