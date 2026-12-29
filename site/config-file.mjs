// The editor for a configuration file: the shared editor (shell/editor.mjs), without its keys for C, and with the
// program's own test and reload. file: {host, path, test, reload, name}. The test's output shows as the program prints it.
// original: the text that Undo all changes brings back, or a function that gives it (a project's step changes it).
import { attachEditor } from './shell/editor.mjs';

const HAPROXY = {host: 'lb', path: '/etc/haproxy/haproxy.cfg', name: 'balancer',
  test: 'haproxy -c -f /etc/haproxy/haproxy.cfg',
  reload: 'haproxy -D -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -sf $(cat /run/haproxy.pid)'};
const NGINX = {host: 'lb', path: '/etc/nginx/nginx.conf', name: 'server', test: 'nginx -t', reload: 'nginx -s reload'};
export const fileOf = file => ({...(/nginx/.test(file.path ?? '') ? NGINX : HAPROXY), ...file});

const encode = text => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

export function mountConfig(element, file, {original, guest, on, reloaded}) {
  const field = element.querySelector('textarea'), output = element.querySelector('[data-file-output]');
  const buttons = Object.fromEntries(['reload', 'test', 'original'].map(name => [name, element.querySelector(`[data-${name}]`)]));
  element.querySelector('[data-file-name]').innerHTML = `<code>${file.path}</code> on ${file.host}`;
  const first = () => typeof original === 'function' ? original() : original;
  field.rows = first().split('\n').length;
  field.value = first();
  field.setAttribute('aria-label', `${file.path} on ${file.host}`);
  const {setText} = attachEditor(field);
  if (!file.keys) for (const key of element.querySelectorAll('.edit-key'))
    if (/bracket/i.test(key.title) || key.textContent === 'More' || (!/nginx/.test(file.path) && /brace|parenthesis|Semicolon/i.test(key.title))) key.hidden = true;
  let busy = false;

  function say(command, text, line) {
    output.hidden = false;
    output.textContent = '';
    const shown = document.createElement('span');
    shown.className = 'term-cmd';
    shown.textContent = `${file.host}# ${command}\n`;
    output.append(shown, text);
    if (!line) return;
    const go = document.createElement('button');
    go.type = 'button';
    go.textContent = `Go to line ${line}`;
    go.addEventListener('click', () => {
      const lines = field.value.split('\n'), start = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
      field.focus();
      field.setSelectionRange(start, start + (lines[line - 1] ?? '').length);
      field.scrollTop = Math.max(0, (line - 4) * parseFloat(getComputedStyle(field).lineHeight));
    });
    output.append('\n', go);
  }

  async function test() {
    const parts = encode(field.value.replace(/\r/g, '').replace(/\s*$/, '\n')).match(/.{1,900}/g);
    for (const [i, part] of parts.entries()) await guest(`echo ${part} ${i ? '>>' : '>'} /tmp/.file`);
    await guest(`base64 -d < /tmp/.file | on ${file.host} 'cat > ${file.path}'; rm -f /tmp/.file`);
    const result = await on(file.host, file.test);
    const words = result.text.replace(/^\[NOTICE\].*\n?/gm, '').replace(/^\[(\w+)\]\s+\(\d+\) : /gm, '$1: ')
      .replace(/^\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d (\[\w+\]) \d+#\d+: /gm, '$1 ').trim();
    return {good: result.code === 0, words, line: +(/\.(?:cfg|conf):(?: Line )?(\d+)/.exec(words)?.[1] ?? 0)};
  }
  async function act(name) {
    if (busy) return;
    busy = true;
    for (const button of Object.values(buttons)) button.disabled = true;
    say(file.test, 'Testing…');
    try {
      const {good, words, line} = await test();
      if (!good) say(file.test, words + (name === 'reload' ? `\n\nNot reloaded: the ${file.name} goes on with the file it had.` : ''), line);
      else if (name === 'test') say(file.test, words || 'The file has no mistake that the program can find.');
      else {
        say(file.reload, 'Reloading…');
        const result = await on(file.host, file.reload);
        say(file.reload, result.code === 0 ? `Reloaded. The ${file.name} uses the new file.` : result.text.trim() || 'The reload failed.');
        reloaded();
      }
    } catch { say(file.test, 'The command did not end. Choose Reset, below, and try again.'); }
    busy = false;
    for (const button of Object.values(buttons)) button.disabled = false;
  }
  buttons.reload.addEventListener('click', () => act('reload'));
  buttons.test.addEventListener('click', () => act('test'));
  buttons.original.addEventListener('click', () => setText(first()));
  return {
    get text() { return field.value; },
    reset() { setText(first()); output.hidden = true; },
    // The text as it is in the guest now, after a project's step went on.
    load(text) { field.rows = Math.max(field.rows, text.split('\n').length); setText(text); output.hidden = true; },
  };
}
