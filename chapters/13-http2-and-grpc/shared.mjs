// What the pages of this chapter share: the certificate, the web servers' file, and the beginning of the balancer's file.

// A key and a certificate, made when the scene is set up, so that no key is in the repository. ECDSA: an RSA key takes half a
// minute here. The balancer and each web server get the same file, /etc/lab/shop.pem.
export const certificate = [
  ['lb', 'cd /etc/lab; openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj /CN=shop.example -addext subjectAltName=DNS:shop.example -days 90 -keyout key.pem -out crt.pem; cat crt.pem key.pem > shop.pem; rm crt.pem key.pem'],
  ...[1, 2, 3].map(n => ['guest', `on lb 'cat /etc/lab/shop.pem' | on web${n} 'cat > /etc/lab/shop.pem; nginx -s reload'`]),
];

// nginx on a web server: port 80 speaks HTTP/1.1. secure: port 443 too, HTTPS with HTTP/2. calls: /orders and /slow go to the
// program below, and a finished answer ends with a status after the data, as in gRPC.
export const nginx = ({page = 'hello from $hostname\\n', secure = false, calls = false} = {}) => `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log;
events { worker_connections 128; }
http {
  access_log /var/log/nginx/access.log;
  server {
    listen 80;
${secure ? `    listen 443 ssl http2;
    ssl_certificate /etc/lab/shop.pem;
    ssl_certificate_key /etc/lab/shop.pem;
` : ''}${calls ? '    location ~ ^/(orders|slow) { proxy_pass http://127.0.0.1:9000; proxy_buffering off; add_trailer grpc-status 0; }\n' : ''}    location / { return 200 "${page}"; }
  }
}
`;
export const onWeb = text => Object.fromEntries([1, 2, 3].map(n => [`web${n}:/etc/nginx/nginx.conf`, text]));

// The balancer's file up to its first frontend, and a backend with the three servers. end: what stands at the end of their lines.
export const head = (mode = 'http') => `global
  stats socket /run/haproxy.sock level admin
  maxconn 200

defaults
  mode ${mode}
  timeout connect 4s
  timeout client 30s
  timeout server 5s
`;
export const servers = (port = 80, end = 'check') => [1, 2, 3].map(n => `  server web${n} 10.0.2.1${n}:${port} ${end}`.trimEnd() + '\n').join('');

// Six requests from the visitor, one after another on one connection: what a check looks at.
export async function six(on, address, more = '') {
  const {text} = await on('visitor', `curl -sk -m 20 ${more} -w '~%{http_version}\\n' ${address}/[1-6]`);
  const names = [...text.matchAll(/^(?:hello from )?(web\d)/gm)].map(m => m[1]);
  return {names, different: new Set(names).size, version: /~([\d.]+)/.exec(text)?.[1], all: names.length === 6};
}

// The program behind nginx for lesson 13.3 and the task, started by socat for each call: it answers /orders with one line at
// each of `times` (seconds), and so keeps the call open. /slow gets no answer at all for 12 seconds.
export const orders = times => `#!/bin/bash
read -r _ path _
while read -r line && [ "$line" != $'\\r' ]; do :; done
say() { printf '%x\\r\\n%s\\n\\r\\n' $((\${#1} + 1)) "$1"; }
[ "$path" = /slow ] && sleep 12
printf 'HTTP/1.1 200 OK\\r\\nContent-Type: text/plain\\r\\nTransfer-Encoding: chunked\\r\\nConnection: close\\r\\n\\r\\n'
[ "$path" = /slow ] && { say 'this page came late'; printf '0\\r\\n\\r\\n'; exit; }
${times.map((at, i) => `${i ? `sleep ${at - times[i - 1]}\n` : ''}say "$(hostname) after ${at} s: order ${i + 1}${i === times.length - 1 ? ', the last one' : ''}"`).join('\n')}
printf '0\\r\\n\\r\\n'
`;
export const onOrders = times => Object.fromEntries([1, 2, 3].map(n => [`web${n}:/etc/lab/orders`, {text: orders(times), mode: '755'}]));
export const startOrders = [1, 2, 3].map(n => [`web${n}`, 'setsid socat TCP-LISTEN:9000,bind=127.0.0.1,fork,reuseaddr EXEC:/etc/lab/orders </dev/null >/dev/null 2>&1 &']);
