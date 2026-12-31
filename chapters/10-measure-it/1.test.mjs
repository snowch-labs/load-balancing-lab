const without = n => text => text.replace(new RegExp(`\\n  server web${n} .*`), '');
export default {
  guess: 'A',
  output: /50%/,
  // Step 3 shows four lines of this run: the heading, Total, 50% and 95%.
  lines: 4,
  wrong: [
    {file: without(1), hint: /highest average/},
    {file: without(3), hint: /web3 answers every visitor quickly/},
    {file: text => without(3)(without(2)(text)), hint: /so is a good one/},
  ],
  solve: {file: without(2)},
  also: [{file: text => text.replace('  server web2', '  # server web2')}, {file: text => text.replace('12:80 check', '12:80 check disabled')}, {file: text => text.replace('12:80 check', '12:80 check weight 0')}],
};
