const socket = words => `echo "${words}" | socat stdio /run/haproxy.sock`;
const weights = (one, two, three) => text => [one, two, three].reduce((all, add, i) => all.replace(new RegExp(`(server web${i + 1} .*check)`), `$1${add === '' ? '' : ' ' + add}`), text);
export default {
  wrong: [
    {commands: [['lb', socket('set server servers/web2 state drain')]], hint: /has to stand in the file/},
    {file: weights('', 'weight 0', 'weight 25'), hint: /has the weight 1/},
    {file: weights('weight 100', 'weight 0', 'weight 50'), hint: /one in five is 4 of 20/},
    {file: text => text.replace(/\n.*web2.*/, ''), hint: /belong in the list/},
  ],
  solve: {file: weights('weight 100', 'weight 0', 'weight 25')},
  also: [{file: weights('weight 4', 'disabled', '')}],
  answer: 'hard-stop-after',
};
