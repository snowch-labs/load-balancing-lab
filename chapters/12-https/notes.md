# Notes on chapter 12

Tried in the guest on 2026-12-28 and 29, with HAProxy 2.6.12, nginx 1.22.1, curl 7.88.1 and OpenSSL 3.0.

## What was tried and measured

- **Certificates.** The guest makes them when a scene is set up (`shared.mjs`): an authority of the lab's own and one or two certificates,
  with ECDSA keys. Making the authority and one certificate took 4 s. No key is in the repository.
- **HTTPS visitors.** One visit by `curl` takes 0.3 to 1.2 s in the guest, and more on a slow machine. The usual script speaks plain HTTP only, so
  `shared.mjs` has one of its own. It names the kind of error in the place of the status: "error with the certificate".
- **Order in the file.** HAProxy takes the key before the certificate as well as after it. The plan's fault, "in the wrong order", is
  no fault, so 12.1 uses a file without the key ("No Private Key found").
- **SNI.** The two `tcp-request` lines are needed: without them the rule on `req.ssl_sni` never matched. A rule on `req.hdr(host)` in TCP mode
  passes HAProxy's own test without a warning, and never matches.
- **The forged header.** nginx uses the first `X-Real-IP` of a request, so a forged one wins over the one that `add-header` puts after it. With
  `X-Forwarded-For` and `option forwardfor`, nginx joins both: `10.0.1.53, 10.0.1.10`.
- **A renewed certificate.** After the copy all visitors still get the expired one, until a reload.
- **The redirect loop** in the task: curl stops after 5 redirects (its error 47).

## Choices

- 12.3 uses plain HTTP. The idea is the same, and visitors come faster.
- The fix in 12.3 is about `X-Real-IP` with `add-header`, so that the example's line is not the answer.
- The visitors in the example of 12.2 all ask for `pay.example`, so that the first message always has that name.
- The guest's clock starts at the time of its saved state. The expired certificate ended one day before that, and the text names no date.
- The host `dns` plays the machine of the staff in 12.3, because it is the only other one on the visitors' network that is free.

## Left out

- `option forwardfor`, the PROXY protocol, encryption towards the web servers (`ssl` on a `server` line), a redirect from port 80, and changing a
  certificate through HAProxy's socket without a reload.

## Not sure

- Whether 12.3 asks too much at its end: the difference between `set-header` and `add-header` is told, and not run, before the fix.
- Encrypted Client Hello is named in 12.2 and cannot be shown in the guest.
