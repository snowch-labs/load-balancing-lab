// 16.4 What storage needs. The three web servers use one folder, which the host inside shares over NFS. In the fix, web3
// keeps the receipts in a folder of its own.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { nfs, nginx, restart } from './shared.mjs';

const WEB = ['web1', 'web2', 'web3'];
const config = (name, folder) => nginx(`  client_body_temp_path /srv/temp;
  server {
    listen 80;
    location /${name}/ {
      alias ${folder};
      dav_methods PUT;
    }
    location / { return 200 "hello from $hostname\\n"; }
  }
`);
const scene = (name, own = {}) => ({visitors: false, files: {'lb:/etc/haproxy/haproxy.cfg': shop(), ...Object.fromEntries(WEB.map(host => [`${host}:/etc/nginx/nginx.conf`, config(name, own[host] ?? `/srv/shared/${name}/`)]))},
  setup: [nfs('inside'), ['inside', `mkdir -p /run/files/${name}; chown www-data /run/files/${name}`],
    ...WEB.flatMap(host => [[host, `mkdir -p /srv/shared /srv/${name}; chown www-data /srv/${name}; mount -t nfs4 10.0.2.50:/ /srv/shared`], restart(host)])],
  leave: WEB.map(host => [host, 'umount -f -l /srv/shared'])});
const cup = scene('pictures'), ask = 'curl -s http://10.0.2.[11-13]/pictures/cup.txt';

mountLesson({
  right: 'B',
  example: {
    scene: {...cup, after: [['visitor', 'echo "a blue cup" > /srv/cup.txt; curl -s -T /srv/cup.txt http://shop.example/pictures/cup.txt']],
      ready: ['inside', 'grep -q cup /run/files/pictures/cup.txt']},
    hosts: ['lb', 'web1', 'web2', 'web3', 'inside', 'visitor'],
    chips: [ask, 'ls -l /srv/shared/pictures', 'ls -l /run/files/pictures', 'cat /etc/nginx/nginx.conf'],
    run: {on: 'lb', command: ask, shows: /^(a blue cup\s*){3}$/},
  },
  fix: {
    scene: scene('receipts', {web3: '/srv/receipts/'}),
    hosts: ['web3', 'web1', 'inside', 'lb', 'visitor'],
    chips: ['ls -l /srv/shared/receipts', 'ls -l /srv/receipts', 'ls -l /run/files/receipts'],
    file: {path: '/etc/nginx/nginx.conf', host: 'web3', name: 'web server'},
    async check({on, wrong}) {
      // A new name each time, so that no server remembers from an earlier check that the file was not there.
      const id = Date.now() % 1000000, at = (host, n) => `http://10.0.2.1${host}/receipts/${id}-${n}.txt`, got = {};
      for (const n of [1, 3]) {
        await on('lb', `echo "receipt ${n}" > /tmp/receipt; curl -s -m 20 -T /tmp/receipt ${at(n, n)}`);
        got[n] = (await on('lb', `for i in 1 2 3; do curl -s -m 20 http://10.0.2.1$i/receipts/${id}-${n}.txt | grep -q "receipt ${n}" && echo web$i; done`)).text.trim().split('\n').filter(Boolean);
      }
      const has = (n, web) => got[n].includes(web);
      if (!has(1, 'web1') || !has(1, 'web2')) return '<p>web1 and web2 no longer give out a receipt that web1 took. Choose <strong>Reset</strong>, and change only the file of web3.</p>';
      if (has(1, 'web3') && has(3, 'web1') && has(3, 'web2') && has(3, 'web3')) return null;
      if (!has(3, 'web3')) return '<p>web3 took a receipt, and could not give it out again. Is its folder there? <strong>Terminals</strong>, web3: <code>ls</code> shows what a folder holds.</p>';
      return wrong ? '<p>web3 has two folders for receipts: one on its own disk, and one inside the shared folder. Which one does its file name?</p>'
        : '<p>A receipt that web3 took is only on web3, and web3 does not find the receipts of the others. Where does web3 keep them?</p>';
    },
    answer: '<p>web3 keeps the receipts in its own folder. The line should name the shared one:</p><pre class="code-block">      alias /srv/shared/receipts/;</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'A receipt that one server takes is now given out by all three.',
  },
});
