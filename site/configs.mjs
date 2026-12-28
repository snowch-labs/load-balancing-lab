// The balancer's file that most lessons begin with. shop({web3: ''}) gives web3's line without `check`;
// shop({}, {balance: 'leastconn', global: ['...'], defaults: ['...'], frontend: ['...'], backend: ['...']}) adds lines to its parts.
export function shop(servers = {}, {balance = 'roundrobin', global = [], defaults = [], frontend = [], backend = []} = {}) {
  const add = lines => lines.map(line => `  ${line}\n`).join('');
  return `global
  stats socket /run/haproxy.sock level admin
  maxconn 200
${add(global)}
defaults
  mode http
  timeout connect 2s
  timeout client 10s
  timeout server 5s
${add(defaults)}
frontend shop
  bind :80
${add(frontend)}  default_backend servers

backend servers
  balance ${balance}
${add(backend)}${[1, 2, 3].map(n => `  server web${n} 10.0.2.1${n}:80${(end => end ? ' ' + end : '')(servers['web' + n] ?? 'check')}\n`).join('')}`;
}

// nginx on a web server: page is what it answers, extra are more lines in its server block.
export const web = ({page = 'hello from $hostname\\n', status = 200, http = '', extra = ''} = {}) => `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log;
events { worker_connections 128; }
http {
  access_log /var/log/nginx/access.log;
${http}  server {
    listen 80;
${extra}    location / { return ${status} "${page}"; }
  }
}
`;
