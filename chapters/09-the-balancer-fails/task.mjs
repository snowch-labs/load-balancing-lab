// The chapter's task: two faults, one behind the other. The script looks for nginx, so lb2 never takes the address (9.2). When that is
// mended, both hold it, because the numbers differ (9.1, 9.3).
import { mountTask } from '../../lesson.mjs';
import { pair, keepalived, file, holds, holders, held, answers, SCRIPTS, script, START } from './shared.mjs';

const watch = {before: SCRIPTS + script('haproxy_runs', 'haproxy'), track: 'haproxy_runs'};
mountTask({
  fix: {
    scene: pair({lb: keepalived({state: 'BACKUP', priority: 100, ...watch}),
      lb2: keepalived({state: 'MASTER', priority: 120, id: 15, before: SCRIPTS + script('balancer_runs', 'nginx'), track: 'balancer_runs'})}),
    hosts: ['lb2', 'lb', 'visitor'],
    rows: ['lb', 'lb2'],
    chips: [holds, 'cat /etc/keepalived/keepalived.conf', 'pgrep haproxy', 'pgrep nginx'],
    file: file('lb2'),
    async check({on, pause, visitors, wrong}) {
      const lab = {on, pause};
      await on('lb2', START);
      if (!await held(lab, 'lb2', 10)) {
        const now = await holders(on);
        if (now === 'lb lb2') return wrong ? '<p>Both balancers hold the address. Each one listens only to messages with its own number. Compare the two files.</p>'
          : '<p>Both balancers hold the address now. Why does lb not listen to lb2, whose priority is higher?</p>';
        return wrong ? '<p>lb2 does not take the address. Its script looks for a program: does that program run on lb2?</p>'
          : '<p>lb still holds the address, although lb2 has the higher priority. What could make lb2 give the address up?</p>';
      }
      await on('lb2', 'pkill haproxy');
      const over = await held(lab, 'lb', 10), served = over && await answers(visitors, 'lb');
      await on('lb2', START);
      if (!over) return '<p>lb2 answers the visitors. But when the check stopped HAProxy on lb2, lb did not take over. What tells keepalived on lb2 that HAProxy has stopped?</p>';
      if (!served) return '<p>lb took over, but some visitors got no page. Choose <strong>Check</strong> once more.</p>';
      if (await held(lab, 'lb2', 15)) return null;
      if (await holders(on) === 'lb lb2') return '<p>Both balancers hold the address. Each one listens only to messages with its own number. Compare the two files.</p>';
      return '<p>lb2 did not take the address back when its HAProxy ran again. Are its priority and its script right?</p>';
    },
    answer: '<p>Two lines of the file on lb2 are wrong. The script has to look for the program that serves the visitors here:</p><pre class="code-block">  script "/bin/pgrep haproxy"</pre><p>And the number has to be the same as on lb:</p><pre class="code-block">  virtual_router_id 51</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'lb2 answers the visitors. The check stopped HAProxy on lb2: lb took over, and lb2 took the address back when its HAProxy ran again.',
  },
  question: {
    accept: /^nopreempt;?$/,
    replies: [
      [/^preempt_delay/, 'That setting makes lb2 wait before it takes the address back. Here lb2 should leave it with lb. Read what stands just above it in the manual.'],
      [/^preempt$/, 'That is the usual behaviour: the higher priority takes the address back. Which keyword turns it off?'],
      [/^(state|priority|weight)/, 'That does not keep lb2 from taking the address back whenever its priority is higher. Search the manual for the word "preempt".'],
    ],
    other: 'Not that one. To take the address from another balancer that works is called "to preempt" it. Search the manual for that word.',
    answer: '<p>The keyword is <code>nopreempt</code>. The manual also says that <code>state</code> must not be <code>MASTER</code> then.</p>',
    right: 'With <code>nopreempt</code> the address stays where it is until its holder fails. The manual adds a condition: <code>state</code> must not be <code>MASTER</code>.',
  },
});
