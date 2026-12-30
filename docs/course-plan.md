# Course plan

Twenty-one chapters in four parts, from the first balancer to very large sites. It is for someone who can type a command in a terminal and is new to load
balancing. The owner asked for this course on 2026-12-28, instead of one on HAProxy and one on nginx, and for protocols other than web pages, both ends
(beginner and advanced), and HTTP/2.

The order is in `plan.json`. "Measured" means that it was tried in the guest before the chapter was written (see the end of
[writing-a-chapter.md](writing-a-chapter.md)). The ideas for the fix are suggestions.

## Part 1: Start here

Meet a balancer, and learn to read what the network and the servers tell you.

Optional project: **Put a shop online**. The learner brings three servers into a balancer, turns on its log and statistics to find two faulty servers, sends the photos to a server of their own, and chooses how each backend shares the work.

### 1. Before you start

| Lesson | The idea | A fault to fix |
|---|---|---|
| 1.1 An address and a port | A server is found by an address, and the program on it by a port | A request to a port where nothing listens: find the right one with ss |
| 1.2 Ask for a page | A request is a line and some headers; curl -v shows it, and the status that comes back | The request asks for a page that is not there (404): ask for the right one |
| 1.3 Read an error | Refused, no answer and a status 5xx mean different things | Three servers, three faults: say which is which, and start the one that is stopped |
| 1.4 Find an answer in the manual | A manual is for searching, not for reading through | Find in HAProxy's manual what a setting does when it is left out |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 2. More than one server

| Lesson | The idea | A fault to fix |
|---|---|---|
| 2.1 What a balancer does | Visitors connect to one address, and several servers answer | A server is not used, because the balancer does not know it |
| 2.2 Your first balancer | A frontend takes visitors, and a backend has the servers | The frontend names a backend that does not exist: read HAProxy's error |
| 2.3 Read its log | One line for each visit says who came, which server answered, and how long each part took. Try log to a file through syslogd in the guest | Find from the log which server gives errors |
| 2.4 Read its statistics | The page of statistics shows each server's state and work | Turn the page on, and find the server that gets no visits |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 3. Sharing by name

| Lesson | The idea | A fault to fix |
|---|---|---|
| 3.1 One name, several addresses | DNS can give several addresses, and visitors spread over them (measured: the order turns with each answer) | The name has only one address: add the second |
| 3.2 One address is dead | DNS does not know that a balancer is off, so some visitors wait (measured: two visits in six waited 2 to 4 s) | Take the dead address out of the name |
| 3.3 A change takes time | Everyone who asked before keeps the old answer until its TTL has passed | A move to a new address: lower the TTL first |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 4. Connections or requests

| Lesson | The idea | A fault to fix |
|---|---|---|
| 4.1 Pass on bytes | At layer 4 the balancer sees only a connection, and picks a server once for it | A page that needs a header cannot be made in TCP mode |
| 4.2 Read the request | At layer 7 it reads each request, so two requests on one connection can go to two servers | The balancer is in the wrong mode for what is asked |
| 4.3 Send a path to its own servers | Rules (acl and use_backend) send a path or a name to other servers | A rule that never matches, because it stands after a wider one |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 5. Choose a server

| Lesson | The idea | A fault to fix |
|---|---|---|
| 5.1 In turn, and by weight | Round robin, and weights for larger servers (measured: 3, 1, 1 gives 6, 2, 2) | A small server has the weight of a large one |
| 5.2 Fewest connections | With one slow server, sending visitors where the fewest are waiting serves more of them (measured: 131 against 96 in 8 s) | A slow server holds up a third of the visitors |
| 5.3 The better of two | random(2) looks at two servers and takes the less busy one (measured: 146 against 51 in 7 s, with one server slow) | Random choice of one: change it |
| 5.4 The same page from the same server | A hash of the path; when a server goes, only its pages move (consistent) | All pages move when a server goes: make the hash consistent |
| 5.5 One page that everybody wants | A hash sends one popular page to one server; hash-balance-factor spreads it (measured: 110, 0, 0 against 61, 40, 20) | Set a limit, so that one server is not overloaded |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

## Part 2: Keep it running

Notice failures, cope with too much work, and change things while visitors keep coming.

Optional project: **A release under load**. The shop prepares for a sale, puts a new version on its servers one at a time without losing a visitor, makes its spare balancer ready, and keeps a slow price service from holding up the whole shop.

### 6. Who is healthy?

| Lesson | The idea | A fault to fix |
|---|---|---|
| 6.1 A server stops | The balancer stops using a server only when a check has told it to | web3 has no check |
| 6.2 A check that asks the right question | A check that only connects does not see a server that answers with errors (measured: 500 for a third of the visitors, until the check asks for a page) | The check only connects, and a server answers 500 |
| 6.3 False alarms | A check that is too strict takes out a server that is only slow | Checks with a time limit that is too short take servers in and out |
| 6.4 Try another server | option redispatch lets a visitor whose server is gone go to another one (measured: no errors) | Visitors get 503 during the seconds before the check has found out |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 7. Too much work

| Lesson | The idea | A fault to fix |
|---|---|---|
| 7.1 A queue | With a limit for each server, more visitors wait in the balancer, and are turned away after timeout queue (measured: 18 at once, 9 answers and 9 times 503) | The queue is so short that visitors get errors while servers are free |
| 7.2 A limit for each visitor | A stick table counts requests from one address, and 429 answers those above the limit (measured) | The limit also stops normal visitors |
| 7.3 Visitors who are slow on purpose | Requests that never end take all places; timeout http-request frees them (measured: the ninth visitor waited 7.5 s, or 1.4 s) | No time limit for the request |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 8. Change the servers

| Lesson | The idea | A fault to fix |
|---|---|---|
| 8.1 Take a server out | State drain: no new visitors, and those who are there finish | A server was stopped with visitors on it: drain it first |
| 8.2 A new version for a few visitors | A small weight sends a few visitors to the new version (measured: 10, 50 and 100 % give 1, 4 and 6 of 20) | The new version has an error: send its visitors back |
| 8.3 Change the settings without a break | A reload starts a new process and lets the old one finish (measured: 800 requests, none lost) | A restart loses visitors: reload instead |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 9. When the balancer fails

| Lesson | The idea | A fault to fix |
|---|---|---|
| 9.1 A second one takes over | Two balancers share an address with VRRP (keepalived), and the second takes it when the first is gone (measured: 3 s) | The two have different router numbers, so both hold the address |
| 9.2 The program dies, the machine lives | keepalived must watch HAProxy, or the address stays with a machine that cannot answer (measured: 5 s with a check script) | No check script |
| 9.3 Both think they are in charge | When the two cannot hear each other, both hold the address. Not tried yet | A firewall drops VRRP |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 10. Measure it

| Lesson | The idea | A fault to fix |
|---|---|---|
| 10.1 The average hides the slow ones | With one slow server in three, half of the visitors wait 15 ms and a twentieth wait 0.6 s; the average says 0.23 s (measured with ab) | Find the slow server from the 95 % figure for each |
| 10.2 How much can it take? | Above a point more visitors at once only wait longer (measured: 3, 6, 12 at once give 12, 13, 13.5 a second and 0.2, 0.4, 0.9 s) | Set the limit where the servers are full |
| 10.3 How many spare servers? | The servers that are left have to carry the whole work | Three servers that need all three: how many must there be? |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 11. Failures that spread

| Lesson | The idea | A fault to fix |
|---|---|---|
| 11.1 One failure overloads the others | When one of three stops, the others get half as much again, and may fail their checks too (measured: a server went in and out). Needs care to make it show each time | A limit in front keeps the two alive |
| 11.2 Retries make it worse | With retries, 10 visitors make 40 requests to servers that already fail (measured) | Limit the retries |
| 11.3 Stop asking a server that fails | The balancer can watch the answers themselves, and take out a server after three errors (measured: 3 visitors, then none) | observe layer7 with too many errors allowed |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

## Part 3: Not every service is a web page

Balance services that keep connections open, remember their visitors or hold files.

Optional project: **One balancer for three kinds of service**. The shop moves to HTTPS and must still know who is asking, keeps baskets first by a cookie and then in Redis behind the same balancer, and keeps the long connections of its packers working when Redis gets a new primary.

### 12. HTTPS and the visitor's address

| Lesson | The idea | A fault to fix |
|---|---|---|
| 12.1 End HTTPS at the balancer | The balancer holds the certificate, and reads the requests. ECDSA only: RSA keys take 30 s here | The certificate and key are in the wrong order or file |
| 12.2 Pass it through unopened | The balancer can choose by the name in the first message (SNI) without the key | The rule reads the request, which it cannot see |
| 12.3 Who is the visitor? | The servers see the balancer's address; X-Forwarded-For tells the visitor's | A visitor who writes the header himself is believed |
| 12.4 A new certificate | A renewed certificate is used only after a reload (measured) | An expired certificate |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 13. HTTP/2 and gRPC

| Lesson | The idea | A fault to fix |
|---|---|---|
| 13.1 Many requests, one connection | HTTP/2 sends many requests on one connection, so a balancer that passes on bytes sends all to one server (measured: 6 of 6 to web1) | The balancer is in TCP mode |
| 13.2 Share the requests, not the connections | A balancer that speaks HTTP/2 shares each request (measured: 2, 2, 2) | alpn is missing, so visitors fall back to HTTP/1.1 |
| 13.3 Calls that last | gRPC uses HTTP/2 and calls that stay open. There is no gRPC program in the guest: show long answers over HTTP/2, and say what is the same for gRPC | A time limit cuts off a long call |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 14. Services that remember

| Lesson | The idea | A fault to fix |
|---|---|---|
| 14.1 Keep a visitor on one server | A cookie from the balancer brings the visitor back (measured) | A basket that empties itself: no cookie |
| 14.2 Many visitors behind one address | balance source sends a whole office to one server | Change from address to cookie |
| 14.3 Keep the memory elsewhere | When Redis holds the baskets, any server will do | A server still keeps baskets itself |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 15. Connections that stay open

| Lesson | The idea | A fault to fix |
|---|---|---|
| 15.1 One connection, many commands | With Redis one connection carries every command, so the server is chosen once (measured) | One server has all the clients after a restart of the others |
| 15.2 A new server gets no work | Connections that are open stay where they are when a server is added | Let old connections end (for example max age or shutdown sessions) |
| 15.3 A quiet connection is cut off | timeout client and timeout server end a connection that says nothing | A database client that waits loses its connection |
| 15.4 Writes to one, reads from several | Redis copies: a check finds the server that takes writes (tcp-check, role:master) | Writes go to a copy, which refuses them |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 16. Storage: S3 and NFS

| Lesson | The idea | A fault to fix |
|---|---|---|
| 16.1 A signed request | S3 signs the host name with each request, so a proxy that changes it breaks the signature (measured: nginx changes it by default). There is no S3 server in the guest: write a small one that checks the signature with openssl, for example with socat and bash | The proxy changes the name |
| 16.2 Large files | A large file passes through the balancer whole, or a redirect sends the client to the store | A limit on size or time stops the upload |
| 16.3 The file that is gone | NFS through a balancer: after a failure the client is on another server, and its new file is not there (measured) | Keep the clients on the server that has the files |
| 16.4 What storage needs | The servers have to share or copy the files; a balancer cannot do it | Choose for three kinds of files |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 17. DNS and UDP

| Lesson | The idea | A fault to fix |
|---|---|---|
| 17.1 Nothing to follow | A question over UDP has no connection, and HAProxy does not balance UDP in general; the kernel can (IPVS) | A service set to TCP |
| 17.2 Balance the name servers | Questions go to three name servers in turn (measured) | One name server has an old answer |
| 17.3 Check a service without connections | No connection means that a stopped server looks like silence. IPVS does not check: keepalived can | A name server that is off still gets questions |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

## Part 4: Large, and always changing

Balance servers that come and go, and sites that are too large for one balancer.

Optional project: **A Service by hand**. One address, 10.0.9.1, shared out by a rule in the kernel of lb: the learner gives it its servers, mends the program that keeps it up to date, keeps each person on their server with a seeded hash, and hands the job to HAProxy when one office comes from one address.

### 18. Servers that come and go

| Lesson | The idea | A fault to fix |
|---|---|---|
| 18.1 Find the servers by name | HAProxy asks DNS for its servers (server-template and resolvers; measured: a change is used in 1.5 s) | The resolver's address is wrong |
| 18.2 Servers come and go | The list grows and shrinks while visitors come | Old servers stay too long in the list |
| 18.3 What Kubernetes does | The same idea: a list of the pods that are ready, kept up to date. Say what is the same and what is not; there is no Kubernetes in the guest | A server is in the list before it is ready |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 19. Balancing inside Linux

| Lesson | The idea | A fault to fix |
|---|---|---|
| 19.1 The kernel as a balancer | IPVS shares connections inside Linux (measured: 3, 3, 3) | A server without a way back |
| 19.2 A Service by hand | nftables sends an address that no host has to one of three programs, as Kubernetes does (measured) | The rule names a port where nothing listens |
| 19.3 Nobody checks the servers | The kernel goes on sending to a server that is off (measured: a third fail) | Take it out |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 20. Very large sites

| Lesson | The idea | A fault to fix |
|---|---|---|
| 20.1 Answers that skip the balancer | With direct routing the answers go straight to the visitor (measured: 30 packets in, 0 out) | The server does not have the shared address, or answers ARP for it |
| 20.2 The same choice on every balancer | With the same hash on both, a connection lives on when the balancer is replaced (measured: 3 of 3; in turn: 0 of 3) | The two use different ways to choose |
| 20.3 Two layers | A small layer 4 balancer in front of several at layer 7. Not tried yet | One of the second layer is off |
| 20.4 Two sites | Names or routes send visitors to the nearer site, and to the other when it fails. Not tried yet; keep to what the shop can show | The spare site is not ready for the work |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

### 21. Which balancer?

| Lesson | The idea | A fault to fix |
|---|---|---|
| 21.1 The same job in nginx | The shop's balancer written for nginx, line by line | 502 from nginx: the wrong port |
| 21.2 What each one does well | The same stopped server under both: nginx tries the next one, HAProxy also checks by itself | Choose the setting that gives the same result |
| 21.3 Choose for a job | Four jobs, four choices, with reasons; name others (Envoy, cloud balancers) without teaching them | A last task that needs something the course never taught: find it in the manual |
| Task | Joins the chapter's lessons on a new case, then one question whose answer is in the manual | |

## What it does not repeat

Network Lab teaches addresses, routing, TCP and certificates in depth. This course says in a sentence what it needs of them, in chapter 1 and where it is used.

## The engine

The guest is 32-bit Debian 12 in v86, an exception to the shared rule on v64, as in Network Lab: the course has to work on a phone. The owner asked on 2026-12-28 to go
ahead with the course built this way.

## Not covered

Buying a cloud balancer step by step, running Kubernetes, content delivery networks, and tuning real hardware: the browser guest cannot show them truthfully.
