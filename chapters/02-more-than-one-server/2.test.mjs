export default {
  guess: 'C',
  output: /hello from web\d\s+curl: \(7\) Failed to connect to shop\.example port 80/,
  wrong: [
    {file: text => text.replace('default_backend webservers', 'default_backend servers'), says: /unable to find required default_backend: 'servers'[^]*Not reloaded/, hint: /./},
    {file: text => text.replace('  default_backend webservers\n', ''), hint: /has to name a backend/},
    {file: text => text.replace('default_backend webservers', 'default_backend web').replace(':80\n', ':8080\n'), hint: /not on port 80/},
  ],
  solve: {file: text => text.replace('webservers', 'web')},
  also: [{file: text => text.replace('backend web\n', 'backend webservers\n')}],
};
