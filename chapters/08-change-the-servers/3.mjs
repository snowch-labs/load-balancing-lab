// 8.3 Change the settings without a break. The old file has no web3, so the row of web3 shows when the new settings count.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { cutOff, film, large, SERVERS_NOW } from './shared.mjs';

const RELOAD = 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)';
const one = film(20, 'web2 once'), many = film(10, 'web2');
const SCRIPT = `#!/bin/sh
# Loads the balancer's new settings.
cfg=/etc/haproxy/haproxy.cfg
pid=/run/haproxy.pid

haproxy -c -q -f $cfg || exit 1
kill $(cat $pid)
haproxy -D -f $cfg -p $pid
`;
// The check's own visitor: it only connects, many times a second, and notes each time that nobody listened. A gap can be too short
// for the visitors that the page shows.
const KNOCK = `#!/bin/bash
rm -f /tmp/knock.*; : > /tmp/knock.log
mkfifo /tmp/knock.wait; exec 9<>/tmp/knock.wait
while [ ! -e /tmp/knock.stop ]; do
  { exec 3<>/dev/tcp/10.0.1.1/80 && exec 3>&-; } 2>/dev/null || echo closed >> /tmp/knock.log
  read -r -t 0.05 -u 9
done
`;
const runs = async on => (await on('lb', 'pgrep haproxy')).text.trim().split(/\s+/).filter(Boolean);

mountLesson({
  right: 'C',
  example: {
    scene: {files: {...one.files, 'lb:/etc/haproxy/haproxy.cfg': shop().replace(/\n.*web3.*/, ''), 'lb:/etc/lab/new.cfg': shop()}, setup: one.setup,
      after: [['lb', 'cp /etc/lab/new.cfg /etc/haproxy/haproxy.cfg'], ...one.after]},
    hosts: ['lb', 'visitor'],
    chips: ['pgrep -l haproxy', RELOAD, SERVERS_NOW, 'curl -s http://shop.example/'],
    run: {
      on: 'lb', command: RELOAD + '; sleep 2; pgrep -l haproxy', note: 'The reload begins now.', fresh: true,
      shows: /\d+ haproxy\s+\d+ haproxy/,
      odd: 'This run was unusual: the large file had ended too soon. Choose Run to see it again.',
      before: list => list.length >= 3,
      until: list => list.some(large) && list.filter(v => v.server === 'web3').length >= 3,
      async after({list, on, pause}) {
        const file = list.find(large);
        if (!file || cutOff(file) || list.some(v => v.code !== '200')) return {odd: 'This run was unusual: a visitor lost something. Choose Run to see it again.'};
        let left = await runs(on);
        for (let i = 0; i < 20 && left.length > 1; i++) { await pause(300); left = await runs(on); }
        return {text: `In your run, all ${list.length} visitors got what they asked for, also the one with the large file. ${left.length === 1 ? `After that the old HAProxy ended, and only number ${left[0]} is left.` : ''}`};
      },
    },
  },
  fix: {
    scene: {...many, files: {...many.files, 'lb:/etc/haproxy/haproxy.cfg': shop(), 'lb:/etc/lab/new-settings': {text: SCRIPT, mode: '755'}, 'visitor:/etc/lab/knock': {text: KNOCK, mode: '755'}}},
    hosts: ['lb', 'visitor'],
    chips: ['pgrep -l haproxy', SERVERS_NOW],
    file: {path: '/etc/lab/new-settings', host: 'lb', name: 'balancer', test: 'sh -n /etc/lab/new-settings', reload: 'sh /etc/lab/new-settings', keys: true},
    async check({on, visitors, pause, wrong}) {
      const before = await runs(on);
      if (!before.length) return '<p>No balancer runs now. Choose <strong>Reset</strong>, and then correct the script again. Reset also brings back the script as it was.</p>';
      // Begin while somebody is loading the large file: right after one has ended, the next one starts.
      await visitors(list => list.some(large), 30000);
      await pause(1500);
      const watched = visitors(list => list.some(large) && list.length > 8, 40000);
      await on('visitor', 'setsid /etc/lab/knock </dev/null >/dev/null 2>&1 &');
      await pause(300);
      const ran = await on('lb', 'sh /etc/lab/new-settings');
      const list = await watched, closed = +(await on('visitor', 'touch /tmp/knock.stop; grep -c closed /tmp/knock.log')).text;
      if (ran.code) return '<p>The script ended with an error. Run it in the terminal of lb to read what it says:</p><pre class="code-block">sh /etc/lab/new-settings</pre>';
      let now = await runs(on);
      for (let i = 0; i < 30 && now.some(id => before.includes(id)); i++) { await pause(300); now = await runs(on); }
      if (list.some(cutOff)) return wrong ? '<p>The visitor with the large file was cut off again. The old balancer must not be stopped: it has to get the word to finish, from the new one. Which option in step 3 does that?</p>'
        : '<p>The visitor with the large file was cut off. Which line of the script stops the old balancer in the middle of its work?</p>';
      if (closed || list.some(v => v.code !== '200')) return '<p>For a moment nobody answered new visitors. The old balancer had stopped before the new one was ready.</p>';
      if (now.every(id => before.includes(id))) return '<p>Nobody lost anything, but the balancer that runs is still the old one. The script has to start a new one, which reads the file.</p>';
      if (now.some(id => before.includes(id))) return '<p>The new balancer runs, but the old one was never told to finish. Now both answer visitors, and the old one still has the old settings.</p>';
      return null;
    },
    answer: '<p>Take out the line with <code>kill</code>, and let the new HAProxy tell the old one to finish. The last lines should be:</p><pre class="code-block">haproxy -c -q -f $cfg || exit 1\nhaproxy -D -f $cfg -p $pid -sf $(cat $pid)</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The script now reloads the balancer. The old HAProxy finished the large file while the new one took the new visitors, and nobody lost anything.',
  },
});
