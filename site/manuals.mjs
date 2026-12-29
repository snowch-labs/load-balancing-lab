// The Manuals control, and `man` in a lesson's terminal. It uses the shared shell's manuals.mjs. A lesson names the
// references of its tools in its part `manuals` (docs/writing-a-chapter.md). When the course has a manual set in
// manuals/ (index.json), the panel shows its pages whole, and `man NAME` opens them.
import { mountManuals } from './shell/manuals.mjs';

const SET = new URL('manuals/', import.meta.url);
let mounted = null;

export async function mountCourseManuals() {
  const data = document.querySelector('[data-lesson-manuals]'), entries = data ? JSON.parse(data.textContent) : [];
  const set = document.querySelector('meta[name=manual-set]') ? SET : null;
  if (!entries.length && !set) return;
  mounted = mountManuals({appId: 'load-balancing', headerTargets: ['.header-actions'], references: {page: entries}, getRoute: () => 'page', ...(set ? {set: {url: set, pageUrl: set}} : {})});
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
