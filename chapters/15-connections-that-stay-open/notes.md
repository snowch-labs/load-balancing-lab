# Notes on chapter 15

Tried in the guest on 2026-12-28 and 2026-12-29, with `tests/try.mjs` and then with the pages themselves.

## What was measured

- **15.1** `redis-cli -r 6` uses one connection, and all six answers come from one server. Three separate runs go to the servers in turn.
- **15.2** Six programs on two servers: 3, 3. Five seconds after the third server is turned on: 3, 3, 0. After `shutdown sessions server` for web1: 1, 4, 1.
  When all six are on one server and are ended: 2, 2, 2.
- **15.3** With 4 s for both limits, a waiting `blpop` ends after 4.2 s with "Error: Server closed the connection". `subscribe` ends in the same way.
  A job that comes later stays in the list.
- **15.4** Of three writes in turn, one gets OK and two get READONLY. With the check for the role, HAProxy has the right servers after its first check.
  When the primary changes, the new one is used at the next check, and the old one is marked as down after three failed checks.
- **Task** A program that keeps its connection to the old primary goes on getting READONLY. With `on-marked-down shutdown-sessions`, HAProxy ends that
  connection when the check marks the server as down.

## Choices

- Redis stands for all services whose connections last. Lesson 15.1 has the table "Where you meet this again".
- The plan's fault for 15.1 (all clients on one server after a restart) is now the fault of 15.2, where it fits better. In 15.1 the fault is in the
  program: it opens one connection, so more servers do not help.
- 15.3 has one Redis server. With three separate ones, a job would wait on another server than the worker.
- The rows of visitors are hidden: they show web pages, and here the output of the command shows the idea.
- The checks of 15.3 and the task do not wait for minutes. They open a connection that waits, and read from `show sess` how long HAProxy lets each side
  stay quiet. Then they send a job, and it has to arrive.
- After a reload the old HAProxy process keeps the connections that are open. The checks therefore open new ones.

## Surprises

- `redis-cli` with `-r` does not connect again after its connection was ended. The programs of 15.2 run it in a loop.
- `tcp-check expect ! string role:slave` does not work for this in HAProxy 2.6.12: no server passed. The manual says that a rule which does not match waits
  for more data. The lessons do not mention the form with `!`.
- A server with the wrong role shows `L7TOUT`, not an answer that is wrong, for the same reason.

## Not sure

- Making another server the primary is only told, not shown. Redis Sentinel is named in one sentence.
- `timeout tunnel` is not taught. It passes the check of 15.3.
- The links to redis.io could not be opened from the build machine.
- Setting up three Redis servers takes about 8 s on a computer. With one processor core for the whole browser it took 32 to 42 s, so a slow phone may need
  that long before a page is ready. Ten pages at once on four cores passed the test's limit of 90 s.
- The checks wait until the balancer's state is steady, for up to 25 s: on a slow machine a first health check can fail or come late.
