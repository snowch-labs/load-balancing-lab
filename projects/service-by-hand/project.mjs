// The project of Part 4: A Service by hand. One address that no machine has, 10.0.9.1, shared out by a rule in the kernel of lb.
// The file is the Service, a small shell program on lb that Reload runs again. Step 1 gives the rule all three servers; step 2 mends
// a program that keeps the rule up to date (it asks the wrong page, and its counter keeps a server that has gone); step 3 keeps each
// person on their server, also after the rule is written again (jhash needs a seed); step 4 is a job that the kernel cannot do (one
// office behind one address), and HAProxy takes the visitors of 10.0.9.1. notes.md has the design and what was measured.
import { mountProject } from '../../project.mjs';

const SERVICE = '/etc/lab/service', RESTART = 'sh /etc/lab/restart';
const RULES = 'nft list ruleset';

// nginx on a web server that has to load its prices first. /ready, and every page but /alive, give 503 until /srv/ready is there.
// /alive says only that the web server runs.
const webServer = (port = 80) => `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log;
events { worker_connections 128; }
http {
  access_log off;
  server {
    listen ${port};
    location = /alive { return 200 "yes\\n"; }
    location / {
      if (!-f /srv/ready) { return 503 "still loading the prices\\n"; }
      return 200 "hello from $hostname\\n";
    }
  }
}
`;

// ---- The Service, as each step begins ----
const rule = `# The Service of the shop: the rule for its address, 10.0.9.1.
# Reload runs this file. nft reads the lines up to END.
nft -f - <<'END'
table ip shop
delete table ip shop

table ip shop {
  chain visitors {
    type nat hook prerouting priority dstnat;
    ip daddr 10.0.9.1 tcp dport 80 \\
    dnat to numgen inc mod 2 map {
      0 : 10.0.2.11 . 80,
      1 : 10.0.2.12 . 80
    }
  }
}
END
`;
// The answer of step 1.
const ruleOfThree = rule.replace('mod 2', 'mod 3').replace('10.0.2.12 . 80', '10.0.2.12 . 8080,\n      2 : 10.0.2.13 . 80');

// The program of step 2: it asks /alive, and the counter always gives three numbers. how is what makes the number.
const keeper = ({page = '/alive', how = 'numgen inc mod 3'} = {}) => `# The Service of the shop, 10.0.9.1, as a program. Reload starts it again.
# Every second it asks each server for a page, and writes the rule
# with the servers that answer.
# The servers, one on each line: the address, then the port.
servers='10.0.2.11 80
10.0.2.12 8080
10.0.2.13 80'
page=${page}

while :; do
  # Each server that answers gets the next number in the map: 0, 1, 2.
  # read takes one line of the list at a time, and splits it in two.
  n=0 map=''
  while read -r address port; do
    if curl -sf -m 1 http://$address:$port$page > /dev/null; then
      map="$map $n : $address . $port,"
      n=$((n + 1))
    fi
  done <<LIST
$servers
LIST
  # A new rule only when the map has changed.
  if [ "$map" != "$last" ]; then
    last=$map
    nft -f - <<END
table ip shop
delete table ip shop
table ip shop {
  chain visitors {
    type nat hook prerouting priority dstnat;
    ip daddr 10.0.9.1 tcp dport 80 dnat to ${how} map { $map }
  }
}
END
  fi
  sleep 1
done
`;
const kept = keeper({page: '/ready', how: 'numgen inc mod $n'});          // the answer of step 2
const sticky = keeper({page: '/ready', how: 'jhash ip saddr mod $n seed 1'});    // the answer of step 3

// Reload: stops the program that runs, starts the file again, and shows what it printed in its first moments. It fails when it printed
// something: nft prints only its errors.
const restart = `# Starts the Service again: stops the one that runs, and runs the file.
kill $(cat /run/service.pid 2>/dev/null) 2>/dev/null
setsid sh -c 'echo $$ > /run/service.pid; exec sh ${SERVICE}' </dev/null >/run/service.log 2>&1 &
sleep 0.3
i=0
while [ $i -lt 15 ] && kill -0 $(cat /run/service.pid) 2>/dev/null && [ ! -s /run/service.log ]; do i=$((i + 1)); sleep 0.2; done
cat /run/service.log
[ ! -s /run/service.log ]
`;

// ---- The visitors ----
// One visit after another, each by a person of /etc/lab/people (a name and the address that they come from), chosen at random. Each
// person's browser keeps its cookies. curl reports a refusal, and a packet that lb cannot send on, at once; a lost answer after 3 s.
const visit = `#!/bin/bash
trap '' PIPE
while :; do
  mapfile -t all < /etc/lab/people
  set -- \${all[RANDOM % \${#all[@]}]}
  a=\${EPOCHREALTIME/./}
  code=$(curl -s -m 8 --interface $2 -b /tmp/jar-$1 -c /tmp/jar-$1 -o /tmp/page -w '%{http_code}' http://10.0.9.1/)
  b=\${EPOCHREALTIME/./}
  who=-; [ "$code" = 200 ] && read -r line < /tmp/page && who=\${line##* }
  printf '\\035V %s %s %s\\037' "\${code:-000}" "$who" $(((b - a) / 1000)) > /dev/ttyS0
  sleep 0.4
done 2>/dev/null
`;
// For the checks and the learner: each person visits once, and the line says who, from where, the status and the server. One curl
// for each person, all at once: one curl for all would share one set of cookies between the people. Its cookie
// jars are its own: the visitors write theirs at the same time, and a jar read while it is written loses its cookie (measured: a person moved).
const ASK = 'sh /etc/lab/ask';
const ask = `# Each person visits the shop once, all at the same time. It prints
# name, address, status and server, in the order of /etc/lab/people.
while read -r name from; do
  rm -f /tmp/answer-$name
  curl -s -m 10 --interface $from -b /tmp/ask-$name -c /tmp/ask-$name -o /tmp/answer-$name -w '%{http_code}' http://10.0.9.1/ > /tmp/code-$name &
done < /etc/lab/people
wait
while read -r name from; do
  code=$(cat /tmp/code-$name) line=-
  [ "$code" = 200 ] && read -r line < /tmp/answer-$name
  echo "$name $from $code \${line##* }"
done < /etc/lab/people
`;
const EIGHT = Array.from({length: 8}, (_, i) => 21 + i), OFFICE = [1, 2, 3, 4, 5, 6];
const one = 'you 10.0.1.10\n', eight = EIGHT.map(n => `p${n} 10.0.1.${n}\n`).join(''), office = OFFICE.map(n => `o${n} 10.0.1.10\n`).join('');
const addresses = ['visitor', EIGHT.map(n => `ip addr add 10.0.1.${n}/24 dev eth0`).join('; ')];

// HAProxy's file for step 4: it keeps each browser on its server with a cookie, checks /ready, and sends a refused visitor elsewhere.
const haproxy = `global
  stats socket /run/haproxy.sock level admin
  maxconn 200

defaults
  mode http
  timeout connect 2s
  timeout client 10s
  timeout server 5s
  option redispatch

frontend shop
  bind :80
  default_backend servers

backend servers
  balance roundrobin
  cookie SERVER insert
  option httpchk GET /ready
  server web1 10.0.2.11:80 check cookie web1
  server web2 10.0.2.12:8080 check cookie web2
  server web3 10.0.2.13:80 check cookie web3
`;

// The shop at the start of a step: service is the file, people who visits, more any other files.
const shop = ({service, people = one, more = {}, setup = []}) => ({
  balancer: false, visitors: false,
  files: {
    ['lb:' + SERVICE]: service, 'lb:/etc/lab/restart': restart, 'visitor:/etc/lab/people': people,
    'visitor:/etc/lab/visit': {text: visit, mode: '755'}, 'visitor:/etc/lab/ask': ask,
    'web1:/etc/nginx/nginx.conf': webServer(), 'web2:/etc/nginx/nginx.conf': webServer(8080), 'web3:/etc/nginx/nginx.conf': webServer(), ...more,
  },
  setup: [
    // A visitor who gets no answer gives up after about 3 s, and the visitors' machine sends 10.0.9.1 to lb.
    ['visitor', 'sysctl -w net.ipv4.tcp_syn_retries=1; ip route replace 10.0.9.1 via 10.0.1.1'],
    ...[1, 2, 3].map(n => [`web${n}`, 'touch /srv/ready; nginx -s reload']), ...setup, ['lb', RESTART],
  ],
  after: [['visitor', 'setsid /etc/lab/visit </dev/null >/dev/null 2>&1 &']],
  ready: ['lb', 'nft list table ip shop'],
});

// ---- For the checks ----
const NAMES = {'10.0.2.11': 'web1', '10.0.2.12': 'web2', '10.0.2.13': 'web3'};
const next = async visitors => (await visitors(8, 45000)).slice(2);         // the first two may have come before the last change
// A few visitors, for a check that looks several times: the counter takes the numbers in turn, so any three visitors in a row meet
// each number once.
const few = async visitors => (await visitors(5, 45000)).slice(1);
const good = list => list.length >= 4 && list.every(v => v.code === '200');
const serversOf = list => new Set(list.filter(v => v.code === '200').map(v => v.server));
const rulesOn = async on => (await on('lb', RULES)).text;
// The map of the rule: [[number, address, port]], and the numbers that the counter or the hash gives without a server.
const mapOf = rules => [...rules.matchAll(/(\d+) : ([\d.]+) \. (\d+)/g)].map(([, n, address, port]) => [+n, address, +port]);
const gaps = rules => {
  const count = +(/\bmod (\d+)/.exec(rules)?.[1] ?? 0), named = mapOf(rules).map(([n]) => n);
  return /\bmap \{/.test(rules) && Array.from({length: Math.min(count, 100)}, (_, i) => i).some(i => !named.includes(i));
};
const GAPS = 'The counter gives a number that has no server in the map. lb does not know where to send such a visitor, and turns them away at once.';
const NORULE = '<p>lb has no rule for 10.0.9.1 now, so no visitor gets a page. Choose <strong>Reload</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
// Each person visits once: [{name, from, code, server}].
const asked = async on => (await on('visitor', ASK)).text.trim().split('\n').map(line => line.split(' ')).filter(words => words.length === 4)
  .map(([name, from, code, server]) => ({name, from, code, server}));
const failed = list => list.length === 0 || list.some(p => p.code !== '200');
const who = p => p.name.startsWith('o') ? `Person ${p.name.slice(1)} of the office` : `The person at ${p.from}`;
// Waits until the rule is as wanted, at most about fifteen seconds.
async function until({on, pause}, wanted) {
  const from = performance.now();
  while (performance.now() - from < 15000) { if (wanted(await rulesOn(on))) return true; await pause(250); }
  return wanted(await rulesOn(on));
}

const HOSTS = ['lb', 'visitor', 'web1', 'web2', 'web3'];

mountProject({
  file: {host: 'lb', path: SERVICE, name: 'Service', test: `sh -n ${SERVICE}`, reload: RESTART, keys: true},
  steps: [
    // ---- 1. One address for the shop: web2 is at port 8080 and the rule says 80; web3 is not in the rule, and its answers go to lb2.
    {
      scene: shop({service: rule, setup: [['web3', 'ip route replace default via 10.0.2.2']]}),
      hosts: ['lb', 'web1', 'web2', 'web3', 'visitor'],
      chips: [RULES, 'ss -ltn', 'ip route', 'curl -s http://10.0.9.1/'],
      async check({on, visitors, wrong}) {
        if ((await on('web2', 'pidof nginx')).code) return '<p>The web server on web2 has stopped. Start it again: run <code>nginx</code> on web2.</p>';
        if (!/:8080\s/.test((await on('web2', 'ss -ltn')).text)) return '<p>The web server on web2 no longer listens at port 8080. It has to stay there. Choose <strong>Reset</strong>, and change the rule instead.</p>';
        let list = await next(visitors), seen = serversOf(list);
        // A rule that chooses at random can leave a server out of six visitors: then watch up to 14 more.
        if (good(list) && seen.size < 3) {
          list = list.concat(await visitors(more => more.some(v => v.code !== '200') || serversOf([...list, ...more]).size === 3 || more.length >= 14, 60000));
          seen = serversOf(list);
        }
        if (good(list) && seen.size === 3) return null;
        const rules = await rulesOn(on);
        if (!rules.includes('10.0.9.1')) return NORULE;
        if (gaps(rules)) return `<p>${GAPS}</p>`;
        if (good(list) && /jhash/.test(rules)) return `<p>Every visitor gets a page, but only from ${[...seen].join(' and ')}. All the visitors here come from one address, 10.0.1.10, so a hash of the address gives them all the same number. Let the number change from one visitor to the next.</p>`;
        if (good(list)) return `<p>Every visitor gets a page, but only ${[...seen].join(' and ')} answer${seen.size === 1 ? 's' : ''}. Each of the three servers needs its own number in the map.</p>`;
        const bad = list.filter(v => v.code !== '200'), slow = bad.some(v => v.ms >= 2000), quick = bad.some(v => v.ms < 2000), hints = [];
        if (quick) {
          // A server in the map whose web server does not listen at the port that the map names.
          let deaf = null;
          for (const [, address, port] of mapOf(rules))
            if (NAMES[address] && !new RegExp(`:${port}\\s`).test((await on(NAMES[address], 'ss -ltn')).text)) deaf = NAMES[address];
          hints.push(deaf ? (wrong ? `Some visitors are turned away at once: the map sends them to a port of ${deaf} where nothing listens. On ${deaf}, <code>ss</code> with <code>-ltn</code> shows the port.`
            : 'Some visitors are turned away at once. Which server never answers in the row of visitors? Does its web server listen at the port that the map names for it?')
            : 'Some visitors are turned away at once. Ask 10.0.9.1 a few times with <code>curl</code> on visitor, and compare the rule with the servers.');
        }
        if (slow) {
          // A server in the map whose answers to the visitors do not go back through lb.
          let lost = null;
          for (const [, address] of mapOf(rules))
            if (NAMES[address] && !/ via 10\.0\.2\.1 /.test((await on(NAMES[address], 'ip route get 10.0.1.10')).text)) lost = NAMES[address];
          hints.push(lost ? (wrong ? `Other visitors wait three seconds and get nothing. Their requests reach ${lost}, but its answers do not come back through lb. Run <code>ip route</code> on ${lost} and on web1: where does the line that begins with <code>default</code> lead?`
            : 'Other visitors wait three seconds and get nothing. Their requests reach a server, but the answers do not come back. Which way do the answers take?')
            : 'Other visitors wait three seconds and get nothing: nothing answers them where the rule sends them. Look at each address in the map.');
        }
        if (quick && slow) hints.unshift('There are two kinds of failure, with different causes.');
        return `<p>${hints.join(' ').replace(/^Other/, 'Some')}</p>`;
      },
      answer: `<p>The map needs all three servers, with the port of each, and the counter needs three numbers. Between the lines <code>nft -f -</code> and <code>END</code>, the end of the rule is:</p><pre class="code-block">    dnat to numgen inc mod 3 map {
      0 : 10.0.2.11 . 80,
      1 : 10.0.2.12 . 8080,
      2 : 10.0.2.13 . 80
    }</pre><p>Choose <strong>Reload</strong>. The answers of web3 go to lb2, which does not pass them on. Run this on web3:</p><pre class="code-block">ip route replace default via 10.0.2.1</pre>`,
      passed: 'Every visitor gets a page from one of the three servers. They all ask 10.0.9.1 at port 80, and need not know that web2 listens at another port.',
    },
    // ---- 2. Servers that come and go: the program asks /alive, and its counter always gives 0, 1 and 2.
    {
      scene: shop({service: keeper()}),
      begin: {files: {['lb:' + SERVICE]: keeper()}, setup: [['lb', RESTART]]},
      hosts: ['lb', 'web3', 'visitor', 'web1', 'web2'],
      chips: [RULES, 'nginx -s stop', 'rm /srv/ready; nginx', 'touch /srv/ready', 'curl -i http://10.0.2.13/alive', 'curl -i http://10.0.2.13/ready'],
      async check({on, visitors, pause, wrong}) {
        if (!(await rulesOn(on)).includes('10.0.9.1')) return NORULE;
        try {
          await on('web3', 'nginx -s stop');
          await pause(3000);
          const stopped = await few(visitors);
          if (!good(stopped)) {
            const rules = await rulesOn(on);
            if (rules.includes('10.0.2.13')) return '<p>Check stopped the web server on web3. Three seconds later the rule still sent visitors to it, and they were turned away. The program should leave out a server that does not answer.</p>';
            if (gaps(rules)) return `<p>Check stopped the web server on web3, and the program took web3 out of the map. But some visitors were still turned away. ${GAPS}${wrong ? ' How many servers are left, and how many numbers does the counter give?' : ''}</p>`;
            return '<p>Check stopped the web server on web3, and the program took web3 out of the map. But some visitors still got no page. Look at the rule on lb while web3 is stopped: does every visitor have a server that works?</p>';
          }
          await on('web3', 'rm -f /srv/ready; nginx');
          await pause(2500);
          const loading = await few(visitors);
          if (!good(loading)) {
            const rules = await rulesOn(on);
            if (rules.includes('10.0.2.13') && loading.some(v => v.code === '503')) return `<p>Check started web3 again, and web3 is still loading its prices. But the rule already sends visitors to it, and they get the error 503. ${wrong ? 'On web3, compare <code>/alive</code> and <code>/ready</code> while it loads. Which one does the program ask for?' : 'What does the program ask web3, and what does web3 answer there now?'}</p>`;
            return '<p>Check started web3 again, and while it loaded its prices some visitors got no page. Look at the rule on lb, and at the row of visitors.</p>';
          }
          await on('web3', 'touch /srv/ready');
          const later = await visitors(list => list.at(-1).server === 'web3', 20000);
          return later.at(-1)?.server === 'web3' ? null : '<p>Nobody got an error. But web3 has loaded its prices, and after 20 seconds it still gets no visitors. The program has to go on asking web3, and put it back when it is ready.</p>';
        } finally {
          await on('web3', 'touch /srv/ready; pidof nginx >/dev/null || nginx');
        }
      },
      answer: `<p>The program asks <code>/alive</code>, which answers as soon as the web server runs. It should ask the page that waits for the prices:</p><pre class="code-block">page=/ready</pre><p>And the counter always gives 0, 1 and 2, also when only two servers are in the map. It should give one number for each server in the map, and the program counts them in <code>n</code>:</p><pre class="code-block">    ip daddr 10.0.9.1 tcp dport 80 dnat to numgen inc mod $n map { $map }</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
      passed: 'The rule follows the servers now. A server that stops leaves it within two seconds, and one that starts comes in when it is ready. In those two seconds visitors can still be turned away: nothing in the kernel checks the servers.',
    },
    // ---- 3. Each person on their server: the hash of the address, with a seed, or the people move when the rule is written again.
    {
      scene: shop({service: kept, people: eight, setup: [addresses]}),
      begin: {files: {'visitor:/etc/lab/people': eight}, setup: [addresses]},
      hosts: ['lb', 'visitor', 'web3', 'web1', 'web2'],
      chips: [ASK, RULES, 'rm /srv/ready', 'touch /srv/ready', 'cat /etc/lab/people'],
      async check({on, pause, wrong}) {
        const first = await asked(on), second = await asked(on);
        if (failed(first) || failed(second)) return (await rulesOn(on)).includes('10.0.9.1')
          ? '<p>Not every person gets a page. On visitor, the chip with <code>ask</code> shows what each person gets. Then look at the rule on lb.</p>' : NORULE;
        const moved = first.find((p, i) => p.server !== second[i]?.server);
        if (moved) return `<p>${who(moved)} came to ${moved.server}, and next time to ${second[first.indexOf(moved)].server}. ${(await rulesOn(on)).includes('numgen')
          ? 'The rule still counts: each new connection gets the next number, whoever sends it. What could the number be calculated from instead?'
          : 'The number has to be calculated from something that is the same in all the connections of one person.'}</p>`;
        const used = [...new Set(first.map(p => p.server))];
        if (used.length < 2) return `<p>Each person keeps their server, but all eight come to ${used[0]}. Each person has an address of their own. Is that what the number is calculated from?</p>`;
        try {
          await on('web3', 'rm -f /srv/ready');
          if (!(await until({on, pause}, rules => !rules.includes('10.0.2.13')))) return '<p>Each person keeps their server. Then Check made web3 not ready, and fifteen seconds later the rule still named it. The Service has to leave out a server that is not ready, as in step 2.</p>';
          await on('web3', 'touch /srv/ready');
          if (!(await until({on, pause}, rules => rules.includes('10.0.2.13')))) return '<p>Each person keeps their server. But when web3 was ready again, fifteen seconds later it was still not in the rule.</p>';
          await pause(1000);
          const back = await asked(on);
          if (failed(back)) return '<p>web3 came back into the rule, and then some people got no page. Look at the rule on lb.</p>';
          const changed = first.filter((p, i) => p.server !== back[i]?.server);
          if (changed.length) return `<p>Each person keeps their server, as long as the rule stays as it is. Then web3 left the rule and came back, so the map is as it was. But ${changed.length} of the eight people now come to another server than before. The program wrote the rule again each time. ${wrong
            ? 'Read the part of nft\'s manual on hash expressions: what else does <code>jhash</code> take, besides what it is calculated from?' : 'What could make the same sum come out differently in a new rule?'}</p>`;
          return null;
        } finally {
          await on('web3', 'touch /srv/ready');
        }
      },
      answer: `<p>The number has to be calculated from the person's address with <code>jhash</code>. Each new rule also gets a new <strong>seed</strong>, a starting value for the sum, unless the rule names one. So give it a seed of your own, any number:</p><pre class="code-block">    ip daddr 10.0.9.1 tcp dport 80 dnat to jhash ip saddr mod $n seed 1 map { $map }</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
      passed: 'Each person comes back to their server, also after the program has written the rule again. While web3 was out, the hash shared the people between two servers, so some people of web1 and web2 moved for that time too.',
    },
    // ---- 4. The kernel or a program: one office behind one address. Only HAProxy, with its cookie, can tell the people apart.
    {
      scene: shop({service: sticky, people: office, more: {'lb:/etc/haproxy/haproxy.cfg': haproxy}}),
      begin: {files: {'visitor:/etc/lab/people': office, 'lb:/etc/haproxy/haproxy.cfg': haproxy}},
      hosts: ['lb', 'visitor', 'web2', 'web1', 'web3'],
      chips: [ASK, 'cat /etc/haproxy/haproxy.cfg', 'haproxy -D -f /etc/haproxy/haproxy.cfg', RULES, 'ss -ltn'],
      async check({on, wrong}) {
        const first = await asked(on), second = await asked(on), rules = await rulesOn(on);
        const haproxyRuns = !(await on('lb', 'pidof haproxy')).code, direct = /10\.0\.2\.1[123]\b/.test(rules);
        if (failed(first) || failed(second)) {
          if (!haproxyRuns && /dnat to 10\.0\.[12]\.1[ :]/.test(rules)) return '<p>The rule sends the visitors of 10.0.9.1 to lb itself, but nothing listens at port 80 there. Which program should, and does it run?</p>';
          return '<p>Not everybody in the office gets a page. On visitor, the chip with <code>ask</code> shows what each person gets. Look also at the rule on lb.</p>';
        }
        const moved = first.find((p, i) => p.server !== second[i]?.server), used = [...new Set(first.map(p => p.server))];
        if (!moved && used.length > 1) {
          try {
            await on('web2', 'nginx -s stop');
            const stopped = await asked(on), lost = stopped.find(p => p.code !== '200');
            if (lost) return `<p>Each person keeps their server, and the office is shared. Then Check stopped the web server on web2, and ${who(lost)} got no page. ${direct
              ? 'The kernel passes a refusal on to the visitor, and tries no other server.' : 'Which balancer tries another server when one refuses?'}</p>`;
          } finally {
            await on('web2', 'pidof nginx >/dev/null || nginx');
          }
          return null;
        }
        if (haproxyRuns && direct) return '<p>HAProxy runs. But the rule on lb still sends the visitors of 10.0.9.1 straight to the web servers, so HAProxy never sees them.</p>';
        if (moved) return `<p>${who(moved)} came to ${moved.server}, and next time to ${second[first.indexOf(moved)].server}. A person has to come back to the server that has their basket.</p>`;
        return `<p>Each person keeps their server, but the whole office comes to ${used[0]}. All six people come from one address, 10.0.1.10, so whatever chooses by the address sends them all to one server. ${wrong
          ? 'Lesson 21.3 had such an office. What else does each person\'s browser send, that is not the same for all six?' : 'What else could tell the six people apart?'}</p>`;
      },
      answer: `<p>The kernel sees only addresses and ports, and the whole office has one address. HAProxy can give each browser a cookie with the name of its server, and its file is ready. Start it on lb:</p><pre class="code-block">haproxy -D -f /etc/haproxy/haproxy.cfg</pre><p>Then make the Service send the visitors of 10.0.9.1 to HAProxy on lb, and not to the web servers. Replace the whole file with this, and choose <strong>Reload</strong>:</p><pre class="code-block">nft -f - &lt;&lt;'END'
table ip shop
delete table ip shop
table ip shop {
  chain visitors {
    type nat hook prerouting priority dstnat;
    ip daddr 10.0.9.1 tcp dport 80 dnat to 10.0.2.1:80
  }
}
END</pre>`,
      passed: 'HAProxy tells the people apart by their cookies, which the kernel never reads, and it tries another server when one refuses. The rule in the kernel still gives the shop its address. It is quick and needs no program of its own, so it suits a job that only shares out connections.',
    },
  ],
});
