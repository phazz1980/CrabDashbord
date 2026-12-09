/* Demo panel (also written to examples/demo-panel.json). */
(function (g) {
  'use strict';
  var CL = (g.CL = g.CL || {});
  CL.DEMO_PANEL = {
    version: 1,
    title: 'Панель управления',
    theme: 'light',
    enabled: true,
    pages: ['Главная', 'Настройки'],
    pageCards: [
      ['Показатели', 'Управление', 'График'],
      ['Заметки', 'Сеть Wi-Fi']
    ],
    grid: { cols: 16, rows: 30, cell: 20 },
    system: true,
    password: '',
    bg: '',
    tiles: true,
    tags: [
      { name: 'Pump1.Run', type: 'bool', writable: true, page: 0 },
      { name: 'Pump1.Fault', type: 'bool', writable: false, page: 0 },
      { name: 'Valve.Open', type: 'bool', writable: true, page: 0 },
      { name: 'Tank.Level', type: 'number', writable: false, min: 0, max: 100, page: 0 },
      { name: 'Temp', type: 'number', writable: false, min: 0, max: 120, page: 0 },
      { name: 'Setpoint.Temp', type: 'number', writable: true, min: 20, max: 100, page: 0 },
      { name: 'Limit.Power', type: 'number', writable: true, min: 0, max: 100, page: 1 },
      { name: 'Status.Text', type: 'string', writable: false, page: 1 },
      { name: 'Comment', type: 'string', writable: true, page: 1 },
      { name: 'Net.Ssid', type: 'string', writable: true, page: 1 },
      { name: 'Net.Dhcp', type: 'bool', writable: true, page: 1 },
      { name: 'Net.Ip', type: 'string', writable: true, page: 1 }
    ],
    widgets: [
      // Page 0, Card 0: Показатели
      { id: 'lamp_run', type: 'lamp', page: 0, card: 0, x: 0, y: 0, w: 4, h: 4, bind: { value: 'Pump1.Run' }, props: { label: 'Насос 1', onColor: 'ok', invert: false } },
      { id: 'lamp_fault', type: 'lamp', page: 0, card: 0, x: 4, y: 0, w: 4, h: 4, bind: { value: 'Pump1.Fault' }, props: { label: 'Авария', onColor: 'alarm', invert: false } },
      { id: 'num_temp', type: 'number', page: 0, card: 0, x: 8, y: 0, w: 8, h: 4, bind: { value: 'Temp' }, props: { label: 'Датчик', units: '°C', decimals: 1 } },
      { id: 'tank_level', type: 'tank', page: 0, card: 0, x: 0, y: 4, w: 7, h: 10, bind: { value: 'Tank.Level' }, props: { label: 'Уровень', units: '%', decimals: 0, warnHigh: 85, alarmHigh: 95 } },
      { id: 'gauge_temp', type: 'gauge', page: 0, card: 0, x: 7, y: 4, w: 9, h: 10, bind: { value: 'Temp' }, props: { label: 'Температура', units: '°C', min: 0, max: 120, decimals: 1, warnHigh: 70, alarmHigh: 85, style: 'arc' } },
      { id: 'txt_mode', type: 'text', page: 0, card: 0, x: 0, y: 14, w: 16, h: 4, bind: { value: 'Status.Text' }, props: { label: 'Режим', align: 'center' } },

      // Page 0, Card 1: Управление
      { id: 'sw_pump', type: 'switch', page: 0, card: 1, x: 0, y: 0, w: 8, h: 4, bind: { value: 'Pump1.Run' }, props: { label: 'Насос' } },
      { id: 'btn_valve', type: 'button', page: 0, card: 1, x: 8, y: 0, w: 8, h: 4, bind: { value: 'Valve.Open' }, props: { label: 'Клапан', mode: 'toggle', confirm: false } },
      { id: 'sp_temp', type: 'setpoint', page: 0, card: 1, x: 0, y: 4, w: 16, h: 4, bind: { value: 'Setpoint.Temp' }, props: { label: 'Уставка', units: '°C', step: 1, decimals: 1 } },
      { id: 'sl_power', type: 'slider', page: 0, card: 1, x: 0, y: 8, w: 16, h: 4, bind: { value: 'Limit.Power' }, props: { label: 'Мощность', units: '%', min: 0, max: 100, step: 5, decimals: 0 } },

      // Page 0, Card 2: График
      { id: 'trend1', type: 'trend', page: 0, card: 2, x: 0, y: 0, w: 16, h: 16, bind: { value: 'Tank.Level', value2: 'Temp' }, props: { label: 'Уровень и температура', window: 60 } },
      { id: 'clk_main', type: 'clock', page: 0, card: 2, x: 0, y: 16, w: 16, h: 4, bind: {}, props: { label: '', showSeconds: true, showDate: true } },

      // Page 1, Card 0: Заметки
      { id: 'lbl_set', type: 'label', page: 1, card: 0, x: 0, y: 0, w: 16, h: 2, bind: {}, props: { text: 'Настройки и статус', align: 'left', size: 'md' } },
      { id: 'txt_state', type: 'text', page: 1, card: 0, x: 0, y: 2, w: 8, h: 4, bind: { value: 'Status.Text' }, props: { label: 'Режим', align: 'center' } },
      { id: 'clk_now', type: 'clock', page: 1, card: 0, x: 8, y: 2, w: 8, h: 4, bind: {}, props: { label: '', showSeconds: true, showDate: true } },
      { id: 'tin_comment', type: 'text_input', page: 1, card: 0, x: 0, y: 6, w: 16, h: 4, bind: { value: 'Comment' }, props: { label: 'Комментарий', placeholder: 'Заметка оператора', secret: false, maxLen: 128 } },

      // Page 1, Card 1: Сеть Wi-Fi
      { id: 'net_wifi', type: 'net', page: 1, card: 1, x: 0, y: 0, w: 16, h: 12, bind: { ssid: 'Net.Ssid', dhcp: 'Net.Dhcp', ip: 'Net.Ip' }, props: { label: 'Настройки сети', showIp: true } }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
