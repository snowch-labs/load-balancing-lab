// What more than one page of this chapter uses: the files of the web servers.
const file = (servers, pid = '/run/nginx.pid') => `user www-data;
worker_processes 1;
pid ${pid};
error_log /var/log/nginx/error.log;
events { worker_connections 128; }
http {
  access_log /var/log/nginx/access.log;
${servers}}
`;
const PAGE = 'return 200 "hello from $hostname\\n";';
const each = make => Object.fromEntries(['web1', 'web2', 'web3'].flatMap(host => make(host).map(([path, text]) => [`${host}:${path}`, text])));

// The pages are files in /srv/www.
export const fromFiles = each(host => [
  ['/etc/nginx/nginx.conf', file('  server {\n    listen 80;\n    root /srv/www;\n  }\n')],
  ['/srv/www/index.html', `hello from ${host}\n`],
]);

// The web server answers / itself. A second program on the same host makes /cart: `nginx -c /etc/lab/cart.conf` starts it.
export const withCart = each(() => [
  ['/etc/nginx/nginx.conf', file(`  server {\n    listen 80;\n    location / { ${PAGE} }\n    location /cart { proxy_pass http://127.0.0.1:8080; }\n  }\n`)],
  ['/etc/lab/cart.conf', file(`  server {\n    listen 127.0.0.1:8080;\n    ${PAGE}\n  }\n`, '/run/cart.pid')],
]);

// The web server's page comes from a program on the same host, so that a scene can make the page itself slow.
export const ownProgram = file(`  server {\n    listen 80;\n    location / { proxy_pass http://127.0.0.1:8080; }\n  }\n  server {\n    listen 127.0.0.1:8080;\n    ${PAGE}\n  }\n`);

// Every web server asks the host inside for the prices before it answers.
export const withPrices = {
  ...each(() => [['/etc/nginx/nginx.conf', file('  server {\n    listen 80;\n    location / {\n      proxy_pass http://10.0.2.50;\n      proxy_set_header X-Shop $hostname;\n    }\n  }\n')]]),
  'inside:/etc/lab/prices.conf': file('  server {\n    listen 80;\n    return 200 "hello from $http_x_shop\\n";\n  }\n'),
};

export const everyWeb = command => ['web1', 'web2', 'web3'].map(host => [host, command]);

// For the checks. The first fault that no page of this chapter may have, as a hint, or null.
export function basics(now) {
  if (!now.web1 && !now.web2 && !now.web3) return '<p>The balancer does not run with these servers. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
  const gone = ['web1', 'web2', 'web3'].filter(name => !now[name]);
  return gone.length ? `<p>No visitor can reach ${gone.join(' and ')} now, because ${gone.length > 1 ? 'they are' : 'it is'} no longer in the list. All three servers belong there, so that the balancer can use each one that works.</p>` : null;
}
// Asks HAProxy for the state of its servers until good(state, checks) is true, or the time is up. checks: the result of the last check.
export async function settle({stat, pause}, good, seconds = 15) {
  for (const end = Date.now() + 1000 * seconds; ; await pause(300)) {
    const now = await stat('servers'), checks = await stat('servers', {field: 'check_status'});
    if (good(now, checks) || Date.now() > end) return {now, checks, good: good(now, checks)};
  }
}
