// The task of chapter 18: the whole chain, from a server that says that it is not ready to a balancer that lets it go. Two faults in
// the balancer's file: a place too few, and a hold time of five minutes.
import { mountTask } from '../../lesson.mjs';
import { found, readyShop, untilUp, inPlaces, places, LIST, address } from './shared.mjs';

const ENOUGH = 8;       // seconds: the five that are asked for, and time for a visitor who is on the way

mountTask({
  fix: {
    scene: {...readyShop({config: found({places: '1-2', hold: '5m'})}), ready: ['lb', untilUp(2)]},
    hosts: ['lb', 'web2', 'dns', 'visitor', 'web1', 'web3'],
    chips: [places, 'rm /srv/ready', 'touch /srv/ready', `cat ${LIST}`],
    file: {},
    async check({on, visitors, pause}) {
      if (!(await on('lb', places)).text.includes('place')) return '<p>The balancer has no places for servers with this file. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
      for (const n of [1, 2, 3]) await on(`web${n}`, 'touch /srv/ready');
      let now = {};
      const used = () => [1, 2, 3].filter(n => now[address(n)] === 'UP').length;
      for (let i = 0; i < 40; i++) { now = await inPlaces(on); if (used() === 3) break; await pause(250); }
      if (!used()) return '<p>The balancer has found no server at all. It needs the address of the name server, 10.0.1.53, and the name of the servers.</p>';
      if (used() < 3) return `<p>All three servers are ready and on the list, but the balancer uses only ${used()} of them. Look at what the balancer has in its places: where could one more server go?</p>`;
      await visitors(3, 10000);
      await on('web2', 'rm -f /srv/ready');
      const from = performance.now(), seconds = () => (performance.now() - from) / 1000;
      let last = 0;
      const list = await visitors(so => {
        if (so.at(-1).code !== '200') last = seconds();
        return last > ENOUGH || (seconds() > 5 && so.length > 6 && so.slice(-6).every(v => v.code === '200'));
      }, 20000);
      await on('web2', 'touch /srv/ready');
      if (last > ENOUGH) return `<p>All three servers get visitors. But ${Math.floor(last)} seconds after web2 said that it was not ready, a visitor still got an error from it. web2 was off the list by then: why did the balancer keep it?</p>`;
      return list.length < 7 ? '<p>Too few visitors came to be sure. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: '<p>There are only two places for three servers, and an address stays for five minutes after it has left the list. Make more places, and a shorter wait. For example:</p><pre class="code-block">  hold obsolete 1s</pre><pre class="code-block">  server-template place 1-10 web.shop.example:80</pre><p>Then choose <strong>Reload</strong>, and <strong>Check</strong>.</p>',
    passed: 'All three servers get visitors. When web2 said that it was not ready, the balancer soon let it go, and nobody had to change a file.',
  },
  question: {
    accept: /^accepted[_ -]payload[_ -]size( \d+)?$/,
    replies: [
      [/^hold/, '<p>That says how long an address or an answer still counts. Look for a setting about the size of an answer, in bytes.</p>'],
      [/^timeout|retr/, '<p>That is about time, or about asking again. The answer would still be too long. Look for a size in bytes.</p>'],
      [/^(server-template|maxconn|tune\.)/, '<p>That setting is not in the section about resolvers. Look there for a size in bytes.</p>'],
    ],
    other: '<p>That is not it. In the section about resolvers, search the page for the number 512.</p>',
    answer: '<p>The setting is <code>accepted_payload_size</code>. Without it, the balancer tells the name server that it accepts 512 bytes.</p>',
    right: '<strong>Right.</strong> With <code>accepted_payload_size</code> the balancer tells the name server how long an answer may be. It is 512 bytes when nothing is set. We tried it with 40 addresses: the balancer had no server at all, and with 4096 bytes it had all 40.',
  },
});
