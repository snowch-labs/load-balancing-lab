const line = 'redis-cli -h shop.example -r -1 -i 0.5 get price &\n';
export default {
  guess: 'A',
  output: /^visitor# .*\n("web\d")\n(\1\n?){5}/,
  wrong: [
    {file: text => text.replace('-i 0.5', '-i 0.1'), hint: /still get no commands/},
    {file: text => text + line.replace(' &', '').repeat(2), hint: /How many workers/},
  ],
  solve: {file: text => text.trimEnd() + '\n' + line + line},
  also: [
    {file: () => 'for i in 1 2 3 4 5 6; do\n  redis-cli -h shop.example -r -1 -i 1 get price &\ndone\n'},
    {file: () => 'while :; do redis-cli -h shop.example get price; sleep 0.2; done &\n'},
  ],
};
