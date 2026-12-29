// The task of chapter 10. web1 needs 2 s for one page in five and 0.1 s for the others, so its average (about 0.48 s) is a little
// lower than that of web2 and web3 (0.5 s each). The new server, on the host inside, makes three pages at once.
import { mountTask } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { slow, read, asked, used, noBalancer } from './shared.mjs';

const CAN = 3, good = slow({seconds: 0.5, limit: 2});
const measure = (address, c) => `ab -n 40 -c ${c} http://${address}/`;

mountTask({
  fix: {
    scene: {
      files: {'lb:/etc/haproxy/haproxy.cfg': shop({web1: 'maxconn 2 check', web2: 'maxconn 2 check', web3: 'maxconn 2 check'}, {defaults: ['timeout queue 20s']}),
        'web1:/etc/nginx/nginx.conf': slow({seconds: 0.1, often: 2, limit: 2}), 'web2:/etc/nginx/nginx.conf': good, 'web3:/etc/nginx/nginx.conf': good,
        'inside:/etc/nginx/nginx.conf': slow({seconds: 0.5, limit: CAN})},
      setup: [['web1', 'nginx -s reload'], ['web2', 'nginx -s reload'], ['web3', 'nginx -s reload'], ['inside', 'nginx']], visitors: false,
    },
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3', 'inside'],
    chips: [measure('10.0.2.11', 2), measure('10.0.2.12', 2), measure('10.0.2.13', 2), measure('10.0.2.50', 2)],
    file: {},
    async check({on, wrong}) {
      const now = used(await asked(on)), count = Object.keys(now).length;
      if (!count) return noBalancer;
      if (now[11] && now[12] && now[13]) return wrong ? '<p>One of web1, web2 and web3 still makes some visitors wait for more than a second. Compare their 95% lines.</p>'
        : `<p>The balancer still uses web1, web2 and web3, and one of them is at fault. Measure each one, and look at the slowest visitors.</p>`;
      if (now[11]) return '<p>The server at fault is still in use, and a good one is out. Choose <strong>Undo all changes</strong>, and compare the 95% lines of the three, not their averages.</p>';
      if (!now[12] || !now[13]) return '<p>The server at fault is out, but so is a good one. The shop needs both good servers and the new one.</p>';
      if (!now[50]) return '<p>The server at fault is out, and two are left. The shop needs those two when it is busiest, so there is no spare one. Add the new server.</p>';
      if (now[50].status === 'no check') return '<p>The balancer would not notice when the new server fails. Compare its line with the others.</p>';
      if (now[12].limit !== 2 || now[13].limit !== 2) return '<p>web2 and web3 make two pages at once each. Their limit should stay 2.</p>';
      const {limit} = now[50];
      if (!limit) return '<p>The new server has no limit, so it can get more requests at once than it can take. Measure how many that is.</p>';
      if (limit > CAN) return `<p>The new server now gets up to ${limit} requests at once, and answers some of them with an error. Measure it with <code>-c</code> and that number.</p>`;
      if (limit < CAN) return '<p>The new server can take more requests at once than its limit allows. Raise the number after <code>-c</code> until errors appear.</p>';
      // The file is right. That no visitor gets an error is measured too, twice when the device was busy.
      for (let i = 0; i < 2; i++) {
        const seen = read((await on('visitor', 'ab -S -n 28 -c 7 http://shop.example/')).text);
        if (seen.done === 28 && !seen.errors) return null;
      }
      return '<p>The file is right, but this measurement was not good. Your device may have been busy: choose <strong>Check</strong> once more.</p>';
    },
    answer: `<p>web1 is at fault: its average is about the same as the others', but its 95% line is about 2000 ms. The new server takes 3 requests at once without errors, and with 4 there is a line Non-2xx responses. So the list should be:</p><pre class="code-block">  server web2 10.0.2.12:80 maxconn 2 check
  server web3 10.0.2.13:80 maxconn 2 check
  server web4 10.0.2.50:80 maxconn 3 check</pre><p>You can choose the name of the new server. Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'web1 is out, and the new server has taken its place, with a limit that fits it. Nobody waits for more than a second, and one server can fail.',
  },
  question: {
    accept: /^(ab )?-?t( ?\d+)?( .*)?$/,
    replies: [[/^-?s\b/, '<p>That is the longest time that <code>ab</code> waits for one answer. Look for the option that limits the whole measurement.</p>'],
      [/^-?n\b/, '<p>That sets the number of pages. Here the time is given, and not the number.</p>']],
    other: '<p>Look for an option of <code>ab</code> that takes a number of seconds for the whole measurement. Answer with the option, a dash and a letter.</p>',
    answer: '<p>The option is <code>-t</code>, with the number of seconds after it:</p><pre class="code-block">ab -t 30 -c 2 http://10.0.2.12/</pre>',
    right: '<strong>Right.</strong> The option <code>-t</code> sets the longest time for the whole measurement, in seconds. The manual also says that <code>ab</code> then asks for at most 50,000 pages.',
  },
});
