// The task of chapter 2. A mistyped word (2.2: read the error), a wrong port (2.3: the log names the server) and a server that is not on
// the list (2.1). The statistics (2.4) are in the question.
import { mountTask } from '../../lesson.mjs';
import { FILE, LOG, startLog, bare, without, nextVisitors } from './shared.mjs';

const file = without('web3', bare(LOG)).replace('  bind :80', '  bnid :80').replace('10.0.2.12:80', '10.0.2.12:8000');

mountTask({
  fix: {
    scene: {files: {[FILE]: file}, setup: [startLog]},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: ['tail -n 4 /var/log/haproxy.log', 'ss -ltn', 'curl -s http://shop.example/'],
    file: {},
    async check({on, visitors}) {
      if (!/:80\s/.test((await on('lb', 'ss -ltn')).text)) return '<p>Nothing listens on port 80 of lb, so visitors are refused. Choose <strong>Test the file</strong>: it says which line HAProxy does not understand.</p>';
      const {errors, servers, few} = await nextVisitors(visitors);
      if (errors.length) return '<p>The balancer runs, but some visitors wait and then get an error. Look in the log for a line with the status <code>503</code>: which server could the balancer not reach? Compare its line in the file with the picture and with the other servers. (A time of <code>-1</code> in the log means that the visit never got that far.)</p>';
      if (few) return '<p>Too few visitors came to be sure. Choose <strong>Check</strong> once more.</p>';
      const idle = ['web1', 'web2', 'web3'].filter(name => !servers.has(name));
      return idle.length ? `<p>Every visitor gets a page, but ${idle.join(' and ')} ${idle.length > 1 ? 'do' : 'does'} no work. Which servers does the balancer know?</p>` : null;
    },
    answer: '<p>These three lines were wrong or missing. The word is <code>bind</code>, web2 listens on port 80, and web3 needs a line:</p><pre class="code-block">  bind :80\n  server web2 10.0.2.12:80\n  server web3 10.0.2.13:80</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer starts, and all three servers share the visitors.',
  },
  question: {
    accept: /^stats refresh( <delay>| \d+ ?(us|ms|s|m|h|d)?)?$/,
    replies: [
      [/^refresh\b/, '<p>That is the second word of its name. Write the whole name, as the manual does.</p>'],
      [/^stats (uri|enable)$/, '<p>That one turns the page on. Look at the other settings whose names begin with <code>stats</code>.</p>'],
    ],
    other: '<p>Not that one. In the manual, look at the list of settings whose names begin with <code>stats</code>. The short description of one of them speaks of an automatic refresh.</p>',
    answer: '<p>It is <code>stats</code> <code>refresh</code>, followed by a time, for example:</p><pre class="code-block">  stats refresh 5s</pre>',
    right: '<strong>Right.</strong> With this line the browser loads the page again every five seconds:<pre class="code-block">  stats refresh 5s</pre>',
  },
});
