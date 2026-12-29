// 7.2 A limit for each visitor. The robot asks four times a second (eight in the fix) in one burst each second, so that a slow phone
// changes its rate little. HAProxy counts refused requests too. In the fix a buyer makes about 15 requests in ten seconds and the
// robot about 65, so the example's limit of 10 is too low.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { asking, background } from './shared.mjs';

const limited = number => shop({}, {frontend: ['stick-table type ip size 1k expire 10s store http_req_rate(10s)', 'http-request track-sc0 src',
  `http-request deny deny_status 429 if { sc_http_req_rate(0) gt ${number} }`]});
const scene = (number, more) => ({files: {...asking, 'lb:/etc/haproxy/haproxy.cfg': limited(number)}, setup: [['visitor', 'ip addr add 10.0.1.66/24 dev eth0']], visitors: null, after: more});
const table = 'echo "show table shop" | socat stdio /run/haproxy.sock';
const of = (list, name) => list.filter(v => v.server === name), refused = list => list.filter(v => v.code === '429').length;

mountLesson({
  right: 'B',
  example: {
    scene: scene(10, [background('/etc/lab/asks buyer 10.0.1.10 1 2')]),
    hosts: ['visitor', 'lb'], rows: ['buyer', 'robot'], ownErrors: true,
    chips: ['/etc/lab/robot 20', table, 'curl -s http://shop.example/', 'curl -s --interface 10.0.1.66 http://shop.example/'],
    run: {
      on: 'visitor', command: '/etc/lab/robot 20', note: 'The robot comes now.',
      before: 2,
      until(list) {
        const at = list.findIndex(v => v.code === '429');
        return of(list, 'robot').length >= 20 && of(list.slice(at), 'buyer').length >= 1;
      },
      after({list}) {
        const robot = of(list, 'robot'), buyer = of(list, 'buyer'), pages = robot.length - refused(robot);
        return {text: `In your run, the robot got ${pages} pages and ${refused(robot)} errors. The buyer got ${buyer.length - refused(buyer)} pages and ${refused(buyer) || 'no'} errors.`,
          odd: pages === 10 && !refused(buyer) ? '' : 'This run was unusual: the robot usually gets 10 pages. Wait ten seconds, and choose Run to see it again.'};
      },
    },
  },
  fix: {
    scene: scene(5, [background('/etc/lab/asks buyer 10.0.1.10 3 2'), background('/etc/lab/asks robot 10.0.1.66 8 1')]),
    hosts: ['lb', 'visitor'], rows: ['buyer', 'robot'], ownErrors: true,
    chips: [table],
    file: {},
    async check({visitors, wrong}) {
      // The count of the last ten seconds begins at nothing after a reload, so this takes a little longer than ten seconds.
      const list = (await visitors(list => of(list, 'buyer').length >= 21, 30000)).slice(4), buyer = of(list, 'buyer'), robot = of(list, 'robot');
      if (buyer.length < 9 || robot.length < 9) return '<p>Too few visitors came. Does the balancer run? Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      if (buyer.some(v => v.code === '429')) return '<p>The balancer still refuses some of the buyer\'s requests.</p>' + (wrong ? '<p>Open <strong>Terminals</strong> and tap the command that shows the table. The last number of each line is how many requests that address made in ten seconds. The limit has to be higher than the buyer\'s number.</p>'
        : '<p>How many requests does the buyer make in ten seconds, and how many are allowed?</p>');
      if (buyer.some(v => v.code !== '200')) return '<p>The buyer gets errors that do not come from the limit. Choose <strong>Reset</strong>, and change only the limit.</p>';
      if (!robot.some(v => v.code === '429')) return '<p>The buyer gets every page now, but so does the robot. The limit has to be lower than the number of requests that the robot makes in ten seconds.</p>';
      return null;
    },
    answer: '<p>The buyer makes about 15 requests in ten seconds, and the robot more than 50. A limit between the two lets the buyer in and stops the robot:</p><pre class="code-block">  http-request deny deny_status 429 if { sc_http_req_rate(0) gt 25 }</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The buyer gets every page, and the robot is still stopped. A limit has to leave room for what a normal visitor does.',
  },
});
