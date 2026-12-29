// What several pages of this chapter use: the kernel as balancer (IPVS) with direct routing on the network 10.0.2.0/24, one
// shared address, and visitors on the host `inside`, which is on the same network as the servers.
export const SHARED = '10.0.2.100';

// The two settings keep a host that has the shared address on lo from answering ARP for it, or naming it in its own ARP.
const QUIET = 'sysctl -qw net.ipv4.conf.all.arp_ignore=1 net.ipv4.conf.all.arp_announce=2';
export const quiet = (host, address = SHARED) => [host, address ? `${QUIET}; ip addr add ${address}/32 dev lo` : QUIET];

// After a try with the address on eth0 of a server, inside goes on sending everything to that server, also after the address was taken
// away there and after a reset. So the scenes and the checks make it ask the network anew.
export const FORGET = ['inside', 'ip neigh flush all'];

// One host's table: how it chooses, and its servers.
export const table = (host, how, servers, address = SHARED) => [host, `ipvsadm -A -t ${address}:80 -s ${how}` +
  servers.map(server => `; ipvsadm -a -t ${address}:80 -r ${server} -g`).join('')];

const keepalived = priority => `vrrp_instance shop {
  interface eth1
  state BACKUP
  virtual_router_id 51
  priority ${priority}
  advert_int 1
  virtual_ipaddress {
    ${SHARED}/32
  }
}
`;
// A visitor who keeps one connection open. bash alone cannot choose the address that it comes from, so socat connects.
const KEEP = `#!/bin/bash
# keep ADDRESS FROM GAP: a visitor with the address FROM keeps one connection open, and asks for a page on it again and
# again. When the connection breaks, or gives no answer for 20 s (on a slow machine TCP may try again late), it reports an error and connects again.
trap '' PIPE      # a connection that is cut must not end this script
say() { printf '\\035V %s %s %s\\037' "$1" "$2" $(((\${EPOCHREALTIME/./} - began) / 1000)) > /dev/ttyS0; }
page() {
  local line
  printf 'GET / HTTP/1.1\\r\\nHost: shop.example\\r\\n\\r\\n' >&$out || return 1
  read -r -t 20 line <&$in || return 1
  while read -r -t 20 line <&$in; do [ "$line" = $'\\r' ] && break; done
  read -r -t 20 body <&$in
}
while :; do
  began=\${EPOCHREALTIME/./}
  coproc LINK { exec socat - TCP:$1:80,bind=$2,connect-timeout=2; }
  in=\${LINK[0]} out=\${LINK[1]} pid=$LINK_PID
  while page; do say 200 \${body##* }; sleep $3; began=\${EPOCHREALTIME/./}; done
  say 000 -
  kill $pid; wait $pid
  sleep 0.5
done 2>/dev/null
`;
// The last number of each visitor's address. With the hash sh and web1, web2, web3 they go to web2, web1, web3 and web1.
const VISITORS = [61, 62, 64, 66];

// Two balancers with one address (keepalived moves it), and four visitors with open connections.
export const pair = (...setup) => ({
  balancer: false, visitors: null,
  files: {'lb:/etc/keepalived/keepalived.conf': keepalived(150), 'lb2:/etc/keepalived/keepalived.conf': keepalived(100),
    'inside:/etc/lab/keep': {text: KEEP, mode: '755'}},
  setup: [FORGET, ...['lb', 'lb2'].map(host => [host, 'sysctl -qw net.ipv4.vs.sloppy_tcp=1']), ...setup,
    ['inside', VISITORS.map(n => `ip addr add 10.0.2.${n}/24 dev eth0`).join('; ')]],
  after: [
    ['lb', `keepalived; i=0; until ip addr show dev eth1 | grep -q ${SHARED}; do i=$((i + 1)); [ $i -gt 60 ] && break; sleep 0.2; done`],
    ['lb2', 'keepalived'],
    ['inside', VISITORS.map(n => `setsid /etc/lab/keep ${SHARED} 10.0.2.${n} 1 </dev/null >/dev/null 2>&1 & sleep 0.3`).join('; ')],
  ],
});

// ---- For the checks ----
// The servers in a host's table, in order, and how it chooses: {how: 'sh', servers: ['10.0.2.11', …]}.
export async function tableOf(on, host) {
  const {text} = await on(host, 'ipvsadm -Ln');
  return {how: /^TCP\s+\S+:80 (\w+)/m.exec(text)?.[1], servers: [...text.matchAll(/^\s+-> ([\d.]+):80\s+Route\s+[1-9]/gm)].map(m => m[1])};
}
// A hint when a server does not have the shared address as it should, or null.
export async function addressHint(on, host) {
  const {text} = await on(host, 'ip -o -4 addr'), mine = text.split('\n').filter(line => line.includes(` ${SHARED}/`));
  if (mine.some(line => / eth0 /.test(line))) return `<p>${host} has the address on <code>eth0</code> now, so it tells the network about it, and all visitors may go straight to ${host}. Take it away there, or choose <strong>Reset</strong>. On which interface do the other servers have it?</p>`;
  if (!mine.length) return `<p>Some visitors get no answer: those that lb passes on to ${host}. Run this on web1 and on ${host}, and compare:</p><pre class="code-block">ip -br addr</pre>`;
  if (!mine.some(line => line.includes(`${SHARED}/32 `))) return `<p>${host} has the address, but with another number after the slash, so it takes the whole network for its own. Choose <strong>Reset</strong>, and compare with web1.</p>`;
  return null;
}
const holds = async (on, host) => (await on(host, 'ip addr show dev eth1')).text.includes(` ${SHARED}/`);
// Cuts lb off, looks what happens to the open connections, and puts lb back. How many errors there were, or a hint.
export async function takeOver({on, visitors, pause}) {
  await on(...FORGET);
  await on('lb', 'ip link set eth1 up');
  for (let i = 0; i < 60 && !(await holds(on, 'lb')); i++) await pause(250);
  if (!(await holds(on, 'lb'))) return '<p>lb does not have the shared address, so the check cannot begin. Choose <strong>Reset</strong>, and try again.</p>';
  // Visitors that were stuck before may still be waiting, so first there have to be eight good answers in a row.
  const good = await visitors(list => list.length >= 8 && list.slice(-8).every(v => v.code === '200'), 25000);
  if (good.length < 8 || good.slice(-8).some(v => v.code !== '200')) return '<p>Visitors still get errors, also while lb works. Look at the servers first: which of them gives no page?</p>';
  await on('lb', 'ip link set eth1 down');
  const list = await visitors(16, 60000), errors = list.filter(v => v.code !== '200').length, moved = await holds(on, 'lb2');
  await on('lb', 'ip link set eth1 up');
  if (!moved) return '<p>lb was cut off, and lb2 did not take its place. Choose <strong>Reset</strong>, and try again.</p>';
  return list.length < 16 && !errors ? '<p>The visitors were too slow for this check. Choose <strong>Check</strong> once more.</p>' : errors;
}
