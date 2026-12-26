import { spawn, execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const exe = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const data = join(dirname(exe), 'Meeting Media Manager - User Data');
const count = (dir) => {
  try {
    return readdirSync(dir, { recursive: true }).length;
  } catch {
    return 0;
  }
};
// The process that runs from the unpacked folder tells where that is.
const processes = () => {
  try {
    const out = execSync(
      `powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name like 'Meeting Media%' or Name like 'm3-portable%' or Name like 'meeting-media%'\\" | Select-Object ProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress"`,
      { encoding: 'utf8' },
    );
    const list = JSON.parse(out || '[]');
    return Array.isArray(list) ? list : [list];
  } catch (e) {
    console.log('processes failed', e.message.slice(0, 200));
    return [];
  }
};
const report = (title) => {
  const list = processes();
  const app = list.filter((p) => p.ExecutablePath && !p.ExecutablePath.includes('m3-portable'));
  const dirs = [...new Set(app.map((p) => dirname(p.ExecutablePath)))];
  console.log(`\n=== ${title}`);
  console.log('processes', list.length, 'of the app', app.length, 'gpu', app.filter((p) => /type=gpu/.test(p.CommandLine ?? '')).length);
  for (const d of dirs) {
    console.log('unpacked in', d.replace(tmpdir(), '<temp>'), 'files', count(d), 'missing', ['resources/app.asar', 'libGLESv2.dll', 'libEGL.dll', 'd3dcompiler_47.dll', 'vk_swiftshader.dll', 'ffmpeg.dll', 'resources.pak', 'locales/en-US.pak'].filter((f) => !existsSync(join(d, f))).join() || 'nothing');
  }
};
const start = () => {
  const p = spawn(exe, ['--remote-debugging-port=9333'], { detached: true, env: { ...process.env, M3_DEMO_MODE: '1' }, stdio: 'ignore' });
  p.on('exit', (code) => console.log('  (a portable starter ended with', code, ')'));
  p.unref();
};
const pages = async () => {
  try {
    return (await (await fetch('http://127.0.0.1:9333/json')).json()).filter((t) => t.type === 'page');
  } catch {
    return [];
  }
};
const waitForMain = async (seconds) => {
  for (let i = 0; i < seconds; i++) {
    const main = (await pages()).find((t) => /#\/(media-calendar|settings)/.test(t.url));
    if (main) return main;
    await sleep(1000);
  }
  return undefined;
};
const evaluate = (target, expression) =>
  new Promise((resolve) => {
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    const timer = setTimeout(() => { ws.close(); resolve('no answer'); }, 8000);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { awaitPromise: true, expression, returnByValue: true } }));
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id !== 1) return; clearTimeout(timer); ws.close(); resolve(JSON.stringify(d.result?.result?.value ?? d.result?.exceptionDetails?.exception?.description ?? d.result)); };
    ws.onerror = () => { clearTimeout(timer); resolve('socket error'); };
  });
// A page that isn't loaded yet needs its files.
const openSettings = async (main) => {
  await evaluate(main, "location.hash = '#/settings'; 1");
  await sleep(4000);
  return evaluate(main, "location.hash + ' | ' + document.body.innerText.slice(0, 120).replace(/\\n/g, ' ')");
};
const logs = () => {
  const folder = join(data, 'logs');
  if (!existsSync(folder)) return console.log('no logs');
  for (const f of readdirSync(folder)) {
    const lines = readFileSync(join(folder, f), 'utf8').split('\n');
    const bad = lines.filter((l) => / (ERROR|WARN) |crash|Graphics mode|gone/i.test(l) && !/mediaFetching/.test(l));
    console.log(`--- ${f} (${lines.length} lines)\n${bad.slice(0, 25).map((l) => l.slice(0, 260)).join('\n')}`);
  }
  const gpu = join(data, 'gpu-diagnostics.json');
  if (existsSync(gpu)) console.log('gpu snapshots', JSON.parse(readFileSync(gpu, 'utf8')).map((s) => s.trigger ?? s.reason ?? Object.values(s)[0]).join(' / ').slice(0, 600));
};

start();
let main = await waitForMain(120);
await sleep(5000);
report(`started: ${main ? 'main window there' : 'NO main window'}`);

console.log('\n--- opening the program a second time while it runs');
start();
await sleep(15000); report('15 s after the second start');
main = await waitForMain(5);
if (main) console.log('settings page:', await openSettings(main));


const PINIA = "document.querySelector('#q-app').__vue_app__.config.globalProperties.$pinia";
console.log('\n--- dock switched on');
if (main) {
  console.log('dock', await evaluate(main, `(() => { const s = ${PINIA}._s.get('current-state').currentSettings; s.obsEnable = true; s.obsPort = '4455'; s.obsPassword = 'x'; s.obsDock = true; return [s.obsDock, s.obsDockPort]; })()`));
  await sleep(6000);
  try { const r = await fetch('http://127.0.0.1:8788/'); console.log('dock server answers', r.status); } catch (e) { console.log('dock server: no answer', e.cause?.code); }
  report('dock on');
}
for (const n of [1, 2]) {
  const gpu = processes().find((p) => /type=gpu/.test(p.CommandLine ?? ''));
  console.log(`\n--- graphics process ended by force, time ${n}: ${gpu ? 'done' : 'there is none'}`);
  if (gpu) try { execSync(`taskkill /F /PID ${gpu.ProcessId}`, { stdio: 'ignore' }); } catch { /* gone */ }
  await sleep(8000);
  report(`8 s after that`);
}
await sleep(15000);
report('15 s later');
main = await waitForMain(20);
console.log(main ? `settings page: ${await openSettings(main)}` : 'NO main window');
if (main) {
  console.log('\n--- restarted from within M3', await evaluate(main, 'window.electronApi.relaunchApp(); 1'));
  await sleep(25000);
  report('25 s after the restart');
  main = await waitForMain(20);
  console.log(main ? `settings page: ${await openSettings(main)}` : 'NO main window after the restart');
}
logs();
process.exit(0);
