# Notes for chapter 11

## What was tried in the guest

**11.1.** In the first tries nginx refused what was over the limit (`limit_req` with `nodelay`), so a health check failed only when it happened to come right after a visitor.
Now the requests over the limit wait in line at the server (`limit_req` with a burst, without `nodelay`), and so do the health checks. When a server gets more than it can answer, its line only
grows, until every check waits longer than its two seconds. That does not depend on chance.

- Each server answers 25 requests in ten seconds. 55 visitors come, and each server gets 5 checks. That is about 23 for each of three servers, and 33 for each of two.
- web2 stops, and after 15 to 26 seconds web1 and web3 are out too. `rise 4` keeps them out for about eight seconds, so that the visitors see it. Then it starts again.
- The same happened with the processor slowed to half.
- The usual visitors come one after another, so slow servers get fewer of them and nothing breaks. `shared.mjs` has visitors at a steady rate. The first version started a shell for each visitor, which
  took most of the guest's time at five a second. The one here is a single process.
- `maxconn` 2, 3 and 4 were tried, and keep both servers in use. With 5 the wait would be just about two seconds (5 requests at 2.5 a second). That was calculated and not tried.
- `option redispatch 1` is in the file so that nobody gets an error only because web2 has stopped. Without it, about three visitors wait three seconds and get 503 before the real failure.

- The first check only watched the usual visitors for 26 seconds. At half speed it once accepted `maxconn 20`, because the visitors came too slowly. Now it also sends 40 visitors at once. The lines of two
  servers without a low limit are then about eight seconds long, whatever the speed of the device.

**11.2.** `retries 3` with `retry-on 503`: ten visitors, 40 requests, each time (16, 12 and 12). nginx's logs and HAProxy's `stot` agree. `retries 10` gives 110, and `retries 1` gives 20.

**11.3.** Exactly three visitors got the error 500. Then web2 was out, and it stayed out because its slow checks failed too. A good answer sets the count of errors back.

**Task.** Watching the answers takes web2 out, and then web1 and web3 collapse as in 11.1. So the file needs both. The check asks for `/health`, which still works on web2, and `rise 15` keeps web2 out for
30 seconds at a time. A check that asks for `/` instead of `/health` passes as well. The answer from the manual is `slowstart` (section 5.2, read in Debian's haproxy-doc 2.6.12).

## What is different from the plan

- 11.1: the limit is not in front (`rate-limit sessions`) but for each server (`maxconn`). HAProxy's manual says of it that it can save fragile servers from going down under extreme loads.
- 11.3: the plan's fault was a limit of errors that is too high. Here it is too low, so one broken page takes out every server. That fits a chapter on failures that spread.
- The task does not use retries.

## Not sure

- On a phone much slower than the ones that the tests imitate, the visitors may come more slowly than 55 in ten seconds. Then the collapse takes longer, or the page calls the run unusual.
- In 11.1 and the task, Check can need up to a minute, when a server is still out from before the last reload.
- The three servers of 11.2 are set to answer 503. They are not really overloaded.
