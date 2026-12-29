// A web server that needs a set time for a page, so that what ab measures depends on the server and not on the learner's
// device. nginx sends the answer in two pieces and waits between them: sendfile_max_chunk / limit_rate seconds. A long header
// makes the answer a little longer than the first piece, and leaves the page itself short.
//   seconds: the time for each page, up to 1 or a whole number (nginx sends at most one second's share at a time)
//   often: this much for one page in five, and `seconds` for the others
//   limit: how many pages at once. For more, nginx answers 503. (return alone would skip limit_conn, so try_files comes first.)
const rate = seconds => seconds ? Math.round(1000 / seconds) : 0;
export const slow = ({seconds = 0, often, limit} = {}) => `user www-data;
worker_processes 1;
pid /run/nginx.pid;
error_log /var/log/nginx/error.log;
events { worker_connections 128; }
http {
  access_log /var/log/nginx/access.log;
  sendfile_max_chunk 1000;
${limit ? '  limit_conn_zone $server_name zone=pages:1m;\n' : ''}${often ? `  map $connection $rate { ~[05]$ ${rate(often)}; default ${rate(seconds)}; }\n` : ''}  server {
    listen 80;
    server_name shop;
    add_header X-Padding "${'.'.repeat(880)}";
    limit_rate ${often ? '$rate' : rate(seconds)};
    location / {${limit ? ` limit_conn pages ${limit};` : ''} try_files /none @page; }
    location @page { return 200 "hello from $hostname\\n"; }
  }
}
`;

// What `ab` said: the average, the time within which 50, 95 or 100 % had their page, and how many answers were errors.
export const read = text => ({
  average: +(/^Total:\s+\d+\s+(\d+)/m.exec(text)?.[1] ?? NaN),
  within: part => +(new RegExp(`^\\s*${part}%\\s+(\\d+)`, 'm').exec(text)?.[1] ?? NaN),
  errors: +(/^Non-2xx responses:\s+(\d+)/m.exec(text)?.[1] ?? 0),
  done: +(/^Complete requests:\s+(\d+)/m.exec(text)?.[1] ?? 0),
});

// What HAProxy says of its servers, all from one answer: {web1: {address: '10.0.2.11:80', status, weight, limit, spare}, ...}.
// On a slow device an answer can come later than the half second that socat waits, and then nothing is printed: wait longer, and ask again.
export async function asked(on) {
  for (let i = 0; i < 4; i++) {
    const rows = (await on('lb', '[ ! -S /run/haproxy.sock ] || echo "show stat" | socat -t 10 stdio /run/haproxy.sock')).text.trim().split('\n').map(line => line.split(','));
    const names = rows.find(row => row[0] === '# pxname');
    if (!names) continue;
    const list = rows.filter(row => row[0] === 'servers' && row[1] !== 'BACKEND').map(row => [row[1], field => row[names.indexOf(field)]]);
    return Object.fromEntries(list.map(([name, of]) => [name, {address: of('addr'), status: of('status'), weight: +of('weight'), limit: +of('slim'), spare: of('bck') === '1'}]));
  }
  return {};
}
// Those of them that get visitors, by the last part of their address: {11: {name, status, limit}, ...}.
export const used = all => Object.fromEntries(Object.entries(all).filter(([, server]) => !/^MAINT|^DRAIN/.test(server.status) && server.weight > 0)
  .map(([name, server]) => [/\.(\d+):\d+$/.exec(server.address)?.[1], {name, ...server}]));
export const noBalancer = '<p>The balancer does not run with a list of servers. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
