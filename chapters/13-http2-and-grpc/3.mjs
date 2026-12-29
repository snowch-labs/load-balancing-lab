// 13.3 Calls that last. nginx passes /orders to a small program that keeps the answer open (shared.mjs). The balancer ends the
// call `timeout server` after the last line, and over HTTP/2 curl gives no error (over HTTP/1.1, 18). What shows the cut is that nginx's status after the data is missing.
import { mountLesson } from '../../lesson.mjs';
import { certificate, head, nginx, onOrders, onWeb, servers, startOrders } from './shared.mjs';

const scene = (times, parts) => ({files: {...onWeb(nginx({calls: true})), ...onOrders(times), 'lb:/etc/haproxy/haproxy.cfg': head() + parts},
  setup: [...certificate, ...startOrders], visitors: false});
const call = port => `curl -skNi -w 'the call ended after %{time_total} seconds\\n' https://shop.example${port}/orders`;
const front = (name, port, backend) => `
frontend ${name}
  bind :${port} ssl crt /etc/lab/shop.pem alpn h2,http/1.1
  default_backend ${backend}
`;
const back = name => `
backend ${name}
  balance roundrobin
${servers()}`;

mountLesson({
  right: 'B',
  example: {
    scene: scene([0, 2, 4, 12], front('shop', 443, 'servers') + back('servers')),
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [call(''), 'curl -sk https://shop.example/', 'grep timeout /etc/haproxy/haproxy.cfg'],
    run: {
      on: 'visitor', command: call(''), shows: /order 3\nthe call ended after/,
      after({text}) {
        // On a phone the headers fill the box, and what counts is at the end: no status.
        const output = document.querySelector('[data-output]'), time = /after ([\d.]+) seconds/.exec(text)?.[1];
        output.scrollTop = output.scrollHeight;
        return time ? {text: `In your run, the call ended after ${(+time).toFixed(1)} seconds, without a status.`} : {};
      },
    },
  },
  fix: {
    scene: scene([0, 3, 12], front('shop', 443, 'pages') + front('app', 8443, 'orders') + back('pages') + back('orders')),
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: [call(':8443'), "curl -sk -w 'after %{time_total} seconds\\n' https://shop.example/slow"],
    file: {},
    async check({on, wrong}) {
      // Both at once, so that the check takes no longer than the longer one.
      const {text} = await on('visitor', `curl -skN -m 30 https://shop.example:8443/orders & curl -sk -m 30 -o /dev/null -w 'SLOW %{http_code} %{time_total}\\n' https://shop.example/slow; wait`);
      const [, code, time] = /SLOW (\d+) ([\d.]+)/.exec(text) ?? [];
      if (!/order 1/.test(text)) return '<p>The call to port 8443 got no orders at all. Compare your file with the one you began with, or choose <strong>Undo all changes</strong>.</p>';
      if (!/order 3/.test(text)) return '<p>The last order and the status are still lost. The order comes after 9 seconds without any data, and the balancer ended the call before that.</p>' +
        (wrong ? '<p>Which limit is used for the servers in the backend of the orders? Give that backend one of its own.</p>' : '');
      if (code === '504' && +time < 8.5) return null;
      return code === '504' || code === '200' ? `<p>All the orders arrive. But the page from the stuck server now keeps a visitor waiting for ${(+time).toFixed(0)} seconds. The pages should keep their limit of 5 seconds.</p>`
        : '<p>All the orders arrive, but the pages on port 443 do not work any more. Put their lines back.</p>';
    },
    answer: '<p>Give the backend of the orders a limit of its own, longer than its longest quiet time:</p><pre class="code-block">backend orders\n  balance roundrobin\n  timeout server 30s</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The call stays open through its quiet time, and all three orders arrive, followed by the status 0. A page from a stuck server still ends with an error after 5 seconds.',
  },
});
document.querySelector('[data-fix-terminals]').open = true;
