// Redis on web1, web2 and web3, behind HAProxy in TCP mode. build.py copies this file beside each page of the chapter.
const start = (more = '') => ['guest', `for w in 1 2 3; do ${more}on web$w "redis-server --port 6379 --protected-mode no --save '' --dir /tmp --daemonize yes $opt; until redis-cli ping; do sleep 0.2; done; redis-cli set name web$w" >/dev/null 2>&1 & done; wait`];

// Three servers with the same data. The key `name` holds the server's own name, so that an answer shows where it came from.
export const redis = start();
// One primary (1, 2 or 3), which takes writes, and two copies of it. The primary sends a copy its data at once, not after 5 s.
export const copies = primary => start(`opt='--repl-diskless-sync-delay 0'; [ $w = ${primary} ] || opt="$opt --replicaof 10.0.2.1${primary} 6379"; `);

// HAProxy's file. listens: {name: {port, lines, servers: {web1: 'check'}}}
export const file = (listens, {client = '1h', server = '1h'} = {}) => `global
  stats socket /run/haproxy.sock level admin
  maxconn 200

defaults
  mode tcp
  timeout connect 2s
  timeout client ${client}
  timeout server ${server}
${Object.entries(listens).map(([name, {port = 6379, lines = [], servers}]) => `
listen ${name}
  bind :${port}
${lines.map(line => `  ${line}\n`).join('')}${Object.entries(servers).map(([host, end]) => `  server ${host} 10.0.2.1${host.slice(3)}:6379${end ? ' ' + end : ''}\n`).join('')}`).join('')}`;

export const CHECKED = {web1: 'check', web2: 'check', web3: 'check'};
export const ROLE = ['option tcp-check', String.raw`tcp-check send info\ replication\r\n`];
export const COUNT = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,5 | grep web';
export const STATE = 'echo "show stat" | socat stdio /run/haproxy.sock | cut -d, -f1,2,18 | grep web';

// A program that keeps one connection, sends a command every half second, and connects again when the connection ends.
export const WORKER = `#!/bin/sh
while :; do
  redis-cli -h shop.example -r -1 -i 0.5 get name
  sleep 0.5
done
`;
export const workers = ['visitor', 'for i in 1 2 3 4 5 6; do setsid /etc/lab/worker.sh </dev/null >/dev/null 2>&1 & done'];

// What the balancer says of a part's servers. It waits until good(now) is true. On a slow phone a first health check can
// fail or come late, and a server needs two good ones to come back, so a state that is not good has to last a while.
export async function settled({stat, pause}, listen, good) {
  let now;
  for (const end = Date.now() + 25000, early = Date.now() + 6000; Date.now() < end;) {
    now = await stat(listen);
    if (good(now) || !Object.keys(now).length) break;
    const checks = await stat(listen, {field: 'check_status'});
    if (Date.now() > early && !Object.values(checks).some(text => /INI/.test(text)) && !Object.values(now).some(text => text.includes('/'))) break;
    await pause(500);
  }
  return now;
}

const seconds = text => text ? [...text.matchAll(/(\d+)([dhms])/g)].reduce((sum, [, n, unit]) => sum + n * {d: 86400, h: 3600, m: 60, s: 1}[unit], 0) : Infinity;
// Waits for a job on a connection of its own, asks HAProxy how long it may stay quiet on each side, then sends the job.
export async function waitForJob({on, pause}, listen) {
  await on('visitor', 'redis-cli -h shop.example blpop lab-check 40 >/tmp/lab-check 2>&1 &');
  const age = line => seconds(/age=(\w+)/.exec(line)?.[1]);
  let mine, got = '';
  for (let i = 0; i < 12 && !mine; i++) {
    await pause(800);
    const lines = (await on('lb', 'echo "show sess" | socat stdio /run/haproxy.sock')).text.split('\n');
    mine = lines.filter(line => line.includes('src=10.0.1.10:') && line.includes(` fe=${listen} `)).sort((a, b) => age(a) - age(b))[0];
    if ((await on('visitor', 'cat /tmp/lab-check')).text.trim()) break;
  }
  const side = name => mine ? seconds(new RegExp(`${name}\\[[^\\]]*rx=(\\w*)`).exec(mine)?.[1]) : 0;
  await on('visitor', 'redis-cli -h shop.example rpush lab-check done');
  for (let i = 0; i < 12 && !got.trim(); i++) { await pause(400); got = (await on('visitor', 'cat /tmp/lab-check')).text; }
  await on('visitor', 'pkill -f "blpop lab-chec[k]"');
  await on('visitor', 'redis-cli -h shop.example del lab-check');
  return {client: side('rq'), server: side('rp'), done: got.includes('done')};
}
