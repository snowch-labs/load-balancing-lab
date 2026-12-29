# Notes for chapter 6

Everything was tried in the guest (HAProxy 2.6.12) with `tests/try.mjs` before the text was written. The manual is that of
Debian's package haproxy-doc 2.6.12.

## 6.2 A check that asks the right question

- The plan had a server that answers 500. The example renames the folder with the pages instead (404), because the learner can see the
  cause and undo it. In one run of the lesson, 8 of the next 23 visitors got an error, and HAProxy went on saying `UP`.
- With `option httpchk GET /`, web2 was `DOWN` (`L7STS`, 404) and got no visitor.
- The bare line `option httpchk` sends `OPTIONS`. nginx answers that with 405 when the pages are files, so all three servers went down.
  The lesson always writes `GET`.
- The fix is not the line from the example: the check asks for `/`, which web3 still has, and visitors ask for `/cart` (502).

## 6.3 False alarms

- The plan had a time limit that is too short, as in `timeout check 500ms`. This does not work well in 2.6.12. With pages of 1.0 s, some checks
  timed out and others passed with an answer after 1,020 ms, so servers went in and out by chance.
- `inter 500ms` without `timeout check` is a sure limit: every check of a page of 1.0 s failed after 505 to 540 ms. So the lesson is about checking
  too often, which makes the check strict without anybody wanting it.
- In the example all three servers wait for the host inside, so all three go down together and every visitor gets 503. In the fix only web1 is slow (0.8 s for a page).
- `timeout check 2s` together with `inter 500ms` works for pages of 1.0 s. This is the question of the task.
- The hint about a time that is too long comes from the file (`inter` times `fall`, above 12 s), and not from a stopped server, which would
  make the check much longer.

## 6.4 Try another server

- The manual says that `option redispatch` without a number passes a visitor on only at the last new try. With `roundrobin` it did so at once: in three
  stops, no visitor waited longer than others, as with `option redispatch 1`. So the lesson uses the line without the number. A cookie that
  keeps a visitor on one server was not tried here.
- `retries 0` turns redispatch off. In the fix web3 is off for 2.5 s in every 8.5 s, which never makes three failed checks, so the errors go on until
  the file is corrected.
- `nginx -s stop` can cut off a visitor in the middle of an answer (502, seen in one of 8 runs of the example, on a busy computer).
  The example and the fix use `nginx -s quit`, which lets an answer finish.

## The task

Three faults: web2 has no check, the check asks for `/`, and `inter 500ms` is too short for web1's cart. The third shows only after the second is
corrected. `option redispatch` is not in it: a server that answers with an error has accepted the connection, so it would not help.

## Not sure

- Whether the guess of 6.3 is too hard. Its text does not say beforehand that the time between two checks is also the time to answer.
- The task's question names the entry of the manual to read (`inter`). It could name only the manual, but the page is very long.
