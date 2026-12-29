// 5.4 The same page from the same server. The hash of an address is the same in every run, so the nine pages were chosen to show
// what is usual: each server has three with either kind of hash, and six of the nine move, as two of three do in general.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { samePages, threeServers, withoutWeb2 } from './shared.mjs';

const pages = {mode: '755', text: `#!/bin/sh
# Asks for nine pages. Prints the server of each one when all three servers worked, and now.
for page in shoes boots books games gloves bikes hats belts skirts; do
  answer=$(curl -s -f http://shop.example/$page) || answer=error
  echo "/$page \${answer##* }"
done > /tmp/now
[ "$(cut -d' ' -f2 /tmp/now | grep web | sort -u | wc -l)" = 3 ] && cp /tmp/now /tmp/three
awk 'BEGIN { print "page     before now" }
  NR == FNR { three[$1] = $2; next }
  { printf "%-8s %-6s %-5s %s\\n", $1, three[$1], $2, three[$1] == $2 ? "" : "moved" }' /tmp/three /tmp/now
`};
const files = backend => ({'lb:/etc/haproxy/haproxy.cfg': shop({}, {balance: 'uri', backend}), 'visitor:/etc/lab/pages': pages});
const list = "echo \"show stat\" | socat stdio /run/haproxy.sock | cut -d, -f1,2,18";

mountLesson({
  right: 'B',
  example: {
    scene: {files: files([]), after: [['visitor', '/etc/lab/pages'], ['web3', 'nginx -s stop']], visitors: false,
      ready: ['lb', 'echo "show stat" | socat stdio /run/haproxy.sock | grep "servers,web3.*,DOWN,"']},
    hosts: ['visitor', 'web3', 'lb'],
    chips: ['/etc/lab/pages', 'cat /etc/lab/pages', 'nginx', 'nginx -s stop', list],
    run: {
      on: 'visitor', command: '/etc/lab/pages', shows: /\/(shoes|games|books) .*moved/,
      after({text}) {
        const moved = text.split('\n').filter(line => /moved/.test(line)), others = moved.filter(line => !/^\S+\s+web3/.test(line));
        return moved.length ? {text: `In your run, ${moved.length} of the nine pages moved, and ${others.length} of them belonged to web1 or web2.`} : {};
      },
    },
  },
  fix: {
    scene: {files: files([]), after: [['visitor', '/etc/lab/pages']], visitors: false},
    hosts: ['visitor', 'web2', 'lb'],
    chips: ['/etc/lab/pages', 'nginx -s stop', 'nginx', list],
    file: {},
    async check(tools) {
      const hint = await threeServers(tools);
      if (hint) return hint;
      if (!await samePages(tools.on)) return '<p>The same page now comes from several servers. The address of the page has to choose the server: keep <code>uri</code> in the line.</p>';
      const {before, after} = await withoutWeb2(tools.on);
      if (before.length < 60 || after.length < 60) return '<p>Some pages did not come. Choose <strong>Check</strong> once more.</p>';
      if (new Set(before).size < 3) return '<p>Not every server gets pages now. The address of the page has to choose the server.</p>';
      const stay = before.filter(name => name !== 'web2').length, moved = before.filter((name, i) => name !== 'web2' && after[i] !== name).length;
      return moved ? `<p>web2 was away for a moment. Of ${stay} pages that belong to web1 and web3, ${moved} moved to another server. ${tools.wrong ? 'Which kind of hash gives each server fixed places on a ring?' : 'They should all have stayed.'}</p>` : null;
    },
    answer: '<p>The hash has to be consistent. This line belongs in the backend, for example below the line that begins with <code>balance</code>:</p><pre class="code-block">  hash-type consistent</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The check took web2 away for a moment. Only the pages of web2 moved, and every other page stayed on its server.',
  },
});
