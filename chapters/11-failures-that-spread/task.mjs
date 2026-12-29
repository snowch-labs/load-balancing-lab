// The task joins 11.1 and 11.3: when web2 goes out because of its errors, web1 and web3 get too much to do, and need a limit.
import { mountTask } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { steady, servers, reloadServers, stat, staysOpen, EVERY, PER_TEN } from './shared.mjs';

const visitors = steady(EVERY), all = ['web1', 'web2', 'web3'];

mountTask({
  fix: {
    scene: {
      files: {...visitors.files, ...servers({perTen: PER_TEN, extra: '    location = /health { try_files /health =500; }\n'}),
        ...Object.fromEntries(all.map(name => [`${name}:/srv/health`, 'ok\n'])),
        'lb:/etc/haproxy/haproxy.cfg': shop({}, {defaults: ['retries 1', 'option redispatch 1'], backend: ['option httpchk GET /health', 'default-server inter 2s fall 2 rise 15']})},
      setup: [['web2', 'rm /srv/index.html'], ...reloadServers], after: [visitors.start], visitors: null},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [stat, 'curl -si http://10.0.2.12/', 'curl -si http://10.0.2.12/health'],
    file: {},
    async check(tools) {
      const now = await tools.stat('servers');
      if (!now.web1 || !now.web2 || !now.web3) return '<p>All three servers belong in the list, web2 too: it comes back after its repair. Put the missing line back, or choose <strong>Reset</strong>.</p>';
      if (Object.values(now).includes('no check')) return '<p>A server has lost its <code>check</code>. The balancer needs it to find out that a server is well again.</p>';
      const {down, list = [], pages} = await staysOpen(tools, ['web1', 'web3'], 26);
      const broken = list.filter(v => v.code === '500').length / Math.max(1, list.length);
      if (broken > .15) return tools.wrong ? '<p>Many visitors still get the error 500 from web2. The health check sees only <code>/health</code>. What else can the balancer watch, to find out that web2 fails?</p>'
        : '<p>Many visitors still get the error 500 from web2. The balancer has to stop using it after a few errors.</p>';
      if (down) return tools.wrong ? '<p>web1 or web3 went out of use. A server answers 25 requests in ten seconds, and a health check has to be answered within two seconds. How many requests may stand in line before it?</p>'
        : '<p>web1 or web3 went out of use. Without web2 they get more visitors than they can answer, and their health checks wait too long. What keeps the lines at a server short?</p>';
      return pages < .5 ? '<p>web1 and web3 stay in use, but fewer than half of the visitors get a page. Is a limit too low, or missing on one of the servers?</p>' : null;
    },
    answer: '<p>The balancer has to watch the answers, so that web2 goes out. Then web1 and web3 need a limit that lets a health check through within two seconds. These are the lines to add below the other <code>default-server</code> line:</p><pre class="code-block">  default-server observe layer7\n  default-server error-limit 3\n  default-server on-error mark-down\n  default-server maxconn 4</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'web2 goes out after a few errors, and web1 and web3 stay in use without it. Some visitors are turned away, but most get a page.',
  },
  question: {
    accept: /^slowstart( \d+(us|ms|s|m|h|d)?)?$/,
    replies: [
      [/^(weight|agent)/, '<p>This sets a share that stays the same. Look for a setting about a server that has just come back up.</p>'],
      [/^rise/, '<p>This says how many good checks a server needs before it comes back. After that it still gets its full share at once.</p>'],
      [/^(max|min)conn|^maxqueue/, '<p>This is a limit on requests, and it does not grow after a server has come back. Look for a setting about a server that has just come back up.</p>'],
    ],
    other: '<p>That is not the word. Search section 5.2 of the manual for "come back up".</p>',
    answer: '<p>The word is <code>slowstart</code>. A time stands after it, as in this line:</p><pre class="code-block">  server web2 10.0.2.12:80 check slowstart 30s</pre>',
    right: '<strong>Right.</strong> With <code>slowstart</code> and a time, the share of a server that comes back grows from nothing to its full size during that time.',
  },
});
