// 20.4 Two sites. North is lb, south is lb2. Each web server makes one page at a time, and a page takes about a second (nginx: limit_conn 1,
// limit_rate). A visitor comes every 0.7 s, so one server is too few and two are enough. A small script on dns stands for a service
// that watches the sites and changes the name.
import { mountLesson } from '../../lesson.mjs';

const NAME = 'www.shop.example';
const NGINX = `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log;
events { worker_connections 128; }
http {
  access_log /var/log/nginx/access.log;
  limit_conn_zone $server_name zone=one:32k;
  server {
    listen 80;
    root /srv;
    location / { return 200 "hello from $hostname\\n"; }
    location /order { limit_conn one 1; limit_rate 10k; add_header X-Server $hostname; default_type text/plain; }
  }
}
`;
const site = servers => `global
  stats socket /run/haproxy.sock level admin
  maxconn 200

defaults
  mode http
  timeout connect 2s
  timeout client 10s
  timeout server 5s
  timeout queue 1s

frontend shop
  bind :80
  default_backend servers

backend servers
  balance roundrobin
${servers.map(n => `  server web${n} 10.0.2.1${n}:80 check maxconn 1\n`).join('')}`;
const DNS = 'dnsmasq --no-resolv --no-hosts --addn-hosts=/etc/lab/names --pid-file=/run/dnsmasq.pid';
const WATCH = `#!/bin/sh
# Once a second: does north answer? After two failures in a row, the name gets the address of south.
bad=0
while sleep 1; do
  if curl -s -m 1 -o /dev/null http://10.0.1.1/; then bad=0; else bad=$((bad + 1)); fi
  [ $bad = 2 ] || continue
  echo '10.0.1.2 ${NAME}' > /etc/lab/names
  kill -HUP $(cat /run/dnsmasq.pid)
done
`;
const COME = `#!/bin/bash
# A visitor every 0.7 s, whatever happens to the others. Each asks dns for the address, and gives up after 3 seconds.
one() {
  local ms
  set -- $(curl -s -m 3 -o /dev/null -w '%{http_code} %{time_total} %header{x-server}' http://${NAME}/order)
  ms=\${2/./}; ms=$((10#$ms / 1000))
  [ "$1" = 200 ] || set -- "$1" "$2"
  printf '\\035V %s %s %s\\037' "$1" "\${3:--}" $ms > /dev/ttyS0
}
while :; do one & sleep 0.7; done
`;
const scene = ({north, south, name, setup = [], after = []}) => ({
  balancer: ['lb', 'lb2'], visitors: null,
  files: {...Object.fromEntries(['web1', 'web2', 'web3'].map(host => [`${host}:/etc/nginx/nginx.conf`, NGINX])),
    'lb:/etc/haproxy/haproxy.cfg': site(north), 'lb2:/etc/haproxy/haproxy.cfg': site(south),
    'dns:/etc/lab/names': `${name} ${NAME}\n`, 'dns:/etc/lab/watch': {text: WATCH, mode: '755'}, 'visitor:/etc/lab/come': {text: COME, mode: '755'}},
  setup: [...['web1', 'web2', 'web3'].map(host => [host, "head -c 15000 /dev/zero | tr '\\0' x > /srv/order; nginx -s reload"]), ...setup, ['dns', DNS]],
  after: [...after, ['visitor', 'setsid /etc/lab/come </dev/null >/dev/null 2>&1 &']],
});
const good = list => list.every(v => v.code === '200');

mountLesson({
  right: 'C',
  example: {
    scene: scene({north: [2, 3], south: [1], name: '10.0.1.1', after: [['dns', 'setsid /etc/lab/watch </dev/null >/dev/null 2>&1 &']]}),
    hosts: ['visitor', 'dns', 'lb', 'lb2'],
    chips: [`nslookup ${NAME}`, 'cat /etc/lab/watch', 'cat /etc/haproxy/haproxy.cfg', 'ip link set eth0 up'],
    run: {
      on: 'lb', command: 'ip link set eth0 down', note: 'North is cut off now.',
      before: list => list.length >= 6 && good(list.slice(-6)),
      until(list) { const at = list.findIndex(v => v.server === 'web1'); return at >= 0 && list.length - at > 18; },
      after({list}) {
        const south = list.slice(list.findIndex(v => v.server === 'web1')).filter(v => v.code !== '000'), errors = south.filter(v => v.code !== '200').length;
        if (!errors || !south.some(v => v.code === '200')) return {odd: 'This run was unusual: south did not have too much work. Choose Run to see it again.'};
        return {text: `In your run, ${errors} of the ${south.length} visitors who came to south got the error 503.`};
      },
    },
  },
  fix: {
    scene: scene({north: [1], south: [2], name: '10.0.1.2', setup: [['web1', 'nginx -s stop']], after: [['lb', 'ip link set eth0 down']]}),
    hosts: ['lb2', 'dns', 'visitor', 'web2', 'web3'],
    chips: [`nslookup ${NAME}`, 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,18', 'curl -s http://10.0.2.13/'],
    file: {host: 'lb2'},
    async check({on, stat, visitors}) {
      const now = await stat('servers', {host: 'lb2'}), most = await stat('servers', {host: 'lb2', field: 'slim'});
      if (!Object.keys(now).length) return '<p>The balancer of south does not run with these servers. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      if (!(await on('visitor', `nslookup ${NAME}`)).text.includes('10.0.1.2')) return '<p>The name no longer leads to south. Choose <strong>Reset</strong>, and change only the file of south\'s balancer.</p>';
      const text = (await on('lb2', 'cat /etc/haproxy/haproxy.cfg')).text.replace(/#.*/g, '');
      if (!/server\s+\S+\s+10\.0\.2\.12:80\b/.test(text)) return '<p>web2 still has to do its part. Put its line back.</p>';
      if (/server\s+\S+\s+10\.0\.2\.11:80\b/.test(text)) return '<p>web1 stands in north, which is off. Which servers does south have? Look at the picture.</p>';
      if (!/server\s+\S+\s+10\.0\.2\.13:80\b/.test(text)) return '<p>All visitors come to south now, and web2 makes one page at a time. A longer queue does not make it faster. Compare the servers of south in the picture with those in the file.</p>';
      if (Object.values(most).some(limit => limit !== '1')) return '<p>web2 and web3 can each make one page at a time, and refuse a second visitor. So each of their lines needs <code>maxconn</code> with the number 1.</p>';
      const down = Object.keys(now).find(name => now[name].startsWith('DOWN'));
      if (down) return `<p>The balancer says that ${down.replace(/[^\w.-]/g, '')} is down. Compare its address and port with the picture and with the other line.</p>`;
      // Those who were already in the queue do not count.
      await visitors(list => list.length >= 6 && good(list.slice(-4)), 20000);
      const list = await visitors(14, 40000);
      return list.length < 14 || !good(list) ? '<p>Some visitors still get an error. Choose <strong>Check</strong> once more. If that does not help, choose <strong>Undo all changes</strong>, and begin again.</p>' : null;
    },
    answer: '<p>South has two servers, and its balancer knows only one of them. Add this line at the end of the file:</p><pre class="code-block">  server web3 10.0.2.13:80 check maxconn 1</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'South has enough servers for all visitors now, and every one gets a page while north is off.',
  },
});
