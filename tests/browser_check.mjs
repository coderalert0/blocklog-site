// Headless render and accessibility check for the built site.
//
//   npm install --no-save axe-core        (once; or point AXE_PATH at any axe.min.js)
//   node tests/browser_check.mjs          (needs Google Chrome; CHROME=/path/to/chrome to override)
//
// Serves the repo root at the site's GitHub Pages prefix, opens each page in headless Chrome over the DevTools protocol
// (Node's built-in WebSocket, no packages), fails on JavaScript errors, runs each page's scenario (typing into the tools
// and reading the answers), and runs axe-core's WCAG 2 A/AA rules on the page. Exit code 1 on any failure.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { PREFIX, PAGES } from './browser_scenarios.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const AXE = process.env.AXE_PATH || join(ROOT, 'node_modules/axe-core/axe.min.js');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.txt': 'text/plain', '.xml': 'application/xml', '.md': 'text/markdown' };

const server = createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!path.startsWith(PREFIX)) { res.writeHead(404); return res.end(); }
  let file = join(ROOT, path.slice(PREFIX.length));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end(readFileSync(join(ROOT, '404.html'))); }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}${PREFIX}`;

const profile = mkdtempSync(join(tmpdir(), 'site-check-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
  '--no-default-browser-check', '--disable-gpu', '--window-size=1280,1000', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let wsUrl = null;
chrome.stderr.on('data', (d) => { const m = /DevTools listening on (ws:\/\/\S+)/.exec(String(d)); if (m) wsUrl = m[1]; });
for (let i = 0; i < 100 && !wsUrl; i++) await sleep(100);
if (!wsUrl) { console.error('Chrome did not start'); process.exit(2); }

const ws = new WebSocket(wsUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let nextId = 1;
const pending = new Map();
const listeners = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { const { resolve: ok, reject } = pending.get(msg.id); pending.delete(msg.id); msg.error ? reject(new Error(msg.error.message)) : ok(msg.result); }
  else listeners.forEach((l) => l(msg));
};
const send = (method, params = {}, sessionId) => new Promise((ok, reject) => {
  const id = nextId++;
  pending.set(id, { resolve: ok, reject });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});

const axeSource = existsSync(AXE) ? readFileSync(AXE, 'utf8') : null;
if (!axeSource) console.log(`(axe-core not found at ${AXE}: accessibility rules skipped)`);
let failures = 0;

for (const pageSpec of PAGES) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const errors = [];
  const onMsg = (m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon|basemap\.nationalmap\.gov/.test(m.params.entry.url || '')) {
      errors.push(`${m.params.entry.text} ${m.params.entry.url || ''}`);
    }
  };
  listeners.push(onMsg);
  await send('Runtime.enable', {}, sessionId);
  await send('Log.enable', {}, sessionId);
  await send('Page.enable', {}, sessionId);
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const click = async (x, y) => {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }, sessionId);
    }
  };
  if (pageSpec.width) await send('Emulation.setDeviceMetricsOverride', { width: pageSpec.width, height: 900, deviceScaleFactor: 1, mobile: pageSpec.width < 600 }, sessionId);
  await send('Page.navigate', { url: origin + pageSpec.path }, sessionId);
  for (let i = 0; i < 100; i++) { if ((await evaluate('document.readyState')) === 'complete') break; await sleep(100); }
  await sleep(300);
  const problems = [];
  try {
    const h1 = await evaluate('document.querySelectorAll("h1").length');
    if (h1 !== 1) problems.push(`${h1} h1 elements`);
    const overflow = await evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    if (overflow > 1) problems.push(`page scrolls sideways by ${overflow}px`);
    if (pageSpec.run) await pageSpec.run({ evaluate, click, sleep, expect: (cond, what) => { if (!cond) problems.push(what); } });
  } catch (e) { problems.push(`scenario threw: ${e.message}`); }
  if (axeSource) {
    await evaluate(axeSource + ';0');
    const result = await evaluate(`axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
      .then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map(n => n.target.join(' ')) })))`);
    for (const v of result) {
      if ((pageSpec.allow || []).includes(v.id)) continue;
      problems.push(`axe ${v.id} (${v.impact}): ${v.help} at ${v.nodes.join(', ')}`);
    }
  }
  problems.push(...errors.map((e) => `console: ${e}`));
  listeners.splice(listeners.indexOf(onMsg), 1);
  await send('Target.closeTarget', { targetId });
  if (problems.length) { failures++; console.log(`FAIL ${pageSpec.path}${pageSpec.width ? ` @${pageSpec.width}px` : ''}`); problems.forEach((p) => console.log(`   - ${p}`)); }
  else console.log(`ok   ${pageSpec.path}${pageSpec.width ? ` @${pageSpec.width}px` : ''}${pageSpec.run ? ' (scenario passed)' : ''}`);
}

ws.close();
chrome.kill();
server.close();
await sleep(300);
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Chrome may still be closing; the OS cleans temp */ }
console.log(failures ? `${failures} page(s) failed` : `all ${PAGES.length} page checks passed`);
process.exit(failures ? 1 : 0);
