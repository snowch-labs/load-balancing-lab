// The row of visitors: one mark for each visitor, in the row of the server that answered. A visitor who got an error
// has a mark of its own row, with a cross and the seconds that it waited. Colour is never the only sign.
// A visitor who waited long for a page has the seconds beside the tick.
// own: the rows are kinds of visitors, not servers, and each kind has its errors in its own row.
const KEEP = 60, SLOW = 2000;

// said: a lesson's own words for the newest visitor, as a function of {code, server, ms}, when visitors do not ask for pages.
export function mountStrip(element, servers, said, own = false) {
  const rows = element.querySelector('[data-strip-rows]'), now = element.querySelector('[data-strip-now]');
  const names = own ? servers : [...servers, 'error'];
  rows.innerHTML = names.map(name =>
    `<div class="strip-row${name === 'error' ? ' is-error' : ''}"><span class="strip-name">${name}</span><span class="strip-track"></span></div>`).join('');
  const tracks = Object.fromEntries(names.map((name, i) => [name, rows.children[i].lastChild]));
  let count = 0;
  const seconds = ms => (ms / 1000).toFixed(1) + ' s';
  function column(row, mark, label) {
    for (const [name, track] of Object.entries(tracks)) {
      const cell = document.createElement('span');
      cell.className = 'strip-cell' + (label ? ' is-wide' : '') + (name === row ? ' is-on' : '') + (name === row && mark === '✕' ? ' is-bad' : '');
      cell.textContent = name === row ? mark + (label ? ' ' + label : '') : '';
      track.append(cell);
      if (track.children.length > KEEP) track.firstChild.remove();
    }
  }
  return {
    add({code, server, ms}) {
      const good = code === '200' && tracks[server];
      if (own) {
        if (!tracks[server]) return;
        column(server, good ? '✓' : '✕', '');
        count++;
        now.textContent = 'Newest visitor: ' + (said ? said({code, server, ms}) : `${server}, ${good ? 'a page' : code === '000' ? 'no answer' : 'error ' + code}`);
        return;
      }
      if (good) column(server, '✓', ms >= SLOW ? seconds(ms) : '');
      else column('error', '✕', seconds(ms));
      count++;
      now.textContent = said ? `Newest visitor: ${said({code, server, ms})}, after ${seconds(ms)}` : good ? `Newest visitor: a page from ${server}, after ${seconds(ms)}`
        : code === '000' ? `Newest visitor: no answer, after ${seconds(ms)}` : `Newest visitor: error ${code}, after ${seconds(ms)}`;
    },
    // A line down through the rows, where something was changed.
    note(text) {
      if (!count) return;
      for (const track of Object.values(tracks)) {
        const cell = document.createElement('span');
        cell.className = 'strip-line';
        track.append(cell);
      }
      now.textContent = text;
    },
    clear(text) {
      for (const track of Object.values(tracks)) track.replaceChildren();
      count = 0;
      now.textContent = text;
    },
  };
}
