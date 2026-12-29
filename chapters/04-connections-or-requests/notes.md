# Notes on chapter 4

## Tried in the guest (HAProxy 2.6.12, nginx 1.22.1, curl 7.88.1, Redis 7.0.15)

- One curl with three addresses keeps one connection: curl counts 1, 0, 0 new connections. In TCP mode one server answered all three, and the next curl got
  the next server (12 of 12 requests). In HTTP mode the three pages came from web1, web2 and web3, four times out of four.
- Redis behind a frontend in HTTP mode: `Error: Protocol error, got "H" as reply type byte`, at once. In TCP mode: `PONG`.
- A frontend in HTTP mode with a backend in TCP mode is refused. The other way round, HAProxy accepts the file and treats the requests as HTTP, though
  the manual asks for the same mode in both. So in 4.2 deleting only the backend's line also passes: the pages are right then.
- In TCP mode `http-request` is ignored, with a warning. A rule with `path_beg` gives no warning: it is never true.
- `path_dir photos` is true for /photos/red.jpg and /shoes/photos/red.jpg, and false for /photoshop and /photos.html. `path_dom` is true for
  /photos.html, and `path_sub` for all four. This is in the task's replies.
- About 40 MB of memory is free with Redis running.

## Different from the plan

- 4.1: the fault is a store (Redis) that does not work in HTTP mode. The plan had a page that needs a header, which fits 4.2 better, because it needs
  HTTP mode. It is the fault of 4.2 now.
- 4.3: the guess is about where in the path the test looks. The order of the rules is explained after the run, and is the fault to fix.

## Not in the chapter

- Rules by name (`hdr(host)`). The plan speaks of "a path or a name"; one kind of rule is enough for the idea.
- HTTP/2, which chapter 13 has.

## Not sure

- 4.2 has only two choices. A learner who comes straight from 4.1 may find A tempting, and one who does not may guess at random.
- 4.2 shows two results of reading the request: a server for each, and a header. The second is needed for the fix.
- Between two runs of 4.1, changing HAProxy by hand in the terminal can make the run unusual. The page says so.
