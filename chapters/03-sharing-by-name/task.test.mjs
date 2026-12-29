export default {
  wrong: [
    {file: text => text.replace(/\n.*10\.0\.1\.3,30/, ''), hint: /All visitors reach lb\./},
    {file: text => text.replace('10.0.1.3,30', '10.0.1.2,5'), hint: /for 30 seconds/},
  ],
  solve: {file: text => text.replace('10.0.1.1,30', '10.0.1.1,5').replace('10.0.1.3,30', '10.0.1.2,5')},
  answer: '--local-ttl',
};
