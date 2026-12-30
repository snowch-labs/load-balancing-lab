// The project of Part 3: one balancer, lb, for three kinds of service. A web shop by HTTPS that must know the visitor's address,
// baskets that have to stay with the visitor, and Redis, which is not HTTP and keeps its connections open. notes.md has the design.
//
// The shop is a bash script on web1, web2 and web3 (as in chapter 14), with a page that names the visitor's address and a page for
// the staff (as in 12.3). From step 3 its baskets are in Redis on the same three servers, through the balancer at 10.0.2.1:6379: web1
// takes writes and the two others are copies (as in 15.4). From step 4 two packers on inside take the paid orders from Redis.
import { mountProject } from '../../project.mjs';
import { shop } from '../../configs.mjs';

const WEBS = ['web1', 'web2', 'web3'], ADDRESS = {web1: '10.0.2.11', web2: '10.0.2.12', web3: '10.0.2.13'};
const F = 'lb:/etc/haproxy/haproxy.cfg', CA = '--cacert /etc/lab/ca.crt', STAFF = '--resolve shop.example:443:10.0.1.1';

// The shop. socat starts it for each request.
const SHOP = `#!/bin/bash
# The shop, made for this course. socat starts it for each request. It answers:
#   /                 the first page, which names the visitor's address
#   /staff            the page of the staff, only for their computer, 10.0.1.53
#   /NAME/add/THING   puts a thing in NAME's basket
#   /NAME/pay         pays, empties the basket, and gives the packers an order
# It reads the visitor's address in the header X-Real-IP. When a request has two of them, the first counts.
read -r method path rest || exit
while read -r line; do
  line=\${line%$'\\r'}; [ -z "$line" ] && break
  case \${line,,} in x-real-ip:*) [ -z "$visitor" ] && visitor=\${line#*:} visitor=\${visitor// /};; esac
done
visitor=\${visitor:-$SOCAT_PEERADDR}
IFS=/ read -r x name action thing <<< "\${path//[^a-z0-9\\/]/}"

. /etc/lab/shop.conf      # baskets=files, or the address of Redis
if [ "$baskets" = files ]; then
  add() { echo "$2" >> /srv/$1; }
  list() { cat /srv/$1; }
  empty() { rm -f /srv/$1; }
  order() { :; }
else
  # redis-cli ends well also when Redis refuses a command, so its answer says whether it worked.
  redis() { out=$(redis-cli -h $baskets "$@" 2>&1) && [[ $out != *ERR* && $out != *READONLY* && $out != *rror* && $out != Could* ]] && echo "$out"; }
  add() { redis rpush $1 "$2"; }
  list() { redis lrange $1 0 -1; }
  empty() { redis del $1; }
  order() { redis rpush orders "$1: $2"; }
fi 2>/dev/null

status="200 OK"
if [ -z "$name" ]; then
  text="welcome to the shop, $visitor. This page came from $HOSTNAME"
elif [ "$name" = staff ]; then
  if [ "$visitor" = 10.0.1.53 ]; then text="the page of the staff, from $HOSTNAME"
  else status="403 Forbidden" text="only for the staff, not for $visitor. From $HOSTNAME"; fi
else
  if [ "$action" = add ]; then add $name $thing >/dev/null || status="500 Internal Server Error"; fi
  basket=$(list $name 2>/dev/null); basket=\${basket//$'\\n'/ }
  if [ "\${status%% *}" = 500 ]; then
    text="the basket could not be saved on $HOSTNAME"
  elif [ -z "$basket" ]; then
    text="nothing in the basket on $HOSTNAME"
    [ "$action" = pay ] && status="404 Not Found"
  elif [ "$action" = pay ]; then
    if empty $name >/dev/null && order $name "$basket" >/dev/null; then text="$basket paid on $HOSTNAME"
    else status="500 Internal Server Error" text="the order could not be saved on $HOSTNAME"; fi
  else
    text="$basket in the basket on $HOSTNAME"
  fi
fi
printf 'HTTP/1.1 %s\\r\\nContent-Length: %s\\r\\nConnection: close\\r\\n\\r\\n%s\\n' "$status" $((\${#text} + 1)) "$text"
`;

// One visitor after another, by HTTPS, with cookies. /etc/lab/visiting says what they do: look (the first page) or buy (tea, then
// pay). When curl gives up, the reason stands in the place of the server's name.
const VISITORS = `#!/bin/bash
mkfifo /tmp/.pause; exec 9<>/tmp/.pause
n=0
ask() {
  out=$(curl -s -m 10 --cacert /etc/lab/ca.crt -b /tmp/.jar -c /tmp/.jar -w '\\n%{http_code}' "https://shop.example$1"); end=$?
  code=\${out##*$'\\n'} page=\${out%$'\\n'*} who=-
  [[ $page =~ (web[123]) ]] && who=\${BASH_REMATCH[1]}
  case $end in 0) ;; 35) who=https code=000;; 60) who=certificate code=000;; *) code=000;; esac
}
while :; do
  n=$((n + 1)) a=\${EPOCHREALTIME/./}
  rm -f /tmp/.jar
  if [ "$(cat /etc/lab/visiting)" = buy ]; then ask /visitor$n/add/tea; [ "$code" = 200 ] && ask /visitor$n/pay
  else ask /; fi
  b=\${EPOCHREALTIME/./}
  printf '\\035V %s %s %s\\037' "\${code:-000}" "$who" $(((b - a) / 1000)) > /dev/ttyS0
  read -r -t 0.3 -u 9
done
`;

// A packer on inside. It keeps one connection to Redis, through the balancer, and every 10 s takes up to 20 new orders.
const PACKER = `#!/bin/bash
# A packer. It keeps one connection to Redis, through the balancer, and every 10 s takes up to 20 new orders.
# When its connection ends, it waits 10 s and connects again.
while :; do
  redis-cli -h 10.0.2.1 -r -1 -i 10 lpop orders 20 2>&1 | while read -r line; do
    case $line in '') ;; READONLY*|Error*|ERR*|Could*) echo "$(date +%T) packer $1: $line";; *) echo "$(date +%T) packer $1 packed $line";; esac
  done >> /var/log/packer.log
  sleep 10
done
`;

// A certificate authority of the lab's own signs the shop's certificate. lb gets the certificate and its key, in two files; the
// visitor and the staff's computer (dns) get the authority's certificate. The key is elliptic-curve: an RSA key takes half a minute here.
const KEY = '-newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes';
const CERTIFICATE = ['guest', `mkdir -p /tmp/ca; cd /tmp/ca; openssl req -x509 ${KEY} -subj '/CN=Lab CA' -days 3650 -keyout ca.key -out ca.crt >/dev/null 2>&1
openssl req -new ${KEY} -keyout shop.key -subj /CN=shop.example -out shop.csr >/dev/null 2>&1; echo subjectAltName=DNS:shop.example > ext
openssl x509 -req -in shop.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 90 -extfile ext -out shop.crt >/dev/null 2>&1
cat shop.crt | on lb 'cat > /etc/lab/shop.crt'; cat shop.key | on lb 'cat > /etc/lab/shop.key'
for h in visitor dns; do cat ca.crt | on $h 'cat > /etc/lab/ca.crt'; done
cd /; rm -rf /tmp/ca`];
const PEM = ['lb', 'cd /etc/lab; cat shop.crt shop.key > shop.pem'];

const START = 'setsid socat TCP-LISTEN:80,reuseaddr,fork,backlog=50 EXEC:/etc/lab/shop </dev/null >/dev/null 2>&1 &';
// Redis on web1, web2 and web3: web1 takes writes, the two others are its copies. The primary sends a copy its data at once.
const REDIS = ['guest', `for w in 1 2 3; do opt='--repl-diskless-sync-delay 0'; [ $w = 1 ] || opt="$opt --replicaof 10.0.2.11 6379"; on web$w "redis-server --port 6379 --protected-mode no --save '' --dir /tmp --daemonize yes $opt; until redis-cli ping; do sleep 0.2; done" >/dev/null 2>&1 & done; wait`];
const linked = ['web1', 'until redis-cli info replication | grep -q connected_slaves:2; do sleep 0.2; done'];
// Another server takes the writes: what an administrator, or Redis Sentinel, does when the primary has to stop.
const promote = to => ['guest', `on ${to} 'redis-cli replicaof no one'; ${WEBS.filter(web => web !== to).map(web => `on ${web} 'redis-cli replicaof ${ADDRESS[to]} 6379'`).join('; ')}`];
// Both packers' sessions on web1, the primary until the promotion.
const packersOnWeb1 = ['lb', 'i=0; until [ "$(echo "show sess" | socat stdio /run/haproxy.sock | grep src=10.0.2.50: | grep -c srv=web1)" -ge 2 ]; do i=$((i + 1)); [ $i -gt 150 ] && break; sleep 0.2; done'];
const packers = ['inside', 'for n in 1 2; do setsid /etc/lab/packer $n </dev/null >/dev/null 2>&1 & done'];
// In a scene built from nothing, the packers come when the balancer uses only the primary, as it has done for a long time on the shop.
const settledOn = ['lb', 'i=0; until echo "show stat" | socat stdio /run/haproxy.sock | grep "^baskets,web[23]," | grep -c ",DOWN," | grep -q 2; do i=$((i + 1)); [ $i -gt 150 ] && break; sleep 0.2; done'];

// The shop from nothing. file: the balancer's. visiting: look or buy. baskets: files, or Redis through lb.
function build({file, visiting = 'buy', redis = false, setup = [], after = [], ready}) {
  const files = {[F]: file, 'visitor:/etc/lab/visitors': {text: VISITORS, mode: '755'}, 'visitor:/etc/lab/visiting': visiting + '\n',
    'inside:/etc/lab/packer': {text: PACKER, mode: '755'}};
  for (const web of WEBS) {
    files[`${web}:/etc/lab/shop`] = {text: SHOP, mode: '755'};
    files[`${web}:/etc/lab/shop.conf`] = `baskets=${redis ? '10.0.2.1' : 'files'}\n`;
  }
  return {files, visitors: null, ready,
    setup: [CERTIFICATE, ...WEBS.flatMap(web => [[web, 'nginx -s stop; while pidof nginx; do sleep 0.1; done'], [web, START]]), ...(redis ? [REDIS, linked] : []), ...setup],
    after: [...after, ['visitor', 'setsid /etc/lab/visitors </dev/null >/dev/null 2>&1 &']]};
}

// The balancer's file at the start of each step: what a learner may have written at the end of the step before.
const https = shop({}, {frontend: ['http-request set-header X-Real-IP %[src]']}).replace('bind :80', 'bind :443 ssl crt /etc/lab/shop.pem');
const sticky = https.replace('  balance roundrobin\n', '  balance roundrobin\n  cookie SRV insert\n').replace(/(10\.0\.2\.1(\d):80 check)/g, (all, line, n) => `${line} cookie w${n}`);
const baskets = (lines = []) => `${sticky}
listen baskets
  bind :6379
  mode tcp
${lines.map(line => `  ${line}\n`).join('')}  option tcp-check
  tcp-check send info\\ replication\\r\\n
  tcp-check expect string role:master
${WEBS.map(web => `  server ${web} ${ADDRESS[web]}:6379 check\n`).join('')}`;

// ---- What the checks ask ----
const seconds = text => text ? [...text.matchAll(/(\d+)([dhms])/g)].reduce((sum, [, n, unit]) => sum + n * {d: 86400, h: 3600, m: 60, s: 1}[unit], 0) : Infinity;
// Every server of the balancer: [{px, sv, status, port}].
async function servers(on) {
  let rows = [];
  for (let i = 0; i < 4 && !rows.some(row => row[0].startsWith('# ')); i++)
    rows = (await on('lb', '[ ! -S /run/haproxy.sock ] || echo "show stat" | socat -t 10 stdio /run/haproxy.sock')).text.trim().split('\n').map(line => line.split(','));
  const names = (rows.find(row => row[0].startsWith('# ')) ?? []).map(name => name.replace('# ', '')), at = name => names.indexOf(name);
  return rows.filter(row => row.length > 10 && !row[0].startsWith('#') && !['FRONTEND', 'BACKEND'].includes(row[1]))
    .map(row => ({px: row[0], sv: row[1], status: row[at('status')], port: row[at('addr')]?.split(':')[1]}));
}
// What the balancer says of the servers of Redis: {web1: 'UP', web2: 'DOWN', …}, by their address. It waits until good(now) is true, or
// until the checks have had time: a server needs three failed checks to go, and two good ones to come back.
async function redisState({on, pause}, good = () => true) {
  let now = {};
  for (const end = Date.now() + 25000; Date.now() < end;) {
    const rows = (await servers(on)).filter(row => row.port === '6379');
    now = Object.fromEntries(rows.map(row => [WEBS.find(web => row.sv === web) ?? row.sv, row.status]));
    if (good(now) || !rows.length) break;
    await pause(800);
  }
  return now;
}
const primaryOnly = primary => now => now[primary] === 'UP' && WEBS.every(web => web === primary || now[web]?.startsWith('DOWN'));
// Which server takes writes now.
async function primaryNow(on) {
  for (const web of WEBS) if (/role:master/.test((await on(web, 'redis-cli info replication | grep role')).text)) return web;
  return null;
}
// The next visitors. The first may have come before a change, so it does not count. Few, because on a busy phone a visit by HTTPS can take seconds.
async function shopping({visitors}, count = 5) {
  const list = (await visitors(count, 40000)).slice(1), used = new Set(list.filter(v => v.code === '200').map(v => v.server));
  return {list, enough: list.length >= count - 2, silent: list.filter(v => v.code === '000'), lost: list.filter(v => v.code === '404'), broken: list.filter(v => v.code === '500' || v.code === '503'),
    good: list.length >= count - 2 && list.every(v => v.code === '200'), used, missing: WEBS.filter(web => !used.has(web))};
}
// The file was written (Test the file writes it) after the balancer last started or reloaded: it has not read the file.
const UNREAD = '<p>Your file has changed since the balancer last read it. Choose <strong>Reload</strong>, then <strong>Check</strong>.</p>';
const unread = async on => (await on('lb', '[ /etc/haproxy/haproxy.cfg -nt /run/haproxy.pid ] && echo unread')).text.includes('unread');
// Since step 1, the first page has to name the visitor's own address, also when the visitor sends a header of their own.
async function addressLost(on) {
  const {page} = await ask(on, 'visitor', '/', "-H 'X-Real-IP: 10.0.1.53'");
  return /shop, 10\.0\.1\.10\./.test(page) ? '' : '<p>The first page no longer names the visitor\'s own address, 10.0.1.10. Step 1 made that work: compare the part <code>frontend</code> with what it was then.</p>';
}
const NOT_RUNNING = '<p>The balancer does not run. Choose <strong>Reload</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
const VISITORS_DOWN = '<p>Not every visitor gets an answer from the shop. Do the balancer and the three web servers still run? If you are not sure, choose <strong>Reset</strong>.</p>';
// What the visitors' errors say, when the shop's part has broken since its step.
function shopTrouble(seen) {
  if (!seen.enough) return VISITORS_DOWN;
  if (seen.silent.length) return seen.silent.some(v => v.server === 'https' || v.server === 'certificate')
    ? '<p>Some visitors cannot use HTTPS any more. Step 1 made that work. Compare the <code>bind</code> line with what it was then.</p>' : VISITORS_DOWN;
  return '';
}

// What the row says of the newest visitor. In step 1 the visitors only look; from step 2 they buy.
const REASONS = {https: 'error, the balancer does not speak HTTPS', certificate: 'error, the certificate was refused'};
const buying = () => Number(document.querySelector('[data-bench]')?.closest('[data-step]')?.dataset.step) > 1;
const said = ({code, server}) => code === '200' ? (buying() ? `paid on ${server}` : `a page from ${server}`)
  : code === '000' ? REASONS[server] ?? 'no answer from the balancer'
  : code === '404' ? `error 404 from ${server}, which has no such basket`
  : code === '500' ? `error 500 from ${server}, which could not save the basket` : `error ${code}`;

// The file that the bind line names after crt.
const crtOf = text => /^[ \t]*bind\s[^#\n]*?\scrt[ \t]+([^\s#]+)/m.exec(text)?.[1];
const curl = (host, path, more = '') => `curl -s -m 10 ${CA} ${host === 'dns' ? STAFF : ''} ${more} -w '\\n%{http_code} %{exitcode}' https://shop.example${path}`;
async function ask(on, host, path, more) {
  const {text} = await on(host, curl(host, path, more)), lines = text.trimEnd().split('\n'), [code, end] = lines.pop().split(' ');
  return {code, end, page: lines.join('\n')};
}
const STAFF_PAGE = `curl -s ${CA} ${STAFF} https://shop.example/staff`;
const SOCKET = command => `echo "${command}" | socat stdio /run/haproxy.sock`;

mountProject({
  file: {},
  said,
  steps: [
    // 1. HTTPS ends at the balancer, which must read and write the request: mode http, and the visitor's address in X-Real-IP.
    {
      scene: build({file: shop(), visiting: 'look'}),
      hosts: ['lb', 'visitor', 'dns', 'web1'],
      chips: ['ls -l /etc/lab', `curl -s ${CA} https://shop.example/`, STAFF_PAGE, 'cat /etc/lab/shop'],
      async check(tools) {
        const {on, visitors, text, wrong} = tools;
        // A file that HAProxy refuses leaves the old balancer running, with the file it had.
        if ((await on('lb', 'haproxy -c -f /etc/haproxy/haproxy.cfg')).code) {
          const crt = crtOf(text), has = crt ? (await on('lb', `cat '${crt}' '${crt}.key'`)).text : '';
          const old = 'The balancer\'s file has a mistake, so the balancer goes on with the file it had.';
          if (crt && !/BEGIN CERTIFICATE/.test(has)) return `<p>${old} The file that <code>crt</code> names has no certificate in it, or does not exist. Look on lb with <code>ls</code>.</p>`;
          if (crt && !/PRIVATE KEY/.test(has)) return `<p>${old} It finds no private key: the file that <code>crt</code> names must hold the certificate and its key.</p>`;
          return `<p>${old} Choose <strong>Reload</strong>, and read what it says.</p>`;
        }
        if ((await on('lb', 'pidof haproxy')).code) return NOT_RUNNING;
        // Just after a reload, and on a busy machine, one visit can fail: ask up to three times.
        let first;
        for (let i = 0; i < 3 && first?.code !== '200'; i++) { if (i) await tools.pause(1500); first = await ask(on, 'visitor', '/'); }
        if (first.end === '7') return /^[ \t]*bind\s+\S*:443\b/m.test(text)
          ? '<p>Nobody answers on port 443. Your file has a <code>bind</code> line for port 443, but the balancer has not read it since. Choose <strong>Reload</strong>.</p>'
          : '<p>Visitors ask for <code>https://shop.example/</code>, and nobody answers on its port, 443.</p>';
        if (first.end === '35') return '<p>Something answers on port 443, but not with HTTPS. The balancer has to end HTTPS itself: it needs the certificate and its key, and a word on the <code>bind</code> line.</p>';
        if (first.end === '60') return '<p>The visitors refuse the certificate. Is it the one in <code>/etc/lab</code> on lb?</p>';
        if (first.code !== '200') return `<p>A visitor who comes by HTTPS gets no page from the shop (${first.code === '000' ? 'no answer' : 'error ' + first.code}). The web servers speak plain HTTP on port 80.</p>`;
        if (/shop, 10\.0\.2\.1\./.test(first.page)) return wrong
          ? '<p>Visitors get the shop by HTTPS. The web servers still see only the balancer\'s address. They read the visitor\'s address in the header <code>X-Real-IP</code>, and the balancer must write it. Lesson 12.3 has the line, and lesson 4.2 says what the balancer has to do to change a request.</p>'
          : '<p>Visitors get the shop by HTTPS. Now look at what the first page says: whose address do the web servers see?</p>';
        const forged = await ask(on, 'visitor', '/', "-H 'X-Real-IP: 10.0.1.53'");
        if (/shop, 10\.0\.1\.53\./.test(forged.page)) return /add-header/.test(text) && wrong
          ? '<p>A visitor who sends <code>X-Real-IP: 10.0.1.53</code> of their own is still believed. The balancer adds a header of the same name after the visitor\'s own, and the shop reads the first. Which action replaces a header?</p>'
          : '<p>A visitor who sends the header <code>X-Real-IP: 10.0.1.53</code> of their own is believed, and would get the page of the staff. Try it on visitor, with <code>curl -H</code>.</p>';
        if (!/shop, 10\.0\.1\.10\./.test(forged.page)) return '<p>The first page does not name the visitor\'s address, 10.0.1.10. The balancer must put the address that connected to it into <code>X-Real-IP</code>.</p>';
        const staff = await ask(on, 'dns', '/staff');
        if (staff.code !== '200') return '<p>Visitors are safe now, but the staff do not get their page from their computer, dns. Try the third button on dns.</p>';
        const list = (await visitors(4, 40000)).slice(1);
        return list.length > 2 && list.every(v => v.code === '200') ? null : VISITORS_DOWN;
      },
      answer: '<p>Put the certificate and the key into one file, on lb:</p><pre class="code-block">cd /etc/lab\ncat shop.crt shop.key &gt; shop.pem</pre><p>Then the part <code>frontend</code> of the balancer\'s file, which stays in <code>mode http</code>:</p><pre class="code-block">frontend shop\n  bind :443 ssl crt /etc/lab/shop.pem\n  http-request set-header X-Real-IP %[src]\n  default_backend servers</pre><p>Choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
      passed: 'HTTPS ends at the balancer, so it can read each request, and it writes the visitor\'s address into it. A header that a visitor sends of their own is replaced.',
    },
    // 2. Baskets on the web servers' disks: a visitor has to come back to the same server. A cookie works because HTTPS ends at the balancer.
    {
      scene: build({file: https, setup: [PEM]}),
      begin: {files: {'visitor:/etc/lab/visiting': 'buy\n'}},
      hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
      chips: [`curl -si ${CA} https://shop.example/ann/add/tea`, 'ls /srv', 'cat /srv/visitor*'],
      async check(tools) {
        const seen = await shopping(tools), trouble = shopTrouble(seen);
        if (trouble) return trouble;
        if (seen.lost.length) {
          if (!/^\s*cookie\s/m.test(tools.text)) return tools.wrong
            ? '<p>Visitors still lose their basket. The balancer can bring a visitor back by a cookie, because it reads each request now. Lesson 14.1 has the lines.</p>'
            : '<p>Visitors lose their basket: they put tea in it on one server, and pay on another. Each server keeps baskets on its own disk. Look with <code>ls /srv</code> on the three of them.</p>';
          return '<p>Some visitors still lose their basket. Compare the ends of the three server lines: each server needs a cookie value of its own.</p>';
        }
        if (seen.used.size === 1) return `<p>No basket gets lost, but every visitor went to ${[...seen.used][0]}. These visitors all come from one address. The other two servers have to work too.</p>`;
        if (seen.missing.length) return `<p>No basket gets lost, but no visitor went to ${seen.missing.join(' or ')}. All three servers have to work.</p>`;
        return seen.good ? null : VISITORS_DOWN;
      },
      answer: '<p>The balancer adds a cookie with the name of the server, and sends the visitor back there next time. In the part <code>backend</code>:</p><pre class="code-block">  cookie SRV insert\n  server web1 10.0.2.11:80 check cookie w1\n  server web2 10.0.2.12:80 check cookie w2\n  server web3 10.0.2.13:80 check cookie w3</pre><p>Choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
      passed: 'The balancer gives each visitor a cookie, and brings them back to the server with their basket. It can read that cookie only because HTTPS ends at the balancer.',
    },
    // 3. The baskets move to Redis, through the balancer: a part in mode tcp, and a check that finds the server that takes writes.
    {
      scene: build({file: sticky, redis: true, setup: [PEM]}),
      begin: {setup: [REDIS, linked, ...WEBS.map(web => [web, 'echo baskets=10.0.2.1 > /etc/lab/shop.conf'])]},
      hosts: ['lb', 'web1', 'web2', 'web3', 'visitor'],
      chips: ['cat /etc/lab/shop.conf', 'redis-cli info replication | grep role', 'redis-cli -h 10.0.2.1 ping', 'curl -s http://10.0.2.11/ann/add/tea'],
      async check(tools) {
        const {on, wrong} = tools, mark = `c${Date.now() % 1e6}`;
        // Just after a reload the new balancer has not checked the servers yet, and takes them all as ready: wait for its checks.
        const now = await redisState(tools, primaryOnly('web1'));
        // A basket begins on one server and is paid on the next, without the balancer's cookie.
        const results = [];
        for (const [i, web] of WEBS.entries()) {
          const next = WEBS[(i + 1) % 3], add = (await on('lb', `curl -s -m 10 http://${ADDRESS[web]}/${mark}${i}/add/tea`)).text;
          results.push({add, pay: /in the basket/.test(add) ? (await on('lb', `curl -s -m 10 http://${ADDRESS[next]}/${mark}${i}/pay`)).text : ''});
        }
        const saved = results.filter(r => /in the basket/.test(r.add)).length, paid = results.filter(r => /paid on/.test(r.pay)).length;
        if (!saved) {
          const pong = (await on('web1', 'redis-cli -h 10.0.2.1 ping')).text;
          if (/refused|Could not connect/i.test(pong)) return '<p>The web servers ask for Redis at the balancer, 10.0.2.1, port 6379, and nothing answers there.</p>';
          // A balancer in mode http answers a Redis command with an HTTP error.
          const raw = (await on('web1', "printf 'PING\\r\\n' | socat -t 3 - TCP:10.0.2.1:6379")).text;
          if (!/HTTP\//.test(raw) && Object.keys(now).length && !Object.values(now).some(state => state.startsWith('UP')))
            return '<p>The balancer counts all three Redis servers as down: its check never passes, so it has no server to send to. Compare what the check expects with what <code>redis-cli info replication</code> answers on web1, letter by letter.</p>';
          if (!/PONG/.test(pong)) return /HTTP\//.test(raw) && wrong
            ? '<p>Something answers on port 6379, but it speaks HTTP: Redis cannot understand it. The part for Redis must pass on bytes, not read requests (lesson 4.1).</p>'
            : '<p>Something answers on port 6379, but not as Redis would. Ask it yourself on web1 with <code>redis-cli -h 10.0.2.1 ping</code>.</p>';
          if (!Object.keys(now).length) return '<p>The balancer answers on port 6379, but has no servers on port 6379 behind it.</p>';
        }
        if (!Object.keys(now).length) return '<p>The balancer has no servers on port 6379, the port of Redis.</p>';
        if (WEBS.some(web => !now[web])) return `<p>${WEBS.filter(web => !now[web]).join(' and ')} ${WEBS.filter(web => !now[web]).length > 1 ? 'are' : 'is'} not in the part for Redis. Tomorrow another server may take the writes. Keep all three, and let the check find out which one it is.</p>`;
        if (saved < 3 || paid < saved) {
          if (now.web2 === 'UP' || now.web3 === 'UP') return wrong
            ? '<p>Some baskets are not saved. web2 and web3 are copies: they refuse writes, and the balancer still sends writes to them. Lesson 15.4 shows a check that asks a server for its role.</p>'
            : `<p>${3 - saved} of 3 baskets could not be saved. Ask each server for its role, with the second button, and compare with what the balancer says of them.</p>`;
          return '<p>Some baskets are still not saved, or could not be paid on another server. Choose <strong>Check</strong> once more.</p>';
        }
        if (!primaryOnly('web1')(now)) return '<p>Baskets are saved now, but the balancer still counts a copy as ready for writes. Only web1 takes writes today, and only web1 should be <code>UP</code> in the part for Redis.</p>';
        const lost = await addressLost(on);
        if (lost) return lost;
        const seen = await shopping(tools, 3);
        return shopTrouble(seen) || (seen.good ? null : '<p>Some visitors still cannot pay. Look at the newest visitors below the file.</p>');
      },
      answer: '<p>Add a part for Redis to the end of the balancer\'s file. It passes on bytes, and its check asks each server for its role:</p><pre class="code-block">listen baskets\n  bind :6379\n  mode tcp\n  option tcp-check\n  tcp-check send info\\ replication\\r\\n\n  tcp-check expect string role:master\n  server web1 10.0.2.11:6379 check\n  server web2 10.0.2.12:6379 check\n  server web3 10.0.2.13:6379 check</pre><p>Choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
      passed: 'Every web server now keeps the baskets in Redis, through the balancer, and the balancer sends them only to the server that takes writes. A basket put in on one server can be paid on another.',
    },
    // 4. The packers keep a connection that is quiet for 10 s at a time. The Redis part needs longer limits than the shop.
    {
      scene: build({file: baskets(), redis: true, setup: [PEM], after: [settledOn, packers]}),
      begin: {after: [packers]},
      hosts: ['inside', 'lb', 'web1'],
      chips: ['tail -n 6 /var/log/packer.log', 'cat /etc/lab/packer', SOCKET('show sess'), 'redis-cli llen orders'],
      async check(tools) {
        const {on, pause, wrong} = tools;
        const now = await redisState(tools, primaryOnly('web1'));
        if (!primaryOnly('web1')(now)) return '<p>The part for Redis no longer uses only web1, which takes the writes. Step 3 made that work. Choose <strong>Undo all changes</strong>, and change only the time limits.</p>';
        // A connection of our own from inside, quiet while it waits: how long does the balancer give each side?
        // The packers' sessions come from inside too: only a session that was not there before counts.
        const fromInside = async () => (await on('lb', SOCKET('show sess'))).text.split('\n').filter(line => line.includes('src=10.0.2.50:'));
        const before = new Set((await fromInside()).map(line => /src=(\S+)/.exec(line)[1]));
        await on('inside', 'redis-cli -h 10.0.2.1 blpop lab-check 70 >/dev/null 2>&1 &');
        let mine;
        for (let i = 0; i < 12 && !mine; i++) {
          await pause(800);
          mine = (await fromInside()).find(line => !before.has(/src=(\S+)/.exec(line)[1]));
        }
        await on('inside', 'pkill -f "blpop lab-chec[k]"');
        if (!mine) return '<p>A connection from inside did not reach Redis through the balancer. Choose <strong>Check</strong> once more.</p>';
        const side = name => seconds(new RegExp(`${name}\\[[^\\]]*rx=(\\w*)`).exec(mine)?.[1]), client = side('rq'), server = side('rp'), least = Math.min(client, server);
        if (least >= 55) {
          const lost = await addressLost(on);
          if (lost) return lost;
          const seen = await shopping(tools, 3);
          return shopTrouble(seen) || (seen.good ? null : '<p>The packers keep their connections now, but some visitors cannot pay. Look at the newest visitors below the file.</p>');
        }
        if (await unread(on)) return UNREAD;
        return `<p>The balancer still ends a quiet connection to Redis ${least < 10 ? 'after a few seconds' : 'in less than about a minute'}, and a packer is quiet for 10 s at a time.</p>` + (wrong
          ? `<p>It has a limit for each side, and the one that is too short now is for the <strong>${client < server ? 'client' : 'server'}</strong>. Lesson 15.3 has both, and lesson 13.3 shows a limit that holds for one part only.</p>`
          : '<p>Which limits does the part for Redis use, and where are they written?</p>');
      },
      answer: '<p>The part for Redis takes its time limits from <code>defaults</code>, which suit the shop\'s web pages. Give it limits of its own, below <code>mode tcp</code>:</p><pre class="code-block">  timeout client 1h\n  timeout server 1h</pre><p>Choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
      passed: 'A packer that waits now keeps its connection. When the long limits stand in the part for Redis alone, the web pages keep their short ones, so a web server that hangs still cannot keep a visitor waiting for long.',
    },
    // 5. Another server takes the writes. The check moves to it, but a packer's open connection stays on the old one, which refuses.
    {
      scene: build({file: baskets(['timeout client 1h', 'timeout server 1h']), redis: true, setup: [PEM], after: [settledOn, packers, packersOnWeb1, promote('web2')]}),
      begin: {setup: [packersOnWeb1, promote('web2')]},
      hosts: ['inside', 'lb', 'web1', 'web2', 'web3'],
      chips: ['tail -n 6 /var/log/packer.log', 'redis-cli info replication | grep role', 'redis-cli llen orders', SOCKET('show sess')],
      async check(tools) {
        const {on, guest, pause, wrong} = tools, primary = await primaryNow(on);
        if (!primary) return '<p>No Redis server takes writes. Choose <strong>Reset</strong>.</p>';
        const now = await redisState(tools, primaryOnly(primary));
        if (!primaryOnly(primary)(now)) return `<p>${primary} takes the writes now, and the part for Redis does not use it alone. Step 3 made that work. Choose <strong>Undo all changes</strong>, and add only what is missing.</p>`;
        // Check's own packer, then a new primary: the packer has to follow within some seconds.
        const next = WEBS[(WEBS.indexOf(primary) + 1) % 3];
        await on('inside', 'rm -f /tmp/lab-check; (while :; do redis-cli -h 10.0.2.1 -r -1 -i 1 lpop lab-check; sleep 1; done) >/tmp/lab-check 2>&1 &');
        await pause(2500);
        await guest(promote(next)[1]);
        let followed = false;
        for (let i = 0; i < 25 && !followed; i++) {
          await pause(1000);
          // One look at the balancer each time, without waiting for it: the loop itself waits.
          followed = i > 3 && !/READONLY/.test((await on('inside', 'tail -n 4 /tmp/lab-check')).text) && primaryOnly(next)(await redisState(tools));
        }
        await on('inside', 'pkill -f "lab-chec[k]"; true');
        if (!followed && await unread(on)) return UNREAD;
        if (!followed) return `<p>Check made ${next} the primary, as happened to web2. A program that was connected went on asking ${primary}, which refuses writes now.</p>` + (wrong
          ? '<p>The balancer\'s check finds the new primary, but it leaves the connections that are open where they are. A setting on the server lines can end them when a server is marked as down. Search section 5.2 of HAProxy\'s manual for the word "marked".</p>'
          : '<p>Lesson 15.2 shows how to end the connections of one server by hand. What would end them every time, when the check marks a server as down?</p>');
        const order = `check-${Date.now() % 1e6}: test`;
        // At the head of the list, so that orders that piled up do not hide it: the packers take from the head.
        await on('inside', `redis-cli -h 10.0.2.1 lpush orders '${order}'`);
        for (let i = 0; i < 25; i++) {
          await pause(1000);
          if ((await on('inside', `grep -c '${order}' /var/log/packer.log`)).text.trim() !== '0') return null;
        }
        return '<p>Check\'s own program followed the new primary, so your file is right. But the two packers still take no orders.</p>' + (wrong
          ? '<p>A reload lets the old HAProxy keep the connections that it has (lesson 8.3), and the old one does not have your new setting. End the packers\' connections, or the packers themselves: they connect again after 10 s.</p>'
          : '<p>Read their log. Which HAProxy has their connections, the new one or the old one?</p>');
      },
      answer: `<p>The connections that are open stay on web1, which now refuses writes. Let the balancer end them when its check marks a server as down. In the part for Redis, the server lines become:</p><pre class="code-block">  server web1 10.0.2.11:6379 check on-marked-down shutdown-sessions\n  server web2 10.0.2.12:6379 check on-marked-down shutdown-sessions\n  server web3 10.0.2.13:6379 check on-marked-down shutdown-sessions</pre><p>Choose <strong>Reload</strong>. The old HAProxy keeps the packers' connections, so end the packers once, on inside. They connect again after 10 s, to the new HAProxy:</p><pre class="code-block">pkill redis-cli</pre><p>Then choose <strong>Check</strong>.</p>`,
      passed: 'When the check marks a server as down, the balancer now ends its connections, and the packers connect again to the server that takes writes. Check moved the writes once more, and the packers followed.',
    },
  ],
});
