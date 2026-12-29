// 16.2 Large files. nginx takes 1 MB at most from a visitor unless its file says more, and it reads the size from the
// request's Content-Length, so the server behind it never hears of the file.
import { mountLesson } from '../../lesson.mjs';
import { nginx, restart } from './shared.mjs';

const web1 = nginx(`  server {
    listen 80;
    client_max_body_size 0;
    client_body_temp_path /srv/temp;
    location / {
      root /srv/files;
      dav_methods PUT;
      create_full_put_path on;
    }
  }
`);
const start = [['web1', 'mkdir -p /srv/files; chown www-data /srv/files'], restart('web1'), ['lb', 'nginx']];
const send = (file, path) => `curl -s -o /dev/null -w "%{http_code}" -m 40 -T ${file} http://shop.example${path}`;

mountLesson({
  right: 'B',
  example: {
    scene: {balancer: false, visitors: false, setup: [...start, ['visitor', 'head -c 2000000 /dev/urandom > /srv/photo.jpg']],
      files: {'web1:/etc/nginx/nginx.conf': web1, 'lb:/etc/nginx/nginx.conf': nginx(`  server {
    listen 80;
    location / {
      proxy_pass http://10.0.2.11;
    }
  }
`)}, ready: ['lb', 'curl -s http://10.0.1.1/']},
    hosts: ['visitor', 'web1', 'lb'],
    chips: ['ls -l /srv', 'ls -lR /srv/files', 'cat /var/log/nginx/error.log', 'curl -T /srv/photo.jpg http://shop.example/photo.jpg'],
    run: {on: 'visitor', command: 'curl -T /srv/photo.jpg http://shop.example/photo.jpg', shows: /413 Request Entity Too Large/,
      async after({on}) {
        const {text} = await on('web1', 'grep -c PUT /var/log/nginx/access.log');
        return +text === 0 ? {text: 'In your run, the log of web1 has no line about the photo: the request never got there.'} : {};
      }},
  },
  fix: {
    scene: {balancer: false, visitors: false, setup: [...start, ['visitor', 'head -c 2500000 /dev/urandom > /srv/film.mp4; head -c 4000000 /dev/zero > /srv/long.mp4']],
      files: {'web1:/etc/nginx/nginx.conf': web1, 'lb:/etc/nginx/nginx.conf': nginx(`  server {
    listen 80;
    client_max_body_size 3m;
    location / {
      proxy_pass http://10.0.2.11;
    }
    location /films/ {
      client_max_body_size 1m;
      proxy_pass http://10.0.2.11;
    }
  }
`)}, ready: ['lb', 'curl -s http://10.0.1.1/']},
    hosts: ['visitor', 'web1', 'lb'],
    chips: ['curl -T /srv/film.mp4 http://shop.example/films/film.mp4', 'ls -lR /srv/files', 'cat /var/log/nginx/error.log'],
    file: {path: '/etc/nginx/nginx.conf', host: 'lb', name: 'balancer'},
    async check({on, wrong}) {
      await on('web1', 'rm -rf /srv/files/*');
      const film = (await on('visitor', send('/srv/film.mp4', '/films/film.mp4'))).text.trim();
      if (film === '413') return wrong ? '<p>The film is still too large for the balancer. Look at the lines inside <code>location</code> for the films: which limit counts there?</p>'
        : '<p>The balancer still refuses the film, with <code>413</code>. The file has two limits. Which one counts for an address that begins with /films/?</p>';
      if (!/^20[014]$/.test(film)) return `<p>The film did not get to web1: the visitor got ${film === '000' ? 'no answer' : `the status <code>${film}</code>`}. Did another line change? <strong>Undo all changes</strong> brings the file back.</p>`;
      const sums = [(await on('visitor', 'sha256sum < /srv/film.mp4')).text, (await on('web1', 'sha256sum < /srv/files/films/film.mp4')).text];
      if (sums[0] !== sums[1]) return '<p>web1 does not have the film as the visitor sent it. Send films to web1 as before, and change only the limit.</p>';
      const photo = (await on('visitor', send('/srv/film.mp4', '/other.mp4'))).text.trim();
      if (!/^20[014]$/.test(photo)) return '<p>Films work now, but a file of 2.5 MB at another address is refused. The limit for all other files should stay at 3 MB.</p>';
      await on('web1', 'rm -rf /srv/files/*');
      const long = [];
      for (const path of ['/films/long.mp4', '/long.mp4']) long.push((await on('visitor', send('/srv/long.mp4', path))).text.trim());
      await on('web1', 'rm -rf /srv/files/*');
      return long.every(code => code === '413') ? null : '<p>The film gets through, but so does a file of 4 MB. Files over 3 MB should still be refused.</p>';
    },
    answer: '<p>The line inside the <code>location</code> of the films counts there, and not the one above it. Take it out, or give it the same limit:</p><pre class="code-block">      client_max_body_size 3m;</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'The film of 2.5 MB gets to web1 whole, and the balancer still refuses a file of 4 MB.',
  },
});
