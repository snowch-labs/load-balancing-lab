// The project of Part 2: a shop releases a new version of its web servers during a sale (notes.md has the design).
//   1. Limits for the sale: measure each server, then maxconn and timeout queue (7.1, 10.2)
//   2. The new version on web3: a small share, and a check that takes it out when it fails (6.2, 8.2)
//   3. The new version on every server, with no visitor losing a page, and equal shares again (8.1, 8.2)
//   4. lb2 must hear lb and run the same settings before lb goes off (9.1, 9.3, 8.3, 7.1)
//   5. A slow price service makes the cart take every place on the servers: the cart gets places of its own (4.3, 7.1, 11.1)
import { mountProject } from '../../project.mjs';
import { shop } from '../../configs.mjs';

const WEBS = ['web1', 'web2', 'web3'], CAN = {web1: 2, web2: 2, web3: 3}, ADDRESS = '10.0.1.100', BUYERS = 12;
const script = text => ({text, mode: '755'});
const each = make => Object.fromEntries(WEBS.flatMap(name => Object.entries(make(name))));

// nginx on a web server. The sale page takes two seconds, and a server makes CAN of them at once: one more gets the error 500,
// as in chapter 7. The page is longer than the first piece that nginx sends (sendfile_max_chunk), so it waits between the two
// (limit_rate, as in chapter 10); the server's name stands in the last line, so a page that was cut off has no name. broken: the
// new version answers every request with 500. Version 2 has a cart, which asks the host inside for the prices.
const nginx = (name, {version = 1, broken = false} = {}) => `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log crit;
events { worker_connections 256; }
http {
  access_log off;
  sendfile_max_chunk 1000;
  limit_conn_zone $server_name zone=sale:1m;
  limit_conn_status 500;
  server {
    listen 80;
    server_name shop;
${broken ? '    return 500 "the new version failed\\n";\n' : ''}    location = /sale { limit_conn sale ${CAN[name]}; try_files /none @sale; }
    location @sale { limit_rate 500; return 200 "${('.'.repeat(70) + '\\n').repeat(12)}the sale, version ${version}, from $hostname\\n"; }
    location = /status { stub_status; allow 127.0.0.1; deny all; }
${version > 1 ? '    location = /cart { proxy_pass http://10.0.2.50/; proxy_set_header X-Shop $hostname; }\n' : ''}    location / { return 200 "the shop, version ${version}, from $hostname\\n"; }
  }
}
`;
const PRICES = `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log crit;
events { worker_connections 256; }
http {
  access_log off;
  server {
    listen 80;
    return 200 "the cart, version 2, from $http_x_shop\\n";
  }
}
`;
// The upgrade of one server: nginx stops at once, as a new version often needs, and starts again with version 2.
const UPGRADE = `#!/bin/sh
# Puts version 2 of the shop on this server. nginx stops at once, also when visitors are on it, and starts again
# with version 2 after 8 seconds.
# In this lab it first waits up to 4 seconds for a buyer who is loading the sale page, so that what happens to
# such a buyer always shows. (nginx counts the answers that it is writing; this request is one of them.)
i=0
while [ $i -lt 20 ] && [ "$(curl -s http://127.0.0.1/status | awk '/Writing/ {print $4}')" -lt 2 ]; do sleep 0.2; i=$((i + 1)); done
nginx -s stop 2>/dev/null
cp /etc/lab/version-2.conf /etc/nginx/nginx.conf
sleep 8
nginx && echo "Version 2 runs on $(hostname)."
`;

// visits PATH [ADDRESS]: one visitor after another, as guest/bin/visitors. The page has to arrive whole: one without the server's
// name in its last line was cut off. Each visitor who got no page is also written to /tmp/errors.log, for the check of step 3.
// After an error a visitor waits two seconds, not 0.4: twelve visitors who get an error at once keep a slow computer busy.
const VISITS = `#!/bin/bash
path=$1 to=\${2:-10.0.1.1}
trap '' PIPE      # a connection that is cut must not end this script
mkfifo /tmp/.visits.$$; exec 9<>/tmp/.visits.$$
while :; do
  code=000 who=- a=\${EPOCHREALTIME/./}
  if exec 3<>/dev/tcp/$to/80; then
    printf 'GET %s HTTP/1.1\\r\\nHost: shop.example\\r\\nConnection: close\\r\\n\\r\\n' "$path" >&3
    read -r -t 20 line <&3; line=\${line#* }; code=\${line%% *}
    while read -r -t 20 line <&3; do [ "$line" = $'\\r' ] && break; done
    last=; while read -r -t 20 line <&3; do last=$line; done
    if [ "$code" = 200 ]; then case $last in *' from '*) who=\${last##* };; *) code=cut;; esac; fi
    exec 3<&- 3>&-
  fi 2>/dev/null
  code=\${code:-000} b=\${EPOCHREALTIME/./}
  printf '\\035V %s %s %s\\037' "\${code/cut/000}" "$who" $(((b - a) / 1000)) > /dev/ttyS0
  wait=0.4; [ "$code" = 200 ] || { echo "$code $path $(((b - a) / 1000))" >> /tmp/errors.log; wait=2; }
  read -r -t $wait -u 9
done
`;
// crowd NUMBER [ADDRESS]: that many buyers ask for the sale page at once. One line says how many got it.
const CROWD = `#!/bin/sh
# crowd NUMBER [ADDRESS]: that many buyers ask for the sale page at the same moment.
curl -sZ --parallel-immediate --parallel-max 50 -o /dev/null -m 30 -w '%{http_code} %{time_total}\\n' "http://\${2:-10.0.1.1}/sale?[1-$1]" 2>/dev/null |
  awk '{n++; if ($1 == 200) p++; else e = e " " $1; if ($2 > m) m = $2}
    END {printf "%d buyers at once: %d got the sale page.%s The last answer came after %.1f s.\\n", n, p, e ? " Errors:" e "." : "", m}'
`;
const visit = (path, to = '10.0.1.1') => ['visitor', `setsid /etc/lab/visits ${path} ${to} </dev/null >/dev/null 2>&1 &`];
const sales = to => [1, 2, 3].map(() => visit('/sale', to));
const carts = Array.from({length: 12}, () => visit('/cart', ADDRESS));
const reloadWebs = WEBS.map(name => [name, 'nginx -s reload']);

// keepalived on lb and lb2, as in lesson 9.1: lb has the higher priority. (No script watches HAProxy: on a very busy computer its
// checks were late, and keepalived gave the address up while HAProxy ran.)
const keepalived = (state, priority) => `vrrp_instance shop {
  state ${state}
  interface eth0
  virtual_router_id 51
  priority ${priority}
  virtual_ipaddress {
    ${ADDRESS}/24
  }
}
`;
// keepalived in this guest now and then fails to set its timer and sleeps until an address changes (chapter 9's notes): this
// script changes one on lo, twice a second.
const WAKE = `#!/bin/sh
while :; do
  ip addr add 127.9.9.9/32 dev lo; sleep 0.5
  ip addr del 127.9.9.9/32 dev lo; sleep 0.5
done
`;
// A rule left over from a test: lb2 does not hear lb.
const FIREWALL = `flush ruleset
table ip filter {
  chain input {
    type filter hook input priority 0; policy accept;
    ip protocol vrrp drop
  }
}
`;
const START = 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid';
const RELOAD = `${START} -sf $(cat /run/haproxy.pid)`;
const HOLDS = 'ip -4 -br addr show dev eth0';
const CFG = 'lb:/etc/haproxy/haproxy.cfg';

// The balancer's file at the start of each step: what a learner who followed the answers has.
const limits = {web1: 'check maxconn 2', web2: 'check maxconn 2', web3: 'check maxconn 3'};
const FILE = [
  shop({}, {defaults: ['timeout queue 1s']}),
  shop(limits, {defaults: ['timeout queue 10s']}),
  shop({web1: 'check maxconn 2 weight 2', web2: 'check maxconn 2 weight 2', web3: 'check maxconn 3'}, {defaults: ['timeout queue 10s'], backend: ['option httpchk GET /']}),
  shop(limits, {defaults: ['timeout queue 10s'], backend: ['option httpchk GET /']}),
];

// The web servers at the start of each step.
const version2 = name => ({[`${name}:/etc/lab/version-2.conf`]: nginx(name, {version: 2}), [`${name}:/etc/lab/upgrade`]: script(UPGRADE)});
const webs = {
  1: each(name => ({[`${name}:/etc/nginx/nginx.conf`]: nginx(name)})),
  2: {...each(name => ({[`${name}:/etc/nginx/nginx.conf`]: nginx(name)})), 'web3:/etc/nginx/nginx.conf': nginx('web3', {version: 2, broken: true}),
    'web3:/etc/lab/broken.conf': nginx('web3', {version: 2, broken: true}), 'web3:/etc/lab/version-2.conf': nginx('web3', {version: 2})},
};
webs[3] = {...webs[2], ...each(version2), 'web3:/etc/nginx/nginx.conf': nginx('web3', {version: 2})};
webs[4] = {...webs[3], ...each(name => ({[`${name}:/etc/nginx/nginx.conf`]: nginx(name, {version: 2})}))};
const visitorFiles = {'visitor:/etc/lab/visits': script(VISITS), 'visitor:/etc/lab/crowd': script(CROWD)};

// The two balancers. lb2 has run since last week with the old file; this morning your file was copied to it, but HAProxy there
// has not read it. begin copies the file that lb has now; a scene built from nothing has the file of the answer.
const pairFiles = {'lb:/etc/keepalived/keepalived.conf': keepalived('MASTER', 110), 'lb2:/etc/keepalived/keepalived.conf': keepalived('BACKUP', 100),
  'lb:/etc/lab/wake': script(WAKE), 'lb2:/etc/lab/wake': script(WAKE)};
const pairUp = [['lb', 'setsid /etc/lab/wake </dev/null >/dev/null 2>&1 &'], ['lb2', 'setsid /etc/lab/wake </dev/null >/dev/null 2>&1 &'], ['lb', 'keepalived'], ['lb2', 'keepalived']];
const atAddress = ['lb', `${HOLDS} | grep -q ' ${ADDRESS}/'`];
const stopVisits = ['visitor', 'pkill -f /etc/lab/visits; rm -f /tmp/.visits.*'];
const priceService = [['inside', 'nginx'], ['inside', 'tc qdisc add dev eth0 root netem delay 2s']];

// ---- What the checks share ----
const STAT = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,5,7,18,19';
const allThere = async stat => { const now = await stat('servers'); return WEBS.every(name => now[name]); };
const notThere = '<p>The balancer does not run with web1, web2 and web3 in its list. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
const names = list => list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list.at(-1) : list[0];
// What the crowd script said: {pages, errors: ['500', ...], last: seconds}, or null when it did not run.
function crowdSaid(text) {
  const match = /(\d+) buyers at once: (\d+) got the sale page\.(?: Errors: ([\d ]+)\.)? The last answer came after ([\d.]+) s/.exec(text);
  return match && {pages: +match[2], errors: (match[3] ?? '').trim().split(' ').filter(Boolean), last: +match[4]};
}
// Waits until good(state) is true for the servers, or the time is up: the last state, and whether it was good.
async function settle({stat, pause}, good, seconds) {
  for (const end = Date.now() + seconds * 1000; ; await pause(500)) {
    const now = await stat('servers');
    if (good(now)) return {now, good: true};
    if (Date.now() > end) return {now, good: false};
  }
}
// Who holds the shop's address: 'lb', 'lb2', 'lb lb2' or ''. held() waits until it is `who`, seen three times in a row.
async function holders(on) {
  const found = [];
  for (const host of ['lb', 'lb2']) if ((await on(host, HOLDS)).text.includes(` ${ADDRESS}/`)) found.push(host);
  return found.join(' ');
}
// Waits until the holders are `who` and stay so for `stable` seconds, or until `seconds` are up: what they are then. With `any`, it
// also ends when any other answer has stayed the same for `stable` seconds. keepalived on a busy guest can need some seconds to settle.
async function held({on, pause}, who, seconds, stable = 2, any = false) {
  let now = await holders(on), since = Date.now();
  for (const end = Date.now() + seconds * 1000; ; ) {
    if ((now === who || any) && Date.now() - since >= stable * 1000) return now;
    if (Date.now() > end) return now;
    await pause(500);
    const next = await holders(on);
    if (next !== now) { now = next; since = Date.now(); }
  }
}
// keepalived in this guest can miss its timer and wait for ever (chapter 9's notes); a signal to read its file wakes it. It changes
// nothing when keepalived does not run, or when HAProxy has stopped.
const wake = on => Promise.all(['lb', 'lb2'].map(host => on(host, '[ -s /run/keepalived.pid ] && kill -HUP $(cat /run/keepalived.pid)')));

mountProject({
  file: {},
  steps: [
    // 1. Without limits a server that gets a third buyer (web3: a fourth) answers 500. With maxconn and the queue of 1 s, the buyers
    // of the second round are turned away with 503.
    {
      scene: {files: {...webs[1], ...visitorFiles, [CFG]: FILE[0]}, setup: reloadWebs, after: [visit('/')], visitors: false},
      hosts: ['lb', 'visitor'],
      chips: [STAT, `/etc/lab/crowd ${BUYERS}`],
      async check({on, stat, pause, wrong}) {
        if (!await allThere(stat)) return notThere;
        const {now, good} = await settle({stat, pause}, now => WEBS.every(name => now[name] === 'UP'), 10);
        if (!good) return `<p>The balancer does not use ${names(WEBS.filter(name => now[name] !== 'UP'))} now. All three servers are needed for the sale.</p>`;
        const before = await stat('servers', {field: 'hrsp_5xx'});
        const said = crowdSaid((await on('visitor', `/etc/lab/crowd ${BUYERS}`)).text);
        if (!said) return '<p>The buyers did not come. Choose <strong>Check</strong> once more.</p>';
        if (said.pages === BUYERS) {
          // Every place counts in the sale, and later in the release: each server takes as many buyers as it can serve.
          const slim = await stat('servers', {field: 'slim'}), few = WEBS.filter(name => +slim[name] < CAN[name]);
          if (!few.length) return null;
          return `<p>All ${BUYERS} buyers got the sale page. But ${few.map(name => `${name} can make ${CAN[name]} sale pages at once, and gets only ${slim[name]}`).join('; ')}. The shop needs every place in the sale. Measure each server from lb, as in lesson 10.2.</p>`;
        }
        const after = await stat('servers', {field: 'hrsp_5xx'}), full = WEBS.filter(name => +after[name] > +before[name]);
        if (full.length) return `<p>${said.pages} of ${BUYERS} buyers got the sale page. ${names(full)} got more buyers at once than ${full.length > 1 ? 'they' : 'it'} can serve, and answered the others with the error 500.</p>` +
          (wrong ? '<p>How many sale pages can each server make at once? Measure each one from lb, as in lesson 10.2, and tell the balancer the number, as in lesson 7.1.</p>'
            : '<p>How does the balancer know how many buyers a server can take?</p>');
        if (said.errors.includes('503')) return `<p>No server got more buyers than it can serve. But only ${said.pages} of ${BUYERS} buyers got the sale page: the others waited in the balancer, and were sent away with the error 503. How long may a buyer wait there? Lesson 7.1 shows the line.</p>`;
        return `<p>${said.pages} of ${BUYERS} buyers got the sale page, and no server answered with an error. Choose <strong>Check</strong> once more. If this stays so, choose <strong>Reset</strong>.</p>`;
      },
      answer: `<p>Measured from lb, web1 and web2 make two sale pages at once, and web3 makes three: with one more buyer, <code>ab</code> counts Non-2xx responses. For example, for web3:</p>
<pre class="code-block">ab -n 8 -c 4 http://10.0.2.13/sale</pre>
<p>So each server gets its limit, and buyers may wait longer in the queue. Change the line <code>timeout queue 1s</code> to:</p>
<pre class="code-block">  timeout queue 10s</pre>
<p>and the three lines of the servers to:</p>
<pre class="code-block">  server web1 10.0.2.11:80 check maxconn 2
  server web2 10.0.2.12:80 check maxconn 2
  server web3 10.0.2.13:80 check maxconn 3</pre>
<p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
      passed: 'All twelve buyers got the sale page. Those who did not fit waited in the balancer, and no server got more than it can make.',
    },
    // 2. web3 has the new version, which fails. The check needs a page (6.2), and the share is a weight (8.2). The check repairs web3 to
    // see it come back and count its share, and breaks it again when the step has not passed.
    {
      scene: {files: {...webs[2], ...visitorFiles, [CFG]: FILE[1]}, setup: reloadWebs, after: [visit('/')], visitors: false},
      begin: {files: {'web3:/etc/nginx/nginx.conf': nginx('web3', {version: 2, broken: true}), 'web3:/etc/lab/broken.conf': nginx('web3', {version: 2, broken: true}),
        'web3:/etc/lab/version-2.conf': nginx('web3', {version: 2})}, setup: [['web3', 'nginx -s reload']]},
      hosts: ['lb', 'web3', 'visitor'],
      chips: [STAT, 'curl -si http://10.0.2.13/'],
      async check({on, stat, visitors, pause, wrong}) {
        if (!await allThere(stat)) return notThere;
        const tools = {stat, pause};
        // The new version fails: web3 must be out, and web1 and web2 in.
        const broken = await settle(tools, now => now.web3 !== 'UP' && now.web1 === 'UP' && now.web2 === 'UP', 20);
        const seen = (await visitors(14, 30000)).slice(2);
        if (seen.some(v => v.code === '500') || broken.now.web3 === 'UP') return wrong ? '<p>The balancer still sends visitors to web3, and they get the error 500. A check that only connects sees nothing wrong: nginx is there. What should the check ask for? Lesson 6.2 shows it.</p>'
          : '<p>Some visitors still get the error 500 from web3. The balancer does not notice that the new version fails.</p>';
        const lost = WEBS.filter(name => name !== 'web3' && broken.now[name] !== 'UP');
        if (lost.length) return `<p>web3 gets no visitors now. But ${names(lost)} ${lost.length > 1 ? 'are' : 'is'} out too, although version 1 works. Does the check ask for a page that a good server always answers at once?</p>`;
        if (seen.some(v => v.code !== '200')) return '<p>web3 is out, but some visitors still got an error. Choose <strong>Check</strong> once more.</p>';
        // web3 is repaired: it must come back by itself, and get about one visitor in five.
        await on('web3', 'cp /etc/lab/version-2.conf /etc/nginx/nginx.conf && nginx -s reload');
        const breakAgain = async hint => { await on('web3', 'cp /etc/lab/broken.conf /etc/nginx/nginx.conf && nginx -s reload'); return hint; };
        const back = await settle(tools, now => now.web3 === 'UP', 20);
        if (!back.good) return breakAgain('<p>web3 gets no visitors while it fails, and that is right. Then the check repaired the new version for a moment, and web3 did not come back within 20 seconds. The balancer should find out by itself that web3 works again. (The check has broken web3 again.)</p>');
        await pause(1000);
        const list = await visitors(25, 40000), count = list.filter(v => v.server === 'web3').length;
        if (list.length < 20) return breakAgain('<p>Too few visitors came while the check counted. Choose <strong>Check</strong> once more.</p>');
        if (count >= 3 && count <= 7) return null;
        return breakAgain(`<p>The balancer takes web3 out while it fails, and brings it back. But when it worked, web3 got ${count} of ${list.length} visitors, and one in five would be 5 of 25. A server's share is its weight divided by all the weights together. A line without <code>weight</code> has the weight 1. (The check has broken web3 again.)</p>`);
      },
      answer: `<p>The check has to ask for a page, as in lesson 6.2, and the share of web3 is its weight divided by all the weights: 1 / (2 + 2 + 1) is one in five. Add this line below <code>balance roundrobin</code>:</p>
<pre class="code-block">  option httpchk GET /</pre>
<p>and give web1 and web2 the weight 2:</p>
<pre class="code-block">  server web1 10.0.2.11:80 check maxconn 2 weight 2
  server web2 10.0.2.12:80 check maxconn 2 weight 2</pre>
<p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
      passed: 'While the new version failed, the balancer kept web3 out. The check then repaired it: web3 came back by itself, with one visitor in five. It stays repaired.',
    },
    // 3. The new version on web1 and web2, by hand, while three buyers load the sale page all the time. Stopping nginx with buyers on it
    // cuts their page, and visitors who come in the next seconds get 503. The check reloads, and counts the shares.
    {
      scene: {files: {...webs[3], ...visitorFiles, [CFG]: FILE[2]}, setup: reloadWebs, after: [visit('/'), ...sales()], visitors: false},
      begin: {files: each(version2), setup: [['visitor', ': > /tmp/errors.log']], after: sales()},
      hosts: ['lb', 'web1', 'web2', 'web3'],
      chips: [STAT, '/etc/lab/upgrade', 'curl -s http://localhost/'],
      async check({on, stat, pause, wrong}) {
        const lost = (await on('visitor', 'cat /tmp/errors.log 2>/dev/null')).text.trim().split('\n').filter(line => /^\w+ \//.test(line));
        if (lost.length) {
          const cut = lost.filter(line => line.startsWith('cut')).length, other = lost.filter(line => !line.startsWith('cut')).map(line => line.split(' ')[0]);
          const what = [cut && `${cut} buyer${cut > 1 ? 's' : ''} lost the sale page in the middle`,
            other.length && `${other.length} visitor${other.length > 1 ? 's' : ''} got ${other.every(code => code === '000') ? 'no answer' : `an error (${other.map(code => code === '000' ? 'no answer' : code).join(', ')})`}`].filter(Boolean).join(', and ');
          return `<p>Since this step began, ${what}. Choose <strong>Reset</strong> to begin the release again.</p>` + (wrong
            ? '<p>Before a server stops, the balancer has to stop sending it new visitors, and the buyers who are on it have to finish. Lesson 8.1 shows how, and how to see that nobody is left on it.</p>'
            : '<p>A server that stops takes the visitors who are on it with it, and the balancer goes on sending it new ones for some seconds.</p>');
        }
        const old = [];
        for (const name of WEBS) if (!/version 2/.test((await on('lb', `curl -s -m 5 http://10.0.2.1${name.at(-1)}/`)).text)) old.push(name);
        if (old.length) return `<p>No visitor has lost anything yet. But ${names(old)} ${old.length > 1 ? 'do' : 'does'} not answer with version 2.</p>`;
        if ((await on('lb', RELOAD)).code) return '<p>The check reloads the balancer, and that did not work. Choose <strong>Test the file</strong> and read what it says.</p>';
        const {now, good} = await settle({stat, pause}, now => WEBS.every(name => now[name] === 'UP'), 12);
        if (!good) return `<p>Every server runs version 2. But after a reload, the balancer does not use ${names(WEBS.filter(name => now[name] !== 'UP'))}. All three should get visitors.</p>`;
        // The shares: counted visitors vary with the sale buyers, who skip a full server, so the check reads the weights that the
        // balancer uses after the reload. Equal weights, whatever their number, give each server a third.
        const weights = await stat('servers', {field: 'weight'}), used = WEBS.map(name => +weights[name]);
        if (used.every(n => n > 0 && n === used[0])) return null;
        return `<p>Every server runs version 2, and nobody lost anything. But after a reload, the balancer gives web1, web2 and web3 the weights ${used.join(', ')} (the stats show them in the column <code>weight</code>). Now that all three run the same version, each should get a third of the visitors. What is in the file stays after a reload, and a command does not.</p>`;
      },
      answer: `<p>Do it for web1, and then for web2. First, on lb, stop new visitors for the server:</p>
<pre class="code-block">echo "set server servers/web1 state drain" | socat stdio /run/haproxy.sock</pre>
<p>Wait until the stats show 0 in the column of current sessions (<code>scur</code>) for web1. Then, on web1:</p>
<pre class="code-block">/etc/lab/upgrade</pre>
<p>When it says that version 2 runs, on lb:</p>
<pre class="code-block">echo "set server servers/web1 state ready" | socat stdio /run/haproxy.sock</pre>
<p>At the end, take <code>weight 2</code> out of the lines of web1 and web2, choose <strong>Reload</strong>, and <strong>Check</strong>. If somebody lost a page on the way, choose <strong>Reset</strong> first.</p>`,
      passed: 'All three servers run version 2, each gets a third of the visitors, and no visitor lost a page during the release.',
    },
    // 4. Visitors now come to 10.0.1.100, which keepalived gives to lb or lb2. lb2 does not hear lb (a firewall rule), so both hold it, and
    // HAProxy on lb2 still runs the old file. The check cuts lb off, sends the buyers, and connects lb again.
    {
      scene: {files: {...webs[4], ...visitorFiles, ...pairFiles, [CFG]: FILE[3], 'lb2:/etc/haproxy/haproxy.cfg': shop(), 'lb2:/etc/lab/firewall.conf': FIREWALL},
        setup: [...reloadWebs, ['lb2', 'nft -f /etc/lab/firewall.conf']], balancer: ['lb', 'lb2'],
        after: [['guest', `on lb cat /etc/haproxy/haproxy.cfg | on lb2 'cat > /etc/haproxy/haproxy.cfg'`], ...pairUp, visit('/', ADDRESS), ...sales(ADDRESS)],
        ready: atAddress, visitors: false},
      begin: {files: {...pairFiles, 'lb2:/etc/haproxy/haproxy.cfg': shop(), 'lb2:/etc/lab/firewall.conf': FIREWALL},
        setup: [stopVisits, ['lb2', START], ['lb2', 'nft -f /etc/lab/firewall.conf'], ['guest', `on lb cat /etc/haproxy/haproxy.cfg | on lb2 'cat > /etc/haproxy/haproxy.cfg'`]],
        after: [...pairUp, visit('/', ADDRESS), ...sales(ADDRESS)], ready: atAddress},
      hosts: ['lb2', 'lb', 'visitor'],
      chips: [HOLDS, STAT, 'nft list ruleset', `/etc/lab/crowd ${BUYERS} ${ADDRESS}`],
      async check({on, pause, wrong}) {
        const tools = {on, pause};
        // Right after a start lb2 may not have taken the address yet, although it does not hear lb: an answer has to last 6 s.
        let now = await held(tools, 'lb', 20, 6, true);
        if (now !== 'lb' && now !== 'lb lb2') { await wake(on); now = await held(tools, 'lb', 12, 4, true); }
        if (now === 'lb lb2') return wrong ? '<p>Both balancers hold the shop\'s address. lb2 takes it when it does not hear lb. What could keep the messages of lb away from lb2? Lesson 9.3 shows two causes.</p>'
          : '<p>Both lb and lb2 hold the shop\'s address now. Only one of them should.</p>';
        if (now !== 'lb') return `<p>${now ? 'Only lb2 holds' : 'Nobody holds'} the shop's address now. While lb works, lb should have it. Choose <strong>Reset</strong> if a program on lb was stopped.</p>`;
        let hint = null;
        try {
          // The sale buyers stop while the check's twelve come, so that these meet the same places and queue as in step 1.
          await on('visitor', 'pkill -f "/etc/lab/visits /sale"');
          await on('lb', 'ip link set eth0 down');
          if (await held(tools, 'lb2', 12) !== 'lb2' && (await wake(on), await held(tools, 'lb2', 8)) !== 'lb2') hint = '<p>Only lb holds the address, and that is right. But when the check cut lb off, lb2 did not take the address over. Is keepalived running on lb2?</p>';
          else {
            const said = crowdSaid((await on('visitor', `/etc/lab/crowd ${BUYERS} ${ADDRESS}`)).text);
            if (!said) hint = '<p>The buyers did not come. Choose <strong>Check</strong> once more.</p>';
            else if (said.pages < BUYERS) {
              const codes = [...new Set(said.errors)];
              hint = `<p>When the check cut lb off, lb2 took over. But only ${said.pages} of ${BUYERS} buyers got the sale page from lb2${codes.length ? ` (the others got ${codes.map(code => code === '000' ? 'no answer' : 'the error ' + code).join(', ')})` : ''}.</p>`;
              if (codes.includes('500')) hint += wrong
                ? '<p>The error 500 comes from a server that got more buyers than it can serve. The file on lb2 is the same as on lb. Which settings does HAProxy on lb2 really use? The stats show its limits. Lesson 8.3 shows how a balancer reads its file again without a break.</p>'
                : '<p>Your file was copied to lb2 this morning. HAProxy on lb2 has run since last week.</p>';
              else if (codes.includes('503')) hint += '<p>The error 503 means that buyers waited in the queue of lb2 until their time there was up. How long may a buyer wait?</p>';
            }
          }
        } finally {
          await on('lb', 'ip link set eth0 up');
          for (const [host, command] of sales(ADDRESS)) await on(host, command);
        }
        if (hint) return hint;
        let last = await held(tools, 'lb', 15, 3);
        if (last !== 'lb') { await wake(on); last = await held(tools, 'lb', 10, 3); }
        if (last === 'lb') return null;
        if (last === 'lb lb2') return '<p>lb2 took over, and every buyer got the sale page. But when lb came back, both held the address. Do lb and lb2 hear each other?</p>';
        return '<p>lb2 took over, and every buyer got the sale page. But lb did not take the address back when it came back. Its priority is higher: what keeps it from taking over?</p>';
      },
      answer: `<p>Two things are wrong on lb2. A rule of its firewall drops the messages of VRRP, so lb2 does not hear lb and takes the address too. On lb2:</p>
<pre class="code-block">nft flush ruleset</pre>
<p>And HAProxy on lb2 still runs the file that it read last week, without the limits. Reload it on lb2, without a break:</p>
<pre class="code-block">haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)</pre>
<p>Then choose <strong>Check</strong>.</p>`,
      passed: 'Only lb held the address. When lb was cut off, lb2 took it over and served all twelve buyers with your settings, and lb took the address back when it returned.',
    },
    // 5. The cart asks inside for the prices, and inside now needs 4 s. Twelve visitors keep asking for the cart, and their requests
    // take every place that maxconn gives, so the home page waits seconds in the queue. Only places of its own for the cart help.
    {
      // lb2 is away for a repair of its own: one keepalived alone holds the address, and nothing moves it while the check measures.
      scene: {files: {...webs[4], ...visitorFiles, ...pairFiles, [CFG]: FILE[3], 'inside:/etc/nginx/nginx.conf': PRICES},
        setup: [...reloadWebs, ...priceService],
        after: [pairUp[0], pairUp[2], visit('/', ADDRESS), ...sales(ADDRESS), ...carts], ready: atAddress, visitors: false},
      begin: {files: {'inside:/etc/nginx/nginx.conf': PRICES}, setup: [['lb2', 'pkill keepalived; sleep 1; pkill haproxy'], ...priceService], after: carts, ready: atAddress},
      hosts: ['lb', 'inside', 'visitor'],
      chips: [STAT, `curl -s -o /dev/null -w '%{http_code} %{time_total}\\n' http://${ADDRESS}/`, `curl -s -o /dev/null -w '%{http_code} %{time_total}\\n' http://${ADDRESS}/cart`],
      async check({on, stat, pause, wrong}) {
        if (await held({on, pause}, 'lb', 20, 3) !== 'lb') return '<p>lb does not hold the shop\'s address now. Choose <strong>Reset</strong>.</p>';
        // Visitors who still wait in the old HAProxy, from before the last reload, wait behind the carts there: let them finish first.
        // Each command here is one loop in the guest: on a busy computer every command takes a while, and the check has to end
        // well within a minute and a half.
        await on('lb', 'i=0; while [ $(pgrep haproxy | wc -l) -gt 1 ] && [ $i -lt 30 ]; do sleep 0.5; i=$((i + 1)); done');
        // The carts take some seconds to fill the places, after a start or a reload.
        await pause(4000);
        await on('visitor', ': > /tmp/errors.log');
        // While the prices are slow, the backend of the home page and the sale must have free places, and nobody in its queue.
        // One command: three samples of the backend's queue and sessions, with the sum of its servers' limits.
        const samples = (await on('lb', `for i in 1 2 3; do echo "show stat" | socat -t 10 stdio /run/haproxy.sock | awk -F, '$1 == "servers" && $2 == "BACKEND" {q = $3; s = $5} $1 == "servers" && $2 != "BACKEND" {p += $7} END {print q, s, p}'; sleep 0.5; done`))
          .text.trim().split('\n').map(line => line.trim().split(' ').map(Number)).filter(sample => sample.length === 3 && sample.every(n => !isNaN(n)));
        const full = samples.find(([qcur, scur, places]) => qcur > 0 || (places && scur >= places));
        if (full) return `<p>While the price service is slow, the servers of the home page and the sale have ${full[1]} visitors on ${full[2]} places, and ${full[0]} wait in the queue. The home page and the sale need free places.</p>` + (wrong
          ? '<p>Who takes the places? The carts wait for the prices. The cart could have places of its own, in a backend of its own. Lesson 4.3 sends a path to its own backend.</p>'
          : '<p>Who takes those places, and for how long?</p>');
        // The home page, up to ten times, while the price service is slow. It stops when three were slow.
        const times = (await on('visitor', `n=0; for i in 1 2 3 4 5 6 7 8 9 10; do r=$(curl -s -o /dev/null -m 8 -w '%{http_code} %{time_total}' http://${ADDRESS}/); echo "$r"; case "\${r#* }" in 0.*) ;; *) n=$((n + 1));; esac; [ $n -ge 3 ] && break; sleep 0.4; done`))
          .text.trim().split('\n').map(line => line.trim().split(' ')).filter(([code]) => /^\d+$/.test(code)).map(([code, time]) => ({code, time: +time}));
        if (!times.length) return '<p>The check could not ask for the home page. Choose <strong>Check</strong> once more.</p>';
        const slowest = Math.max(...times.map(t => t.time));
        if (times.some(t => t.code !== '200')) return `<p>While the price service is slow, the home page answered with ${names([...new Set(times.filter(t => t.code !== '200').map(t => t.code === '000' ? 'no answer' : 'the error ' + t.code))])}. It should not depend on the prices at all.</p>`;
        // A busy computer can delay one or two of them.
        const late = times.filter(t => t.time > 1).length;
        if (late > 2) return `<p>While the price service is slow, ${late} home pages took more than a second, up to ${slowest.toFixed(1)} s. The home page does not need the prices, so it should answer within a second.</p>` + (wrong
          ? '<p>Look at the stats on lb: how many places does each server have, and how many are taken? The cart could have places of its own, in a backend of its own. Lesson 4.3 sends a path to its own backend.</p>'
          : '<p>Why does the home page wait? Look at the stats on lb while it does.</p>');
        const sale = (await on('visitor', 'grep " /sale " /tmp/errors.log')).text.trim().split('\n').filter(Boolean).map(line => line.split(' ')[0]);
        if (sale.length) return `<p>The home page answers quickly. But ${sale.length} buyer${sale.length > 1 ? 's' : ''} of the sale page got ${sale.length > 1 ? 'errors' : 'an error'} (${sale.map(code => code === '000' ? 'no answer' : code).join(', ')}) while the check watched.</p>`;
        // The price service is quick again: the cart has to work.
        await on('inside', 'tc qdisc del dev eth0 root');
        const cart = (await on('visitor', `i=0; until c=$(curl -s -o /dev/null -m 8 -w '%{http_code}' http://${ADDRESS}/cart); case $c in 200|4??) true;; *) [ $i = 5 ];; esac; do sleep 1.5; i=$((i + 1)); done; echo "$c"`)).text.trim().split('\n').at(-1).trim();
        if (cart === '200') return null;
        await on('inside', 'tc qdisc add dev eth0 root netem delay 2s');
        return `<p>The home page and the sale page answer quickly. Then the check made the price service quick again, but the cart still got ${cart === '000' ? 'no answer' : 'the error ' + cart}. Visitors need the cart when the prices come back. (The check has made the price service slow again.)</p>`;
      },
      answer: `<p>Each server takes only two or three visitors at once, and the carts, which wait for the prices, take all those places. Give the cart a backend of its own, with places of its own. In the frontend, above <code>default_backend</code>:</p>
<pre class="code-block">  acl cart path_beg /cart
  use_backend cart if cart</pre>
<p>And at the end of the file:</p>
<pre class="code-block">backend cart
  server web1 10.0.2.11:80 check maxconn 1
  server web2 10.0.2.12:80 check maxconn 1
  server web3 10.0.2.13:80 check maxconn 1</pre>
<p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
      passed: 'The cart waits for the prices in places of its own, and the home page and the sale do not wait behind it. The check made the price service quick again, and the cart works. When lb2 is back from its repair, it needs this file too.',
    },
  ],
});
