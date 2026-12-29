const add = (name, text) => text.replace(/(10\.0\.1\.100\/24\n  \}\n)/, `$1  track_script {\n    ${name}\n  }\n`);
export default {
  guess: 'A',
  wrong: [
    // The lines of the example, with the example's name.
    {file: text => add('haproxy_runs', text), says: /Not reloaded/, line: 18},
    {commands: [['lb', 'haproxy -D -f /etc/haproxy/haproxy.cfg']], hint: /could stop again/},
    {file: text => text.replace('priority 110', 'priority 90'), hint: /lb2 answers now, but|still holds|missing here/},
  ],
  solve: {file: text => add('balancer_works', text)},
};
