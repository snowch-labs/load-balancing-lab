// 20.1 The way back. IPVS on lb with direct routing. The visitors are on `inside`, because direct routing needs no router then.
// The photo is large, so that the answers are much more than the requests. The kernel updates these numbers every 2 s.
import { mountLesson } from '../../lesson.mjs';
import { SHARED, FORGET, quiet, table, tableOf, addressHint } from './shared.mjs';

const NGINX = `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log;
events { worker_connections 128; }
http {
  access_log /var/log/nginx/access.log;
  server {
    listen 80;
    root /srv;
    add_header X-Server $hostname;
    location / { return 200 "hello from $hostname\\n"; }
    location /photo { default_type image/jpeg; }
  }
}
`;
const COME = `#!/bin/bash
# One visitor after another asks for the photo, and gives up after 2 seconds.
while :; do
  set -- $(curl -s -m 2 -o /dev/null -w '%{http_code} %{time_total} %header{x-server}' http://${SHARED}/photo)
  ms=\${2/./}; ms=$((10#$ms / 1000))
  printf '\\035V %s %s %s\\037' "$1" "\${3:--}" $ms > /dev/ttyS0
  sleep 0.4
done
`;
const servers = ['web1', 'web2', 'web3'], RUN = 'ipvsadm -Ln --stats | tr -s " "';
const scene = lost => ({
  balancer: false, visitors: null,
  files: {...Object.fromEntries(servers.map(name => [`${name}:/etc/nginx/nginx.conf`, NGINX])), 'inside:/etc/lab/come': {text: COME, mode: '755'}},
  setup: [FORGET, ...servers.map(name => [name, 'head -c 100000 /dev/urandom > /srv/photo; nginx -s reload']), ...servers.map(name => quiet(name, name === lost ? '' : SHARED)),
    ['lb', `ip addr add ${SHARED}/32 dev eth1`], table('lb', 'rr', ['10.0.2.11', '10.0.2.12', '10.0.2.13'])],
  after: [['inside', 'setsid /etc/lab/come </dev/null >/dev/null 2>&1 &']],
});

mountLesson({
  right: 'C',
  example: {
    scene: scene(),
    hosts: ['lb', 'web1', 'web2', 'web3', 'inside'],
    chips: [RUN, 'ipvsadm -Ln', 'ip -br addr', `curl -s http://${SHARED}/`],
    run: {
      on: 'lb', command: RUN,
      before: list => list.length >= 8 && servers.every(name => list.some(v => v.server === name)), until: () => true,
      shows: /TCP\s+10\.0\.2\.100:80\s+\d+\s+[1-9]\d*[KM]?\s+0\s/,
      after({text}) {
        const [, visits, into] = /TCP\s+\S+:80\s+(\d+)\s+(\S+)/.exec(text) ?? [];
        return visits ? {text: `In your run, lb passed on ${into} packets of ${visits} visitors, and none of their answers. The photos were about ${(visits / 10).toFixed(1)} MB together.`} : {};
      },
    },
  },
  fix: {
    scene: scene('web3'),
    hosts: ['web3', 'web1', 'web2', 'lb', 'inside'],
    chips: ['ip -br addr', 'ipvsadm -Ln', RUN, `curl -s -m 2 http://${SHARED}/`],
    async check({on, visitors}) {
      const {servers: listed} = await tableOf(on, 'lb');
      if (!listed.length) return '<p>lb has no servers in its table now. Choose <strong>Reset</strong>, and leave lb as it is.</p>';
      for (const n of [1, 2, 3]) if (!listed.includes(`10.0.2.1${n}`)) return `<p>web${n} gets no visitors now, because lb's table no longer has it. All three servers should work. Choose <strong>Reset</strong>, and leave lb as it is.</p>`;
      for (const name of ['web3', 'web1', 'web2']) { const hint = await addressHint(on, name); if (hint) return hint; }
      await on(...FORGET);
      // A visitor may still be waiting for web3, so the first two do not count.
      const list = (await visitors(11, 40000)).slice(2);
      if (list.length < 9 || list.some(v => v.code !== '200')) return '<p>Some visitors still get no photo. Look at the row of the server that gives none, and compare its addresses with those of another server.</p>';
      return servers.every(name => list.some(v => v.server === name)) ? null : '<p>Every visitor gets a photo, but not every server gives one. Something other than lb answers for the shared address. Choose <strong>Reset</strong>, and compare web1 with web3.</p>';
    },
    answer: `<p>web3 does not have the shared address, so it drops the packets that lb passes on to it. Run this on web3:</p><pre class="code-block">ip addr add ${SHARED}/32 dev lo</pre><p>Then choose <strong>Check</strong>.</p>`,
    passed: 'web3 takes the packets for the shared address now, and sends its photos straight to the visitors.',
  },
});
