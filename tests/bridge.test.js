'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const HOST = '127.0.0.1';
const TOKEN = 'testtoken';

function canBindPort(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => resolve(false));
    srv.listen(port, HOST, () => {
      srv.close(() => resolve(true));
    });
  });
}

async function getFreePort(min = 18000, max = 18999) {
  const span = max - min + 1;
  const start = Math.floor(Math.random() * span);
  for (let i = 0; i < span; i++) {
    const port = min + ((start + i) % span);
    if (await canBindPort(port)) return port;
  }
  throw new Error(`No free port found in range ${min}-${max}`);
}

function rawHttpRequest(port, method, rawPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: HOST, port, method, path: rawPath, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

describe('CrabLogic Widgets bridge', () => {
  let port;
  let baseUrl;
  let child;
  let backupDir = null;

  async function apiFetch(pathname, { method = 'GET', token, body } = {}) {
    const headers = {};
    if (token !== undefined) headers['x-write-token'] = token;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(`${baseUrl}${pathname}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    if (text && (res.headers.get('content-type') || '').includes('application/json')) {
      json = JSON.parse(text);
    }
    return { status: res.status, headers: res.headers, text, json };
  }

  before(async () => {
    if (fs.existsSync(DATA_DIR)) {
      backupDir = path.join(ROOT, `.data-backup-${process.pid}-${Date.now()}`);
      fs.renameSync(DATA_DIR, backupDir);
    }

    port = await getFreePort(18000, 18999);
    baseUrl = `http://${HOST}:${port}`;

    child = spawn(process.execPath, ['server.js'], {
      cwd: ROOT,
      env: {
        ...process.env,
        HOST,
        PORT: String(port),
        CL_WRITE_TOKEN: TOKEN,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    await new Promise((resolve, reject) => {
      let stdout = '';
      let stderr = '';
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Server startup timeout.\nstdout: ${stdout}\nstderr: ${stderr}`));
      }, 5000);

      function cleanup() {
        clearTimeout(timer);
        child.stdout.off('data', onStdout);
        child.stderr.off('data', onStderr);
        child.off('exit', onExit);
        child.off('error', onError);
      }

      function onStdout(chunk) {
        stdout += chunk.toString('utf8');
        if (stdout.includes('CrabLogic Widgets bridge')) {
          cleanup();
          resolve();
        }
      }

      function onStderr(chunk) {
        stderr += chunk.toString('utf8');
      }

      function onExit(code, signal) {
        cleanup();
        reject(new Error(`Server exited early (code=${code}, signal=${signal}).\nstdout: ${stdout}\nstderr: ${stderr}`));
      }

      function onError(err) {
        cleanup();
        reject(err);
      }

      child.stdout.on('data', onStdout);
      child.stderr.on('data', onStderr);
      child.once('exit', onExit);
      child.once('error', onError);
    });
  });

  after(async () => {
    if (child && child.exitCode === null && child.signalCode === null) {
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          try { child.kill('SIGKILL'); } catch {}
          resolve();
        }, 3000);
        child.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
        child.kill();
      });
    }

    if (fs.existsSync(DATA_DIR)) {
      fs.rmSync(DATA_DIR, { recursive: true, force: true });
    }
    if (backupDir && fs.existsSync(backupDir)) {
      fs.renameSync(backupDir, DATA_DIR);
    }
  });

  it('1. POST /api/values requires token; GET /api/values is open', async () => {
    const noToken = await apiFetch('/api/values', { method: 'POST', body: { A: 1 } });
    assert.equal(noToken.status, 401);

    const badToken = await apiFetch('/api/values', { method: 'POST', token: 'wrong', body: { A: 1 } });
    assert.equal(badToken.status, 401);

    const openGet = await apiFetch('/api/values');
    assert.equal(openGet.status, 200);
    assert.deepEqual(openGet.json, { values: [] });
  });

  it('2. POST /api/values accepts map and values-array forms and GET /api/values returns them', async () => {
    const mapRes = await apiFetch('/api/values', {
      method: 'POST',
      token: TOKEN,
      body: { A: 1 },
    });
    assert.equal(mapRes.status, 200);
    assert.equal(mapRes.json.ok, true);
    assert.equal(mapRes.json.count, 1);

    const arrRes = await apiFetch('/api/values', {
      method: 'POST',
      token: TOKEN,
      body: { values: [{ tag: 'B', value: 42, quality: 'stale' }] },
    });
    assert.equal(arrRes.status, 200);
    assert.equal(arrRes.json.ok, true);
    assert.equal(arrRes.json.count, 1);

    const getRes = await apiFetch('/api/values');
    assert.equal(getRes.status, 200);
    const byTag = new Map(getRes.json.values.map((v) => [v.tag, v]));
    assert.deepEqual(byTag.get('A'), { tag: 'A', value: 1, quality: 'good' });
    assert.deepEqual(byTag.get('B'), { tag: 'B', value: 42, quality: 'stale' });
  });

  it('3. POST /api/write checks saved panel and validates tag rules', async () => {
    const noPanel = await apiFetch('/api/write', {
      method: 'POST',
      token: TOKEN,
      body: { tag: 'B', value: true },
    });
    assert.equal(noPanel.status, 400);

    const panel = {
      tags: [
        { name: 'B', type: 'bool', writable: true },
        { name: 'N', type: 'number', writable: true, min: 0, max: 10 },
        { name: 'S', type: 'string', writable: true },
        { name: 'R', type: 'number', writable: false },
      ],
      widgets: [],
    };
    const saveRes = await apiFetch('/api/panel', {
      method: 'POST',
      token: TOKEN,
      body: panel,
    });
    assert.equal(saveRes.status, 200);
    assert.equal(saveRes.json.ok, true);

    const okBool = await apiFetch('/api/write', {
      method: 'POST',
      token: TOKEN,
      body: { tag: 'B', value: true },
    });
    assert.equal(okBool.status, 200);

    const okNum = await apiFetch('/api/write', {
      method: 'POST',
      token: TOKEN,
      body: { tag: 'N', value: 5 },
    });
    assert.equal(okNum.status, 200);

    const aboveMax = await apiFetch('/api/write', {
      method: 'POST',
      token: TOKEN,
      body: { tag: 'N', value: 11 },
    });
    assert.equal(aboveMax.status, 400);

    const belowMin = await apiFetch('/api/write', {
      method: 'POST',
      token: TOKEN,
      body: { tag: 'N', value: -1 },
    });
    assert.equal(belowMin.status, 400);

    const readOnly = await apiFetch('/api/write', {
      method: 'POST',
      token: TOKEN,
      body: { tag: 'R', value: 1 },
    });
    assert.equal(readOnly.status, 400);

    const unknownTag = await apiFetch('/api/write', {
      method: 'POST',
      token: TOKEN,
      body: { tag: 'UNKNOWN', value: 1 },
    });
    assert.equal(unknownTag.status, 400);

    const badBool = await apiFetch('/api/write', {
      method: 'POST',
      token: TOKEN,
      body: { tag: 'B', value: 1 },
    });
    assert.equal(badBool.status, 400);

    const okStr = await apiFetch('/api/write', {
      method: 'POST',
      token: TOKEN,
      body: { tag: 'S', value: 'hello' },
    });
    assert.equal(okStr.status, 200);

    const badStr = await apiFetch('/api/write', {
      method: 'POST',
      token: TOKEN,
      body: { tag: 'S', value: 123 },
    });
    assert.equal(badStr.status, 400);
  });

  it('4. GET /api/writes requires token, returns queued writes, and drains queue', async () => {
    const noToken = await apiFetch('/api/writes');
    assert.equal(noToken.status, 401);

    const first = await apiFetch('/api/writes', { token: TOKEN });
    assert.equal(first.status, 200);
    assert.equal(first.json.writes.length, 3);
    assert.equal(first.json.writes[0].tag, 'B');
    assert.equal(first.json.writes[0].value, true);
    assert.equal(typeof first.json.writes[0].ts, 'number');
    assert.equal(first.json.writes[1].tag, 'N');
    assert.equal(first.json.writes[1].value, 5);
    assert.equal(typeof first.json.writes[1].ts, 'number');
    assert.equal(first.json.writes[2].tag, 'S');
    assert.equal(first.json.writes[2].value, 'hello');

    const second = await apiFetch('/api/writes', { token: TOKEN });
    assert.equal(second.status, 200);
    assert.deepEqual(second.json, { writes: [] });
  });

  it('5. GET /api/panel returns saved panel; POST /api/panel rejects invalid shape', async () => {
    const getPanel = await apiFetch('/api/panel');
    assert.equal(getPanel.status, 200);
    assert.equal(Array.isArray(getPanel.json.tags), true);
    assert.equal(getPanel.json.tags.length, 4);
    assert.deepEqual(getPanel.json.widgets, []);

    const badPanel = await apiFetch('/api/panel', {
      method: 'POST',
      token: TOKEN,
      body: { tags: 'not-an-array', widgets: [] },
    });
    assert.equal(badPanel.status, 400);
  });

  it('6. Static serving and path traversal / blocked files', async () => {
    const rootRes = await apiFetch('/');
    assert.equal(rootRes.status, 200);
    assert.match(rootRes.headers.get('content-type') || '', /text\/html/i);

    const coreRes = await apiFetch('/src/core.js');
    assert.equal(coreRes.status, 200);

    const serverRes = await apiFetch('/server.js');
    assert.equal(serverRes.status, 404);

    const panelFileRes = await apiFetch('/data/panel.json');
    assert.equal(panelFileRes.status, 404);

    const pkgRes = await apiFetch('/package.json');
    assert.equal(pkgRes.status, 404);

    const trav1 = await rawHttpRequest(port, 'GET', '/..%2fserver.js');
    assert.equal(trav1.status, 404);

    const trav2 = await rawHttpRequest(port, 'GET', '/%2e%2e/%2e%2e/windows/win.ini');
    assert.equal(trav2.status, 404);
  });

  it('7. OPTIONS /api/write returns 204 with access-control-allow-origin', async () => {
    const res = await apiFetch('/api/write', { method: 'OPTIONS' });
    assert.equal(res.status, 204);
    assert.ok(res.headers.get('access-control-allow-origin'));
  });
});
