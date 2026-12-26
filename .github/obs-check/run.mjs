import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

const [, , exe, obsDir, out] = process.argv;
const here = import.meta.dirname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (name, good, extra = '') => console.log(good ? 'PASS' : 'FAIL', name, extra);
const win = (...args) => {
  try {
    const text = execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(here, 'win.ps1'), ...args.map(String)], { encoding: 'utf8' }).trim();
    if (text) console.log(text);
  } catch (e) { console.log('win failed', e.message.slice(0, 300)); }
};
const shot = async (name) => { await sleep(700); win('-do', 'shot', '-file', join(out, `${name}.png`)); };
mkdirSync(out, { recursive: true });

const targets = async (port) => { try { return await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { return []; } };
const cdp = (target, method, params) => new Promise((resolve) => {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const timer = setTimeout(() => { ws.close(); resolve('no answer'); }, 8000);
  ws.onopen = () => ws.send(JSON.stringify({ id: 1, method, params }));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id !== 1) return; clearTimeout(timer); ws.close(); resolve(d.result); };
  ws.onerror = () => { clearTimeout(timer); resolve('socket error'); };
});
const run = async (target, expression) => {
  const r = await cdp(target, 'Runtime.evaluate', { awaitPromise: true, expression, returnByValue: true });
  return r?.result?.value ?? r?.exceptionDetails?.exception?.description ?? r;
};
const until = async (seconds, fn) => { for (let i = 0; i < seconds; i++) { const v = await fn(); if (v) return v; await sleep(1000); } return undefined; };

// The placeholders for StageCam and JWConf.
createServer((req, res) => res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<body style="margin:0;background:#1d1f26;color:#c3c8d8;font:16px Segoe UI;display:grid;place-items:center;height:100vh"><p>Placeholder for ' + (req.url === '/jwconf' ? 'JWConf' : 'StageCam') + '</p>')).listen(8900, '127.0.0.1');

// M3, with its sample congregation.
spawn(exe, ['--remote-debugging-port=9333'], { detached: true, env: { ...process.env, M3_DEMO_MODE: '1' }, stdio: 'ignore' }).unref();
const main = await until(120, async () => (await targets(9333)).find((t) => t.type === 'page' && /media-calendar/.test(t.url)));
ok('M3 started', !!main);
await sleep(5000);
const PINIA = "document.querySelector('#q-app').__vue_app__.config.globalProperties.$pinia";
const PASSWORD = 'sample-password';
await run(main, `Object.assign(${PINIA}._s.get('current-state').currentSettings, {obsPort:'4455',obsPassword:'${PASSWORD}',obsCameraScene:'Stage',obsMediaScene:'Media',obsImageScene:'Media',obsDockPort:'8788',obsDock:true,obsStageAfterFirstLastSong:true}); 1`);
await sleep(2000);
await run(main, `${PINIA}._s.get('current-state').currentSettings.obsEnable = true; ${PINIA}._s.get('current-state').currentSettings.obsDock = true; 1`);
await sleep(2000);
const token = await run(main, `${PINIA}.state.value['app-settings'].obsDockToken`);
const dockUrl = `http://127.0.0.1:8788/${token}/`;
ok('dock page served', (await fetch(dockUrl).catch(() => ({}))).status === 200);

// OBS's settings: the three docks, beside the preview, and its WebSocket server.
const conf = join(obsDir, 'config', 'obs-studio');
mkdirSync(join(conf, 'plugin_config', 'obs-websocket'), { recursive: true });
writeFileSync(join(obsDir, 'portable_mode.txt'), '');
writeFileSync(join(conf, 'plugin_config', 'obs-websocket', 'config.json'), JSON.stringify({ alerts_enabled: false, auth_required: true, first_load: false, server_enabled: true, server_password: PASSWORD, server_port: 4455 }));
const docks = [['M³', dockUrl], ['StageCam', 'http://127.0.0.1:8900/'], ['JWConf', 'http://127.0.0.1:8900/jwconf']].map(([title, url], i) => ({ title, url, uuid: `0000000000000000000000000000000${i}` }));
writeFileSync(join(conf, 'user.ini'), `[General]\nFirstRun=true\nBrowserHWAccel=false\nEnableAutoUpdates=false\n\n[BasicWindow]\nExtraBrowserDocks=${JSON.stringify(docks)}\nDockState=${JSON.parse(readFileSync(join(here, 'docks.json'), 'utf8')).beside}\nPreviewEnabled=true\n`);
const obsExe = join(obsDir, 'bin', '64bit', 'obs64.exe');
spawn(obsExe, ['--portable', '--multi', '--disable-updater', '--disable-shutdown-check', '--disable-missing-files-check', '--remote-debugging-port=9222'], { cwd: join(obsDir, 'bin', '64bit'), detached: true, stdio: 'ignore' }).unref();

// Our own line to OBS, to make sample scenes and to check what it does.
const sha = (t) => createHash('sha256').update(t).digest('base64');
let obs; const waiting = new Map(); const events = [];
const connect = () => new Promise((resolve) => {
  const ws = new WebSocket('ws://127.0.0.1:4455', 'obswebsocket.json');
  ws.onerror = () => resolve(null);
  ws.onmessage = (m) => {
    const { d, op } = JSON.parse(m.data);
    if (op === 0) ws.send(JSON.stringify({ d: { authentication: sha(sha(PASSWORD + d.authentication.salt) + d.authentication.challenge), rpcVersion: 1 }, op: 1 }));
    if (op === 2) resolve(ws);
    if (op === 5) events.push(d.eventType);
    if (op === 7) { waiting.get(d.requestId)?.(d); waiting.delete(d.requestId); }
  };
});
obs = await until(60, connect);
ok('real OBS started', !!obs);
if (!obs) { win('-do', 'list'); await shot('0-no-obs'); process.exit(0); }
let n = 0;
const call = (requestType, requestData = {}) => new Promise((resolve) => { const requestId = String(n++); waiting.set(requestId, (d) => { if (!d.requestStatus.result && d.requestStatus.code !== 207) console.log(requestType, 'refused', d.requestStatus.code, d.requestStatus.comment ?? ''); resolve(d); }); obs.send(JSON.stringify({ d: { requestData, requestId, requestType }, op: 6 })); });
await until(30, async () => (await call('GetSceneList')).requestStatus.result);
const version = (await call('GetVersion')).responseData; console.log('OBS', version.obsVersion, 'websocket', version.obsWebSocketVersion);
await call('SetVideoSettings', { baseHeight: 1080, baseWidth: 1920, fpsDenominator: 1, fpsNumerator: 30, outputHeight: 720, outputWidth: 1280 });
const colors = { Audience: 0xff6b4a2f, Chairman: 0xff7a5a28, 'Hall wide': 0xff4c6b2f, Lectern: 0xff2f5f7a, Media: 0xff6b2b5a, Reader: 0xff5a3f7a, Stage: 0xff286832, Table: 0xff3a6f68 };
const first = (await call('GetSceneList')).responseData.currentProgramSceneName;
for (const [name, color] of Object.entries(colors)) {
  await call('CreateScene', { sceneName: name });
  await call('CreateInput', { inputKind: 'color_source_v3', inputName: `${name} color`, inputSettings: { color, height: 1080, width: 1920 }, sceneName: name });
  const text = await call('CreateInput', { inputKind: 'text_gdiplus_v3', inputName: `${name} text`, inputSettings: { font: { face: 'Segoe UI', size: 220, style: 'Bold' }, text: name }, sceneName: name });
  if (text.responseData) await call('SetSceneItemTransform', { sceneItemId: text.responseData.sceneItemId, sceneItemTransform: { alignment: 0, positionX: 960, positionY: 540 }, sceneName: name });
  if (name === 'Audience') await call('CreateInput', { inputKind: 'ffmpeg_source', inputName: 'Hall microphones', inputSettings: { is_local_file: true, local_file: join(out, 'tone.wav').replaceAll('\\', '/'), looping: true }, sceneName: name });
  else await call('CreateSceneItem', { sceneName: name, sourceName: 'Hall microphones' });
}
await call('SetCurrentProgramScene', { sceneName: 'Stage' });
await call('RemoveScene', { sceneName: first });
await call('SetRecordDirectory', { recordDirectory: out });
await run(main, `${PINIA}._s.get('current-state').currentSettings.obsEnable = false; 1`); await sleep(1500);
await run(main, `${PINIA}._s.get('current-state').currentSettings.obsEnable = true; 1`);
ok('M3 connected to OBS', await until(40, async () => (await run(main, `${PINIA}.state.value['obs-state'].obsConnectionState`)) === 'connected'));

// Shots for the parts, as set in the dock.
const send = (command) => fetch(`${dockUrl}command`, { body: JSON.stringify(command), headers: { 'Content-Type': 'application/json' }, method: 'POST' }).then((r) => r.status);
await send({ scene: 'Chairman', type: 'set-chairman' }); await send({ scene: 'Hall wide', type: 'set-transition' });
for (const [part, scenes] of Object.entries({ 'ayfm-1': ['Table'], 'bible-reading': ['Reader'], cbs: ['Table', 'Reader'], gems: ['Lectern', 'Audience'], 'public-talk': ['Lectern'], treasures: ['Lectern'], wt: ['Table', 'Reader'] })) await send({ part, scenes, type: 'set-part' });
await sleep(1500);
win('-do', 'list');
win('-do', 'move', '-name', '^OBS ', '-x', '-7', '-y', '0', '-w', '1934', '-h', '547');
win('-do', 'hide', '-name', '^Media Player');
win('-do', 'hide', '-name', 'hosted-compute-agent');
win('-do', 'move', '-name', '^Meeting media - M', '-x', '0', '-y', '540', '-w', '1920', '-h', '500');

// OBS keeps its own error page if M3 wasn't ready when it loaded the dock: as "Reload" in its menu.
const failed = (await targets(9222)).find((t) => t.url.startsWith('data:'));
if (failed) { console.log('dock had not loaded, reloading it'); await cdp(failed, 'Page.navigate', { url: dockUrl }); }
await sleep(3000); await shot('1-obs-and-m3');
const dock = await until(10, async () => (await targets(9222)).find((t) => t.url.startsWith(dockUrl)));
ok('M3 dock open inside OBS', !!dock, (await targets(9222)).map((t) => t.url.replace(token, '<secret>')).join(' '));
const program = async () => (await call('GetCurrentProgramScene')).responseData.currentProgramSceneName;
if (dock) {
  console.log('browser', await run(dock, 'navigator.userAgent'), 'size', await run(dock, "innerWidth + 'x' + innerHeight + ' ' + document.body.className"));
  // A press as OBS's browser sees one from the mouse.
  const press = async (selector) => {
    const at = await run(dock, `(() => { const b = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect(); return b && { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
    if (!at?.x) { console.log('not there', selector); return; }
    for (const type of ['mousePressed', 'mouseReleased']) await cdp(dock, 'Input.dispatchMouseEvent', { button: 'left', clickCount: 1, type, ...at });
    await sleep(1500);
  };
  const wanted = await run(dock, "document.querySelector('#next-shot').lastChild.textContent");
  await press('#next-shot'); ok('Next switches the scene', (await program()) === wanted, `${wanted} / ${await program()}`);
  for (let i = 0; i < 6; i++) {
    const next = await run(dock, "document.querySelector('#next-shot').lastChild.textContent");
    await press('#next-shot'); await sleep(700);
    ok('Next again', (await program()) === next, `${next} / ${await program()} / asks: ${await run(dock, "document.querySelector('#notice')?.textContent ?? ''")}`);
  }
  await run(dock, "[...document.querySelectorAll('[data-part=\"treasures\"] .shots .scene')].find((b) => /Lectern/.test(b.textContent))?.setAttribute('id', 'lectern'); document.querySelector('#lectern')?.scrollIntoView({ block: 'center' }); 1");
  await press('#lectern'); await sleep(700); ok('a click on a shot switches the scene', (await program()) === 'Lectern', await program());
  ok('volume level', /-\d+ dB/.test(await run(dock, "document.querySelector('#meter').title")), await run(dock, "document.querySelector('#meter').title"));
  await press('#recording'); await shot('2-record-asks');
  await press('#noticeActions button'); await sleep(2500);
  ok('Record starts', (await call('GetRecordStatus')).responseData.outputActive && (await run(dock, "document.querySelector('#recording').classList.contains('on')")));
  await shot('3-recording');
  await press('#recording'); await press('#noticeActions button'); await sleep(2500);
  ok('Record stops', !(await call('GetRecordStatus')).responseData.outputActive && !(await run(dock, "document.querySelector('#recording').classList.contains('on')")));
  console.log('recorded', readdirSync(out).filter((f) => /\.(mkv|mp4|mov)$/.test(f)).join());
  await press('#tabs button:nth-child(2)'); await shot('4-all-scenes'); await press('#tabs button');
  await press('[data-part] .add'); await shot('5-add-a-shot'); await press('#modalClose');
}
win('-do', 'list');
// The screenshots, in the log.
for (const f of readdirSync(out).filter((name) => name.endsWith('.png'))) {
  const text = readFileSync(join(out, f)).toString('base64');
  for (let at = 0; at < text.length; at += 20000) console.log(`IMG|${f}|${text.slice(at, at + 20000)}`);
}
const logs = join(conf, 'logs');
if (existsSync(logs)) for (const f of readdirSync(logs)) console.log(readFileSync(join(logs, f), 'utf8').split('\n').filter((l) => /adapter|browser|error|fail|warn/i.test(l) && !/secret|password/i.test(l)).slice(0, 30).join('\n').replaceAll(token, '<secret>'));
process.exit(0);
