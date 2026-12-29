// What the pages of this chapter share.
// The visitor asks the web servers themselves: there is no balancer yet. lb only passes the packets on, as a router does.
export const ROUTE = ['visitor', 'ip route add 10.0.2.0/24 via 10.0.1.1'];

// Starts the web server again with the scene's file. After a reload, the old one could still answer a visitor for a moment.
export const again = host => [host, 'nginx -s stop; while ss -ltn | grep -q ":80 "; do sleep 0.1; done; nginx'];

// nginx's file for one web server. pages: {'/hats': 'text'}. other: what every other path gets, as [status, text].
// name: the name of its log and its process file, so that two of them can run on one host.
export function site({port = 80, name = 'access', pages = {}, other = [404, 'There is no such page here.']} = {}) {
  const answer = (status, text) => text ? `return ${status} "${text}\\n";` : `return ${status};`;
  return `user www-data;
worker_processes 1;
pid /run/${name === 'access' ? 'nginx' : name}.pid;
error_log /var/log/nginx/error.log;
events { worker_connections 128; }
http {
  access_log /var/log/nginx/${name}.log;
  server {
    listen ${port};
${Object.entries(pages).map(([path, text]) => `    location = ${path} { ${answer(200, text)} }\n`).join('')}    location / { ${answer(...other)} }
  }
}
`;
}

// Who asked a web server for what, from its log: [{from, path, status}].
export async function asked(on, host, name = 'access') {
  const {text} = await on(host, `cat /var/log/nginx/${name}.log`);
  return [...text.matchAll(/^(\S+) .*?"\S+ (\S+) [^"]*" (\d+)/gm)].map(([, from, path, status]) => ({from, path, status}));
}
export const VISITOR = '10.0.1.10';
