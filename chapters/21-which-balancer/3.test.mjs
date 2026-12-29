const HAPROXY = 'haproxy -D -f /etc/haproxy/haproxy.cfg';
export default {
  guess: 'A',
  output: /nginx/,
  wrong: [
    {commands: [['lb', 'true']], hint: /No balancer runs/},
    {commands: [['lb', HAPROXY]], hint: /which one names a folder/},
    {commands: [['lb', HAPROXY], ['lb', 'nginx']], hint: /which one names a folder/},
    {commands: [['lb', 'nginx'], ['web2', 'nginx -s stop']], hint: /The pictures are right/},
  ],
  solve: {commands: [['lb', 'nginx']]},
  also: [
    {commands: [['lb', HAPROXY], ['lb', 'killall haproxy; sleep 0.5'], ['lb', 'nginx']]},
    // HAProxy in front, and nginx beside it for the pictures
    {commands: [['lb', "sed -i 's/listen 80;/listen 8080;/' /etc/nginx/nginx.conf; nginx"],
      ['lb', "sed -i '/http-request/d; s/default_backend servers/use_backend pictures if { path_beg \\/pictures\\/ }\\n  default_backend servers/' /etc/haproxy/haproxy.cfg; printf 'backend pictures\\n  server lb 127.0.0.1:8080\\n' >> /etc/haproxy/haproxy.cfg"],
      ['lb', HAPROXY]]},
  ],
};
