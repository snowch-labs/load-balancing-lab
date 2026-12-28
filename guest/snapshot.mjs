// Boots the guest in headless Chromium, brings up the shop, and saves site/machine/lab.bin.gz.
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import zlib from 'node:zlib';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = new URL('.', import.meta.url).pathname, machine = here + '../site/machine/';
const at = name => ['bzImage', 'initrd.img'].includes(name) ? here + 'out/' + name : machine + name;
const page = `<!doctype html><script src="libv86.js"></script><script>
window.serial = '';
window.emulator = new V86({wasm_path: 'v86.wasm', memory_size: 128 << 20, vga_memory_size: 2 << 20, autostart: true, disable_keyboard: true,
  disable_mouse: true, bios: {url: 'seabios.bin'}, vga_bios: {url: 'vgabios.bin'}, bzimage: {url: 'bzImage'}, initrd: {url: 'initrd.img'},
  cmdline: 'rdinit=/init rootfstype=ramfs init_on_free=1 console=ttyS0 tsc=reliable mitigations=off random.trust_cpu=on quiet loglevel=3'});
emulator.add_listener('serial0-output-byte', b => { serial += String.fromCharCode(b); });
</script>`;
const server = http.createServer((q, r) => {
  const name = new URL(q.url, 'http://x').pathname.slice(1);
  if (!name) { r.writeHead(200, {'Content-Type': 'text/html'}); return r.end(page); }
  if (!fs.existsSync(at(name))) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': name.endsWith('.js') ? 'text/javascript' : name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'});
  fs.createReadStream(at(name)).pipe(r);
}).listen(0);
const browser = await chromium.launch(), tab = await browser.newPage();
await tab.goto(`http://localhost:${server.address().port}/`);
await tab.waitForFunction(() => /LAB-READY[^]*lab:~# $/.test(serial) || /Kernel panic/.test(serial), null, {timeout: 120000, polling: 250});
let k = 0;
async function sh(line) {
  const id = ++k, n = await tab.evaluate(() => serial.length);
  await tab.evaluate(c => emulator.serial0_send(c + '\n'), `${line}; printf '\\036E%s\\n' ${id}`);
  await tab.waitForFunction(([n, id]) => serial.slice(n).includes(`\x1eE${id}\r`), [n, id], {timeout: 120000, polling: 100});
  const out = (await tab.evaluate(n => serial.slice(n), n)).replace(/\r/g, '');
  return out.slice(0, out.indexOf('\x1eE' + id));
}
await sh('dmesg -n 1; stty -echo');
console.log(await sh('sh /root/scn/shop/up.sh 2>&1 | tail -2; lab-reset save; time lab-reset; time lab-reset'));
console.log(await sh('on lb "haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid"; sleep 1; on visitor "curl -s http://shop.example/"; on inside "curl -s http://10.0.2.12/"; free -m | head -2; head -c 32 /dev/zero | newseed; echo newseed $?'));
await sh('lab-reset; rm -f /tmp/*; sync; echo 3 > /proc/sys/vm/drop_caches; clear');
await tab.waitForTimeout(1500);
const b64 = await tab.evaluate(async () => {
  const u = new Uint8Array(await emulator.save_state()); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
});
fs.writeFileSync(machine + 'lab.bin.gz', zlib.gzipSync(Buffer.from(b64, 'base64'), {level: 9}));
fs.writeFileSync(machine + 'machine.json', JSON.stringify({bytes: fs.statSync(machine + 'lab.bin.gz').size}) + '\n');
console.log('saved', fs.readFileSync(machine + 'machine.json', 'utf8'));
await browser.close();
server.close();
