# Notes on chapter 2

Tried in the guest with `tests/try.mjs` before the text was written. HAProxy 2.6.12, BusyBox 1.35.0.

## What the guest showed

- **2.1** Four requests to two servers: web1, web2, web1, web2. A `server` line without a port also works, because HAProxy then
  uses the port that the visitor came to. The check lets it pass.
- **2.2** With `bind :8080`, port 8080 answers and port 80 is refused (`curl: (7)`). A frontend that names a missing backend gives
  `unable to find required default_backend`, without a line number, so the page has no "Go to line" button there. Reload also starts a
  HAProxy that does not run.
- **2.3** BusyBox's `syslogd` on lb listens on `/dev/log` and writes `/var/log/haproxy.log`. Its option `-S` leaves out the label and the host's
  name, for shorter lines. web2 is slow because its nginx first tries a host that does not exist, for one second. The log then has
  1004 to 1039 ms as the fourth time of web2, and 3 to 8 ms for the others. On a busy computer the guest's timer sometimes ends early: 931 and once
  482 ms, and curl saw it too (1.03 s each time when quiet, once 0.68 s when busy). So the page compares the servers, and expects no fixed time.
- **2.3, the task** A port where nothing listens gives `0/0/-1/-1/3016 503` and `SC--`: three retries, one second apart.
- **2.4** Without a server's program, the state goes from `UP 1/3` to `DOWN` in about 2 s after HAProxy starts, not 6 s: a server that has never passed
  a check gets one try. The visits are made after that, so nobody gets an error. The statistics are on 10.0.2.1, which the host visitor cannot reach.

## What differs from the plan

- **2.1** The example has two servers, and the fix brings the third. With three in the example, its last line would be the answer.
- **2.3** The fix also takes the broken server out of the list, so that there is something to check.
- **2.4** The page of statistics is on already in the fix. Turning it on as well would be a second fault. Its three lines are shown and explained in step 3, and
  come back in the task's question.
- The files have no `check` until 2.4, which explains it in one sentence and points to chapter 6.
- 2.3 and 2.4 have no row of visitors, because it would show which server is broken before the log or the statistics do.

## Not sure

- The guest has no web browser, so the statistics are read as text (`;csv`), which needs `cut`. A picture of the real page would help. It would have to come
  from the guest's own HTML.
- 2.2 explains every line of the usual file at once, because later chapters use all of it. It is the longest lesson.
- The log line is long: on a phone each one takes about five rows.
- The question of the task was checked in Debian's haproxy-doc 2.6.12-1+deb12u3 (section 4.2, `stats refresh`). docs.haproxy.org was not reachable
  from where this was written, so the links follow the names of the sections in that package.
