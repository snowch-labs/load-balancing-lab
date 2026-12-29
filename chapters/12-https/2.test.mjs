export default {
  guess: 'A',
  output: /pay\.example(?![\s\S]*orders)/,
  wrong: [
    {file: text => text.replace('req.hdr(host) -i help.example', 'req.ssl_sni -i pay.example'), hint: /Check the name and the backend/},
    {file: text => text.replace('mode tcp', 'mode http'), hint: /has no key/},
    {file: text => text.replace(/  tcp-request.*\n/g, '').replace('req.hdr(host)', 'req.ssl_sni'), hint: /wait for the first message/},
  ],
  solve: {file: text => text.replace('req.hdr(host)', 'req.ssl_sni')},
  also: [{file: text => text.replace('use_backend help if { req.hdr(host) -i help.example }', 'acl desk req.ssl_sni help.example\n  use_backend help if desk')}],
};
