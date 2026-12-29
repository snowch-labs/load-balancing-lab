// The Manuals control, and `man` in a lesson's terminal. It uses the shared shell's manuals.mjs. A lesson names the
// references of its tools in its part `manuals` (docs/writing-a-chapter.md). When the course has a manual set in
// manuals/ (index.json), the panel shows its pages whole, and `man NAME` opens them.
import { mountManuals } from './shell/manuals.mjs';
import { mountManualPage, manText } from './shell/manual-reader.mjs';

const SET = new URL('manuals/', import.meta.url);
const starts = word => page => page.id.startsWith(word);
const groups = [
  ['HAProxy: configuration manual', page => /^haproxy-(contents|\d)/.test(page.id)],
  ['HAProxy: management guide', starts('haproxy-management-')],
  ['nginx: documentation', starts('nginx-')],
  ['Commands and servers', page => ['1', '8'].includes(page.section)],
  ['Files', page => page.section === '5'],
];
// haproxy(1) and nginx(8) only say how to start the program. Its settings are in other pages.
const MORE = {
  'haproxy.1': ' It says how to start HAProxy. The settings are in "HAProxy configuration manual: contents", in the list of all pages.',
  'nginx.8': ' It says how to start nginx. The settings are in the pages of nginx\'s documentation, in the list of all pages.',
};
const text = {allFrom: count => `${count} pages about HAProxy, nginx and the other programs in the lessons, each with its licence at the end.`};
const words = {page: page => manText.page(page) + (MORE[page.id] ?? '')};
let mounted = null;

export async function mountCourseManuals() {
  const own = document.querySelector('[data-manual-reader]');
  // The page of the reader's own is the manuals: a panel with the same would be in the way.
  if (own) return void mountManualPage(own, {set: SET, groups, text});
  const data = document.querySelector('[data-lesson-manuals]'), entries = data ? JSON.parse(data.textContent) : [];
  const set = document.querySelector('meta[name=manual-set]') ? SET : null;
  if (!entries.length && !set) return;
  mounted = mountManuals({appId: 'load-balancing', headerTargets: ['.header-actions'], ...(entries.length ? {references: {page: entries}, getRoute: () => 'page'} : {}), ...(set ? {set: {url: set, pageUrl: set, groups, text, manText: words}} : {})});
}

// What the terminal prints for a `man` command, or null for any other command.
export async function man(line) {
  if (!/^man(\s|$)/.test(line)) return null;
  try {
    const reply = await mounted?.man?.(line);
    if (reply != null) return reply;
  } catch { /* The words below. */ }
  return 'The manuals of this lesson are under Manuals, at the top of the page.';
}
