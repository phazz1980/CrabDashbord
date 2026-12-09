/* Example "other program": pushes values to the bridge and applies the dashboard's write requests.
 *   node server.js           (terminal 1)
 *   node examples/plc-sim.js (terminal 2)
 * Tags match examples/demo-panel.json. */
'use strict';
const BASE = process.env.CL_BASE || 'http://127.0.0.1:8080';
const TOKEN = process.env.CL_WRITE_TOKEN || 'crab';
const H = { 'Content-Type': 'application/json', 'x-write-token': TOKEN };

const state = {
  'Pump1.Run': false,
  'Valve.Open': false,
  'Setpoint.Temp': 60,
  'Tank.Level': 50,
  'Temp': 40,
  'Pump1.Fault': false,
  'Limit.Power': 80,
  'Status.Text': 'Ожидание',
  'Comment': 'Смена 1',
  'Net.Ssid': 'PlantWiFi',
  'Net.Dhcp': true,
  'Net.Ip': '192.168.1.177'
};

async function step() {
  // 1. apply requested writes (a real controller would also check limits itself)
  const r = await fetch(BASE + '/api/writes', { headers: H });
  const { writes = [] } = await r.json();
  for (const w of writes) { state[w.tag] = w.value; console.log('write', w.tag, '=', w.value); }
  // 2. simple process model
  const fill = (state['Pump1.Run'] ? 2 : -0.5) * (state['Limit.Power'] / 100) * (state['Valve.Open'] ? 0.5 : 1);
  state['Tank.Level'] = Math.max(0, Math.min(100, +(state['Tank.Level'] + fill).toFixed(2)));
  state['Temp'] = +(state['Temp'] + (state['Setpoint.Temp'] - state['Temp']) * 0.1 + (Math.random() - 0.5) * 0.4).toFixed(2);
  state['Pump1.Fault'] = state['Temp'] > 85;
  state['Status.Text'] = state['Pump1.Fault'] ? 'Авария' : state['Pump1.Run'] ? 'Работа' : 'Ожидание';
  // 3. publish
  await fetch(BASE + '/api/values', { method: 'POST', headers: H, body: JSON.stringify(state) });
}

setInterval(() => step().catch((e) => console.error('bridge unreachable:', e.message)), 500);
console.log('PLC simulator -> ' + BASE);
