// The machine of a lesson, and its terminals. One v86 machine in this tab, restored from a saved state
// (machine/lab.bin.gz), holds the shop: visitor, dns, lb, lb2, web1, web2, web3 and inside. It comes from Network Lab's
// lab.mjs, with two differences. A lesson's network is always the shop, changed by the lesson's scene (scene.mjs), so
// useNetwork takes {id, label, script}. And the guest reports each visitor on the same serial line as the terminal.
//
// The page talks to the guest's shell over the serial line. Each command is framed by \x1eS<id> and \x1eE<id> <status>
// markers. In the guest, `on HOST CMD` runs a command on a host. Before each scene the machine goes back to its saved state;
// `lab-reset` does the same from inside the guest, and is there for a browser in which that fails.
// Between \x1d and \x1f stands a visitor's result (guest/bin/visitors): it is taken out here, and sent as the event `visitor`.
import { man } from './manuals.mjs';

// How long a learner's command may run, in ms, when something else waits for the machine.
const PATIENCE = 5000;

const esc = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function createLab({base, status, noun = 'servers'}) {
  let fresh = true, leave = '', saved = null, frame = null, emulator = null, serial = '', booted = false, failed = false, active = 0, busy = Promise.resolve(), turn = Promise.resolve(), current = null, seq = 0;
  const listeners = new Set(), waiting = new Set();
  const url = name => new URL(name, base).href;

  async function fetchBytes(name, onBytes) {
    const response = await fetch(url(name));
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    const reader = response.body.getReader(), parts = [];
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      parts.push(value);
      onBytes(value.length);
    }
    return new Blob(parts);
  }

  // Tell everything that waits for the machine whether it runs.
  function settle(running) {
    for (const resolve of waiting) resolve(running);
    waiting.clear();
  }

  const unpacked = () => new Response(saved.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  // A restored machine would repeat its random numbers, and with them its private keys: give it new ones.
  function reseed() {
    const seed = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
    return shell(`echo ${seed} | base64 -d | newseed`);
  }
  // v86 translates the guest's programs while they run, and a restore throws all of it away: for some seconds the guest then works at
  // half its speed, and a check can run out of time. So a restore changes only the pages of memory that differ, and drops the
  // translations of those. (v86 itself drops a page's translations when the guest writes to it, so the others still fit.)
  function keepCode(cpu) {
    cpu.jit_clear_cache = () => {};
    cpu.unpack_memory = (used, packed) => {
      const memory = cpu.mem8, now = new Int32Array(memory.buffer, memory.byteOffset, memory.length >> 2), empty = new Uint8Array(4096);
      for (let page = 0, at = 0; page < memory.length >> 12; page++) {
        const saved = used.get(page) ? packed.subarray(at++ << 12, at << 12) : empty;
        const words = saved.byteOffset & 3 ? new Int32Array(saved.slice().buffer) : new Int32Array(saved.buffer, saved.byteOffset, 1024);
        let i = 0;
        while (i < 1024 && words[i] === now[(page << 10) + i]) i++;
        if (i === 1024) continue;
        cpu.jit_dirty_cache(page << 12, (page + 1) << 12);
        memory.set(saved, page << 12);
      }
    };
  }
  // Puts the whole machine back as it was saved, whatever the learner did. That takes about a second. false: it did not work, and
  // the guest has to put itself back (lab-reset), which takes much longer. It waits for the command that runs.
  function restore() {
    const job = busy.then(async () => {
      const state = await unpacked();
      await emulator.stop();
      // v86 0.5.530 counts the processor's time from the offset of the restore before, so every second restore would leave the guest
      // with a clock that stands still. Setting the counter to what it is now makes that offset zero.
      const {cpu} = emulator.v86;
      cpu.store_current_tsc();
      cpu.set_tsc(cpu.current_tsc[0], cpu.current_tsc[1]);
      keepCode(cpu);
      try { await emulator.restore_state(state); } finally { frame = null; delete cpu.unpack_memory; delete cpu.jit_clear_cache; emulator.run(); }
      return true;
    }).catch(error => { console.info('restore', error.message); return false; });
    busy = job;
    return job;
  }

  async function boot() {
    try {
      let got = 0;
      const {bytes} = await (await fetch(url('machine.json'))).json();
      const tick = count => {
        got += count;
        status(`Downloading the ${noun}… ${(got / 1048576).toFixed(0)} of ${(bytes / 1048576).toFixed(0)} MB`, Math.min(1, got / bytes));
      };
      status(`Downloading the ${noun}…`, 0);
      const [bios, vga, snap] = await Promise.all([fetchBytes('seabios.bin', () => {}), fetchBytes('vgabios.bin', () => {}), fetchBytes('lab.bin.gz', tick)]);
      status(`Starting the ${noun}…`, 1);
      saved = snap;
      const state = await unpacked();
      emulator = new globalThis.V86({wasm_path: url('v86.wasm'), memory_size: 128 << 20, vga_memory_size: 2 << 20, autostart: true,
        disable_keyboard: true, disable_mouse: true, bios: {buffer: await bios.arrayBuffer()}, vga_bios: {buffer: await vga.arrayBuffer()},
        initial_state: {buffer: state}});
      const print = byte => {
        const c = String.fromCharCode(byte);
        if (c !== '\r') {
          serial += c;
          for (const listener of listeners) listener();
        }
      };
      emulator.add_listener('serial0-output-byte', byte => {
        if (byte === 0x1d) frame = '';
        else if (frame === null) print(byte);
        else if (byte === 0x1f) {
          const [, code, server, ms] = frame.split(' ');
          frame = null;
          // A connection that was cut off has no status: the script then sends another word in its place.
          if (ms) dispatchEvent(new CustomEvent('visitor', {detail: {code: /^\d{3}$/.test(code) ? code : '000', server, ms: +ms}}));
        // A frame that was cut off, by Ctrl+C for example: what follows is the terminal's.
        } else if (byte < 0x20 || frame.length > 60) { frame = null; print(byte); } else frame += String.fromCharCode(byte);
      });
      emulator.add_listener('emulator-ready', async () => {
        await reseed();
        booted = true;
        status(`The ${noun} are running.`, null);
        settle(true);
      });
    } catch (error) {
      failed = true;
      settle(false);
      status(`Could not start the ${noun}: ` + error.message + '. Reload the page to try again.', null);
    }
  }

  // Wait until text matching re appears in the serial output after position from.
  function waitFor(re, from, ms = 120000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { listeners.delete(look); reject(new Error('timeout')); }, ms);
      const look = () => {
        const match = serial.slice(from).match(re);
        if (match) { clearTimeout(timer); listeners.delete(look); resolve(match); }
      };
      listeners.add(look);
      look();
    });
  }

  // Without the shell's prompt, and without the codes that colour text or move a cursor. A code
  // that has only half arrived, at the end, is left out too: the next call sees it whole.
  const clean = text => text.replace(/lab:~# /g, '').replace(/\x1b(?:\[[0-?]*[ -\/]*(?:[@-~]|$)|[ -\/]*(?:[0-Z\\-~]|$))/g, '');
  // Run a shell line in the guest: {text, code}. onText gets the output so far.
  // started is called with the line's number when the guest begins it.
  function shell(line, onText, started) {
    const job = busy.then(async () => {
      const id = ++seq, from = serial.length;
      emulator.serial0_send(`printf '\\036S%s\\n' ${id}; ${line}; printf '\\036E%s %s\\n' ${id} $?\n`);
      const start = await waitFor(new RegExp(`\\x1eS${id}\\n`), from, 600000);
      const at = from + start.index + start[0].length;
      const live = onText ? () => {
        const text = serial.slice(at), end = text.indexOf('\x1eE' + id + ' ');
        onText(clean(end < 0 ? text : text.slice(0, end)));
      } : null;
      active = id;
      started?.(id);
      if (live) listeners.add(live);
      try {
        const end = await waitFor(new RegExp(`\\x1eE${id} (\\d+)\\n`), at, 600000);
        return {text: clean(serial.slice(at, at + end.index)), code: +end[1]};
      } finally {
        active = 0;
        if (live) listeners.delete(live);
      }
    });
    busy = job.catch(() => {});
    return job;
  }

  const encode = text => btoa(unescape(encodeURIComponent(text)));
  // A learner's command on one host, with a time limit so that a ping without -c still ends.
  const onHost = (host, command) => `timeout -s INT 60 on ${host} "$(echo ${encode(command)} | base64 -d)"`;
  // The learner's commands that wait or run: {id, began, hurried}. id is 0 until the command runs.
  const jobs = new Set();
  // Ends the learner's command that runs. It never touches a check or the building of a network.
  // Ctrl+C also drops the end marker of the line, so that marker is sent again.
  function stop() {
    const id = active;
    if (!id || ![...jobs].some(job => job.id === id)) return;
    emulator.serial0_send('\x03');
    setTimeout(() => { if (active === id) emulator.serial0_send(`printf '\\036E%s 130\\n' ${id}\n`); }, 300);
  }
  // Runs a command that the learner typed on a host of a network, which is built first unless it
  // is up. The command counts as waiting from the start, so that interrupt() also reaches one
  // whose network is still being built. started() is called when the guest begins the command.
  // null when the network could not be built.
  async function typed(network, host, command, onText, started = () => {}) {
    const job = {id: 0, began: 0, hurried: false, timer: 0};
    jobs.add(job);
    try {
      if (!(await useNetwork(network))) return null;
      return await shell(onHost(host, command), onText, id => {
        job.id = id;
        job.began = Date.now();
        if (job.hurried) endSoon(job);
        started();
      });
    } finally {
      clearTimeout(job.timer);
      jobs.delete(job);
    }
  }
  function endSoon(job) {
    job.timer = setTimeout(() => { if (active === job.id) stop(); }, Math.max(0, job.began + PATIENCE - Date.now()));
  }
  // The machine runs one command at a time, so something else that has to run, such as a check,
  // waits for the learner's command. A command that was just typed, often the fix itself, runs to
  // its end; one that has run for PATIENCE, such as a ping without -c, is ended.
  function interrupt() {
    for (const job of jobs) {
      if (job.hurried) continue;
      job.hurried = true;
      if (job.id) endSoon(job);
    }
  }

  const key = ({id}) => id;
  // Set up a scene ({id, label, script}) unless it is the one that runs. One at a time, so
  // that a network asked for while another is being built is not taken for the one that runs.
  function useNetwork(network) {
    const job = turn.then(() => build(network));
    turn = job.catch(() => {});
    return job;
  }
  async function build(scene) {
    if (current === key(scene)) return true;
    status(`Setting up ${scene.label}…`, null);
    current = null;
    dispatchEvent(new CustomEvent('scene', {detail: {scene, ready: false}}));
    const clear = fresh || await restore();
    if (clear && !fresh) await reseed();
    // The script comes in pieces, because the guest's terminal takes no long lines.
    const parts = btoa(String.fromCharCode(...new TextEncoder().encode(scene.script))).match(/.{1,900}/g);
    for (const [i, part] of parts.entries()) await shell(`echo ${part} ${i ? '>>' : '>'} /tmp/.scene`);
    const result = await shell(`base64 -d < /tmp/.scene > /tmp/.scene.sh; ${clear ? '' : leave + 'lab-reset >/dev/null 2>&1; '}sh /tmp/.scene.sh; rm -f /tmp/.scene /tmp/.scene.sh`);
    fresh = false;
    leave = scene.leave ?? '';
    if (!/SCENE-READY/.test(result.text)) {
      console.warn('scene', scene.id, result.text);
      status('The servers could not be set up. Choose Reset to try again.', null);
      return false;
    }
    current = key(scene);
    status(`The ${noun} are running.`, null);
    dispatchEvent(new CustomEvent('scene', {detail: {scene, ready: true}}));
    return true;
  }

  // A project's next step: when `from` runs, its script changes it into `to`, and the learner's work stays. Otherwise `to`
  // is built from the start, as useNetwork does. A script that does not end with SCENE-READY builds `to` from the start too.
  function goOn(from, to) {
    const job = turn.then(async () => {
      if (current !== key(from)) return build(to);
      status(`Setting up ${to.label}…`, null);
      current = null;
      dispatchEvent(new CustomEvent('scene', {detail: {scene: to, ready: false}}));
      const parts = btoa(String.fromCharCode(...new TextEncoder().encode(to.change))).match(/.{1,900}/g);
      for (const [i, part] of parts.entries()) await shell(`echo ${part} ${i ? '>>' : '>'} /tmp/.scene`);
      const result = await shell('base64 -d < /tmp/.scene > /tmp/.scene.sh; sh /tmp/.scene.sh; rm -f /tmp/.scene /tmp/.scene.sh');
      if (!/SCENE-READY/.test(result.text)) { console.warn('change', to.id, result.text); return build(to); }
      leave = to.leave ?? '';
      current = key(to);
      status(`The ${noun} are running.`, null);
      dispatchEvent(new CustomEvent('scene', {detail: {scene: to, ready: true}}));
      return true;
    });
    turn = job.catch(() => {});
    return job;
  }

  return {
    boot, shell, onHost, typed, interrupt, stop, useNetwork, goOn,
    get booted() { return booted; },
    get failed() { return failed; },
    // True when the machine runs, false when it could not start.
    ready: () => booted || failed ? Promise.resolve(booted) : new Promise(resolve => waiting.add(resolve)),
    // What to say to a learner who asks for something before the machine runs.
    notReady: () => failed ? `The ${noun} did not start. Reload the page to try again.` : `The ${noun} are still starting. Try again in a moment.`,
    isUp: network => current === key(network),
    forget() { current = null; },
  };
}

// A terminal with one tab for each host. The tabs are buttons; the pressed one is the
// host that runs the commands, and the prompt names it. chips are commands to tap.
export function mountTerminal(element, {lab, hosts, network, chips, label}) {
  // Each host has its own output, as in a window of its own. log is what stays; live is the text
  // of the command that runs, and cut how much of it a learner cleared away; note stands in an
  // empty terminal. busy is the host whose command runs, or waits for its network.
  let host = hosts[0], busy = null;
  const usual = name => `What you run on ${name} shows here.`;
  const screens = Object.fromEntries(hosts.map(name => [name, {log: '', live: null, cut: 0, note: usual(name)}]));
  const id = element.id || (element.id = 'terminal-' + Math.random().toString(36).slice(2, 8));
  element.innerHTML = `<div class="term-tabs" role="group" aria-label="Run commands on">${hosts.map(name =>
    `<button type="button" aria-pressed="${name === host}" data-host="${name}">${name}<span class="visually-hidden"></span></button>`).join('')}</div>
<pre class="term-out" tabindex="0"></pre>
<form class="term-form"><label class="term-prompt" for="${id}-input"><span>${host}</span>#<span class="visually-hidden"> command</span></label><input class="term-input" id="${id}-input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" placeholder="Type a command"><button type="submit" data-term-run>Run</button><button type="button" data-term-stop hidden>Stop</button></form>
<p class="term-wait" role="status"></p>
<div class="term-foot"><div class="term-chips" role="group" aria-label="Commands to run">${chips.map(chip => `<button type="button">${esc(chip)}</button>`).join('')}</div><button type="button" class="term-clear" aria-label="Clear the terminal">Clear</button></div>`;
  const out = element.querySelector('.term-out'), input = element.querySelector('input'), form = element.querySelector('form');
  const runButton = form.querySelector('[data-term-run]'), stopButton = form.querySelector('[data-term-stop]'), prompt = form.querySelector('.term-prompt span');
  const tabs = [...element.querySelectorAll('.term-tabs button')], wait = element.querySelector('.term-wait');
  // One command runs at a time. A command given meanwhile stays in the input, and the page says why.
  const refuse = () => { wait.textContent = `${busy} is still busy. Run this when it has finished.`; };
  // Shows the chosen host's output, and which host is busy: a mark on its tab, and its name on Stop
  // when another tab is chosen.
  const show = () => {
    const {log, live, cut, note} = screens[host];
    out.innerHTML = log + (live == null ? '' : esc(live.slice(cut))) || `<span class="term-muted">${esc(note)}</span>`;
    out.scrollTop = out.scrollHeight;
  };
  const showBusy = () => {
    for (const tab of tabs) {
      const on = tab.dataset.host === busy;
      tab.classList.toggle('is-busy', on);
      tab.querySelector('.visually-hidden').textContent = on ? ', a command runs' : '';
    }
    stopButton.textContent = busy && busy !== host ? `Stop ${busy}` : 'Stop';
    runButton.disabled = Boolean(busy);
  };
  const choose = name => {
    host = name;
    wait.textContent = '';
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.host === host));
    prompt.textContent = host;
    out.setAttribute('aria-label', `${label}: ${host}`);
    show();
    showBusy();
  };
  const add = (name, html) => { screens[name].log += html; };
  const paint = (name, text) => {
    screens[name].live = text ?? null;
    if (name === host) show();
  };
  // Empties the chosen host's output, as `clear` and Ctrl+L do in any terminal. A command that runs goes on.
  const clear = () => {
    wait.textContent = '';
    const screen = screens[host];
    screen.log = '';
    screen.note = usual(host);
    screen.cut = screen.live?.length ?? 0;
    show();
  };
  // The message is about the command in the input, so it goes when that is changed.
  input.addEventListener('input', () => { wait.textContent = ''; });
  // The focus moves to the emptied terminal: on the input, it would open a phone's keyboard.
  element.querySelector('.term-clear').addEventListener('click', () => { clear(); out.focus(); });
  input.addEventListener('keydown', event => {
    // While a command runs, Run is off and Enter does not send the form; clear works all the same.
    if (event.key === 'Enter' && busy && input.value.trim()) {
      event.preventDefault();
      if (input.value.trim() !== 'clear') return refuse();
      input.value = '';
      return clear();
    }
    if (event.key.toLowerCase() !== 'l' || !event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    clear();
  });
  // With a mouse, a chosen host is ready to type on. On a touch screen the focus would open the
  // keyboard over the output, and a tab is also chosen only to read. A tab chosen by key (a click
  // without detail) keeps the focus.
  for (const tab of tabs) tab.addEventListener('click', event => {
    choose(tab.dataset.host);
    if (event.detail && matchMedia('(pointer: fine)').matches) input.focus();
  });
  for (const chip of element.querySelectorAll('.term-chips button')) chip.addEventListener('click', () => {
    input.value = chip.textContent;
    form.requestSubmit();
  });
  stopButton.addEventListener('click', () => lab.stop());
  const idle = () => { busy = null; wait.textContent = ''; stopButton.hidden = true; showBusy(); };
  form.addEventListener('submit', async event => {
    event.preventDefault();
    // The host is the one whose tab is chosen now, also when a network has to be built first.
    const command = input.value.trim(), on = host;
    if (!command) return;
    if (busy && command !== 'clear') return refuse();
    if (command === 'clear') {
      input.value = '';
      return clear();
    }
    const reply = await man(command);
    if (reply !== null) {
      input.value = '';
      add(on, `<span class="term-cmd">${on}# ${esc(command)}</span>\n` + esc(reply) + '\n');
      paint(on);
      return;
    }
    if (!lab.booted) {
      out.innerHTML = screens[on].log + `<span class="term-muted">${lab.notReady()}</span>`;
      return;
    }
    busy = on; input.value = '';
    showBusy();
    const screen = screens[on];
    lab.interrupt();
    if (!lab.isUp(network)) paint(on, 'Setting up the servers…\n');
    // The command's line and Stop show once the command itself runs: not while a network is built
    // or a check runs before it.
    const result = await lab.typed(network, on, command, text => paint(on, text), () => {
      add(on, `<span class="term-cmd">${on}# ${esc(command)}</span>\n`);
      stopButton.hidden = false;
      screen.cut = 0;
      // The network runs now, so a tab that still says that it could not be built is out of date.
      for (const other of Object.values(screens)) other.live = null;
      screen.live = '';
      show();
    });
    if (!result) {
      screen.cut = 0;
      paint(on, 'The servers could not be set up. Run the command again to try once more.\n');
      return idle();
    }
    add(on, esc(result.text.slice(screen.cut)) + (result.code === 124 ? '(stopped after 60 seconds)\n' : ''));
    screen.cut = 0;
    if (screen.log.length > 60000) screen.log = screen.log.slice(-40000);
    paint(on);
    idle();
  });
  choose(host);
  return {
    // Empties every host's output and says why.
    clear(text) {
      for (const screen of Object.values(screens)) Object.assign(screen, {log: '', live: null, cut: 0, note: text});
      show();
    },
  };
}
