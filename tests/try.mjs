// Runs shell lines in the guest and prints what they print, to try things out for a lesson:
//   node tests/try.mjs FILE.sh [SCENE.mjs]     SCENE.mjs exports a scene (site/scene.mjs), which is set up first
// Needs `python3 build.py` first. Each line runs in the machine itself: use `on HOST '…'`.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import { sceneScript } from '../site/scene.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [file, scene] = process.argv.slice(2), machine = new URL('../site/machine/', import.meta.url).pathname;
const page = `<!doctype html><script src="libv86.js"></script><script>
window.serial = '';
(async () => {
  const state = await new Response((await fetch('lab.bin.gz')).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  window.emulator = new V86({wasm_path: 'v86.wasm', memory_size: 128 << 20, vga_memory_size: 2 << 20, autostart: true, disable_keyboard: true, disable_mouse: true,
    bios: {url: 'seabios.bin'}, vga_bios: {url: 'vgabios.bin'}, initial_state: {buffer: state}});
  emulator.add_listener('serial0-output-byte', b => { serial += String.fromCharCode(b); });
  emulator.add_listener('emulator-ready', () => { window.ready = true; });
})();
</script>`;
const server = http.createServer((q, r) => {
  const name = new URL(q.url, 'http://x').pathname.slice(1);
  if (!name) { r.writeHead(200, {'Content-Type': 'text/html'}); return r.end(page); }
  if (!fs.existsSync(machine + name)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': name.endsWith('.js') ? 'text/javascript' : name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'});
  fs.createReadStream(machine + name).pipe(r);
}).listen(0);
const browser = await chromium.launch(process.env.CHROMIUM ? {executablePath: process.env.CHROMIUM} : {}), tab = await browser.newPage();
await tab.goto(`http://localhost:${server.address().port}/`);
await tab.waitForFunction(() => window.ready, null, {timeout: 60000});
let k = 0;
async function sh(line) {
  const id = ++k, n = await tab.evaluate(() => serial.length);
  await tab.evaluate(c => emulator.serial0_send(c + '\n'), `${line}\nprintf '\\036E%s\\n' ${id}`);
  await tab.waitForFunction(([n, id]) => serial.slice(n).includes(`\x1eE${id}\r`), [n, id], {timeout: 600000, polling: 50});
  const out = (await tab.evaluate(n => serial.slice(n), n)).replace(/\r/g, '');
  return out.slice(0, out.indexOf('\x1eE' + id)).replace(/lab:~# /g, '').replace(/\x1d(V [^\x1f]*)\x1f/g, '<$1>');
}
async function script(text) {
  const parts = Buffer.from(text).toString('base64').match(/.{1,900}/g);
  for (const [i, part] of parts.entries()) await sh(`echo ${part} ${i ? '>>' : '>'} /tmp/.try`);
  return sh('base64 -d < /tmp/.try > /tmp/.try.sh; bash /tmp/.try.sh');
}
if (scene) console.log(await script(sceneScript((await import(process.cwd() + '/' + scene)).default)));
console.log((await script(fs.readFileSync(file, 'utf8'))).trimEnd());
await browser.close();
server.close();
