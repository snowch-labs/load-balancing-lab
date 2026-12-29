// nginx as the shop's balancer. upstream and server are more lines in those blocks, ports the port of each web server.
export const balancer = ({upstream = [], server = [], ports = [80, 80, 80]} = {}) => {
  const add = lines => lines.map(line => `    ${line}\n`).join('');
  return `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log;
events { worker_connections 128; }

http {
  access_log /var/log/nginx/access.log;

  upstream servers {
${add(upstream)}${ports.map((port, i) => `    server 10.0.2.1${i + 1}:${port};\n`).join('')}  }

  server {
    listen 80;
${add(server)}
    location / {
      proxy_pass http://servers;
    }
  }
}
`;
};
export const NGINX = '/etc/nginx/nginx.conf';
export const LOG = 'tail -n 3 /var/log/nginx/error.log';
export const DOWN = '<p>Nothing answers on port 80 of lb. Choose <strong>Test the file</strong> and read what nginx says, or choose <strong>Reset</strong>.</p>';

// The servers of the file that nginx uses: the lines in it that are not comments and not marked down.
export const listed = text => ['web1', 'web2', 'web3'].filter((name, i) => new RegExp(`^\\s*server\\s+10\\.0\\.2\\.1${i + 1}\\b(?![^;]*\\bdown\\b)`, 'm').test(text));
