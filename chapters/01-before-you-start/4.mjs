// 1.4 Find an answer in the manual. lb has a few real entries of HAProxy's manual, because the whole of it (1.2 MB) is too large to
// send into the guest. HAProxy's log shows whether the visitor found the page of statistics.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { MANUAL } from './shared-manual.mjs';
import { VISITOR } from './shared.mjs';

const manual = {'lb:/srv/haproxy-manual.txt': MANUAL};

mountLesson({
  right: 'C',
  example: {
    scene: {files: manual, balancer: false, visitors: false},
    hosts: ['lb'],
    chips: ['grep "mode" /srv/haproxy-manual.txt', 'grep -A 20 "^mode" /srv/haproxy-manual.txt', 'grep "^[a-z]" /srv/haproxy-manual.txt'],
    run: {on: 'lb', command: 'grep -A 20 "^mode {" /srv/haproxy-manual.txt', shows: /This is the default mode/},
  },
  fix: {
    scene: {
      files: {...manual, 'lb:/etc/haproxy/haproxy.cfg': shop({}, {defaults: ['log 127.0.0.1:514 local0', 'option httplog'], frontend: ['stats enable']})},
      setup: [['lb', 'setsid socat -u UDP-RECV:514 OPEN:/var/log/haproxy.log,creat,append </dev/null >/dev/null 2>&1 &']],
      visitors: false, ready: ['visitor', 'curl -s http://10.0.1.1/ | grep -q hello'],
    },
    hosts: ['lb', 'visitor'],
    chips: ['grep "stats" /srv/haproxy-manual.txt', 'curl http://10.0.1.1/'],
    async check({on, wrong}) {
      const {text} = await on('lb', 'cat /var/log/haproxy.log');
      // The page of statistics is answered by HAProxy itself, which the log calls <STATS>.
      const seen = text.split('\n').filter(line => line.includes('<STATS>') && / 200 /.test(line));
      if (seen.some(line => line.includes(` ${VISITOR}:`))) return null;
      if (seen.length) return '<p>That is the right path, but lb asked itself. Choose <strong>visitor</strong> in the terminal, and ask from there.</p>';
      return wrong ? '<p>Search the manual on lb for the entry of "stats uri", as the lesson did for <code>mode</code>. In that entry, look for the word "default". The path begins with a slash.</p>'
        : '<p>The visitor has not got the page of statistics yet. Any other path leads to the web servers. What does the manual say about "stats uri"?</p>';
    },
    answer: '<p>On lb, this command shows the entry:</p><pre class="code-block">grep -A 30 "^stats uri" /srv/haproxy-manual.txt</pre><p>It says that the default is "/haproxy?stats". So on visitor:</p><pre class="code-block">curl http://10.0.1.1/haproxy?stats</pre>',
    word: 'Found.', notYet: 'Not found yet.',
    passed: 'The file does not name a path, so HAProxy uses the default from its manual. The visitor got the page of statistics there.',
  },
});
