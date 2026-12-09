#!/usr/bin/env node
/* Local bridge between the dashboard and other programs. Zero dependencies (Node 18+).
 *
 *   node server.js            -> http://127.0.0.1:8080  (editor: /, viewer: /view.html)
 *
 * Other programs talk to it over plain HTTP:
 *   GET  /api/values          current values              (open)
 *   POST /api/values          push values from a program  (token)  {"Tank.Level": 42} or {"values":[{tag,value,quality}]}
 *   POST /api/write           dashboard write request     (token)  {"tag","value"}; checked against the panel's tags
 *   GET  /api/writes          drain queued write requests (token)  -> {"writes":[{tag,value,ts}]}
 *   GET  /api/panel           saved panel JSON            (open)
 *   POST /api/panel           save panel JSON             (token)
 *
 * Env: HOST (default 127.0.0.1), PORT (8080), CL_WRITE_TOKEN (default "crab" - CHANGE IT), CL_CORS (default "*"). */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = +process.env.PORT || 8080;
const TOKEN = process.env.CL_WRITE_TOKEN || 'crab';
const CORS = process.env.CL_CORS || '*';
const ROOT = __dirname;
const PANEL_FILE = path.join(ROOT, 'data', 'panel.json');

const values = new Map(); // tag -> {value, quality}
let writes = [];
const MAX_WRITES = 1000;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
};
const BLOCKED = new Set(['server.js', 'package.json']);

function send(res, code, body, type) {
  const headers = {
    'Access-Control-Allow-Origin': CORS,
    'Access-Control-Allow-Headers': 'content-type, x-write-token, authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Cache-Control': 'no-store',
  };
  if (typeof body === 'object' && !Buffer.isBuffer(body)) { body = JSON.stringify(body); type = 'application/json; charset=utf-8'; }
  if (type) headers['Content-Type'] = type;
  res.writeHead(code, headers);
  res.end(body);
}

function authorized(req) {
  let t = req.headers['x-write-token'] || '';
  const a = req.headers['authorization'] || '';
  if (!t && a.startsWith('Bearer ')) t = a.slice(7);
  const x = Buffer.from(String(t)), y = Buffer.from(TOKEN);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => { n += c.length; if (n > 1e6) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}

function normalize(d) {
  const out = [];
  if (!d) return out;
  const arr = Array.isArray(d) ? d : Array.isArray(d.values) ? d.values : null;
  if (arr) { for (const x of arr) if (x && typeof x.tag === 'string') out.push({ tag: x.tag, value: x.value, quality: x.quality }); return out; }
  const map = d.values && typeof d.values === 'object' ? d.values : d;
  for (const k of Object.keys(map)) {
    if (map === d && (k === 'type' || k === 'cl')) continue;
    const v = map[k];
    out.push(v && typeof v === 'object' && 'value' in v ? { tag: k, value: v.value, quality: v.quality } : { tag: k, value: v });
  }
  return out;
}

function loadPanel() {
  try { return JSON.parse(fs.readFileSync(PANEL_FILE, 'utf8')); } catch (e) { return null; }
}

/** Server-side check of a write request: the browser check is not enough. */
function checkWrite(tag, value) {
  const panel = loadPanel();
  if (!panel) return 'нет сохранённой панели: запись запрещена';
  const t = (panel.tags || []).find((x) => x.name === tag);
  if (!t) return 'неизвестный тег';
  if (!t.writable) return 'тег только для чтения';
  if (t.type === 'bool') return typeof value === 'boolean' ? null : 'ожидается bool';
  if (t.type === 'string') return typeof value === 'string' && value.length <= 4096 ? null : 'ожидается строка (до 4096 символов)';
  if (typeof value !== 'number' || !isFinite(value)) return 'ожидается число';
  if (typeof t.min === 'number' && value < t.min) return 'ниже предела ' + t.min;
  if (typeof t.max === 'number' && value > t.max) return 'выше предела ' + t.max;
  return null;
}

async function api(req, res, url) {
  const p = url.pathname;
  if (p === '/api/values' && req.method === 'GET') {
    return send(res, 200, { values: [...values].map(([tag, v]) => ({ tag, value: v.value, quality: v.quality })) });
  }
  if (p === '/api/panel' && req.method === 'GET') {
    const panel = loadPanel();
    return panel ? send(res, 200, panel) : send(res, 404, { error: 'panel not saved yet' });
  }
  if (!authorized(req)) return send(res, 401, { error: 'bad or missing x-write-token' });
  if (p === '/api/values' && req.method === 'POST') {
    const list = normalize(await readBody(req));
    for (const x of list) values.set(x.tag, { value: x.value, quality: x.quality === 'stale' || x.quality === 'bad' ? x.quality : 'good' });
    return send(res, 200, { ok: true, count: list.length });
  }
  if (p === '/api/write' && req.method === 'POST') {
    const b = await readBody(req);
    const err = typeof b.tag === 'string' ? checkWrite(b.tag, b.value) : 'нет тега';
    if (err) return send(res, 400, { error: err });
    writes.push({ tag: b.tag, value: b.value, ts: Date.now() });
    if (writes.length > MAX_WRITES) writes = writes.slice(-MAX_WRITES);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/writes' && req.method === 'GET') {
    const out = writes; writes = [];
    return send(res, 200, { writes: out });
  }
  if (p === '/api/panel' && req.method === 'POST') {
    const b = await readBody(req);
    if (!b || !Array.isArray(b.tags) || !Array.isArray(b.widgets)) return send(res, 400, { error: 'not a panel' });
    fs.mkdirSync(path.dirname(PANEL_FILE), { recursive: true });
    fs.writeFileSync(PANEL_FILE, JSON.stringify(b, null, 2));
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'unknown endpoint' });
}

function serveStatic(res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  const relOut = path.relative(ROOT, file);
  const top = relOut.split(path.sep)[0];
  if (relOut.startsWith('..') || path.isAbsolute(relOut) || BLOCKED.has(relOut) || top === 'data' || top === 'node_modules' || top.startsWith('.')) {
    return send(res, 404, 'not found', 'text/plain; charset=utf-8');
  }
  const type = MIME[path.extname(file).toLowerCase()];
  if (!type) return send(res, 404, 'not found', 'text/plain; charset=utf-8');
  fs.readFile(file, (err, data) => (err ? send(res, 404, 'not found', 'text/plain; charset=utf-8') : send(res, 200, data, type)));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (url.pathname.startsWith('/api/')) {
    api(req, res, url).catch((e) => send(res, 400, { error: String(e.message || e) }));
  } else if (req.method === 'GET') {
    try { serveStatic(res, url.pathname); } catch (e) { send(res, 400, 'bad request', 'text/plain'); }
  } else send(res, 405, 'method not allowed', 'text/plain');
});

server.listen(PORT, HOST, () => {
  console.log(`CrabLogic Widgets bridge: http://${HOST}:${PORT}/`);
  console.log(`Write token: ${TOKEN === 'crab' ? '"crab" (default - set CL_WRITE_TOKEN)' : '(from CL_WRITE_TOKEN)'}`);
  if (HOST !== '127.0.0.1' && HOST !== 'localhost') console.log('WARNING: listening beyond localhost.');
});
