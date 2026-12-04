#!/usr/bin/env node
// Headless smoke runner: drives the real page (real modules, real rendering)
// in headless Chrome over the DevTools protocol. No screenshots; all checks
// are DOM/canvas-state and console based.
//
// Usage: node scripts/smoke-run.mjs <scenario.js> [port]
//   <scenario.js> must evaluate to an async function () => result-object,
//   executed inside the page with window.__bbDebug bound.

import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const scenarioPath = process.argv[2];
if (!scenarioPath) {
  console.error('usage: node scripts/smoke-run.mjs <scenario.js>');
  process.exit(2);
}
const scenarioSrc = readFileSync(scenarioPath, 'utf8');

const PORT = Number(process.argv[3] || 8080);
const DBG = 9223;

// --- http server for the game ---
const server = spawn('python3', ['-m', 'http.server', String(PORT)], {
  cwd: new URL('..', import.meta.url).pathname,
  stdio: 'ignore',
});
await sleep(300);

// --- headless chrome ---
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const profileDir = mkdtempSync(join(tmpdir(), 'bb-smoke-'));
const chrome = spawn('google-chrome', [
  '--headless=new',
  '--disable-gpu',
  `--remote-debugging-port=${DBG}`,
  '--no-first-run',
  '--no-default-browser-check',
  `--user-data-dir=${profileDir}`,
  'about:blank',
], { stdio: 'ignore' });

let ws;
const consoleErrors = [];
try {
  // find the page target
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(150);
    try {
      const res = await fetch(`http://127.0.0.1:${DBG}/json/list`);
      const list = await res.json();
      target = list.find((t) => t.type === 'page');
    } catch { /* chrome not up yet */ }
  }
  if (!target) throw new Error('no CDP page target');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });

  let msgId = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
    if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) {
      consoleErrors.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
    if (m.method === 'Runtime.exceptionThrown') {
      consoleErrors.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    }
  };
  const send = (method, params = {}) => new Promise((res) => {
    const id = ++msgId;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(1000); // let chrome finish the initial about:blank load

  // wait for the static server to answer before navigating
  let serverUp = false;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/index.html`);
      if (r.ok) { serverUp = true; break; }
    } catch { /* not up yet */ }
    await sleep(150);
  }
  if (!serverUp) throw new Error('static server never answered on 127.0.0.1:' + PORT);

  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?debug` });
  await sleep(1500);
  let booted = false;
  let lastType = 'unknown';
  for (let i = 0; i < 60 && !booted; i++) {
    if (i === 10) {
      // navigation may have been dropped during startup; retry it once
      await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/?debug` });
    }
    await sleep(200);
    const r = await send('Runtime.evaluate', {
      expression: 'typeof window.__bbDebug',
      returnByValue: true,
    });
    lastType = r.result?.result?.value ?? 'eval-error';
    booted = lastType === 'object';
  }
  if (!booted) {
    const loc = await send('Runtime.evaluate', { expression: 'location.href', returnByValue: true });
    const logsDump = await send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
    throw new Error(`page never exposed the debug hook (typeof=${lastType}; loc=${loc.result?.result?.value}; ready=${logsDump.result?.result?.value})`);
  }
  await sleep(200);

  const expr = `(async () => { const __dbg = window.__bbDebug; if (!__dbg) throw new Error('debug hook missing'); return (${scenarioSrc})(); })()`;
  const evalRes = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });

  if (evalRes.result?.exceptionDetails) {
    console.error('scenario threw:', JSON.stringify(evalRes.result.exceptionDetails, null, 2));
    process.exitCode = 1;
  } else if (evalRes.result?.result?.type !== 'object') {
    console.error('unexpected result:', JSON.stringify(evalRes));
    process.exitCode = 1;
  } else {
    const { result } = evalRes.result;
    if (result.subtype === 'error') {
      console.error('page error:', result.description);
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify(result.value, null, 2));
      process.exitCode = result.value && result.value.ok === false ? 1 : 0;
    }
  }
} catch (err) {
  console.error('smoke runner error:', err.message);
  process.exitCode = 1;
} finally {
  if (consoleErrors.length) {
    console.error('console errors/warnings from page:');
    for (const e of consoleErrors) console.error('  ' + e);
    process.exitCode = 1;
  }
  try { ws?.close(); } catch {}
  chrome.kill();
  server.kill();
  spawnSync('rm', ['-rf', profileDir]);
}

