// 2.2 Your first balancer. In the fix HAProxy does not start, because the frontend names a backend that is not there. The backend
// has another name than in the example, so the example's lines do not mend it.
import { mountLesson } from '../../lesson.mjs';
import { FILE, bare, nextVisitors } from './shared.mjs';

mountLesson({
  right: 'B',
  example: {
    scene: {files: {[FILE]: bare().replace('bind :80', 'bind :8080')}, visitors: false},
    hosts: ['visitor', 'lb'],
    chips: ['curl -sS http://shop.example:8080/', 'curl -sS http://shop.example/', 'ss -ltn', 'cat /etc/haproxy/haproxy.cfg'],
    run: {on: 'visitor', command: 'curl -sS http://shop.example:8080/; curl -sS http://shop.example/', shows: /hello from web\d\s+curl: \(7\)/},
  },
  fix: {
    scene: {files: {[FILE]: bare().replace('default_backend servers', 'default_backend webservers').replace('backend servers', 'backend web')}},
    hosts: ['lb', 'visitor'],
    chips: ['ss -ltn', 'curl -sS http://shop.example/'],
    file: {},
    async check({on, visitors, wrong}) {
      if (!/:80\s/.test((await on('lb', 'ss -ltn')).text)) return /haproxy/.test((await on('lb', 'ss -ltnp')).text)
        ? '<p>The balancer runs, but not on port 80, where the visitors come. Which line says where visitors connect?</p>'
        : wrong ? '<p>The balancer does not run. The error says what the frontend called <code>shop</code> looks for. Compare that word with the name of the backend below it.</p>'
          : '<p>The balancer does not run. Choose <strong>Test the file</strong>: which name can it not find?</p>';
      const {errors, few} = await nextVisitors(visitors);
      if (errors.length) return '<p>The balancer runs, but visitors get an error. The frontend has to name a backend, and that backend needs servers with the right addresses.</p>';
      return few ? '<p>Too few visitors came to be sure. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: '<p>The frontend sends its visitors to <code>webservers</code>, but the backend is called <code>web</code>. The two names have to be the same, for example:</p><pre class="code-block">  default_backend web</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The frontend now finds its backend, so the balancer starts and visitors get their pages.',
  },
});
