"""The two document formats that this course's manual set has and the shared tool does not:

  haproxy-text   HAProxy's plain-text manuals (doc/configuration.txt and doc/management.txt), cut into pages
  nginx-xml      nginx.org's XML documents, shown as nginx.org's own stylesheets show them

tool.py puts this file beside a copy of the shared tool (platform/manuals) and calls install(), so that pages in these
formats go through the same build, the same licence notices and the same checks as every other page. The words of a page
are the words of its source: text_of_source() says which marks are shown as formatting, and the build and the check stop
when anything else differs."""
import html
import json
import os
import re
import xml.etree.ElementTree as ET

R = None  # the shared render.py, as a module
FORMATS = ('haproxy-text', 'nginx-xml')
esc = lambda text: html.escape(text, quote=False)


def install(render):
    global R
    R = render
    shared = render.render_document
    render.render_document = lambda page, targets: RENDER[page['format']](page) if page.get('format') in FORMATS else shared(page, targets)
    ids, notice = render.add_ids, render.notice_block
    render.add_ids = lambda *rest, **named: with_section_links(*ids(*rest, **named))
    render.notice_block = lambda page, *rest: with_debian_file(page, notice(page, *rest))


def with_section_links(frag, anchors):
    """mandoc links the name of a section, as nginx(8) has it (.Sx EXAMPLES), to an id that add_ids has replaced."""
    ids = {a['id'] for a in anchors}
    return re.sub(r'href="#([^"]+)"', lambda m: f'href="#{R.slug(m[1])}"' if m[1] not in ids and R.slug(m[1]) in ids else m[0], frag), anchors


def with_debian_file(page, notice):
    """copyright.debian_file: the notice shows Debian's whole copyright file, for a package whose file has no parts that
    the shared tool can take one from (copyright.debian_stanza), and whose page names no copyright holder."""
    if not page['copyright'].get('debian_file'):
        return notice
    src = page['source']
    name = f'{src}_{R.noepoch(R.src_ver(src))}.copyright.txt'
    text = open(os.path.join(R.src_dir(src), 'debian', 'copyright'), encoding='utf-8').read()
    before, mark, after = notice.partition('<p>Source of this page, unmodified:')
    return (before + f'<p>Debian\'s copyright file for this package (<a href="../licences/debian/{name}">debian/copyright</a>), whole:</p>\n'
            f'<pre class="notice-copyright">{html.escape(text.strip())}</pre>\n' + mark + after)


def words(text):
    return re.sub(r'\s+', ' ', text.replace('\u00a0', ' ')).strip()


# ---------------------------------------------------------------- HAProxy's text

SECTION = re.compile(r'^(\d+(?:\.\d+)*)\.?\s+(\S.*)$')
# The sections that describe keywords: a line at the left edge, with its description indented under it.
KEYWORDS = {'doc/configuration.txt': ('3.', '4.2', '5.', '6.2', '7.3', '9.', '10.1'), 'doc/management.txt': ('9.3', '9.4')}
WIDTH = 66  # A line of running text is full when the first word of the next line would not fit in this many columns.


def indent(line):
    return len(line) - len(line.lstrip(' '))


def is_prose(lines):
    """Lines of running text: one indent, no columns, and each line is full, so that joining them loses nothing."""
    if len({indent(l) for l in lines}) != 1 or any(re.search(r'\S {3,}\S', l) for l in lines):
        return False
    if len(lines) > 1 and sum(len(re.findall(r"\b[A-Za-z][a-z']+\b", l)) for l in lines) < 3 * len(lines):
        return False  # Settings and commands, not sentences.
    if len(lines) > 1 and not lines[0].lstrip()[0].isupper() and not re.search(r'[\w)>"\'][.,:;](?:\s|$)', '\n'.join(lines)):
        return False
    short = sum(len(a) + 1 + len(b.split()[0]) < WIDTH and not (re.search(r'[a-z)"\d][.:]$', a) and re.match(r' *[A-Z]', b)) for a, b in zip(lines, lines[1:]))
    return short <= len(lines) // 6


# Keywords whose first form goes on with a word that is a choice, not a part of the name.
NAMES = {'log global': 'log', 'stick-table type': 'stick-table', 'redirect location': 'redirect', 'http-error status': 'http-error',
         'compression algo': 'compression', 'option pgsql-check user': 'option pgsql-check',
         'http-request wait-for-body time': 'http-request wait-for-body', 'http-response wait-for-body time': 'http-response wait-for-body'}


def keyword_name(line):
    """'balance url_param <param> [check_post]' -> 'balance url_param'; 'hdr([<name>])' -> 'hdr'"""
    name = re.split(r'\s*[<\[{(]|\s+(?:\.\.\.|\||: )', line, maxsplit=1)[0].strip() or line.strip()
    return NAMES.get(name, name)


class Text:
    """One of HAProxy's text files, read once: a list of parts (section headings, keywords, and the blocks between them),
    each with its first line, so that a page can begin at any heading or keyword."""

    def __init__(self, path, text):
        self.path, self.lines = path, text.replace('\t', '        ').split('\n')
        self.parts = [('text', 0, None, None)]
        section, skip = '', -1
        for i, line in enumerate(self.lines):
            if i <= skip:
                continue
            under = self.lines[i+1] if i + 1 < len(self.lines) else ''
            head = SECTION.match(line)
            if head and re.match(r'^-{3,}$', under):
                section, skip = head[1], i + 1
                self.parts += [('section', i, section, line), ('text', i + 2, None, None)]
            elif (section + '.').startswith(tuple(k if k.endswith('.') else k + '.' for k in KEYWORDS[path])) and self.keyword_end(i):
                skip = self.keyword_end(i) - 1
                self.parts += [('keyword', i, section, self.lines[i:skip+1]), ('text', skip + 1, None, None)]

    def keyword_end(self, i):
        """The line after a keyword that begins at line i, or None when none does. A keyword begins a block, at the left edge
        and in lower case. It can have several forms, one on each line, and a form can go on in a line that is indented by
        more than three. Its description is indented by two or three."""
        if i and self.lines[i-1].strip() or not re.match(r'^[a-z0-9]', self.lines[i]):
            return None
        j = i
        while re.match(r'^(?:[a-z0-9]| {4,}\S)', self.lines[j]):
            j += 1
        if any(re.search(r'(?:[^.]\.|[:,])$', line) for line in self.lines[i:j]):
            return None
        after = j if self.lines[j].strip() else j + 1  # A few keywords have an empty line before their description.
        return j if indent(self.lines[after]) in (2, 3) and (after == j or '<' in self.lines[i] or len(self.lines[i].split()) < 13) else None

    def start(self, mark):
        """'' is the beginning, '5.2' a section, '4.2:cookie' a keyword in a section."""
        if not mark:
            return 0
        section, _, name = mark.partition(':')
        for kind, line, where, what in self.parts:
            if where == section and (kind == 'section' and not name or kind == 'keyword' and name and keyword_name(what[0]) == name):
                return line
        R.die(f'{self.path}: no place "{mark}"')

    def between(self, first, last):
        """The parts from line first to line last, each with its own lines."""
        ends = [p[1] for p in self.parts[1:]] + [len(self.lines)]
        for (kind, line, where, what), end in zip(self.parts, ends):
            if first <= line < last:
                yield kind, where, what, self.lines[line:min(end, last)]


class Page:
    """The HTML of one page of HAProxy's text."""

    def __init__(self):
        self.anchors, self.out, self.near = R.Anchors(), [], None
        self.anchors.used.update({'licence-notice'})
        self.names, self.open = {}, []

    def add(self, label, kind, base=None, context=None):
        return self.anchors.add(re.sub(r'[^A-Za-z0-9_.+-]+', '-', base or label).strip('-') or 'part', label, kind, context)

    def section(self, number, line):
        at = self.add(line.strip(), 'section', number)
        self.near = 's' + number
        self.close(-1)
        self.out.append(f'<h{min(1 + number.count(".") + 1, 3) if number.count(".") else 1} id="{at}">{esc(line.strip())}</h{min(1 + number.count(".") + 1, 3) if number.count(".") else 1}>')

    def keyword(self, lines):
        name = keyword_name(lines[0])
        at = self.add(name, 'section', name.replace(' ', '-'))
        self.near = at
        self.close(-1)
        for line in lines:
            self.names.setdefault(keyword_name(line), at)
        self.out.append(f'<h3 class="keyword" id="{at}">' + '\n<br>'.join(esc(l.strip()) for l in lines) + '</h3>')

    # Descriptions with an indent of their own (list items, arguments) stay open until a line further left.
    def close(self, column):
        while self.open and self.open[-1][0] > column:
            self.out.append(self.open.pop()[1])

    def base(self):
        return self.open[-1][0] if self.open else self.left

    def text(self, lines, left):
        self.left, blocks, block = left, [], []
        for line in lines + ['']:
            if line.strip():
                block.append(line.rstrip())
            elif block:
                blocks.append(block)
                block = []
        self.example = None
        for block in blocks:
            self.block(block)
        self.close(-1)

    def pre(self, lines):
        # Blocks of an example that only an empty line divides are one box.
        start = min(map(indent, lines))
        self.close(start)
        if self.out and self.out[-1].startswith('<pre>') and self.last == start:
            self.out[-1] = self.out[-1][:-6] + '\n\n' + '\n'.join(esc(l[start:]) for l in lines) + '</pre>'
        else:
            self.out.append('<pre>' + '\n'.join(esc(l[start:]) for l in lines) + '</pre>')
            self.last = start

    def para(self, lines):
        self.close(indent(lines[0]))
        self.out.append('<p>' + '\n'.join(esc(l.strip()) for l in lines) + '</p>')

    def block(self, lines):
        first = indent(lines[0])
        # A description, the small table of the sections that a keyword may be used in, and its arguments often follow one
        # another without an empty line between them.
        for n, line in enumerate(lines):
            if indent(line) != first or self.example is not None and first > self.example:
                continue
            if line.lstrip().startswith('May be used in ') and '|' in line:
                end = n + 1
                while end < len(lines) and indent(lines[end]) > first:
                    end += 1
                for part in (lines[:n], None, lines[end:]):
                    if part is None:  # The words before the table go above it, so that it fits a phone.
                        name = re.match(r'[^:]*: *', line)
                        self.para([name.group().rstrip()])
                        self.pre([' ' * name.end() + line[name.end():]] + lines[n+1:end])
                    elif part:
                        self.block(part)
                return
            if n and re.match(r' *(?:Arguments?|Examples?|Return value|See also)\b[^:]*:', line):
                self.block(lines[:n])
                return self.block(lines[n:])
        # What stands further right than the text around it, after "Example :", is an example.
        if self.example is not None:
            if min(map(indent, lines)) > self.example:
                return self.pre(lines)
            self.example = None
        # A line that ends with a colon, and what it announces.
        for n in range(1, len(lines)):
            deeper = indent(lines[n]) > first
            bullet = re.match(r' *(?:[-*o]|\d+[.)]) ', lines[n])
            if lines[n-1].endswith(':') and (deeper or bullet) and is_prose(lines[:n]):
                self.para(lines[:n])
                if re.match(r' *Examples? *(?:\([^)]*\))? *:$', lines[n-1]):
                    self.example = first
                return self.block(lines[n:])
            if deeper or bullet:
                break
        if re.match(r' *Examples?\b[^.]{0,60}:$', lines[-1]) and len(lines) == 1:
            self.para(lines)
            self.example = first
            return
        if all(SECTION.match(line) for line in lines) and self.near is None:  # The file's own list of its sections.
            self.out.append('<ul class="manual-sections">\n' + '\n'.join(f'<li>{esc(l)}</li>' for l in lines) + '\n</ul>')
            return
        items = self.items(lines)
        if items:
            return self.listed(items, first)
        # Text after a list, further left than the list.
        back = next((n for n, line in enumerate(lines) if indent(line) < first), None)
        if back and is_prose(lines[back:]):
            self.block(lines[:back])
            return self.block(lines[back:])
        self.close(first)
        if is_prose(lines) and (len(lines) > 1 or first == self.base()):
            return self.para(lines)
        self.pre(lines)

    def items(self, lines):
        """A list, or names with their meanings: [(names or None, bullet, column of the text, its lines,
        the lines under it that are a block of their own)], or None."""
        first, groups = indent(lines[0]), []
        for line in lines:
            at = indent(line)
            if at == first:
                groups.append([line])
            elif at > first and groups:
                groups[-1].append(line)
            else:
                return None
        # Several names for one meaning stand on lines of their own.
        merged, names = [], []
        for group in groups:
            if len(group) == 1 and names is not None and len(groups) > 1 and not re.match(r'(?:[-*o]|\d+[.)]) ', group[0].strip()) and not re.search(r'\S {2,}\S', group[0]):
                names.append(group[0])
            else:
                merged.append((names, group))
                names = []
        if names:
            return None
        found = []
        for names, group in merged:
            line, rest = group[0], group[1:]
            column = indent(rest[0]) if rest else None
            # The item's own text, and what stands further right or left under it: a list or an example of its own.
            own = next((n for n, l in enumerate(rest) if indent(l) != column), len(rest))
            rest, tail = rest[:own], rest[own:]
            bullet = re.match(r' *(?:[-*o]|\d+[.)]) +', line)
            if bullet and not names:
                if rest and not is_prose(rest):
                    return None
                if re.search(r'\S {3,}\S', line[bullet.end():]):
                    return None
                found.append((None, bullet.group().strip(), min(bullet.end(), column or 99), [line[bullet.end():]] + rest, tail))
                continue
            if rest and not is_prose(rest):
                return None
            # "name : meaning", whose further lines do not begin under the meaning.
            colon = re.match(r' *\S.{0,40}? : +(?=\S)', line)
            if colon and not names and (not rest or colon.end() != column) and not re.search(r'\S {3,}\S', line[colon.end():]):
                found.append(([line[:colon.end()]], None, min(colon.end(), column or 99), [line[colon.end():]] + rest, tail))
                continue
            if names or (rest and column >= len(line) and column - first <= 24):  # the name alone on its line
                if not rest or (len(line) > column and not (line[column-1] == ' ' and line[column] != ' ')):
                    return None
                if column >= len(line):
                    found.append((names + [line], None, column, rest, tail))
                    continue
            if rest:
                if not (column < len(line) and line[column-1] == ' ' and line[column] != ' ') or column - first > 34:
                    return None
            else:
                gap = re.match(r' *\S.*? {2,}(?=\S)', line)
                if not gap or gap.end() - first > 34:
                    return None
                column = gap.end()
            if '|' in line[:column] and '<' not in line[:column] or re.search(r'\S {3,}\S', line[column:]):
                return None
            found.append((names + [line[:column]], None, column, [line[column:]] + rest, tail))
        # One line alone with two gaps in it is more likely a line of an example.
        return found if len(found) > 1 or found and (found[0][1] or len(found[0][3]) > 1) else None

    def listed(self, items, first):
        self.close(first)
        for names, bullet, column, lines, tail in items:
            self.close(first)
            if bullet:
                self.out.append(f'<div class="manual-item">\n<p>{esc(bullet)} ' + '\n'.join(esc(l.strip()) for l in lines) + '</p>')
                self.open.append((min(column, first + 2), '</div>'))
            else:
                self.out.append('<dl>')
                for name in names:
                    label = re.sub(r'\s*:$', '', name.strip())
                    word = re.sub(r'^[<"\']|[>"\']$', '', re.split(r'[\s(\[=]', label, maxsplit=1)[0])
                    at = self.add(label, 'term', word if re.search(r'\w', word) else 'part', self.near)
                    self.out.append(f'<dt id="{at}"><code>{esc(name.strip())}</code></dt>')
                self.out.append('<dd>\n<p>' + '\n'.join(esc(l.strip()) for l in lines) + '</p>')
                self.open.append((column, '</dd>\n</dl>'))
            if tail:
                self.block(tail)


TEXTS = {}


def haproxy_pages(path, text):
    """Every page made of one file: {page id: (html, anchors)}, with links between them. The pages follow one another from
    the file's first line to its last, so nothing between them can be missed."""
    if path in TEXTS:
        return TEXTS[path]
    source = Text(path, text)
    listed = [p for p in R.CFG['pages'] if p.get('format') == 'haproxy-text' and p['path'] == path]
    starts = [source.start(p['starts']) for p in listed] + [len(source.lines)]
    if starts[0] != 0 or starts != sorted(set(starts)):
        R.die(f'{path}: its pages must begin at its first line and follow its order')
    pages, sections, names = {}, {}, {}
    for page, first, last in zip(listed, starts, starts[1:]):
        made = pages[page['id']] = Page()
        made.span = '\n'.join(source.lines[first:last])
        for kind, where, what, lines in source.between(first, last):
            if kind == 'section':
                made.section(where, what)
                sections[where] = (page['id'], where)
            elif kind == 'keyword':
                made.keyword(what)
            else:
                made.text(lines, 2 if made.near and not made.near.startswith('s') else 0)
        for name, at in made.names.items():
            names.setdefault(name, []).append((page['id'], at))
    result = {}
    for pid, made in pages.items():
        frag = linked('\n'.join(made.out), pid, sections, names)
        if words(R.text_of(frag)) != text_of_haproxy(made.span):
            differs(pid, words(R.text_of(frag)), text_of_haproxy(made.span))
        result[pid] = (frag, made.anchors.list, sorted({x for x in re.findall(r'href="([^"#]+)\.html', frag)}))
    TEXTS[path] = result
    return result


def text_of_haproxy(span):
    """The words of the source: all of them but the rows of dashes under the headings, which make a heading here."""
    lines = span.replace('\t', '        ').split('\n')
    return words('\n'.join('' if i and re.match(r'^-{3,}$', l) and SECTION.match(lines[i-1]) else l for i, l in enumerate(lines)))


def differs(pid, got, want):
    at = next((i for i, (a, b) in enumerate(zip(got, want)) if a != b), min(len(got), len(want)))
    R.die(f'{pid}: the words differ from the source at …{want[max(0, at-60):at+60]!r}, here {got[max(0, at-60):at+60]!r}')


def linked(frag, pid, sections, names):
    """Links from `section 5.2` and from a quoted "keyword" that one place of the manual describes."""
    def to(target, text):
        page, at = target
        return f'<a class="xr" href="{"" if page == pid else page + ".html"}#{at}">{text}</a>'

    def one(match):
        if match['n']:
            return match[0] if match['n'] not in sections else match['s'] + to(sections[match['n']], match['n'])
        found = names.get(html.unescape(match['k']), [])
        here = [f for f in found if f[0] == pid]
        found = here if len(here) == 1 else found
        return f'"{to(found[0], match["k"])}"' if len(found) == 1 else match[0]
    frag = re.sub(r'<li>((\d+(?:\.\d+)*)\.?)(\s+)([^<]*)</li>', lambda m: '<li>' + (to(sections[m[2]], m[1] + m[3] + m[4]) if m[2] in sections else m[1] + m[3] + m[4]) + '</li>', frag)
    pieces = re.split(r'(<(?:h\d|dt|pre)\b.*?</(?:h\d|dt|pre)>)', frag, flags=re.S)
    look = re.compile(r'(?P<s>\bsections?\s+)(?P<n>\d+(?:\.\d+)*\d*)(?!\d)|"(?P<k>[a-z][a-z0-9_. -]*)"')
    return ''.join(p if i % 2 else look.sub(one, p) for i, p in enumerate(pieces))


def haproxy_text(page):
    src, ver = page['source'], R.src_ver(page['source'])
    file = os.path.join(R.src_dir(src), page['path'])
    text = open(file, encoding='utf-8').read()
    R.check_evidence(page, text)
    frag, anchors, links = haproxy_pages(page['path'], text)[page['id']]
    rel = R.copy_source(src, ver, page['path'], from_path=file)
    stanza = R.dep5_stanza(src, page['copyright']['debian_stanza'])
    notes = ['the rows of dashes under the headings are not shown: the headings are set as headings',
             'lines of running text are joined, and the lines of examples and tables are kept',
             f'the file is cut into {len(TEXTS[page["path"]])} pages, which follow one another and hold all of it']
    notice = R.notice_block(page | {'_rst': True}, '', stanza, [], notes, [('source package, with Debian\'s patches', rel, page['path'])], page['path'])
    notice = notice.replace('original reStructuredText document to HTML', 'original text document to HTML') \
                   .replace('text unchanged.', f'text unchanged. Taken: {page["taken"].rstrip(".")}.', 1)
    write(page['id'], frag, notice)
    ver_bin, sha = R.LOCK[('bin', page['binary'])]
    return {'id': page['id'], 'kind': 'document', 'file': f"pages/{page['id']}.html", 'name': page['id'], 'section': '',
            'title': page['title'], 'description': page['description'], 'aliases': [], 'command': None, 'in_guest': None,
            'package': page['binary'], 'version': ver_bin, 'deb_sha256': sha, 'source_package': src, 'source_version': ver,
            'source_url': f'{R.SOURCES}/{src}/{R.noepoch(ver)}/{page["path"]}/', 'source_files': [f'source/{rel}'],
            'licence': page['licence']['spdx'], 'licence_file': f'licences/{R.licence_file(page)}', 'licence_read_from': page['licence']['read_from'],
            'debian_copyright_licence': stanza.get('License', '').split('\n')[0], 'links_to': links, 'anchors': anchors}, frag


def write(pid, frag, notice):
    with open(os.path.join(R.O, 'pages', pid + '.html'), 'w') as f:
        f.write(f'<article class="man-page doc-page" data-page="{pid}" lang="en">\n{frag}\n{notice}\n</article>\n')


# ---------------------------------------------------------------- nginx.org's XML

def nginx_tree(text):
    text = re.sub(r'<!DOCTYPE[^>]*>', '', text).replace('&nbsp;', '&#160;').replace('&mdash;', '&#160;- ')
    return ET.fromstring(text)


class Nginx:
    """One document. Words that nginx.org's stylesheets add to a document (`Syntax:`, a directive's name, quotation marks)
    are in <span class="added">, so that the check can take them away and find the source's own words."""
    INLINE = {'literal': 'code', 'command': 'code', 'path': 'code', 'var': 'code', 'c-def': 'code', 'emphasis': 'strong', 'i': 'i', 'b': 'b'}

    def __init__(self, page, pages):
        self.page, self.pages, self.anchors, self.at = page, pages, R.Anchors(), None
        self.anchors.used.update({'licence-notice'})
        self.links = set()

    def add(self, text):
        return f'<span class="added">{esc(text)}</span>'

    def inside(self, node):
        return esc(node.text or '') + ''.join(self.node(child) + esc(child.tail or '') for child in node)

    def anchor(self, node, label, kind='term'):
        at = node.get('id') or node.get('name')
        if at in self.anchors.used:
            R.die(f'{self.page["id"]}: the id {at} is there twice')
        self.anchors.used.add(at)
        self.anchors.list.append({'id': at, 'label': words(label)[:80], 'kind': kind})
        return f' id="{html.escape(at)}"'

    def flow(self, node):
        """A paragraph, whose examples, lists and notes stand between paragraphs in HTML."""
        parts, text = [], esc(node.text or '')
        def end():
            nonlocal text
            if text.strip():
                parts.append(f'<p>{text.strip(chr(10))}</p>')
            text = ''
        for child in node:
            if child.tag in ('example', 'programlisting', 'list', 'note', 'para'):
                end()
                parts.append(self.node(child))
            else:
                text += self.node(child)
            text += esc(child.tail or '')
        end()
        return '\n'.join(parts)

    def node(self, node):
        tag = node.tag
        if tag in self.INLINE:
            return f'<{self.INLINE[tag]}>{self.inside(node)}</{self.INLINE[tag]}>'
        if tag == 'value':
            return f'<code><i>{self.inside(node)}</i></code>'
        if tag == 'c-func':
            return f'<code>{self.inside(node)}{self.add("()")}</code>'
        if tag == 'header':
            return self.add('“') + self.inside(node) + self.add('”')
        if tag == 'http-status':
            return self.add(f'{node.get("code")} ({node.get("text")})' if node.get('text') else node.get('code'))
        if tag == 'commercial_version':
            return f'<a href="http://nginx.com/products/">{self.inside(node)}</a>'
        if tag == 'link':
            return self.link(node)
        if tag in ('example', 'programlisting'):
            return f'<pre>{self.inside(node).strip(chr(10))}</pre>'
        if tag == 'note':
            return f'<div class="note">\n{self.flow(node)}\n</div>'
        if tag == 'para':
            at = self.anchor(node, R.text_of(self.inside(node))[:60]) if node.get('id') else ''
            return (f'<div{at}>\n{self.flow(node)}\n</div>' if at else self.flow(node))
        if tag == 'list':
            kind = {'bullet': 'ul', 'enum': 'ol', 'tag': 'dl'}[node.get('type')]
            return f'<{kind}>\n' + '\n'.join(self.node(child) for child in node) + f'\n</{kind}>'
        if tag == 'listitem':
            at = self.anchor(node, R.text_of(self.inside(node))[:60]) if node.get('id') else ''
            return f'<li{at}>\n{self.flow(node)}\n</li>'
        if tag == 'tag-name':
            text = self.inside(node)
            return f'<dt{self.anchor(node, R.text_of(text)) if node.get("id") else ""}>{text}</dt>'
        if tag == 'tag-desc':
            return f'<dd>\n{self.flow(node)}\n</dd>'
        if tag == 'section':
            return self.section(node)
        if tag == 'directive':
            return self.directive(node)
        R.die(f'{self.page["id"]}: <{tag}> is not known')

    def link(self, node):
        doc, at, url = node.get('doc'), node.get('id'), node.get('url')
        text = self.inside(node) or self.add(url or at or doc)
        if url:
            return f'<a href="{html.escape(url)}">{text}</a>'
        if not doc:
            return f'<a class="xr" href="#{at}">{text}</a>'
        target = os.path.normpath(os.path.join(os.path.dirname(self.page['path']), doc))
        if target in self.pages:
            self.links.add(self.pages[target])
            return f'<a class="xr" href="{self.pages[target]}.html{"#" + at if at else ""}">{text}</a>'
        # Not in the set: nginx.org has it.
        return f'<a href="https://nginx.org/{target.removeprefix("xml/")[:-4]}.html{"#" + at if at else ""}">{text}</a>'

    def section(self, node):
        name, level = node.get('name'), 'h2'
        if not name:
            return f'<div{self.anchor(node, node.get("id"), "section") if node.get("id") else ""}>\n' + self.children(node) + '\n</div>'
        at = self.anchor(node, name, 'section') if node.get('id') else ''
        return f'<{level}{at}>{self.add(name)}</{level}>\n' + self.children(node)

    def children(self, node):
        return '\n'.join(self.node(child) for child in node)

    def directive(self, node):
        name = node.get('name')
        out = [f'<h3 class="keyword"{self.anchor(node, name, "section")}>{self.add(name)}</h3>', '<div class="table-wrap"><table class="directive">']
        for tag, label in (('syntax', 'Syntax:'), ('default', 'Default:'), ('context', 'Context:')):
            cells = []
            for child in node.findall(tag):
                text = self.inside(child).strip('\n')
                block = any(s.get('block') == 'yes' for s in node.findall('syntax'))
                if tag == 'syntax':
                    cells.append(f'<code><strong>{self.add(name)}</strong> {re.sub(chr(10) + " *", " ", text.strip())}{self.add(" { ... }" if child.get("block") == "yes" else ";")}</code>')
                elif tag == 'default':
                    cells.append(f'<code>{self.add(name + (" {" if block else ""))} {text}{self.add("}" if block else ";")}</code>' if text.strip() else self.add('—'))
                else:
                    cells.append(f'<code>{text}</code>' if text.strip() else f'<code>{self.add("any")}</code>')
            comma = self.add(',') + ' '
            out.append(f'<tr><td>{self.add(label)}</td><td>' + (comma if tag == 'context' else '\n<br>').join(cells) + '</td></tr>')
        out.append('</table></div>')
        since = [self.inside(child) for child in node.findall('appeared-in')]
        if since:
            out.append('<p>' + self.add('This directive appeared in version' + ('s' if len(since) > 1 else '')) + ' ' + (self.add(',') + ' ').join(since) + self.add('.') + '</p>')
        out += [self.node(child) for child in node if child.tag not in ('syntax', 'default', 'context', 'appeared-in')]
        return '\n'.join(out)


def nginx_fragment(page, text):
    pages = {p['path']: p['id'] for p in R.CFG['pages'] if p.get('format') == 'nginx-xml'}
    tree, made = nginx_tree(text), Nginx(page, pages)
    at = made.add(tree.get('name'))
    frag = f'<h1 id="top">{at}</h1>\n' + made.children(tree)
    made.anchors.list.insert(0, {'id': 'top', 'label': tree.get('name'), 'kind': 'section'})
    own = R.text_of(re.sub(r'<span class="added">[^<]*</span>', '', frag))
    if own.replace(' ', '') != words(''.join(tree.itertext())).replace(' ', ''):
        differs(page['id'], own.replace(' ', ''), words(''.join(tree.itertext())).replace(' ', ''))
    return frag, made


def nginx_xml(page):
    repo = page['repository']
    text = R.git_read(repo, page['path'])
    R.check_evidence(page, text)
    frag, made = nginx_fragment(page, text)
    header = re.search(r'<!--\n(.*?)\n\s*-->', text, re.S)
    if not header or 'Copyright' not in header[1]:
        R.die(f'{page["id"]}: no copyright comment at its top')
    rel = R.copy_git_source(repo, page['path'])
    notes = ['as on nginx.org, the page shows words that its stylesheets add to the document: the names of the document, its sections and its directives, '
             'the labels "Syntax", "Default", "Context" and "This directive appeared in version", the signs around them, and quotation marks around header fields',
             'a link to a document that is not in this set leads to nginx.org']
    notice = R.git_notice(page, 'XML document', header[1], notes, [page['path']], "anchors, links, and the headings and labels of the project's own stylesheet")
    write(page['id'], frag, notice)
    return R.git_entry(page, 'document', page['title'], [rel], sorted(made.links), made.anchors.list), frag


RENDER = {'haproxy-text': haproxy_text, 'nginx-xml': nginx_xml}


def reconvert(root, cfg):
    """Converts the committed sources again and compares the words with the committed pages. Needs nothing but Python."""
    problems, index = [], {p['id']: p for p in json.load(open(os.path.join(root, 'index.json')))['pages']}
    R.CFG = cfg
    for page in cfg['pages']:
        if page.get('format') not in FORMATS:
            continue
        text = open(os.path.join(root, index[page['id']]['source_files'][0]), encoding='utf-8').read()
        frag = haproxy_pages(page['path'], text)[page['id']][0] if page['format'] == 'haproxy-text' else nginx_fragment(page, text)[0]
        shown = open(os.path.join(root, 'pages', page['id'] + '.html'), encoding='utf-8').read()
        if shown.split('<footer class="man-notice"')[0] != f'<article class="man-page doc-page" data-page="{page["id"]}" lang="en">\n{frag}\n':
            problems.append(f"{page['id']}: the page is not what formats.py makes of its source")
    return problems
