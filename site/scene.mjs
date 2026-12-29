// A scene: what a lesson changes in the shop. It becomes one shell script, which the guest runs in the
// machine as it was saved.
//
//   {files: {'lb:/etc/haproxy/haproxy.cfg': '...'},  files to write, HOST:PATH; a value {text, mode} sets the mode too
//    setup: [['web2', 'nginx -s stop'], ...],        commands, in order; the first word is the host, or 'guest'
//    balancer: 'lb' | ['lb', 'lb2'] | false,         where HAProxy starts, after files and setup. Default: 'lb'
//    after: [['web3', 'nginx -s stop']],             commands after HAProxy has started
//    visitors: {port, gap, path, to} | false,        one visitor after another (guest/bin/visitors). Default: port 80
//    ready: ['lb', 'command'],                       waits, up to 30 s, until this command succeeds
//    leave: [['visitor', 'umount -f -l /srv/files']]} commands before the reset that ends this scene, while its servers still run
// Anything that a command prints is lost. A command that goes on has to go to the background itself.
const b64 = text => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const quote = text => `'${text.replace(/'/g, `'\\''`)}'`;
// The commands of `leave`, as one line for lab.mjs.
export const leaveLine = ({leave = []} = {}) => leave.map(([host, command]) => `timeout -s KILL 10 on ${host} ${quote(command)} >/dev/null 2>&1; `).join('');
const START = 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid';

export function sceneScript({files = {}, setup = [], balancer = 'lb', after = [], visitors = {}, ready} = {}) {
  const on = ([host, command]) => host === 'guest' ? command : `on ${host} ${quote(command)} >/dev/null 2>&1`;
  const lines = [];
  for (const [where, value] of Object.entries(files)) {
    const [, host, path] = /^(\w+):(\/.+)$/.exec(where), {text, mode} = typeof value === 'string' ? {text: value} : value;
    lines.push(`echo ${b64(text)} | base64 -d | on ${host} ${quote(`mkdir -p "$(dirname ${path})"; cat > ${path}${mode ? `; chmod ${mode} ${path}` : ''}`)}`);
  }
  lines.push(...setup.map(on));
  for (const host of balancer ? [balancer].flat() : []) lines.push(on([host, START]));
  lines.push(...after.map(on));
  if (ready) lines.push(`i=0; until on ${ready[0]} ${quote(ready[1])} >/dev/null 2>&1; do i=$((i + 1)); [ $i -gt 150 ] && break; sleep 0.2; done`);
  if (visitors) {
    const {port = 80, gap = 0.4, path = '/', to = '10.0.1.1'} = visitors;
    // Without the trap, a visitor who writes to a connection that was just reset ends the whole script (SIGPIPE).
    lines.push(`on visitor ${quote(`trap "" PIPE; setsid visitors ${port} ${gap} ${path} ${to} </dev/null >/dev/null 2>&1 &`)}`);
  }
  lines.push('echo SCENE-READY');
  return lines.join('\n') + '\n';
}
