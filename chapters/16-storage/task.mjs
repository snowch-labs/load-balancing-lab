// Chapter 16's task: a limit on the size, a changed name, and a second store that has other files. nginx sends the name of
// its upstream group, store, as Host.
import { mountTask } from '../../lesson.mjs';
import { store, curl, nginx } from './shared.mjs';

const one = store('web1'), two = store('web2');
const SEND = `# Signs a photo, sends it to the shop, and asks for it four times.
photo=\${1:-photo.jpg}
sum=$(sha256sum /srv/photo.jpg | cut -d' ' -f1)
echo "send: $(${curl} -m 30 -o /tmp/answer -w '%{http_code}' -T /srv/photo.jpg -H "x-amz-content-sha256: $sum" http://shop.example/photos/$photo)"
grep -oE '<(Code|title)>[^<]*' /tmp/answer | cut -d'>' -f2
for i in 1 2 3 4; do
  echo "get: $(${curl} -m 30 -o /tmp/answer -w '%{http_code}' http://shop.example/photos/$photo)"
  grep -aoE '<(Code|title)>[^<]*' /tmp/answer | cut -d'>' -f2
done
[ "$(sha256sum /tmp/answer | cut -d' ' -f1)" = "$sum" ] && echo "the photo came back whole"
rm -f /tmp/answer
`;

mountTask({
  fix: {
    scene: {balancer: false, visitors: false, setup: [one.start, two.start, ['lb', 'nginx'], ['visitor', 'head -c 2000000 /dev/urandom > /srv/photo.jpg']],
      files: {...one.files, ...two.files, 'visitor:/etc/lab/send': SEND, 'lb:/etc/nginx/nginx.conf': nginx(`  upstream store {
    server 10.0.2.11:9000;
    server 10.0.2.12:9000;
  }
  server {
    listen 80;
    location / {
      proxy_pass http://store;
    }
  }
`)}, ready: ['lb', 'curl -s http://10.0.2.11:9000/ && curl -s http://10.0.2.12:9000/']},
    hosts: ['visitor', 'lb', 'web1', 'web2'],
    chips: ['sh /etc/lab/send', 'cat /etc/lab/send', 'cat /var/log/nginx/error.log', 'ls -lR /srv/store'],
    file: {path: '/etc/nginx/nginx.conf', host: 'lb', name: 'balancer'},
    async check({on, wrong}) {
      const name = `check-${Date.now() % 1000000}.jpg`;
      const {text} = await on('visitor', `sh /etc/lab/send ${name}`), send = /send: (\d+)/.exec(text)?.[1], gets = [...text.matchAll(/get: (\d+)/g)].map(m => m[1]);
      const kept = (await on('web1', `ls /srv/store/photos/${name}`)).code === 0;
      for (const host of ['web1', 'web2']) await on(host, `rm -f /srv/store/photos/${name}`);
      if (send === '413') return '<p>The balancer refuses the photo, with <code>413</code>: it is larger than the balancer allows. Which setting has the limit?</p>';
      if (/SignatureDoesNotMatch/.test(text)) return wrong ? '<p>The store works out another signature than the visitor. Which part of the request does nginx change by itself, and which line keeps it?</p>'
        : '<p>The photo gets as far as the store now, or would. But the store refuses the signature. Did it get the request as the visitor signed it?</p>';
      if (send !== '200') return `<p>The photo did not get to the store: the visitor got ${!send || send === '000' ? 'no answer' : `the status <code>${send}</code>`}. Run <strong>sh /etc/lab/send</strong> under Terminals, and read what it prints.</p>`;
      if (gets.includes('404')) return '<p>The store took the photo, but not every request for it finds it. How many stores are there, and which of them has the photo?</p>';
      if (!kept) return '<p>The photo went to web2. The shop\'s photos are on web1, so that is the store to use.</p>';
      return gets.length === 4 && gets.every(code => code === '200') && /came back whole/.test(text) ? null : '<p>The store took the photo, but it did not come back whole each time. Choose <strong>Check</strong> once more.</p>';
    },
    answer: `<p>Three things are wrong: the limit of 1 MB, the changed name, and web2, which does not have the photos of web1. This part is right:</p><pre class="code-block">  upstream store {
    server 10.0.2.11:9000;
  }
  server {
    listen 80;
    client_max_body_size 5m;
    location / {
      proxy_pass http://store;
      proxy_set_header Host $http_host;
    }
  }</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>`,
    passed: 'The signed photo of 2 MB gets to the store on web1, and it comes back whole each time.',
  },
  question: {
    accept: /^(the )?(directive )?proxy_request_buffering( off)?;?$/,
    replies: [[/^proxy_buffering/, '<p>That one is about the answer, on its way from the server to the visitor. The question is about what the visitor sends.</p>'],
      [/^client_(max_)?body/, '<p>That one is about how large the file may be, or how nginx keeps it. Look for the one that decides whether nginx waits for the whole file. It is on the page of the proxy module.</p>']],
    other: '<p>Not yet. Open the page of the proxy module, and look in its list of directives for a name with the word "request" in it.</p>',
    answer: '<p>The directive is <code>proxy_request_buffering</code>. It is on unless the file turns it off.</p>',
    right: '<strong>Right.</strong> With <code>proxy_request_buffering</code> turned off, nginx passes the file on while it arrives, and needs no space to keep it. The manual also names the price: once nginx has begun to send, it cannot try another server.',
  },
});
