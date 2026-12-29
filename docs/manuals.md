# The manual set

`site/manuals/` holds other people's manuals, whole, in the versions of the programs in the guest. The Manuals panel and `man` in a
lesson's terminal show them, and so does the page `manuals/` of the site. [How a lesson names a page](writing-a-chapter.md#name-a-manual)
is in the guide for chapters.

| What | From | Licence |
|---|---|---|
| HAProxy's configuration manual (31 pages) and management guide (6 pages) | `doc/configuration.txt` and `doc/management.txt` of Debian's source package haproxy 2.6.12-1+deb12u4, with Debian's patches | GPL-2.0-or-later |
| nginx's documents: core, and the http modules core, proxy, upstream, log, ssl and limit_req | <https://github.com/nginx/nginx.org> as it was on 2022-10-19, the day of nginx 1.22.1 | BSD-2-Clause |
| haproxy(1), nginx(8), keepalived.conf(5), dnsmasq(8), curl(1), ss(8), tc-netem(8), nft(8), ipvsadm(8), exports(5), nfs(5), socat(1), ab(1), tcpdump(8) | The Debian packages that the guest has | Each its own: `site/manuals/LICENCES.md` |

Every page ends with its licence, its authors and a link to its unmodified source, which the site has too. `site/manuals/LICENCES.md` says
where each licence was read.

Two things to know when you quote nginx's documents:

- They describe nginx 1.23.2 as well, which came out on the same day. Two parameters are newer than 1.22.1, and the documents say so: `ipv4=off` of
  `resolver` (1.23.1), and the change of session ticket keys with a shared `ssl_session_cache` (1.23.2).
- Every directive in them is in the source of nginx 1.22.1, except those of the commercial version, which the documents mark: `proxy_cache_purge`,
  `state`, `ntlm`, `least_time`, `queue`, `sticky` and `sticky_cookie_insert`.

## How it is made

`site/manuals/pages.json` lists the pages, and `packages.lock` pins every source by its SHA-256. The shared tool, `platform/manuals` in
course-and-lab-shared, does the work. It cannot read HAProxy's plain text or nginx.org's XML, so `tools/manuals/formats.py` adds these two formats, and
`tools/manuals/tool.py` puts them into a copy of the shared tool. If the shared tool learns them, that file can go.

- A page of HAProxy's manual begins where its `starts` in `pages.json` says: at a section (`5.2`) or a keyword (`4.2:cookie`). It ends where
  the next one begins, so the pages always hold the whole file.
- The build stops when a word of a page differs from its source. `tool.py check` makes those pages again from the committed sources, and CI runs it.

```sh
tests/setup.sh
python3 -B tools/manuals/tool.py check            # needs only Python
python3 -B tools/manuals/tool.py build            # needs Docker and a connection, and takes about 3 minutes
python3 -B tools/manuals/tool.py build --verify   # builds again and compares
node tests/manuals.mjs                            # the panel, `man`, and every page on a phone (after build.py)
```

Build the set again when the guest is rebuilt with other versions: `UPDATE_LOCK=1 python3 -B tools/manuals/tool.py build` pins Debian's current
ones. The check fails while the versions of the set and of `guest/packages.txt` differ. Never change a checksum by hand to make a check pass.

## The size

The set is about 8 MB on the site: 3.4 MB of pages, 3.7 MB of sources, and the list and the search data. A lesson that names a page
loads the list of pages (about 55 KB compressed) and that page. The search data (about 180 KB compressed) loads with the first search.
