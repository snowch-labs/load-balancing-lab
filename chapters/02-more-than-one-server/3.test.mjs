const remove = name => ({file: text => text.replace(new RegExp(`\\n.*server ${name} .*`), '')});
export default {
  guess: 'A',
  output: /haproxy\[\d+\]: 10\.0\.1\.10:\d+ \[[^\]]+\] shop servers\/web1 [\d/]+ 200 .*"GET \/ HTTP\/1\.1"/,
  wrong: [
    {...remove('web2'), hint: /still get an error/},
    {file: text => text.replace(/\n.*server web[12] .*/g, ''), hint: /Only the broken one/},
    {file: text => text.replace(/\n.*server web[23] .*/g, ''), hint: /No visitor gets a page/},
  ],
  solve: remove('web1'),
  also: [{file: text => text.replace('  server web1', '  # server web1')}, {commands: [['web1', 'cp /root/skel/nginx/nginx.conf /etc/nginx/nginx.conf; nginx -s reload']]}],
};
