# Notes on chapter 18

Tried in the guest on 2026-12-28 and 29: HAProxy 2.6.12, dnsmasq 2.90, nginx 1.22.1, curl 7.88.1.

## What was measured

- **Three addresses, five places:** three places are `UP`, two are `MAINT (resolution)`. The order of the addresses in the places differs from run to run.
- **Three addresses, two places:** two servers are used, and the third gets no visitor.
- **A changed list** (`sed` and a HUP for dnsmasq): the new server was up after 0.4 to 1.9 s. The old one left at once without `hold obsolete`, after
  4.7 s with 5 s, and after 9.8 s with 10 s.
- **`hold obsolete` and A records:** the manual says that it "applies to SRV records". In the guest it also works for A records, as above. The manual gives no
  default; without the line, the old server left at the next answer.
- **40 addresses:** without `accepted_payload_size`, all 40 places stayed empty, and `show resolvers` counted the answers as `truncated`. With 4096, and with 1232, all
  40 were up. This is the question of the task. The manual gives 512 as the value when nothing is set.
- **A name server that stops:** the servers stayed for 30 s, then all were gone. Left out: it would be a second idea in 18.2.
- **A reload** lost no visitor in 40, although the new process begins without addresses.
- **web3 with ten seconds of loading:** nobody got an error, and web3 got its first visitor one to two seconds after it was ready.

## Choices

- 18.1: the plan's fault, a wrong address of the name server, is a name server that moved to inside. So the example's line does not fix it.
- 18.2: one change shows both sides, a server that joins and one that leaves. The example has a hold time of 10 s and the part to fix asks for 3 s, so the
  example's line does not pass. Check allows 7 s, for the name server and the balancer. At half speed a wait of 10 s
  ended 9.7 to 11.2 s after the change began, and the command for the change took up to 1.6 s of it, so the clock starts before the command. It asks the balancer
  how long web1 stays, not the visitors: on GitHub's slower machine, no visitor happened to come to web1 between 8 and 10 s, and a wrong answer passed. A reload forgets the old addresses, so any value looks
  right after it: Check therefore puts web1 on the list and takes it off again, and the text says so.
- 18.3: a shell script on dns has the part of Kubernetes' readiness probes and EndpointSlices. The learner edits this script, not HAProxy's file. dns gets a route to
  the web servers for it. The page name stands on a line of its own, so that it is in view on a phone.
- In the part to fix of 18.3, web3 goes on loading until Check lets it finish. So the learner has time to look.

## Claims about Kubernetes

Checked in the source of its documentation (kubernetes/website, main, 2026-12-28): `concepts/workloads/pods/probes` (the kubelet runs probes; after a failed readiness probe the
pod's address is removed from the EndpointSlices), `concepts/services-networking/endpoint-slices`, and `reference/networking/virtual-ips` (kube-proxy watches Services and
EndpointSlices, and sets rules on each node, unless the cluster uses something else in its place). None of it was run.

## Not sure of

- Whether learners who are new to the shell can read the list keeper. The text explains its first line, the line with `curl` and the last lines, not each option of `cmp`.
- 18.3 speaks of pods without saying more of what a pod is (it can hold several containers).
