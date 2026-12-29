// 18.2 Servers come and go. One change of the list shows both: web3 joins after one or two seconds, web1 leaves after the hold time.
// The example keeps an old address for 10 s, and the part to fix allows 5 s: copying the example's line does not pass.
import { mountLesson } from '../../lesson.mjs';
import { found, listOf, setList, dnsmasq, places, inPlaces, untilUp, LIST, address } from './shared.mjs';

const ENOUGH = 8;       // seconds: the five that are asked for, and time for the name server, the balancer and the last visitor
let joined = 0, left = 0;

mountLesson({
  right: 'C',
  example: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': found({hold: '10s'}), [`dns:${LIST}`]: listOf([1, 2])}, setup: [['dns', dnsmasq]], ready: ['lb', untilUp(2)]},
    hosts: ['dns', 'lb', 'visitor', 'web1', 'web2', 'web3'],
    chips: [`cat ${LIST}`, `echo 10.0.2.11 web.shop.example >> ${LIST}; pkill -HUP dnsmasq`, places],
    run: {
      on: 'dns', command: `sed -i s/10.0.2.11/10.0.2.13/ ${LIST}; pkill -HUP dnsmasq`, note: 'The list changes now.',
      until(list, seconds) {
        if (list.length === 1) joined = left = 0;
        if (list.at(-1).server === 'web3') joined ||= seconds;
        if (list.at(-1).server === 'web1') left = seconds;
        return joined > 0 && list.length > 8 && list.slice(-8).every(v => v.server !== 'web1');
      },
      after({list}) {
        if (!joined || list.slice(-8).some(v => v.server === 'web1')) return {odd: 'This run was unusual: the balancer did not follow the list in time. Choose Run to see it again.'};
        const errors = list.filter(v => v.code !== '200').length;
        return {text: `In your run, web3 got its first visitor after ${joined.toFixed(1)} seconds, and web1 its last after ${left.toFixed(1)} seconds.`,
          odd: errors ? 'This run was unusual: a visitor got an error. Choose Run to see it again.' : ''};
      },
    },
  },
  fix: {
    scene: {files: {'lb:/etc/haproxy/haproxy.cfg': found({hold: '5m'}), [`dns:${LIST}`]: listOf([1, 2, 3])}, setup: [['dns', dnsmasq]],
      after: [['lb', untilUp(3)], ['dns', setList([2, 3])]]},
    hosts: ['lb', 'dns', 'visitor', 'web1', 'web2', 'web3'],
    chips: [places, `cat ${LIST}`, 'curl -s http://shop.example/'],
    file: {},
    async check({on, visitors, pause}) {
      if (!(await on('lb', places)).text.includes('place')) return '<p>The balancer has no places for servers with this file. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      await on('dns', setList([1, 2, 3]));
      let now = {};
      const all = () => [1, 2, 3].every(n => now[address(n)] === 'UP');
      for (let i = 0; i < 40 && !all(); i++) { await pause(250); now = await inPlaces(on); }
      if (!all()) return '<p>All three servers were on the list for ten seconds, and the balancer did not use all of them. It needs a place for each server, and the address of the name server. Every web server has to run.</p>';
      await visitors(3, 10000);
      await on('dns', setList([2, 3]));
      const from = performance.now(), seconds = () => (performance.now() - from) / 1000;
      let last = 0;
      const list = await visitors(so => {
        if (so.at(-1).server === 'web1') last = seconds();
        return last > ENOUGH || (seconds() > 4 && so.length > 6 && so.slice(-6).every(v => v.server !== 'web1'));
      }, 20000);
      if (last > ENOUGH) return `<p>Check put web1 on the list and took it off again. After ${Math.floor(last)} seconds web1 still got a visitor. Which line says how long the balancer keeps an address that is no longer on the list?</p>`;
      return list.length < 7 || list.some(v => v.code !== '200') ? '<p>web1 went in time, but not every visitor got a page. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: '<p>The balancer keeps an address for five minutes (<code>5m</code>) after it has left the list. Make this time shorter, for example:</p><pre class="code-block">  hold obsolete 2s</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'Check put web1 on the list and took it off again, and web1 lost its visitors in time. web2 and web3 served everyone else, and nobody got an error.',
  },
});
