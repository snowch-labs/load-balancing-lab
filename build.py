"""Builds the course site into .work/web/load-balancing-lab from plan.json, chapters/ and site/.

    python3 -B build.py          # build
    python3 -B build.py --check  # build, then check every page (also run by CI)

Nothing that this makes is committed, so chapters that are written at the same time do not touch the same files. A chapter
is online when chapters/NN-FOLDER/chapter.json exists: see docs/writing-a-chapter.md. The shared shell comes from
.work/shared at the commit in SHARED_REVISION (tests/setup.sh fetches it)."""
from pathlib import Path
from urllib.parse import quote
import hashlib, html, json, re, shutil, subprocess, sys

ROOT = Path(__file__).parent
SHARED, OUT = ROOT/'.work/shared', ROOT/'.work/web/load-balancing-lab'
SHELL = ['code-runner.css', 'course-copy.mjs', 'course-files.mjs', 'course-worker.js', 'course-offline.mjs', 'course-offline.css', 'header-controls.mjs', 'settings-choice.mjs', 'course-reset.mjs', 'chapter-end.mjs', 'manuals.mjs', 'manual-reader.mjs', 'manuals.css',
         'manual-reader.css', 'course-parts.css', 'app-status.css', 'editor.mjs', 'editor.css', 'header-controls.LICENSE.txt']
NAME, TAGLINE = 'Load Balancing Lab', 'Load balancing on real Linux in your browser'
REPO = 'https://github.com/snowch-labs/load-balancing-lab'
# The offline copy (docs/offline-update-design.md in the shared repository, "A course of small pages"): course-files.json names every
# file of the site with its size and SHA-256, and sw.js reads the saved copy. The machine is one of the course's own files, so the
# list pins no runtime.
LIST, WORKER = 'course-files.json', 'sw.js'
SW = "// The course without a connection: shell/course-worker.js reads the copy that Settings saves. It stands beside the first\n" \
     "// page, because a service worker serves only its own folder.\nself.COURSE_ID = 'load-balancing-lab';\nimportScripts('shell/course-worker.js');\n"
STEPS = [('read', 'Read and guess'), ('run', 'Run it'), ('why', 'What happened'), ('fix', 'Fix it and check it')]


def need(ok, message):
    if not ok:
        raise SystemExit('build.py: ' + message)


esc = html.escape


# ---- The outline: every chapter of plan.json, with what chapters/ has for it ----
def outline():
    parts, number, planned = json.loads((ROOT/'plan.json').read_text())['parts'], 0, set()
    for part in parts:
        for chapter in part['chapters']:
            number += 1
            chapter['number'] = number
            chapter['dir'] = ROOT/'chapters'/f"{number:02d}-{chapter['folder']}"
            planned.add(chapter['dir'].name)
            meta = chapter['dir']/'chapter.json'
            chapter['meta'] = json.loads(meta.read_text()) if meta.exists() else None
            chapter['pages'] = pages(chapter) if chapter['meta'] else []
    for folder in (ROOT/'chapters').glob('*'):
        need(folder.name in planned, f'chapters/{folder.name} is not in plan.json')
    # A part's project is online when projects/FOLDER/project.json exists (docs/writing-a-project.md).
    named = set()
    for i, part in enumerate(parts, 1):
        project = part.get('project')
        if not project or 'folder' not in project:
            part['project'] = None
            continue
        project['part'], project['dir'] = i, ROOT/'projects'/project['folder']
        named.add(project['folder'])
        meta = project['dir']/'project.json'
        project['meta'] = json.loads(meta.read_text()) if meta.exists() else None
    for folder in (ROOT/'projects').glob('*'):
        need(folder.name in named, f'projects/{folder.name} is not in plan.json')
    return parts


def pages(chapter):
    """The lessons and the task of a chapter: number, address, record, title, objective, source."""
    result, n = [], chapter['number']
    for i, lesson in enumerate(chapter['meta']['lessons'], 1):
        result.append({**lesson, 'n': f'{n}.{i}', 'url': f'lessons/{n}-{i}/', 'id': f"{chapter['folder']}-{i}", 'src': chapter['dir']/str(i), 'task': False})
    if chapter['meta'].get('task'):
        result.append({**chapter['meta']['task'], 'n': 'Task', 'url': f'lessons/{n}-task/', 'id': f"{chapter['folder']}-task", 'src': chapter['dir']/'task', 'task': True})
    return result


# ---- Pages ----
def page(title, body, depth, main='', head='', scripts=''):
    base = '../' * depth or './'
    manual = f'<meta name="manual-set" content="{base}manuals/">\n' if (ROOT/'site/manuals/index.json').exists() else ''
    return f'''<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>{esc(title)} · {NAME}</title>
<meta name="course-base" content="{base}">
{manual}<link rel="icon" type="image/svg+xml" href="{base}icon.svg">
{''.join(f'<link rel="stylesheet" href="{base}{name}">' + chr(10) for name in ['shell/course-parts.css', 'shell/app-status.css', 'shell/course-offline.css', 'shell/code-runner.css', 'shell/manuals.css', 'shell/manual-reader.css', 'shell/editor.css', 'course.css'])}<script src="{base}theme.js"></script>
{head}{scripts}<script type="module" src="{base}app.mjs"></script>
<header class="site-header"><a class="brand" href="{base}" data-home><span aria-hidden="true">&gt;_</span> {NAME}</a><small class="header-subtitle" data-subtitle>{TAGLINE}</small><div class="header-actions"></div></header>
<main{main}>
{body}
</main>
<footer>
<details class="source-details">
<summary><h2 id="source-and-licences-title">Source and licences</h2></summary>
<section id="source-and-licences" class="source-block" tabindex="-1" aria-labelledby="source-and-licences-title">
<p>Use trusted code only. Keep secrets out of the guest.</p>
<p>The servers run in this browser tab: Debian 12's Linux kernel and packages in the v86 emulator. Each host is a set of Linux namespaces. Nothing is sent anywhere; the network exists only in this tab.</p>
<p class="source-links"><a href="{base}machine/NOTICE.txt">Licences of the software in the lessons</a> <a href="{base}machine/LICENSE-v86.txt">v86 licence (BSD-2-Clause)</a> <a href="{base}manuals/NOTICE.md">Licences of the manuals</a></p>
<p class="source-links"><span>This course:</span> <a href="{base}LICENSE.txt">MIT licence</a> <a href="{base}shell/LICENSE.txt">App shell licence (MIT)</a> <a href="{base}shell/header-controls.LICENSE.txt">Material Symbols licence (Apache-2.0)</a> <a href="{REPO}">Course repository</a> <a href="https://github.com/snowch-labs/course-and-lab-shared/tree/{revision()}">App shell source</a></p>
</section>
</details>
</footer>
</html>
'''


def revision():
    return (ROOT/'SHARED_REVISION').read_text().strip()


def picture(spec, off=()):
    """The shop: visitors on the left, balancers in the middle, servers on the right. spec: {left, middle, right: [host or
    [host, text under it]], off: [hosts], caption, alt}. A part that starts with <svg is used as it is."""
    names = {'visitor': ('visitors', '10.0.1.10'), 'dns': ('dns', '10.0.1.53'), 'lb': ('lb', '10.0.1.1'), 'lb2': ('lb2', '10.0.1.2'), 'inside': ('inside', '10.0.2.50'),
             'web1': ('web1', '10.0.2.11'), 'web2': ('web2', '10.0.2.12'), 'web3': ('web3', '10.0.2.13')}
    off = set(spec.get('off', []))
    columns = [[h if isinstance(h, list) else [h, None] for h in spec.get(side, default)] for side, default in
               (('left', ['visitor']), ('middle', ['lb']), ('right', ['web1', 'web2', 'web3']))]
    columns = [c for c in columns if c]
    rows = max(len(c) for c in columns)
    height, xs = rows * 76 + 8, {3: [8, 142, 276], 2: [40, 244], 1: [142]}[len(columns)]
    place, boxes, wires = [], '', ''
    for x, column in zip(xs, columns):
        top = (rows - len(column)) * 38 + 16
        place.append([(x, top + i * 76, host) for i, (host, _) in enumerate(column)])
        for i, (host, text) in enumerate(column):
            y, (label, address) = top + i * 76, names.get(host, (host, ''))
            boxes += (f'<rect class="net-box" x="{x}" y="{y}" width="84" height="40" rx="8"/><text class="net-name" x="{x+42}" y="{y+26}" text-anchor="middle">{esc(label)}</text>'
                      f'<text class="net-addr" x="{x+42}" y="{y+58}" text-anchor="middle">{esc(text or ("off" if host in off else address))}</text>')
    for a, b in zip(place, place[1:]):
        for ax, ay, ah in a:
            for bx, by, bh in b:
                dash = ' stroke-dasharray="5 5"' if {ah, bh} & off else ''
                wires += f'<line class="net-wire" x1="{ax+84}" y1="{ay+20}" x2="{bx}" y2="{by+20}"{dash}/>'
    need(spec.get('alt'), 'a picture needs "alt"')
    return f'<svg class="net-picture net-3" viewBox="0 0 368 {height}" role="img" aria-label="{esc(spec["alt"])}">{wires}{boxes}</svg>'


def figure(parts, name, key):
    text = parts.get(name)
    if not text:
        return ''
    if text.startswith('<svg'):
        caption, art = 'The network', text
    else:
        spec = json.loads(text)
        caption, art = spec.get('caption', 'The network'), picture(spec)
    return f'<figure class="net-figure" data-net="{key}"><figcaption class="net-caption">{esc(caption)}</figcaption>{art}</figure>\n'


def parts_of(source):
    """A lesson's text: parts that begin with a line `=== name`."""
    path = source.with_suffix('.html')
    need(path.exists(), f'{path} is missing')
    found = {}
    for name, body in re.findall(r'^=== (.+?)\s*\n(.*?)(?=^=== |\Z)', path.read_text(), re.M | re.S):
        need(name not in found, f'{path}: two parts called {name}')
        found[name] = body.strip()
    return found


def strip(name, title=None):
    return f'''<section class="strip" data-strip="{name}" aria-label="Visitors"><p class="strip-title">{title or 'Visitors, one after another. The newest is on the right.'}</p>
<div class="strip-rows" data-strip-rows aria-hidden="true"></div><p class="strip-now" data-strip-now>The visitors come when the servers are ready.</p></section>'''


FIX = '''{text}
<div class="file" data-file>
<h3 class="file-name" data-file-name></h3>
<textarea id="config" rows="20" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea>
<div class="controls"><button type="button" class="primary" data-reload>Reload</button> <button type="button" data-test>Test the file</button> <button type="button" data-original>Undo all changes</button></div>
<pre class="output file-output" data-file-output role="status" hidden></pre>
</div>
{strip}
<details class="lesson-try" data-fix-terminals><summary>Terminals</summary><div class="term" id="term-fix" data-terminal="fix"><p>The terminal needs JavaScript.</p></div></details>
<div class="controls"><button type="button" class="primary" data-check>Check</button> <button type="button" data-reset-network>Reset</button></div>
<div class="lesson-feedback feedback-text" data-fix-feedback role="status" hidden></div>'''


def fix_part(parts, where):
    need(parts.get('fix'), f'{where}: no part "fix"')
    return figure(parts, 'fix picture', 'fix') + FIX.format(text=parts['fix'], strip=strip('fix', parts.get('visitors')))


def end_of(chapter, item, base, following):
    """What stands after the form: the way on, and on a chapter's last page the question to the learner."""
    lessons = chapter['pages']
    at = lessons.index(item)
    before = lessons[at-1] if at else None
    after = lessons[at+1] if at + 1 < len(lessons) else None
    label = lambda p: esc(('Task: ' if p['task'] else p['n'] + ' ') + p['title'])
    links = (f'<a rel="prev" href="{base}{before["url"]}">{label(before)}</a>' if before else f'<a rel="prev" href="{base}chapters/{chapter["folder"]}/">Chapter {chapter["number"]}</a>')
    links += (f'<a rel="next" href="{base}{after["url"]}">{label(after)}</a>' if after else
              f'<a rel="next" href="{base}chapters/{following["folder"]}/">Chapter {following["number"]}: {esc(following["title"])}</a>' if following else f'<a rel="next" href="{base}">Contents</a>')
    last = '' if after else f'''<div data-chapter-end="Chapter {chapter['number']}: {esc(chapter['title'])}" data-lessons="{esc(json.dumps([p['id'] for p in lessons]))}"></div>\n'''
    return last + f'<nav class="pager" aria-label="Previous and next">{links}</nav>'


def way_on(chapter, item, base, following):
    lessons, at = chapter['pages'], chapter['pages'].index(item)
    if at + 1 < len(lessons):
        nxt = lessons[at+1]
        return f'<a class="button primary" href="{base}{nxt["url"]}">Next: {esc(nxt["title"])}</a>'
    if following:
        return f'<a class="button primary" href="{base}chapters/{following["folder"]}/">Next: Chapter {following["number"]}</a>'
    return f'<a class="button primary" href="{base}">Back to the contents</a>'


def lesson_page(chapter, item, following):
    parts, base, where = parts_of(item['src']), '../../', str(item['src'].relative_to(ROOT))
    place = f'<p class="place" id="lesson-place"><a href="{base}chapters/{chapter["folder"]}/">Chapter {chapter["number"]}: {esc(chapter["title"])}</a> <span>' + \
        ('Chapter task' if item['task'] else f"Lesson {item['n'].split('.')[1]} of {len(chapter['meta']['lessons'])}") + '</span></p>'
    title = esc(('Task: ' if item['task'] else item['n'] + ' ') + item['title'])
    machine = '<div class="machine" data-machine role="status"><span class="machine-meter" data-machine-meter hidden><span></span></span><span data-machine-text>The servers start when the page has loaded. They need JavaScript.</span></div>'
    done = f'<div class="lesson-done" data-donebar hidden><p><strong>{"Task" if item["task"] else "Lesson " + item["n"]} done.</strong> {parts.get("done", "The contents page now shows it as done.")}</p>{way_on(chapter, item, base, following)}</div>\n<p class="lesson-again"><button type="button" class="lesson-quiet" data-start-again hidden>Start again</button></p>'
    need(parts.get('intro'), f'{where}: no part "intro"')
    if item['task']:
        question = f'''<section class="task-part" data-question><h2>Part 2: find it in the manual</h2>
{parts['question']}
<form class="term-form"><label class="visually-hidden" for="answer">Your answer</label><input class="term-input" id="answer" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="submit">Check the answer</button></form>
<div class="lesson-feedback feedback-text" data-question-feedback role="status" hidden></div></section>''' if parts.get('question') else ''
        form = f'<div class="lesson-form"><section class="task-part lesson-fix"><h2>{"Part 1: fix it" if question else "Fix it"}</h2>\n{fix_part(parts, where)}</section>\n{question}\n{done}</div>'
    else:
        choices = re.findall(r'^=== choice (\w)', item['src'].with_suffix('.html').read_text(), re.M)
        need(len(choices) in (2, 3, 4) and parts.get('question') and parts.get('why') and parts.get('command'), f'{where}: needs question, 2 to 4 choices, command and why')
        right = re.search(r"right:\s*'(\w)'", item['src'].with_suffix('.mjs').read_text())
        need(right and right[1] in choices, f'{where}.mjs: right must name a choice')
        listed = ''.join(f'<label class="lesson-choice"><input type="radio" name="guess" value="{c}" autocomplete="off"><span class="lesson-letter">{c}</span><span>{parts["choice " + c]}</span></label>\n' for c in choices)
        said = ''.join(f'<template data-feedback="{c}"><strong>Your guess was {"" if c == right[1] else "not "}right.</strong> {parts["feedback " + c]}</template>\n' for c in choices)
        said += f'<template data-feedback=""><strong>The answer is {right[1]}.</strong> {parts["feedback " + right[1]]}</template>'
        step = lambda i, body: f'<li class="step" data-step="{STEPS[i][0]}">\n<h2 class="step-title" id="step-{i+1}">{STEPS[i][1]}</h2>\n<div class="step-body">\n{body}\n</div>\n</li>\n'
        host, command = parts['command'].split(':', 1)
        form = '<div class="lesson-form is-steps">\n<ol class="steps">\n' + step(0, f'''{figure(parts, 'picture', 'example')}{parts.get('read', '')}
<div class="lesson-predict" data-answer="{right[1]}">
<p><span class="lesson-question" id="question">{parts['question']}</span></p>
<fieldset class="lesson-choices" data-choices aria-labelledby="question">
{listed}</fieldset>
{said}
</div>
<p class="step-next"><button type="button" class="primary" data-go-run>Skip the guess, and run it</button></p>''') + step(1, f'''{parts.get('run', '<p>This is the command:</p>')}
<pre class="net-command"><span class="net-on">on {esc(host.strip())}:</span> {esc(command.strip())}</pre>
<div class="lesson-card lesson-run">
<div class="controls"><button type="button" class="primary" data-run>Run</button> <a class="source-link" href="#source-and-licences" data-source-link>Source and licences</a></div>
<div data-output-box hidden><h3 class="output-title" id="output-title">Output</h3>
<pre class="output output-tall" data-output tabindex="0" aria-labelledby="output-title" data-empty="Output appears here."></pre></div>
{strip('example', parts.get('visitors'))}
</div>
<div class="lesson-feedback feedback-text" data-verdict role="status" hidden></div>
<div class="step-next" data-after-run hidden><button type="button" class="primary" data-go-why>Next: what happened</button> <button type="button" data-try-again>Try again</button></div>''') + step(2, f'''<div class="step-need" data-need-run hidden><p>Run the command first, in step 2.</p><button type="button" class="primary" data-go-run-step>Go to Run it</button></div>
<div class="lesson-explain" data-explain>
<p data-your-run hidden></p>
{parts['why']}
</div>
<details class="lesson-try">
<summary>Try it (optional)</summary>
{parts.get('try', '<p>Choose a host, then type a command or tap one.</p>')}
<div data-strip-slot></div>
<div class="term" id="term-example" data-terminal="example"><p>The terminal needs JavaScript.</p></div>
</details>
<p class="step-next"><button type="button" class="primary" data-go-fix>Next: fix it</button></p>''') + step(3, f'<section class="lesson-fix" aria-label="Fix it">\n{fix_part(parts, where)}\n</section>\n{done}') + '</ol>\n</div>'
    manuals = f'<script type="application/json" data-lesson-manuals>{json.dumps(json.loads(parts["manuals"]))}</script>\n' if parts.get('manuals') else ''
    body = f'{place}\n<article id="lesson" class="lab-lesson" data-lesson="{item["id"]}">\n<h1 aria-describedby="lesson-place">{title}</h1>\n<div class="intro">\n{parts["intro"]}\n</div>\n{machine}\n{form}\n</article>\n{manuals}{end_of(chapter, item, base, following)}'
    own = 'task.mjs' if item['task'] else item['n'].split('.')[1] + '.mjs'
    return page(f"{item['title']} · Chapter {chapter['number']}", body, 2, scripts=f'<script src="{base}machine/libv86.js"></script>\n<script type="module" src="{own}"></script>\n')


BENCH = """<div class="project-bench" data-bench>
<h3 class="project-bench-title">Your shop</h3>
{fix}
</div>"""


def project_page(parts, index):
    """A part's project: its steps, each with its text, closed hints and an outline. The bench stands in the step that the learner is at
    (site/project.mjs)."""
    part, project = parts[index], parts[index]['project']
    meta, source, base = project['meta'], project['dir']/'project', '../../'
    where = str(source.relative_to(ROOT))
    found = parts_of(source)
    titles = meta.get('steps', [])
    need(4 <= len(titles) <= 5, f'{where}: a project has four or five steps (project.json "steps")')
    need(found.get('intro'), f'{where}: no part "intro"')
    known = {'intro', 'manuals', 'done', 'visitors'}
    steps = ''
    for n, title in enumerate(titles, 1):
        need(found.get(f'step {n}'), f'{where}: no part "step {n}"')
        hints = sorted((k for k in found if re.fullmatch(rf'hint {n}\.\d+', k)), key=lambda k: int(k.split('.')[1]))
        known |= {f'step {n}', f'picture {n}', f'outline {n}', f'visitors {n}', *hints}
        more = ''.join(f'<details class="step-more"><summary>Hint {k.split(".")[1]}</summary>{found[k]}</details>' for k in hints)
        if found.get(f'outline {n}'):
            more += f'<details class="step-more"><summary>Show an outline</summary>{found[f"outline {n}"]}</details>'
        # The line above the row of visitors in this step, when it is not the project's own.
        if found.get(f'visitors {n}'):
            more += f'<template data-visitors-line>{found[f"visitors {n}"]}</template>'
        steps += (f'<li class="step" data-step="{n}">\n<h2 class="step-title" id="step-{n}">{esc(title)}</h2>\n<div class="step-body">\n'
                  f'{figure(found, f"picture {n}", f"step-{n}")}{found[f"step {n}"]}\n{more}\n</div>\n</li>\n')
    extra = set(found) - known
    need(not extra, f'{where}: parts that the page does not use: {", ".join(sorted(extra))}')
    following = next((c for p in parts[index+1:] for c in p['chapters'] if c['pages']), None)
    previous = next((c for c in reversed(part['chapters']) if c['pages']), None)
    links = f'<a rel="prev" href="{base}chapters/{previous["folder"]}/">Chapter {previous["number"]}: {esc(previous["title"])}</a>' if previous else ''
    links += (f'<a rel="next" href="{base}chapters/{following["folder"]}/">Chapter {following["number"]}: {esc(following["title"])}</a>' if following else
              f'<a rel="next" href="{base}">Contents</a>')
    way = (f'<a class="button primary" href="{base}chapters/{following["folder"]}/">Next: Chapter {following["number"]}</a>' if following else
           f'<a class="button primary" href="{base}">Back to the contents</a>')
    done = (f'<div class="lesson-done" data-donebar hidden><p><strong>Project done.</strong> {found.get("done", "The contents page now shows it as done.")}</p>{way}</div>\n'
            '<p class="lesson-again"><button type="button" class="lesson-quiet" data-start-again hidden>Start again</button></p>')
    bench = BENCH.format(fix=FIX.format(text='', strip=strip('fix', found.get('visitors'))))
    machine = '<div class="machine" data-machine role="status"><span class="machine-meter" data-machine-meter hidden><span></span></span><span data-machine-text>The servers start when the page has loaded. They need JavaScript.</span></div>'
    manuals = f'<script type="application/json" data-lesson-manuals>{json.dumps(json.loads(found["manuals"]))}</script>\n' if found.get('manuals') else ''
    body = (f'<p class="place" id="lesson-place"><a href="{base}">Contents</a> <span>Part {project["part"]}: {esc(part["title"])}</span></p>\n'
            f'<article id="part-project" class="lab-lesson" data-lesson="{project["id"]}">\n<h1 aria-describedby="lesson-place">Project: {esc(project["title"])}</h1>\n'
            f'<div class="intro">\n{found["intro"]}\n</div>\n{machine}\n<div class="lesson-form">\n<ol class="steps project-steps">\n{steps}</ol>\n{bench}\n{done}</div>\n</article>\n'
            f'{manuals}<nav class="pager" aria-label="Previous and next">{links}</nav>')
    return page(f"Project: {project['title']} · Part {project['part']}", body, 2, scripts=f'<script src="{base}machine/libv86.js"></script>\n<script type="module" src="project.mjs"></script>\n')


def chapter_page(chapter):
    rows = ''.join(f'<li data-lesson="{p["id"]}"><a href="../../{p["url"]}"><span class="tick" aria-hidden="true"></span><span class="n">{p["n"]}</span> <span class="what"><span class="name">{esc(p["title"])}</span> <span class="objective">{esc(p["objective"])}</span></span><span class="state" data-state></span></a></li>\n' for p in chapter['pages'])
    body = f'''<p class="place"><a href="../../">Contents</a></p>
<h1>Chapter {chapter['number']}: {esc(chapter['title'])}</h1>
<p class="lead">{esc(chapter['summary'])}</p>
<p>{esc(chapter['meta']['needs'])}</p>
<ol class="lessons">
{rows}</ol>'''
    return page(f"Chapter {chapter['number']}: {chapter['title']}", body, 2, main=' data-chapter-lessons')


def home(parts):
    online = [c for p in parts for c in p['chapters'] if c['pages']]
    data = [{'folder': c['folder'], 'number': c['number'], 'title': c['title'], 'planned': len(c['meta']['lessons']), 'total': len(c['pages']),
             'lessons': [{'id': x['id'], 'text': ('Task ' + str(c['number']) + ': ' if x['task'] else x['n'] + ' ') + x['title'], 'href': x['url']} for x in c['pages']]} for c in online]
    first = data[0]['lessons'][0]
    body, opened = '', False
    for i, part in enumerate(parts, 1):
        rows = ''
        for c in part['chapters']:
            n = f'<span class="n"><span class="visually-hidden">Chapter </span>{c["number"]}</span> <span class="what">{esc(c["title"])}</span>'
            rows += (f'<li><a href="chapters/{c["folder"]}/" data-chapter="{c["folder"]}">{n} <span class="state" data-state></span></a></li>\n' if c['pages'] else
                     f'<li><span class="home-planned">{n} <span class="state">Planned</span></span></li>\n')
        project = part.get('project')
        if project and project['meta']:
            rows += (f'<li class="home-project"><a href="projects/{project["folder"]}/" data-project="{project["id"]}"><span class="n" aria-hidden="true"></span> '
                     f'<span class="what">Project: {esc(project["title"])}</span> <span class="state" data-state>Optional</span></a></li>\n')
        here = not opened and any(c['pages'] for c in part['chapters'])
        opened = opened or here
        body += f'<details class="home-part"{" open" if here else ""}>\n<summary><span><span class="home-label">Part {i}</span> <h3>{esc(part["title"])}</h3></span></summary>\n<p class="home-small">{esc(part["summary"])}</p>\n<ol class="home-rows">\n{rows}</ol>\n</details>\n'
    total = sum(len(p['chapters']) for p in parts)
    status = f'All {total} chapters are online.' if len(online) == total else f'The course is being written. {len(online)} of {total} chapters {"is" if len(online) == 1 else "are"} online so far; the rest is planned.'
    main = f'''<h1>Learn load balancing by breaking and mending it</h1>
<p class="lead">Several servers do the work of one, and visitors should not notice when one stops, is full or is replaced. Each lab runs a real balancer and real servers in your browser, on a phone too.</p>
<p class="how-link"><a href="how-it-works/">How can a browser tab run a balancer and its servers?</a></p>
<ul class="home-facts"><li>Real HAProxy, nginx and Linux</li><li>Nothing to install</li><li>No sign-up</li><li>Works on a phone</li><li>Works offline once saved in Settings</li></ul>
<p>It starts at the beginning of load balancing and goes on to very large sites. You should be able to type a command in a terminal. {status}</p>
<p>By the end you can also find answers in the manuals of these programs without the course.</p>
<section class="home-next" aria-labelledby="home-next-label">
<div>
<p class="home-label" id="home-next-label" data-next-label>Start</p>
<p class="home-next-title" data-next-title>{esc(first['text'])}</p>
<div class="home-meter" data-next-meter hidden><span></span></div>
<p class="home-small" data-next-progress>Your progress is kept in this browser.</p>
</div>
<a class="button primary" href="{first['href']}" aria-label="Start: {esc(first['text'])}" data-next-link>Start</a>
</section>
<h2 id="contents">Contents</h2>
{body}<p><a href="#source-and-licences" data-source-link>Source and licences</a></p>
<script type="application/json" data-course>{json.dumps(data).replace('<', chr(92) + 'u003c')}</script>'''
    return page('Learn load balancing by breaking and mending it', main, 0, main=' class="home-main" data-course-contents'), {'chapters': {'ready': len(online), 'planned': total}}


MANUALS = '''<p class="place"><a href="../">Contents</a></p>
<h1>Manuals</h1>
<p class="lead">These are the official manuals of the programs in the lessons, in the versions that run there. No page is shortened.</p>
<p>In a lesson, they are under Manuals at the top of the page. In its terminal, <code>man</code> and a name open a page, for example:</p>
<pre class="code-block">man curl</pre>
<div data-manual-reader><p>The manuals need JavaScript.</p></div>'''


def build():
    need(SHARED.exists() and subprocess.check_output(['git', '-C', SHARED, 'rev-parse', 'HEAD'], text=True).strip() == revision(), '.work/shared is not at SHARED_REVISION: run tests/setup.sh')
    shutil.rmtree(OUT, ignore_errors=True)
    shutil.copytree(ROOT/'site', OUT, ignore=shutil.ignore_patterns('out'))
    (OUT/'shell').mkdir()
    for name in SHELL:
        shutil.copyfile(SHARED/'platform/shell/src'/name, OUT/'shell'/name)
    shutil.copyfile(SHARED/'LICENSE', OUT/'shell/LICENSE.txt')
    parts = outline()
    online = [c for p in parts for c in p['chapters'] if c['pages']]
    need(online, 'no chapter is online')

    def put(path, text):
        (OUT/path).parent.mkdir(parents=True, exist_ok=True)
        (OUT/path).write_text(text)
    for i, chapter in enumerate(online):
        following = online[i+1] if i + 1 < len(online) else None
        put(f"chapters/{chapter['folder']}/index.html", chapter_page(chapter))
        for item in chapter['pages']:
            put(item['url'] + 'index.html', lesson_page(chapter, item, following))
            own = item['src'].with_suffix('.mjs')
            put(item['url'] + own.name, own.read_text())
        for extra in chapter['dir'].glob('shared*.mjs'):
            for item in chapter['pages']:
                put(item['url'] + extra.name, extra.read_text())
    for i, part in enumerate(parts):
        project = part.get('project')
        if project and project['meta']:
            put(f"projects/{project['folder']}/index.html", project_page(parts, i))
            put(f"projects/{project['folder']}/project.mjs", (project['dir']/'project.mjs').read_text())
            for extra in project['dir'].glob('shared*.mjs'):
                put(f"projects/{project['folder']}/{extra.name}", extra.read_text())
    text, facts = home(parts)
    put('index.html', text)
    put('course.json', json.dumps(facts) + '\n')
    how = (ROOT/'site/how-it-works/index.html').read_text()
    put('how-it-works/index.html', page('How can a browser tab run a balancer and its servers?', how, 1, main=' data-how'))
    put('manuals/index.html', page('Manuals', MANUALS, 1))
    put(WORKER, SW)
    # Every style and script is named with one version, so that no browser mixes an old one with a new one.
    mark = hashlib.sha256(b''.join(p.read_bytes() for p in sorted(OUT.rglob('*')) if p.suffix in ('.css', '.js', '.mjs'))).hexdigest()[:12]
    for path in OUT.rglob('*.html'):
        path.write_text(re.sub(r'((?:rel="stylesheet" href|script(?: type="module")? src)="[^":?]+\.(?:css|m?js))"', rf'\1?v={mark}"', path.read_text()))
    largest = max(p.stat().st_size for p in OUT.rglob('*') if p.is_file())
    need(largest < 50 << 20, 'a file is larger than 50 MB')
    (OUT/LIST).write_text(course_files())
    print(len(online), 'chapters,', sum(len(c['pages']) for c in online), 'pages,', sum(p.stat().st_size for p in OUT.rglob('*') if p.is_file()) >> 20, 'MB in', OUT.relative_to(ROOT))


def course_files():
    """The list of the site's files for the offline copy, as the shared course-files.mjs writes it with --no-runtime. Written last."""
    rows = []
    for path in sorted(OUT.rglob('*')):
        name = path.relative_to(OUT).as_posix()
        if not path.is_file() or name in (LIST, WORKER):
            continue
        data = path.read_bytes()
        rows.append({'path': name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
    rows.sort(key=lambda row: [ord(c) for c in row['path']])
    known = ''.join(f"{row['sha256']}  {row['path']}\n" for row in rows)
    return json.dumps({'schema': 1, 'id': hashlib.sha256(known.encode()).hexdigest(), 'runtime': None,
                       'bytes': sum(row['bytes'] for row in rows), 'files': rows}, indent=1) + '\n'


def manual_links(text):
    """What is wrong with the pages of the manual set that a page names: in its part `manuals`, and in links in its text."""
    entries = re.search(r'<script type="application/json" data-lesson-manuals>(.*?)</script>', text, re.S)
    named = [(e['page'], e.get('anchor')) for e in json.loads(entries[1]) if e.get('page')] if entries else []
    problems = [f'the manual "{e["tool"]}" has an anchor and no page' for e in (json.loads(entries[1]) if entries else []) if e.get('anchor') and not e.get('page')]
    # The panel leaves out the whole list of a lesson when one entry has an empty field.
    problems += [f'the manual "{e.get("tool")}" needs a tool, a version and an https link in docs' for e in (json.loads(entries[1]) if entries else [])
                 if not e.get('tool') or not e.get('version') or not e.get('docs', '').startswith('https://')]
    for tag in re.findall(r'<a\s[^>]*(?:data-manual-page|[?&;]manual=)[^>]*>', text):
        value = {name: html.unescape(v) for name, v in re.findall(r'([\w-]+)="([^"]*)"', tag)}
        name, anchor = value.get('data-manual-page'), value.get('data-manual-anchor')
        if value.get('href') != '?manual=' + quote(name or '') + (f'&manual-at={quote(anchor)}' if anchor else ''):
            problems.append(f'a link to a manual needs the same page and anchor in its href and in its data-manual- attributes: {tag}')
        named.append((name, anchor))
    for name, anchor in named:
        file = OUT/'manuals/pages'/f'{name}.html'
        if not file.is_file():
            problems.append(f'the manual set has no page {name}: site/manuals/index.json lists them')
        elif anchor and f' id="{html.escape(anchor)}"' not in file.read_text():
            problems.append(f'the manual page {name} has no anchor {anchor}')
    return problems


def check():
    """Links lead somewhere, also those to the manual set, and inline code follows the shared rule (no space or operator in it)."""
    bad = []
    for path in OUT.rglob('*.html'):
        text = path.read_text()
        shipped = path.parent == OUT/'manuals/pages'  # Other people's pages: tools/manuals/tool.py checks them.
        for link in re.findall(r'(?:href|src)="([^"#:?]+)', text):
            if link in ('http', 'https', 'mailto'):
                continue
            target = (path.parent/link).resolve()
            if not (target.is_file() or (target/'index.html').is_file()):
                bad.append(f'{path.relative_to(OUT)}: {link} leads nowhere')
        if shipped:
            continue
        bad += [f'{path.relative_to(OUT)}: {problem}' for problem in manual_links(text)]
        prose = re.sub(r'<(pre|script|svg|template)\b.*?</\1>', '', text, flags=re.S)
        for code in re.findall(r'<code>(.*?)</code>', prose, re.S):
            if re.search(r'[ |=]', html.unescape(code)):
                bad.append(f'{path.relative_to(OUT)}: inline code with a space or an operator: {code} (put it in a block)')
    need((OUT/LIST).read_text() == course_files(), f'{LIST} does not list the files of the site as they are')
    # The shared script reads the same list, and refuses a name that the copy cannot keep.
    need(subprocess.run(['node', OUT/'shell/course-files.mjs', OUT, '--no-runtime', '--check']).returncode == 0, f'{LIST} differs from what the shared shell writes')
    need(not bad, '\n' + '\n'.join(bad))
    print('every link leads somewhere, and', LIST, 'lists every file')


if __name__ == '__main__':
    build()
    if '--check' in sys.argv:
        check()
