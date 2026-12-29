// The task of chapter 5: a consistent hash of the address, and a weight.
import { mountTask } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { answers, samePages, show, stripTitle, threeServers, withoutWeb2 } from './shared.mjs';

mountTask({
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop()}, visitors: {path: '/photos/7'}},
    hosts: ['visitor', 'web2', 'lb'],
    chips: ["curl -s 'http://shop.example/photos/[1-60]' | sort | uniq -c", "curl -s 'http://shop.example/photos/[1-9]'", show('18,19')],
    file: {},
    async check(tools) {
      const hint = await threeServers(tools);
      if (hint) return hint;
      if (!await samePages(tools.on, '/photos/')) return '<p>The same photo still comes from several servers. What can choose the server, so that it is the same each time? <a href="../5-4/">Lesson 5.4</a> shows it.</p>';
      if (new Set(await answers(tools.on, '/photos/[1-60]')).size < 3) return '<p>Not every server gets photos now. The address of the photo has to choose the server.</p>';
      const {before, after} = await withoutWeb2(tools.on, '/photos/');
      if (before.length < 60 || after.length < 60) return '<p>Some photos did not come. Choose <strong>Check</strong> once more.</p>';
      const moved = before.filter((name, i) => name !== 'web2' && after[i] !== name).length;
      if (moved) return `<p>Each photo has its server now. But web2 was away for a moment, and ${moved} photos of web1 and web3 moved too. Only the photos of web2 should move.</p>`;
      const {web1, web2, web3} = Object.fromEntries(Object.entries(await tools.stat('servers', {field: 'weight'})).map(([name, value]) => [name, +value]));
      return web1 === 2 * web2 && web2 === web3 ? null
        : '<p>Each photo has its server, and stays there when another server stops. What is left is the share of web1: it should be twice that of web2, and twice that of web3.</p>';
    },
    answer: '<p>Three lines of the backend change. The address chooses the server, with a consistent hash, and web1 gets a double share:</p><pre class="code-block">  balance uri\n  hash-type consistent\n  server web1 10.0.2.11:80 check weight 2</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'Each photo has its own server, only the photos of a stopped server move, and web1 has a double share.',
  },
  question: {
    accept: /^(balance )?(uri )?depth( \d+)?$/,
    replies: [
      [/\blen\b/, 'The word <code>len</code> counts characters, and the names of folders are not all equally long. Another word there counts slashes.'],
      [/whole|path-only/, 'That word does not take a number. Look for the one that counts slashes.'],
    ],
    other: 'Not that one. Look for a word that belongs to <code>uri</code> and counts how deep the folders go. A number stands after it.',
    answer: 'The word is <code>depth</code>.',
    right: 'Right. With this line, the hash uses only the address up to the first folder:<pre class="code-block">  balance uri depth 1</pre>',
  },
});
stripTitle('Visitors who all ask for the same photo, one after another. The newest is on the right.');
