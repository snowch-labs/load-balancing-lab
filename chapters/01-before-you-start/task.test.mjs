export default {
  wrong: [
    {commands: [['web2', 'nginx']], hint: /The web server runs now/},
    {commands: [['visitor', 'curl http://10.0.2.11:8000/stock']], hint: /one of the three pages/},
  ],
  solve: {commands: [['web2', 'nginx'], ['visitor', 'curl -v http://10.0.2.12/orders'], ['visitor', 'curl http://10.0.2.11:8000/stock'], ['visitor', 'curl http://10.0.2.13/price-list']]},
  answer: '52',
};
