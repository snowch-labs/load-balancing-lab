// The task of chapter 7: one line of each lesson is wrong or missing. The servers have no limit, the robot's limit is far too high,
// and nothing limits the time of a request. The buyers' nine requests come from one address, so the limit has to be 9 to 20.
import { mountTask } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { sale, saleDay } from './shared.mjs';

mountTask({
  fix: {
    scene: {...sale, visitors: false, files: {...sale.files, ...saleDay,
      'lb:/etc/haproxy/haproxy.cfg': shop({}, {frontend: ['stick-table type ip size 1k expire 10s store http_req_rate(10s)', 'http-request track-sc0 src',
        'http-request deny deny_status 429 if { sc_http_req_rate(0) gt 1000 }'], backend: ['timeout queue 6s']})},
      setup: [...sale.setup, ['visitor', 'ip addr add 10.0.1.66/24 dev eth0']]},
    hosts: ['visitor', 'lb'],
    chips: ['/etc/lab/sale-day'],
    file: {},
    async check({on, stat}) {
      const now = await stat('servers');
      if (!['web1', 'web2', 'web3'].every(name => name in now)) return '<p>The balancer does not run with all three servers. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      await on('lb', 'echo "clear table shop" | socat stdio /run/haproxy.sock');
      const {text} = await on('visitor', '/etc/lab/sale-day now');
      const robot = /robot: \d+ requests, (\d+) pages/.exec(text), buyers = /buyers: 9 .*: (\d+) pages, (\d+) errors/.exec(text), slow = /slow visitor: (.*)/.exec(text);
      if (!robot || !buyers || !slow) return '<p>The visitors did not come. Choose <strong>Check</strong> once more, or choose <strong>Reset</strong>.</p>';
      const sent = +/sent away after ([\d.]+)/.exec(slow[1])?.[1];
      const row = (good, said) => `<li>${good ? '✓' : '✕'} ${said}</li>`;
      const good = [+buyers[1] === 9, +robot[1] <= 20, sent <= 6];
      if (good.every(Boolean)) return null;
      const limits = Object.values(await stat('servers', {field: 'slim'}));
      return `<ul>${row(good[0], `<strong>Buyers:</strong> ${buyers[1]} of 9 got a page.` + (good[0] ? '' : limits.some(limit => limit !== '1')
        ? ' A server that gets a second visitor answers with an error. What keeps the others waiting in the balancer? Lesson 7.1 shows it.' : ' Is the time in the queue long enough, and does the limit for each address leave room for nine requests?'))
      }${row(good[1], `<strong>Robot:</strong> it got ${robot[1]} pages.` + (good[1] ? '' : ' How many requests may one address make in ten seconds? Lesson 7.2 explains the line.'))
      }${row(good[2], `<strong>Slow visitor:</strong> ${slow[1]}.` + (good[2] ? '' : ' What limits the time for a whole request? See lesson 7.3.'))}</ul>`;
    },
    answer: `<p>Add this line to the frontend, below <code>bind</code>:</p><pre class="code-block">  timeout http-request 5s</pre><p>In the line that begins with the words http-request deny, change 1000 to 15:</p><pre class="code-block">  http-request deny deny_status 429 if { sc_http_req_rate(0) gt 15 }</pre><p>Give each server a limit of one visitor:</p><pre class="code-block">  server web1 10.0.2.11:80 check maxconn 1
  server web2 10.0.2.12:80 check maxconn 1
  server web3 10.0.2.13:80 check maxconn 1</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    word: 'The shop stays open.',
    passed: 'All nine buyers get the sale page, the robot is stopped, and the slow visitor is sent away.',
  },
  question: {
    accept: /^(option )?http-buffer-request$/,
    replies: [[/^no option http-buffer-request$/, '<p>That is the right name, but <code>no</code> in front of it turns the option off.</p>'],
      [/timeout/, '<p>The time limit stays the same. Look for an option: its name begins with the word option, and the page of <em>timeout http-request</em> names it.</p>']],
    other: '<p>Not this one. Open the section of <em>timeout http-request</em> and look for the word <em>body</em>.</p>',
    answer: '<p>The option is:</p><pre class="code-block">option http-buffer-request</pre><p>With it, HAProxy waits for the body too before it passes the request on, and the time limit covers all of it.</p>',
    right: '<strong>Right.</strong> With this option HAProxy waits for the body before it passes the request on, so the time limit covers the body too.',
  },
});
