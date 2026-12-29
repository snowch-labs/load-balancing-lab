// What several lessons of this chapter use. build.py copies it beside each of them.

// Every packet that this host sends waits so long: a slow server. A page then takes about this long too.
export const slow = (host, ms) => [host, `tc qdisc replace dev eth0 root netem delay ${ms}ms`];
// The scene's own visitor is one after another. Methods that look at busy servers need several at once: these are five more.
export const crowdFor = (path, gap) => ['visitor', `for i in 1 2 3 4 5; do setsid visitors 80 ${gap} ${path} </dev/null >/dev/null 2>&1 & done`];
export const stripTitle = text => { const title = document.querySelector('[data-strip=fix] .strip-title'); if (title) title.textContent = text; };

// The command that asks for n pages, six at a time, and counts the answers of each server.
export const rush = (path = '/', n = 60) => `curl -s --no-progress-meter -Z --parallel-max 6 'http://shop.example${path}?[1-${n}]' | sort | uniq -c`;
export const counted = text => Object.fromEntries(['web1', 'web2', 'web3'].map(name => [name, +(new RegExp(`(\\d+) hello from ${name}`).exec(text)?.[1] ?? 0)]));
// The servers that answered, in the order of the pages. `pages` is a URL with a range, as curl takes it.
export const answers = async (on, pages) => (await on('visitor', `curl -s 'http://shop.example${pages}'`)).text.match(/web\d/g) ?? [];
export const show = name => `echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,${name}`;

// A hint when the three servers are not all there and in use, or null.
export async function threeServers({stat, pause}) {
  let now = await stat('servers');
  const names = ['web1', 'web2', 'web3'], gone = names.filter(name => !now[name]);
  if (gone.length === 3) return '<p>The balancer does not run with these servers. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
  if (gone.length) return `<p>${gone.join(' and ')} is missing from the list. All three servers have to help: put the line back.</p>`;
  const resting = () => names.filter(name => !/^(UP|no check)/.test(now[name]));
  for (let i = 0; i < 24 && resting().length; i++) { await pause(250); now = await stat('servers'); }
  return resting().length ? `<p>${resting().join(' and ')} is not in use now. If you stopped the web server there, start it again with <code>nginx</code> and wait a few seconds.</p>` : null;
}
export async function sameWeights({stat}) {
  const weight = Object.values(await stat('servers', {field: 'weight'}));
  return weight.every(one => one === weight[0]) ? null
    : '<p>The servers have different weights now. That is a fixed share, and it stays wrong when another server becomes slow. Take the weights out, and change how the balancer chooses.</p>';
}
// True when each of some pages comes from one server, however often it is asked for.
export async function samePages(on, folder = '/') {
  for (const page of ['a', 'b', 'c']) if (new Set(await answers(on, `${folder}${page}?[1-4]`)).size !== 1) return false;
  return true;
}
// Takes web2 out for a moment. Sixty pages: where each was before, and where without web2.
export async function withoutWeb2(on, folder = '/') {
  const state = to => on('lb', `echo "set server servers/web2 state ${to}" | socat stdio /run/haproxy.sock`);
  const before = await answers(on, `${folder}[1-60]`);
  await state('maint');
  try { return {before, after: await answers(on, `${folder}[1-60]`)}; } finally { await state('ready'); }
}
