# Notes on chapter 17

Tried in the guest on 2026-12-28 and 29: IPVS and HAProxy 2.6.12 on lb, dnsmasq 2.90 on web1 to web3, BusyBox `nslookup` on visitor.

## What was measured

| What | Result |
|---|---|
| HAProxy with `mode tcp` on port 53, a question over UDP | "Connection refused" twice, then the end after 5.1 s. `ss -lntu` shows port 53 for TCP only |
| IPVS with a service over TCP (`-t`), a question over UDP | The same |
| IPVS with `-u`, `rr`, `-m` | web3, web2, web1 in turn, 70 to 130 ms each |
| Six questions from one port | One entry in IPVS, and all to one server. An entry stays for 300 s after the last packet |
| dnsmasq stopped on web2 | IPVS still sends every third question there; it is refused |
| dnsmasq hanging (`kill -STOP`), or web2's cable out | IPVS still sends every third question there; silence |
| keepalived, `DNS_CHECK`, `delay_loop` 2, one retry after 1 s | A stopped or a hanging server leaves the list after 3 to 5 s, and comes back after 1 to 3 s |
| keepalived, `UDP_CHECK` | A hanging server stays in the list (watched for 13 s) |
| keepalived, `UDP_CHECK` with `require_reply` | All three servers go: dnsmasq does not reply to a packet that is not a question |
| keepalived, `TCP_CHECK` | A hanging server stays in the list, because the kernel still accepts connections |
| `DNS_CHECK` for a name that the servers do not know, or without `type A` (it then asks for SOA) | All servers go |
| keepalived, a reload (`HUP`) at once after its start | One in seven was lost, and the old checks went on. A second reload worked. After a wait of 0.5 s or 2 s none of 14 was lost, so the scenes wait 2 s |

## Choices

- Lesson 3 makes the program hang. It does not take the whole host off the network: then Linux on lb gets no ARP answer, and by the manual a `UDP_CHECK` with a
  `connect_timeout` of 4 s or more notices that. A hanging program is silent in every case.
- Lesson 3's fix has two name servers, so that a learner on a phone changes two parts of the file and not three. Check makes web1 hang for some
  seconds as well, to see that its check works too.
- In lesson 1's fix the IPVS commands stand in a small script, `/etc/lab/share.sh`, so that nobody has to type four long commands. `ipvsadm -R` with a
  file of rules was tried first: it ends with 0 even after mistakes.
- The plan had "a service set to TCP", "one name server has an old answer" and "a name server that is off still gets questions" as faults. The first two are used. In the
  second, the file is right and the program has not read it, because the example already changes a file. The third is now the example of lesson 3, and its fix is a check that takes silence as healthy.
- The visitors are a script of the chapter (`shared.mjs`). They wait 2 s for an answer and do not ask twice. `nslookup` without options waits 5 s.

## Left out

- One-packet scheduling (`-o`): it did not work with NAT.
- DNS over TCP: a real name server needs it too. Lesson 1 says so in one sentence.

## Not sure

- The links to the manuals on manpages.debian.org and thekelleys.org.uk could not be opened from where this was written. The text of the manuals was read from the Debian packages.
- keepalived's `UDP_CHECK` was tried only with dnsmasq.
- The prose was reviewed by hand against the shared guide's humanisation questions; the `humanizer` skill was not available.
