// What several pages of this chapter use. The files here have no `check` until lesson 2.4 explains it, so they are the
// usual file (site/configs.mjs) with bare server lines.
import { shop } from '../../configs.mjs';

export const FILE = 'lb:/etc/haproxy/haproxy.cfg';
export const bare = (parts = {}) => shop({web1: '', web2: '', web3: ''}, parts);
export const without = (server, text) => text.replace(new RegExp(`\\n  server ${server} .*`), '');

// The log (lessons 2.3 and the task). syslogd's -S leaves out its own label and the host's name, so that a line fits a phone better.
export const LOG = {global: ['log /dev/log local0'], defaults: ['log global', 'option httplog']};
export const startLog = ['lb', 'syslogd -S -O /var/log/haproxy.log'];

// The next visitors: do any get an error, and which servers answer? The first two may have come before the last reload.
export async function nextVisitors(visitors) {
  const bad = v => v.code !== '200';
  const list = (await visitors(all => all.length >= 11 || all.slice(2).some(bad), 40000)).slice(2);
  return {errors: list.filter(bad).map(v => v.code), servers: new Set(list.filter(v => !bad(v)).map(v => v.server)), few: list.length < 9 && !list.some(bad)};
}
// The same where no visitors come by themselves: asks for the page n times.
export async function ask(on, n = 6) {
  const {text} = await on('visitor', `for i in $(seq ${n}); do curl -s -m 9 -w "=%{http_code}\\n" http://shop.example/; done`);
  return {errors: [...text.matchAll(/^=(\d+)$/gm)].map(m => m[1]).filter(code => code !== '200'), servers: new Set([...text.matchAll(/hello from (\w+)/g)].map(m => m[1]))};
}
