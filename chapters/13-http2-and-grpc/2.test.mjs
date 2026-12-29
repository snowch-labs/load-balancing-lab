export default {
  guess: 'B',
  output: /\(HTTP\/1\.1\)\n  visitor: HTTP\/2/,
  wrong: [
    {file: text => text.replace('bind :8443 ssl crt /etc/lab/shop.pem', '$& alpn http/1.1'), hint: /but in HTTP\/1\.1/},
    {file: text => text.replace('bind :8443 ssl crt /etc/lab/shop.pem', 'bind :8443'), hint: /did not get all six/},
    {file: text => text.replace(':443 ssl', ':9443 ssl').replace('bind :8443 ssl crt /etc/lab/shop.pem', '$& alpn h2,http/1.1'), hint: /port 443 no longer/},
  ],
  solve: {file: text => text.replace('bind :8443 ssl crt /etc/lab/shop.pem', '$& alpn h2,http/1.1')},
  also: [{file: text => text.replace(/\nfrontend app[^]*?(?=\nbackend)/, '').replace(/( +bind) :443(.*)/, '$1 :443$2\n$1 :8443$2')}],
};
