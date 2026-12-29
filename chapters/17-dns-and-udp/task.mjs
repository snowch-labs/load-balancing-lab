// The task of chapter 17. Two faults: the service is over TCP (17.1), and web2 has an old answer (17.2), which its check cannot see (17.3).
import { mountTask } from '../../lesson.mjs';
import { START, PID, ASK, KEEPALIVED, KEEPALIVED_START, keepalived, askers, saidAddress, shared, answer } from './shared.mjs';

const servers = ['web1', 'web2', 'web3'], NEW = '10.0.1.21';

mountTask({
  fix: {
    scene: {
      files: {...Object.fromEntries(servers.map(host => [`${host}:/etc/lab/names`, `${host === 'web2' ? '10.0.1.20' : NEW} chat.example\n`])), 'visitor:/etc/lab/ask': {text: ASK, mode: '755'},
        'lb:/etc/keepalived/keepalived.conf': keepalived({protocol: 'TCP', check: ['DNS_CHECK {', '  name chat.example', '  type A', '}']})},
      setup: [...servers.map(host => [host, START]), ['lb', KEEPALIVED_START]], balancer: false, after: [askers('chat.example', ['10.0.1.20', NEW])], visitors: null, ready: ['lb', 'ipvsadm -Ln | grep -q 10.0.2.13'],
    },
    hosts: ['lb', 'web1', 'web2', 'web3', 'visitor'],
    rows: ['old', 'new'],
    said: saidAddress('10.0.1.20', NEW),
    chips: ['ipvsadm -Ln', 'nslookup -type=a chat.example 10.0.2.11', 'cat /etc/lab/names', `kill -HUP ${PID}`],
    file: KEEPALIVED,
    async check({on, visitors, pause, wrong}) {
      let now = await shared(on);
      for (let i = 0; i < 15 && now.UDP && now.UDP.length < 3; i++) { await pause(400); now = await shared(on); }
      if (!now.UDP) return wrong ? '<p>On lb, look at the first word of the service in the list of IPVS. Visitors ask over UDP. Which line of keepalived\'s file decides this? (Lesson 17.1 shows the difference.)</p>'
        : '<p>Visitors ask lb over UDP and get no answer. Does IPVS on lb have a service for them? Its list is one tap away, under <strong>Terminals</strong>.</p>';
      if (now.UDP.length < 3) return `<p>IPVS shares the questions now, but ${now.UDP.length ? 'only among ' + now.UDP.join(' and ') : 'no name server is in its list'}. keepalived takes out a server whose check fails. All three should run, and know <code>chat.example</code>.</p>`;
      for (const server of servers) {
        const got = await answer(on, 'lb', 'chat.example', server);
        if (got !== NEW) return wrong > 1 ? '<p>One name server does not give the new address. Ask each of them from lb. Then compare its file with the others, and make sure that the program has read it. (Lesson 17.2.)</p>'
          : '<p>Visitors get answers now, but not all of them get the new address. The check does not see that: it needs an answer, and does not compare the address. Which name server is it?</p>';
      }
      const list = (await visitors(8, 40000)).slice(2);
      return list.length < 6 || list.some(v => v.server !== 'new') ? '<p>The name servers are right, but some visitors still got something else. Choose <strong>Check</strong> once more.</p>' : null;
    },
    answer: `<p>There are two faults. The service is over TCP. In keepalived's file, the line should be:</p><pre class="code-block">  protocol UDP</pre><p>Choose <strong>Reload</strong>. The other fault is on web2, whose file has the old address. Run this on web2, under <strong>Terminals</strong>:</p><pre class="code-block">echo "10.0.1.21 chat.example" > /etc/lab/names; kill -HUP ${PID}</pre>`,
    passed: 'lb shares the questions over UDP, and all three name servers give the new address. web2 had passed its check all the time, because it did answer. Only the answer was old.',
  },
  question: {
    accept: /^require_reply\b/,
    replies: [
      [/^(payload|min_reply_length|max_reply_length)/, '<p>You are in the right list. This setting is about what is in a packet, or how long it is. Which one says that there must be a reply?</p>'],
      [/^(dns_check|ping_check|tcp_check|misc_check)/, '<p>That is another kind of check. The question is about a setting inside <code>UDP_CHECK</code>.</p>'],
      [/^(connect_timeout|retry|delay)/, '<p>That is about time, or how often to try. Look at the settings that belong to <code>UDP_CHECK</code> alone.</p>'],
    ],
    other: '<p>That is not it. Find the place where <code>UDP_CHECK</code> is followed by a bracket. Its settings stand below it, with a few lines above that explain them.</p>',
    answer: '<p>It is <code>require_reply</code>.</p>',
    right: '<p><strong>Right.</strong> With <code>require_reply</code>, silence is a failure. For the name servers here, <code>DNS_CHECK</code> is still the one to use: dnsmasq does not reply to a packet that is not a question.</p>',
  },
});
