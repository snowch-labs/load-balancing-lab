// 16.3 The file that is gone. The visitor's one connection goes to web1. When web1's NFS server stops, the connection ends, the
// client connects again, and the balancer gives it web2, which has a folder of its own. With only web1 in the list the client
// waits (a hard mount, the default) and goes on when web1 is back.
import { mountLesson } from '../../lesson.mjs';
import { nfs, START } from './shared.mjs';

const balancer = servers => `global
  stats socket /run/haproxy.sock level admin

defaults
  mode tcp
  timeout connect 2s
  timeout client 1h
  timeout server 1h

frontend files
  bind :2049
  default_backend servers

backend servers
${servers}`;
const MOUNT = 'mkdir -p /srv/files; mount -t nfs4 shop.example:/ /srv/files; echo "one blue cup" > /srv/files/order.txt; sync';
const read = 'cat /srv/files/order.txt', STOP = 'rpc.nfsd 0';
const scene = servers => ({visitors: false, setup: [nfs('web1'), nfs('web2')], files: {'lb:/etc/haproxy/haproxy.cfg': balancer(servers)},
  after: [['visitor', MOUNT]], ready: ['web1', 'grep -q cup /run/files/order.txt'],
  leave: [['visitor', 'umount -f -l /srv/files']]});
const first = scene('  balance roundrobin\n  server web1 10.0.2.11:2049 check\n  server web2 10.0.2.12:2049 check\n');

mountLesson({
  right: 'B',
  example: {
    scene: {...first, after: [...first.after, ['web1', `i=0; until grep -q cup /run/files/order.txt || [ $i -gt 50 ]; do sleep 0.2; i=$((i + 1)); done; ${STOP}`]]},
    hosts: ['visitor', 'web1', 'web2', 'lb'],
    chips: [read, 'ls -l /srv/files', 'ls -l /run/files', START.web1],
    run: {on: 'visitor', command: read, shows: /No such file/},
  },
  fix: {
    scene: scene('  server web1 10.0.2.11:2049 check\n  server web2 10.0.2.12:2049 check backup\n'),
    hosts: ['visitor', 'web1', 'web2', 'lb'],
    chips: [read, 'ls -l /run/files', STOP, START.web1],
    file: {},
    async check({on, stat, pause, wrong}) {
      const now = await stat('servers');
      if (!now.web1) return '<p>web1 has the visitor\'s files, so it has to stay in the list.</p>';
      // The visitor back to web1: a connection that an earlier try left on web2 is cut.
      const back = async () => { await on('web1', `[ "$(cat /proc/fs/nfsd/threads)" = 0 ] && ${START.web1} && echo Y > /proc/fs/nfsd/v4_end_grace`); };
      await back();
      for (let i = 0; i < 60 && !/^(UP|no check)$/.test((await stat('servers')).web1); i++) await pause(250);
      await on('web2', `${STOP}; ${START.web2}; echo Y > /proc/fs/nfsd/v4_end_grace`);
      await on('web1', '[ -s /run/files/order.txt ] || echo "one blue cup" > /run/files/order.txt');
      const before = (await on('visitor', `timeout -s KILL 40 ${read}`)).text;
      if (!/blue cup/.test(before)) return now.web2 && now.web2 !== 'MAINT' ? '<p>web1 and web2 both work now, and the visitor still does not find its order: the balancer sent it to web2.</p>'
        : '<p>The visitor does not reach its order on web1. Has web1 still its address and port, 10.0.2.11 and 2049?</p>';
      // web1 restarts. Meanwhile the visitor asks: it may wait, but must not be told that the file does not exist.
      await on('web1', STOP);
      for (let i = 0; i < 80 && (await stat('servers')).web1 === 'UP'; i++) await pause(250);
      while (/^UP /.test((await stat('servers')).web1)) await pause(250);      // "UP 2/3": one check has failed
      // With another server in the list, a slow machine needs longer to get there. Without one, the visitor waits, and 7 s show that.
      const other = now.web2 && now.web2 !== 'MAINT', gone = /No such file/;
      const during = (await on('visitor', `timeout -s KILL ${other ? 40 : 7} ${read}`)).text;
      await back();
      let after = '';
      for (let i = 0; i < 2 && !gone.test(during + after) && !/blue cup/.test(after); i++) after = (await on('visitor', `timeout -s KILL 50 ${read}`)).text;
      if (gone.test(during + after)) return wrong ? '<p>While web1 restarts, the balancer still has another server to send the visitor to. Does that server have the order?</p>'
        : '<p>web1 was off for a few seconds, and the visitor was told that its order does not exist. Which server said that?</p>';
      return /blue cup/.test(after) ? null : '<p>web1 is back, but the visitor did not get its order in time. Choose <strong>Check</strong> once more.</p>';
    },
    answer: '<p>With <code>backup</code>, web2 gets the visitors when web1 is off, but it does not have their files. Take this line out:</p><pre class="code-block">  server web2 10.0.2.12:2049 check backup</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The check stopped web1 and started it again. The visitor waited meanwhile, and then its order was there.',
  },
});
