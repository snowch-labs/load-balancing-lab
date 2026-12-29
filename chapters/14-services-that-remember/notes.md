# Notes on chapter 14

## The shop and its visitors

The guest has no PHP or Python. The shop is a bash script of about 35 lines (`shared.mjs`), which `socat` starts for each request on web1, web2 and
web3, instead of nginx. It keeps baskets in files in `/srv`, or in Redis through `redis-cli`; `/etc/lab/shop.conf` says which. The name in the
request's path says whose basket it is, so that the balancer's cookie is the only cookie in the chapter. A real shop would use a login and
`POST`. The pages say that the shop was made for the course.

The visitors of the row put tea in a basket and then pay: two requests, about 0.4 s together when the guest is quiet, up to 5 s just after a start.
The mark is the answer to `/pay`: 200, or 404 when that server has no basket for the visitor.

## Measured in the guest

| Case | Result |
|---|---|
| Servers in turn, no cookie | tea, bread and milk on three servers; the fourth request finds only the tea. Every visitor of the row gets 404 |
| `cookie SRV insert`, a value for each server | every visitor can pay; web1, web2, web3 in turn |
| The same, web3 without a value (fix of 14.1) | HAProxy sends an empty cookie with web3's answers. Every second visitor gets 404 |
| The same, web3 with web2's value (task) | visitors who start on web3 are sent to web2, and get 404: one in three. HAProxy's test of the file says nothing about it |
| `balance source` | six names from 10.0.1.10 all reach web1. 10.0.1.31, .32 and .33 reach web1, web2 and web3 |
| `balance source` with cookies (fix of 14.2) | all on web1, and every visitor can pay |
| Redis on inside, web1 stopped after it answered | web2 and web3 show the basket |
| Redis stopped | adding gives 500, a basket looks empty |
| web3 with `baskets=files`, the others Redis (fix of 14.3) | two of three visitors get 404 |
| `cookie SRV insert maxidle 3s` | after 5 s without use, the visitor goes to the next server, and the basket is not there |

## Changed from the plan

- The fix of 14.1 has cookies with one server left out, instead of no cookie at all: the example already shows a shop without a cookie.
- The fix of 14.2 has the cookies in place and still `balance source`. The full change from address to cookie is the chapter's task.
- 14.3 shows a server that stops, because that is what a cookie cannot help with.

The lines of the balancer's file name the servers (`web1:80`, from /etc/hosts on lb) and have one `default-server check`, because on a phone the end of a
longer line, where the cookie's value stands, was out of view.

## Left out

`indirect` and `nocache`, which most real files have beside `insert`; what a cookie does when its server is down; a session kept in a signed
cookie or token; copies of Redis (chapter 15 has them).
