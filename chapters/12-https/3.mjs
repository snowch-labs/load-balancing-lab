// 12.3 Who is the visitor? Plain HTTP, with the usual visitors. In the fix, nginx uses the first X-Real-IP of a request, so one that
// the visitor wrote wins over the one that add-header puts after it.
import { mountLesson } from '../../lesson.mjs';
import { shop, web } from '../../configs.mjs';

const servers = ['web1', 'web2', 'web3'], LOG = '/var/log/nginx/visitors.log';
const staffOnly = web({http: `  log_format visitors '$http_x_real_ip "$request" $status';\n`, extra: `    access_log ${LOG} visitors;
    location = /staff {
      if ($http_x_real_ip != 10.0.1.53) { return 403 "only for the staff\\n"; }
      return 200 "the staff page from $hostname\\n";
    }
`});
const forged = "curl -s -H 'X-Real-IP: 10.0.1.53' http://shop.example/staff";

mountLesson({
  right: 'C',
  example: {
    // Some requests before the first run, so that the log has lines.
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop()}, after: [['visitor', 'for i in 1 2 3 4 5 6; do curl -s http://10.0.1.1/; done']]},
    hosts: ['web1', 'visitor', 'lb'],
    chips: ['tail -n 2 /var/log/nginx/access.log', 'curl -s http://shop.example/', 'ip -4 -brief address'],
    run: {on: 'web1', command: 'tail -n 2 /var/log/nginx/access.log', shows: /^10\.0\.2\.1 .*\n10\.0\.2\.1 /m},
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': shop({}, {frontend: ['http-request add-header X-Real-IP %[src]']}), ...Object.fromEntries(servers.map(name => [`${name}:/etc/nginx/nginx.conf`, staffOnly]))},
      setup: servers.map(name => [name, 'nginx -s reload'])},
    hosts: ['visitor', 'dns', 'lb', 'web1'],
    chips: [forged, 'curl -s http://10.0.1.1/staff', `tail -n 3 ${LOG}`],
    file: {},
    async check({on, stat, text, wrong}) {
      if (!Object.keys(await stat('servers')).length) return '<p>The balancer does not run. Choose <strong>Reload</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      const code = async (host, header) => (await on(host, `curl -s -o /dev/null -m 10 -w '%{http_code}' ${header ? `-H '${header}'` : ''} http://10.0.1.1/staff`)).text.trim();
      const bad = await code('visitor', 'X-Real-IP: 10.0.1.53'), plain = await code('visitor'), staff = await code('dns');
      if (bad === '200') return wrong && /add-header/.test(text) ? '<p>The visitor wrote the header, and the web servers still believe it. The balancer writes one more header of the same name. What happens to the visitor\'s own?</p>'
        : '<p>A visitor who writes the header still gets the page of the staff. Run the command from the text on visitor. Then look at what the balancer does with this header.</p>';
      if (staff !== '200') return '<p>Now the staff do not get their page either. The web servers need the address of each visitor in the header <code>X-Real-IP</code>, and the balancer must write it.</p>';
      if (plain !== '403') return '<p>The visitor gets the page of the staff without any trick now. The header must have the address that connected to the balancer.</p>';
      // Not only /staff: the servers must get the true address with every request.
      const mark = `/check-${Date.now() % 1e6}`;
      await on('visitor', `curl -s -m 10 -H 'X-Real-IP: 10.0.1.53' http://10.0.1.1${mark}`);
      const lines = await Promise.all(servers.map(name => on(name, `grep ${mark} ${LOG}`)));
      return lines.some(({text}) => text.startsWith('10.0.1.10 ')) ? null
        : '<p>The page of the staff is safe now, but with other pages the web servers still believe an address that the visitor wrote. Let the balancer write the header itself for every request.</p>';
    },
    answer: '<p>The balancer adds a header after the one that the visitor wrote, and the web servers use the first. This line takes out the visitor\'s header first:</p><pre class="code-block">  http-request set-header X-Real-IP %[src]</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The balancer now replaces the header, so the web servers always get the address that it saw itself. The visitor is turned away with 403, and the staff get their page.',
  },
});
