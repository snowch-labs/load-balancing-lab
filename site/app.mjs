// On every page: the header with Settings and Manuals, the Source and licences block, and the page's own part: the home
// page's contents, a chapter's done marks, or the end of a chapter. It follows Network Lab's app.mjs.
import { mountHeaderControls } from './shell/header-controls.mjs';
import { mountCourseReset } from './shell/course-reset.mjs';
import { mountCourseCopy } from './shell/course-copy.mjs';
import { mountCourseOffline, megabytes } from './shell/course-offline.mjs';
import { mountChapterEnd } from './shell/chapter-end.mjs';
import { isWork, isDone } from './progress.mjs';
import { mountCourseManuals } from './manuals.mjs';
import * as contents from './home.mjs';
import * as chapter from './chapter.mjs';

const ROOT = new URL('./', import.meta.url), APP = 'load-balancing', REPOSITORY = 'https://github.com/snowch-labs/load-balancing-lab';

// The lessons on this device: pages kept from visits, and the whole course with its machine once the learner saves it in
// Settings. The worker is sw.js, beside the first page. The checks wait for window.courseCopyReady.
const copy = mountCourseCopy({appId: 'load-balancing-lab', root: ROOT.href});
copy.updated.then(() => { window.courseCopyReady = true; });

const actions = document.querySelector('header .header-actions');
if (actions) {
  const button = document.createElement('button');
  Object.assign(button, {type: 'button', id: 'app-status-open', disabled: true, textContent: 'Settings'});
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', 'app-status-dialog');
  actions.append(button);
  const dialog = document.createElement('dialog');
  dialog.id = 'app-status-dialog';
  dialog.setAttribute('aria-labelledby', 'app-status-title');
  dialog.innerHTML = `<div class="status-heading"><h2 id="app-status-title">Settings</h2><button type="button" data-status-close>Close</button></div>
<p id="course-status">A lesson downloads its servers when it opens; all lessons share one download. Save the course here to use every lesson without a connection. Your progress is kept in this browser.</p>`;
  document.body.append(dialog);
  mountCourseOffline({copy, appId: 'load-balancing-lab', text: {
    saved: {complete: 'Every lesson and its servers are saved on this device. You can use this course without a connection.'},
    saving: (done, total) => `Saving the lessons and their servers: ${megabytes(done)} of ${megabytes(total)}. You can close this and keep working.`,
    savedAll: 'Every lesson and its servers are saved on this device, and every file was checked.',
    removeQuestion: 'Remove the saved lessons and their servers from this device? Your progress is kept.',
  }});
  const close = dialog.querySelector('[data-status-close]');
  button.addEventListener('click', () => { dialog.showModal(); close.focus(); });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (!document.activeElement || document.activeElement === document.body) button.focus({preventScroll: true}); });
  await mountCourseManuals();
  mountCourseReset({appId: APP, name: 'the course', home: ROOT.href, isWork});
}
mountHeaderControls({baseMeta: 'course-base'});

function reveal(block) {
  const details = block.closest('details');
  if (details) details.open = true;
  block.scrollIntoView({block: 'start'});
  block.focus({preventScroll: true});
}
document.addEventListener('click', event => {
  const link = event.target.closest?.('a[data-source-link]'), block = document.getElementById('source-and-licences');
  if (!link || !block || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  reveal(block);
}, true);
if (location.hash === '#source-and-licences') reveal(document.getElementById('source-and-licences'));

const main = document.querySelector('body > main');
if (main?.matches('[data-course-contents]')) contents.mount(main);
else if (main?.matches('[data-chapter-lessons]')) chapter.mount(main);
const last = document.querySelector('[data-chapter-end]');
if (last) {
  const end = mountChapterEnd({appId: APP, repository: REPOSITORY, chapter: last.dataset.chapterEnd, after: last,
    finished: () => JSON.parse(last.dataset.lessons).every(isDone)});
  end.show();
  addEventListener('lesson-progress', () => end.show());
}
