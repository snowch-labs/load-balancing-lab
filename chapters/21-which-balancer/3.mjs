// 21.3 Choose for a job. In the example only HAProxy does the job, in the fix only nginx: HAProxy reads the file of its rule when it
// starts, and opens none later (its manual, "HAProxy is not a static web server"). The check puts a new picture in the folder.
import { mountLesson } from '../../lesson.mjs';
import { shop } from '../../configs.mjs';
import { balancer, NGINX } from './shared.mjs';

const OFFICE = `# Six people in one office, each with a browser of their own, visit the shop twice.
visit() { curl -s -b /tmp/$1-$2 -c /tmp/$1-$2 http://$2/ | awk '{print $NF}'; }
echo "     HAProxy    nginx"
for person in ann ben cat dan eve fay; do
  echo "$person  $(visit $person 10.0.1.1) $(visit $person 10.0.1.1)  $(visit $person 10.0.1.2) $(visit $person 10.0.1.2)"
done
`;
const cookies = shop({web1: 'check cookie web1', web2: 'check cookie web2', web3: 'check cookie web3'}, {backend: ['cookie SERVER insert']});
const HAPROXY = 'haproxy -D -f /etc/haproxy/haproxy.cfg';
const pictures = {
  'lb:/etc/haproxy/haproxy.cfg': shop({}, {frontend: ['http-request return content-type text/plain file /srv/pictures/cup if { path /pictures/cup }',
    'http-request return content-type text/plain file /srv/pictures/hat if { path /pictures/hat }']}),
  [`lb:${NGINX}`]: balancer({server: ['', 'location /pictures/ {', '  root /srv;', '}']}).replace('    \n', '\n'),
  'lb:/srv/pictures/cup': 'a picture of a cup\n', 'lb:/srv/pictures/hat': 'a picture of a hat\n',
};

mountLesson({
  right: 'B',
  example: {
    scene: {
      files: {'lb:/etc/haproxy/haproxy.cfg': cookies, [`lb2:${NGINX}`]: balancer({upstream: ['ip_hash;']}), 'visitor:/etc/lab/office': OFFICE},
      setup: [['lb2', 'nginx']], visitors: false,
    },
    hosts: ['visitor', 'lb', 'lb2'],
    chips: ['sh /etc/lab/office', 'cat /etc/lab/office', 'cat /etc/haproxy/haproxy.cfg', `cat ${NGINX}`, 'curl -si http://shop.example/'],
    run: {
      on: 'visitor', command: 'sh /etc/lab/office', fresh: true,
      shows: /ann  (web\d) \1  (web\d) \2\s+ben  (?!\1)(web\d) \3  \2 \2\s+cat  (?!\1|\3)(web\d) \4  \2 \2\s+dan  \1 \1  \2 \2\s+eve  \3 \3  \2 \2\s+fay  \4 \4  \2 \2/,
    },
  },
  fix: {
    scene: {files: pictures, balancer: false},
    hosts: ['lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: ['cat /etc/haproxy/haproxy.cfg', `cat ${NGINX}`, 'ls /srv/pictures', HAPROXY, 'killall haproxy', 'nginx', 'nginx -s stop',
      'echo "a picture of a shoe" > /srv/pictures/shoe', 'curl -s http://shop.example/pictures/cup', 'curl -s http://shop.example/pictures/shoe'],
    word: 'The job is done.', notYet: 'Not done yet.',
    async check({on, visitors}) {
      const get = path => on('visitor', `curl -s -m 8 http://shop.example${path}`), name = `check-${Date.now()}`;
      if (!(await on('lb', "ss -ltnH 'sport = :80'")).text.trim()) return '<p>No balancer runs on lb yet, so visitors get no answer. Read the two files, choose one, and start its program.</p>';
      const cup = (await get('/pictures/cup')).text;
      if (cup.trim() !== (await on('lb', 'cat /srv/pictures/cup')).text.trim()) return '<p>Visitors do not get the picture of the cup from the folder on lb. Look at the lines for pictures in the file, or choose <strong>Reset</strong>.</p>';
      await on('lb', `echo ${name} > /srv/pictures/${name}`);
      const fresh = (await get('/pictures/' + name)).text;
      await on('lb', `rm -f /srv/pictures/${name}`);
      if (fresh.trim() !== name) return '<p>Visitors get the pictures that were there before. But we put a new picture in the folder, and a visitor who asked for it did not get it. Read both files again: which one names a folder, and which one names each picture?</p>';
      const list = (await visitors(9, 30000)).slice(2), servers = new Set(list.filter(v => v.code === '200').map(v => v.server));
      return list.length >= 7 && list.every(v => v.code === '200') && servers.size === 3 ? null : '<p>The pictures are right. But not every other page comes from web1, web2 and web3 in turn. Choose <strong>Check</strong> once more, or choose <strong>Reset</strong>.</p>';
    },
    answer: '<p>This job needs a program that opens a file when a visitor asks for it. nginx is a web server, and its file names the whole folder. HAProxy reads the files in its rules only when it starts. If HAProxy runs, stop it first. Then start nginx on lb:</p><pre class="code-block">nginx</pre><p>Then choose <strong>Check</strong>.</p>',
    passed: 'nginx opens the file when a visitor asks for it, so a new picture is there at once. HAProxy reads the files in its rules when it starts and opens none later, so each new picture would need a new rule and a reload.',
  },
});
