// The test looks for a tab that begins with the host's name: 'lb$' is lb, and not lb2.
export default {
  guess: 'A',
  wrong: [
    {file: text => text.replace(/\n.*10\.0\.1\.2(?=\n|$)/, ''), hint: /You took out the balancer that works/},
    {commands: [['lb$', 'ip link set eth0 up']], hint: /should stay away/},
  ],
  solve: {file: text => text.replace(/\nhost-record.*10\.0\.1\.1(?=\n)/, '')},
  also: [{file: text => text.replace(/\n(host-record.*10\.0\.1\.1)(?=\n)/, '\n#$1')}],
};
