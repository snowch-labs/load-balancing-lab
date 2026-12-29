// 11.1 One failure overloads the others. The three servers answer 25 requests each in ten seconds, and the others wait in line
// at the server, health checks too. 55 visitors and 5 checks for each server: 23 for each of three, 33 for each of two. So
// the lines of web1 and web3 grow until a check waits for more than its two seconds, and after two such checks both are down.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { steady, servers, reloadServers, stat, staysOpen, quickError, EVERY, PER_TEN } from './shared.mjs';

const visitors = steady(EVERY);
const file = (...limit) => shop({}, {defaults: ['retries 1', 'option redispatch 1'],
  backend: ['option httpchk GET /', 'default-server inter 2s fall 2 rise 4', ...limit]});
const files = {...visitors.files, ...servers({perTen: PER_TEN})};
const calm = list => list.length >= 12 && list.slice(-6).every(v => v.code === '200' && v.ms < 1200);
// Requests that already waited in line at web1 or web3 still get their page, so the end is when the newest all got an error at once.
const closed = list => list.length >= 8 && list.slice(-8).every(quickError);

mountLesson({
  right: 'C',
  example: {
    scene: {files: {...files, 'lb:/etc/haproxy/haproxy.cfg': file()}, setup: reloadServers, after: [visitors.start], visitors: null},
    hosts: ['lb', 'web2', 'web1', 'web3', 'visitor'],
    chips: [stat, 'nginx', 'nginx -s stop', 'curl -s http://shop.example/'],
    run: {
      on: 'web2', command: 'nginx -s stop', note: 'web2 stops now.', limit: 90000, before: calm, until: closed,
      after({list, seconds}) {
        if (!closed(list)) return {odd: 'This run was unusual: web1 and web3 were not taken out in time. Choose Run to see it again.'};
        return {text: `In your run, all three servers were out of use about ${Math.round(seconds())} seconds after web2 had stopped.`};
      },
    },
  },
  fix: {
    scene: {files: {...files, 'lb:/etc/haproxy/haproxy.cfg': file('default-server maxconn 40')}, setup: [...reloadServers, ['web2', 'nginx -s stop']], after: [visitors.start], visitors: null},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [stat, 'curl -s http://shop.example/'],
    file: {},
    async check(tools) {
      const now = await tools.stat('servers'), limit = await tools.stat('servers', {field: 'slim'}), how = await tools.stat('servers', {field: 'check_status'});
      if (!now.web1 || !now.web2 || !now.web3) return '<p>All three servers belong in the list, web2 too: it comes back after its repair. Put the missing line back, or choose <strong>Reset</strong>.</p>';
      if (Object.values(now).includes('no check')) return '<p>A server has lost its <code>check</code>. Without it the balancer sends visitors to a server that is off. Put it back, and look at the limit instead.</p>';
      if (/^L4/.test(how.web1 + how.web3)) return '<p>The health check should still ask for a page. Put the line with <code>httpchk</code> back, and look at the limit instead.</p>';
      const low = ['web1', 'web3'].every(name => +limit[name] > 0 && +limit[name] <= 4);
      const {down, pages} = await staysOpen(tools, ['web1', 'web3'], low ? 12 : 26);
      if (down) return !+limit.web1 || !+limit.web3 ? '<p>web1 or web3 went out of use again. At least one of them has no limit now, so its line can grow without end.</p>'
        : tools.wrong ? '<p>web1 or web3 went out of use again. A server answers 25 requests in ten seconds, so 5 in two seconds. How many may stand in line before a health check, if it has to be answered within two seconds?</p>'
          : '<p>web1 or web3 went out of use again: a health check waited too long behind the visitors. Is the limit low enough for that?</p>';
      return pages < .5 ? '<p>web1 and web3 stay in use, but fewer than half of the visitors get a page. Choose <strong>Reset</strong>, and change only the limit.</p>' : null;
    },
    answer: '<p>With 40 requests in line, a health check waits about 16 seconds. It has to be answered within two, and in that time a server answers 5 requests. So the limit has to be below 5:</p><pre class="code-block">  default-server maxconn 4</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'web1 and web3 stay in use. Some visitors are turned away, because two servers cannot answer them all, but most get a page.',
  },
});
