// What the pages of this chapter share: the names in a file for dnsmasq on dns, visitors who ask DNS for the shop, and a balancer
// on lb and on lb2. www.shop.example is not in visitor's /etc/hosts, so it is asked over DNS.
import { shop } from '../../configs.mjs';

export const FILE = '/etc/lab/dnsmasq.conf', SITE = 'www.shop.example';
export const record = (address, ttl, name = SITE) => `host-record=${name},${address}${ttl === undefined ? '' : ',' + ttl}`;
// The name server's file. listen: its address, when a cache has 10.0.1.53.
export const names = (records, listen = '10.0.1.53') => `no-resolv
no-hosts
local=/shop.example/
listen-address=${listen}
bind-interfaces

${records.join('\n')}
`;
// Loads a changed file: dnsmasq reads its file only when it starts.
const RESTART = `#!/bin/sh
# Starts the shop's name server again, so that it reads ${FILE}.
kill $(cat /run/dnsmasq.pid) 2>/dev/null
while kill -0 $(cat /run/dnsmasq.pid 2>/dev/null) 2>/dev/null; do sleep 0.1; done
exec dnsmasq -C ${FILE} -u root -x /run/dnsmasq.pid
`;
// One visitor after another, each with a curl of its own. The row says which balancer answered. While the name server
// starts again the visitor asks once more, and that time counts.
const visitors = (gap, name) => `#!/bin/bash
mkfifo /tmp/.pause; exec 9<>/tmp/.pause
while :; do
  a=\${EPOCHREALTIME/./}
  while :; do
    r=$(curl -s -o /dev/null --connect-timeout 5 -m 15 -w '%{http_code}|%{remote_ip}' http://${name}/)
    [ $? = 6 ] || break
    read -r -t 0.2 -u 9
    [ $((\${EPOCHREALTIME/./} - a)) -gt 10000000 ] && break
  done
  case $r in *'|10.0.1.1') who=lb;; *'|10.0.1.2') who=lb2;; *) who=-;; esac
  printf '\\035V %s %s %s\\037' "\${r%%|*}" $who $(((\${EPOCHREALTIME/./} - a) / 1000)) > /dev/ttyS0
  read -r -t ${gap} -u 9
done
`;
const CACHE = `no-resolv
no-hosts
listen-address=10.0.1.53
bind-interfaces
server=10.0.1.54
`;
// {records, cache: a name server between the visitors and the shop's, come: false for no visitors, name, gap, setup, after}
export function scene({records, cache = false, come = true, name = SITE, gap = 0.4, setup = [], after = []}) {
  return {
    files: {
      'lb:/etc/haproxy/haproxy.cfg': shop(), 'lb2:/etc/haproxy/haproxy.cfg': shop(),
      [`dns:${FILE}`]: names(records, cache ? '10.0.1.54' : undefined),
      'dns:/etc/lab/restart': {text: RESTART, mode: '755'},
      ...(cache ? {'dns:/etc/lab/cache.conf': CACHE} : {}),
      ...(come ? {'visitor:/etc/lab/visitors': {text: visitors(gap, name), mode: '755'}} : {}),
    },
    setup: [
      ...(cache ? [['dns', 'ip addr add 10.0.1.54/24 dev eth0'], ['dns', 'dnsmasq -C /etc/lab/cache.conf -u root -x /run/cache.pid']] : []),
      ['dns', '/etc/lab/restart'], ...setup],
    balancer: ['lb', 'lb2'],
    after: [...(come ? [['visitor', 'curl -s --connect-timeout 5 --retry 5 --retry-all-errors --retry-delay 1 http://10.0.1.1/ http://10.0.1.2/']] : []), ...after, ...(come ? [['visitor', 'setsid /etc/lab/visitors </dev/null >/dev/null 2>&1 &']] : [])],
    visitors: come ? null : false, // null: the usual visitors do not come, and their row stays on the page
  };
}
// The editor for the name server's file.
export const file = {host: 'dns', path: FILE, name: 'name server', test: `dnsmasq --test -C ${FILE}`, reload: '/etc/lab/restart'};

// ---- For the checks ----
export const ROWS = ['lb', 'lb2'], usual = v => v.code === '200' && v.ms < 2000;
// The addresses that a name server gives for a name.
export async function addresses(on, name = SITE, server = '10.0.1.53') {
  const {text} = await on('visitor', `nslookup -type=a ${name} ${server}`);
  return [...text.matchAll(/^Address: *(10[\d.]+)$/gm)].map(match => match[1]).sort();
}
// How many seconds an answer of this name server may still be kept, as tcpdump shows it. The longest, when there are several.
export async function ttl(on, server, name = SITE) {
  const {text} = await on('visitor', `timeout 8 tcpdump -vvvnli eth0 -c 1 src ${server} and udp 2>/dev/null & sleep 1.5; nslookup -type=a ${name} ${server} >/dev/null 2>&1; wait`);
  const seconds = [...text.matchAll(/\[((?:\d+[wdhms])+)\] A /g)].map(([, time]) =>
    [...time.matchAll(/(\d+)([wdhms])/g)].reduce((sum, [, n, unit]) => sum + n * {w: 604800, d: 86400, h: 3600, m: 60, s: 1}[unit], 0));
  return seconds.length ? Math.max(...seconds) : null;
}
export const NO_NAME = '<p>The name server gives no address for this name. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Undo all changes</strong>.</p>';
// A line of the file as a page shows it: on a phone it breaks after a comma, so that the address is in view.
export const shown = (...lines) => `<pre class="code-block net-command">${lines.map(line => line.replace(',', ',<wbr>')).join('\n')}</pre>`;
