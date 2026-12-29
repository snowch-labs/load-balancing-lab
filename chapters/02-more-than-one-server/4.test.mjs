export default {
  guess: 'A',
  output: /# pxname,svname,stot,status\s+shop,FRONTEND,9,OPEN\s+stats,FRONTEND,\d+,OPEN\s+servers,web1,[45],UP\s+servers,web2,[45],UP\s+servers,web3,0,DOWN\s+servers,BACKEND,9,UP/,
  wrong: [
    {commands: [['web3', 'nginx -s reload']], hint: /still off/},
    {commands: [['web2', 'nginx -s stop']], hint: /More than one/},
  ],
  solve: {commands: [['web1', 'nginx']]},
};
