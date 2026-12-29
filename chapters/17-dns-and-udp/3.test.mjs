const dns = (name, type = '\n      type A') => `DNS_CHECK {\n      name ${name}${type}\n    }`, udp = /UDP_CHECK \{\s*\}/;
export default {
  guess: 'B',
  wrong: [
    {file: text => text.replace(udp, 'DNS_CHEK {\n    }'), says: /Unknown keyword 'DNS_CHEK'/, line: 11},
    {file: text => text.replace(/UDP_CHECK \{\s*\}/g, dns('shop.example')), hint: /taken out web1 too/},
    {file: text => text.replace(/(10\.0\.2\.12 53 \{\s*)UDP_CHECK \{\s*\}/, '$1' + dns('who.example')), hint: /same check as web2/},
    {file: text => text.replace(/connect_timeout 1/, 'connect_timeout 2'), hint: /still in the list|still takes web2/},
    {commands: [['web2', 'kill -CONT $(cat /run/dnsmasq.pid)']], hint: /does not hang any more/},
  ],
  solve: {file: text => text.replace(/UDP_CHECK \{\s*\}/g, dns('who.example'))},
};
