// Task 13: one fault from each lesson, in a listen section. At the start the app falls back to HTTP/1.1 in TCP mode, which works.
// With HTTP/2 offered and TCP mode left, the servers get bytes that they do not understand, and curl gets nothing (52).
import { mountTask } from '../../lesson.mjs';
import { certificate, head, nginx, onOrders, onWeb, servers, six, startOrders } from './shared.mjs';

mountTask({
  fix: {
    scene: {files: {...onWeb(nginx({calls: true})), ...onOrders([0, 9]), 'lb:/etc/haproxy/haproxy.cfg': `${head()}
listen app
  mode tcp
  bind :443 ssl crt /etc/lab/shop.pem alpn http/1.1
  balance roundrobin
  timeout server 4s
${servers()}`}, setup: [...certificate, ...startOrders], visitors: false},
    hosts: ['visitor', 'lb', 'web1', 'web2', 'web3'],
    chips: ["curl -sk -w '  visitor: HTTP/%{http_version}\\n' https://shop.example/[1-6]", "curl -skNi -w 'the call ended after %{time_total} seconds\\n' https://shop.example/orders"],
    file: {},
    async check({on, text}) {
      const got = await six(on, 'https://shop.example');
      if (!got.all) return /^\s*mode\s+tcp\b/m.test(text) ? '<p>The app gets no pages now. The balancer passes on the bytes as they are, but the servers do not understand HTTP/2. The balancer has to read the requests, and ask in HTTP/1.1.</p>'
        : '<p>The app did not get all six pages. Choose <strong>Test the file</strong>, or <strong>Undo all changes</strong> to begin again.</p>';
      if (got.version !== '2') return `<p>The app still uses HTTP/${got.version}. Which versions does the balancer offer?</p>`;
      if (got.different < 3) return '<p>The app uses HTTP/2, but its requests do not reach all three servers. All three belong in the list, and the balancer should take them in turn.</p>';
      const {text: said} = await on('visitor', 'curl -skN -m 30 https://shop.example/orders');
      if (!/order 1/.test(said)) return '<p>The six requests are right. But the call for orders got no line at all. Compare your file with the one you began with.</p>';
      return /order 2/.test(said) ? null : '<p>The six requests are right: HTTP/2, and shared. But the call for orders lost its second line, which comes after 9 quiet seconds.</p>';
    },
    answer: '<p>Three lines have to change: the mode, the versions that the balancer offers, and the limit for a quiet server.</p><pre class="code-block">listen app\n  mode http\n  bind :443 ssl crt /etc/lab/shop.pem alpn h2,http/1.1\n  balance roundrobin\n  timeout server 30s</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The app sends its requests on one HTTP/2 connection, the balancer shares them, and the call for orders stays open.',
  },
  question: {
    accept: /^[`"']?proto h2[`"']?$/,
    replies: [
      [/^proto\b/, '<p>That is the right setting. It also needs the name of the protocol: the same name for HTTP/2 as in the list of <code>alpn</code>.</p>'],
      [/alpn/, '<p>The setting <code>alpn</code> works only while encryption is set up. Look for a setting that forces the protocol.</p>'],
      [/^check-proto/, '<p>That setting is for the health checks only. There is one with a similar name for all the other connections to the server.</p>'],
      [/^ws\b/, '<p>That setting is only for WebSocket, another kind of connection. Look for one that is for every connection to the server.</p>'],
    ],
    other: '<p>Not this one. The options are in alphabetical order. Look for one whose text begins with "Forces the multiplexer\'s protocol". Then add the name for HTTP/2.</p>',
    answer: '<p>The two words are:</p><pre class="code-block">proto h2</pre>',
    right: '<strong>Right.</strong> With <code>proto</code> and the name <code>h2</code>, HAProxy uses HTTP/2 to the server without asking first. The server has to understand it, as a gRPC server does.',
  },
});
document.querySelector('[data-fix-terminals]').open = true;
