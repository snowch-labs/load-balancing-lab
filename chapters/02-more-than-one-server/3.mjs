// 2.3 Read its log. The visits come before the learner does, so that the log holds just them. web2 is slow because its nginx first
// tries a host that does not exist, for one second. On a busy computer the
// guest's timer can end early (482 ms was seen), so a run is judged by how much slower web2 is than the others. In the fix there is no row of visitors: it would show who is broken.
import { mountLesson } from '../../lesson.mjs';
import { web } from '../../configs.mjs';
import { FILE, LOG, startLog, bare, ask } from './shared.mjs';

const slow = web().replace(/ {4}location .*\n/, `    # Slow on purpose: it first tries a host that does not exist, for one second.
    location / {
      proxy_connect_timeout 1s;
      proxy_pass http://10.0.2.99;
      error_page 502 504 =200 @page;
    }
    location @page { return 200 "hello from $hostname\\n"; }
`);
const visits = n => ['visitor', `for i in $(seq ${n}); do curl -s http://shop.example/; done`];
const tail = n => `tail -n ${n} /var/log/haproxy.log`;

mountLesson({
  right: 'C',
  example: {
    scene: {files: {[FILE]: bare(LOG), 'web2:/etc/nginx/nginx.conf': slow}, setup: [['web2', 'nginx -s reload'], startLog], after: [visits(6)], visitors: false},
    hosts: ['lb', 'visitor'],
    chips: [tail(3), 'curl -s http://shop.example/', 'cat /etc/haproxy/haproxy.cfg'],
    run: {
      on: 'lb', command: tail(3), shows: /servers\/web1 [^]*servers\/web2 [^]*servers\/web3 /,
      after({text}) {
        const ms = name => +(text.match(new RegExp(`servers/${name} \\d+/\\d+/\\d+/(\\d+)/`))?.[1] ?? NaN);
        const [web1, web2, web3] = ['web1', 'web2', 'web3'].map(ms);
        if ([web1, web2, web3].some(Number.isNaN)) return {};
        return {text: `In your run, web1 began to answer after ${web1} thousandths of a second, web2 after ${web2}, and web3 after ${web3}.`,
          odd: web2 > 3 * Math.max(web1, web3) ? '' : 'This run was unusual: your computer was so busy that the servers look alike. Choose Run to see it again.'};
      },
    },
  },
  fix: {
    scene: {files: {[FILE]: bare(LOG), 'web1:/etc/nginx/nginx.conf': web({status: 500, page: 'Something went wrong.\\n'})}, setup: [['web1', 'nginx -s reload'], startLog], after: [visits(9)], visitors: false},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [tail(6), 'curl -s http://shop.example/'],
    file: {},
    async check({on, wrong}) {
      const {errors, servers} = await ask(on);
      if (errors.includes('000')) return '<p>The balancer does not answer. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      if (errors.length && !servers.size) return '<p>No visitor gets a page now. Perhaps the servers that work are gone from the list. Choose <strong>Undo all changes</strong>, and look at the log again.</p>';
      if (errors.length) return wrong ? '<p>Some visitors still get an error. In the log, look for a line with the status <code>500</code>. The server\'s name is in the same line, after <code>servers/</code>.</p>'
        : '<p>Some visitors still get an error. Which status do they get, and which server is in the same line of the log?</p>';
      if (!servers.has('web2') || !servers.has('web3')) return '<p>Every visitor gets a page, but a server that works is gone from the list too. Only the broken one should go.</p>';
      return null;
    },
    answer: '<p>In the log, every line with <code>servers/web1</code> has the status <code>500</code>, which means "Internal Server Error". Remove this line from the file:</p><pre class="code-block">  server web1 10.0.2.11:80</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The log named the broken server, web1. Now every visitor gets a page.',
  },
});
