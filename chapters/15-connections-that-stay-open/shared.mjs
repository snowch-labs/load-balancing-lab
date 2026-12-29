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

// What the balancer says of a part's servers, once each server has had its first check and none is on its way up or down.
export async function settled({stat, pause}, listen) {
  let now;
  for (let i = 0; i < 24; i++) {
    const checks = await stat(listen, {field: 'check_status'});
    now = await stat(listen);
    if (!Object.values(checks).some(text => /INI/.test(text)) && !Object.values(now).some(text => text.includes('/'))) break;
    await pause(400);
  }
  return now;
}

const seconds = text => text ? [...text.matchAll(/(\d+)([dhms])/g)].reduce((sum, [, n, unit]) => sum + n * {d: 86400, h: 3600, m: 60, s: 1}[unit], 0) : Infinity;
// Waits for a job on a connection of its own, asks HAProxy how long it may stay quiet on each side, then sends the job.
export async function waitForJob({on, pause}, listen) {
  await on('visitor', 'redis-cli -h shop.example blpop lab-check 20 >/tmp/lab-check 2>&1 &');
  await pause(1500);
  const lines = (await on('lb', 'echo "show sess" | socat stdio /run/haproxy.sock')).text.split('\n');
  const mine = lines.filter(line => line.includes('src=10.0.1.10:') && line.includes(` fe=${listen} `)).sort((a, b) => seconds(/age=(\w+)/.exec(a)?.[1]) - seconds(/age=(\w+)/.exec(b)?.[1]))[0];
  const side = name => mine ? seconds(new RegExp(`${name}\\[[^\\]]*rx=(\\w*)`).exec(mine)?.[1]) : 0;
  const sent = (await on('visitor', 'redis-cli -h shop.example rpush lab-check done')).text;
  await pause(1000);
  const got = (await on('visitor', 'cat /tmp/lab-check')).text;
  await on('visitor', 'pkill -f "blpop lab-chec[k]"');
  await on('visitor', 'redis-cli -h shop.example del lab-check');
  return {client: side('rq'), server: side('rp'), sent, got, done: got.includes('done')};
}
