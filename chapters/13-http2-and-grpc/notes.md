# Notes on chapter 13

Tried in the guest (HAProxy 2.6.12, nginx 1.22.1, curl 7.88.1) before the text was written.

| Tried | Result |
|---|---|
| Six requests with `curl -Z` over HTTP/2, `mode tcp`, HTTPS bytes passed on | one connection, 6 of 6 to one server |
| The same with `--http1.1` | six connections, 2, 2, 2 |
| The balancer opens the encryption and encrypts again, `mode tcp` | the same: 6 of 6 to one server |
| The same with `mode http` | one connection, 2, 2, 2 |
| `mode http`, servers on port 80 | the visitor uses HTTP/2, the servers are asked in HTTP/1.1, 2, 2, 2 |
| No `alpn` on the bind line | HTTP/1.1; with `-Z` six connections |
| `alpn h2` alone, a visitor with `--http1.1` | still gets its page in HTTP/1.1, so the check of 13.2 accepts it |
| `mode tcp`, `alpn h2`, servers on port 80 | no answer: curl's error 52 |
| Lines after 0, 2, 4 seconds, then silence, `timeout server 5s` | the call ends about 9 seconds after it began |
| The same with `timeout client 5s` and a longer `timeout server` | the call is not cut |
| `server … proto h2` to `listen 8080 http2`, without encryption | works, 2, 2 on two servers. In `mode tcp` HAProxy refuses it |

## Different from the plan

- 13.2: the guess is about the versions of HTTP on both sides, because "each request is shared" is already the fix of 13.1.
- 13.3: the fix gives one backend a limit of its own. A longer limit for everything would make visitors wait for a stuck server.

## To know when changing it

- The server lines of 13.1 have no `check`. Each check there needs a TLS handshake. At half speed the checks ran out of time, and all three
  servers were taken out.
- Over HTTP/2, curl gives no error when the balancer cuts the call: the answer looks complete. Over HTTP/1.1 it gives error 18.
- The certificate is made when the scene is set up (ECDSA). It is in no file of the repository.

## Left out

- The row of visitors: here one visitor sends six requests, and curl's own output shows the connection and the version of HTTP too.
- gRPC itself: there is no gRPC program in the guest. What 13.3 says about gRPC (HTTP/2 to the servers, a status at the end of each call) comes
  from its protocol description and was not tried here.
- The pings that gRPC can send to keep a quiet connection open.
