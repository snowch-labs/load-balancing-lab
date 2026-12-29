// What every page of this chapter begins with: HAProxy on lb and lb2, and keepalived, which gives one of them the shared address.
import { shop, web } from '../../configs.mjs';

export const KEEPALIVED = '/etc/keepalived/keepalived.conf';
export const holds = 'ip -4 -br addr show dev eth0';

// keepalived runs a script only when the file says who runs it.
export const SCRIPTS = `global_defs {
  script_user root
  enable_script_security
}
`;
export const script = (name, program) => `vrrp_script ${name} {
  script "/bin/pgrep ${program}"
  interval 1
}
`;
export const keepalived = ({state, priority, id = 51, address = '10.0.1.100', before = '', track = ''}) => `${before}vrrp_instance shop {
  state ${state}
  interface eth0
  virtual_router_id ${id}
  priority ${priority}
  virtual_ipaddress {
    ${address}/24
  }
${track ? `  track_script {\n    ${track}\n  }\n` : ''}}
`;

// The page names the balancer that it came through, so the row of visitors can show lb and lb2.
const balancer = shop({}, {frontend: ['http-request set-header X-Balancer %[hostname]']});
const server = web({page: 'hello from $hostname, through $http_x_balancer\\n'});
export function pair({lb = keepalived({state: 'MASTER', priority: 110}), lb2 = keepalived({state: 'BACKUP', priority: 100}), files = {}, setup = [], after = [],
  address = '10.0.1.100', gap = 0.4, ready = ['visitor', `curl -s -f -m 1 http://${address}/`]} = {}) {
  return {
    files: {'lb:/etc/haproxy/haproxy.cfg': balancer, 'lb2:/etc/haproxy/haproxy.cfg': balancer, [`lb:${KEEPALIVED}`]: lb, [`lb2:${KEEPALIVED}`]: lb2,
      ...Object.fromEntries(['web1', 'web2', 'web3'].map(name => [`${name}:/etc/nginx/nginx.conf`, server])), ...files},
    setup: [...['web1', 'web2', 'web3'].map(name => [name, 'nginx -s reload']), ...setup],
    balancer: ['lb', 'lb2'],
    after: [['lb', 'keepalived'], ['lb2', 'keepalived'], ...after],
    ready, visitors: {to: address, gap},
  };
}
// The editor for keepalived's file.
export const file = host => ({host, path: KEEPALIVED, name: 'keepalived program', test: 'keepalived -t', reload: 'kill -HUP $(cat /run/keepalived.pid)', keys: true});

// A scene that begins when HOST has the address. A reload in the first tenth of a second after its start can leave keepalived stuck.
export const settled = (host, address = '10.0.1.100') => [host, `${holds} | grep -q ' ${address}/'`];

// Who holds the address now: 'lb', 'lb2', 'lb lb2' or ''.
export async function holders(on, address = '10.0.1.100') {
  const names = [];
  for (const host of ['lb', 'lb2']) if ((await on(host, holds)).text.includes(` ${address}/`)) names.push(host);
  return names.join(' ');
}
// Waits until these hold it, for at most some seconds: true or false.
export async function held({on, pause}, names, seconds = 12, address) {
  for (const end = performance.now() + seconds * 1000; ;) {
    if (await holders(on, address) === names) return true;
    if (performance.now() > end) return false;
    await pause(300);
  }
}
export const START = 'pgrep haproxy >/dev/null || haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid';
