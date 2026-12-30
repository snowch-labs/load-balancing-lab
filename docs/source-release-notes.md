The source of the programs that https://snowch-labs.github.io/load-balancing-lab/ serves: every Debian package in its
emulated machine, SeaBIOS, v86 and the course's own build scripts. That covers every part whose licence asks for its
source (GPL, LGPL, MPL and the like). The parts that sources.json lists with no file here (Rust's standard library,
compiler_builtins with its libm, and two crates inside v86.wasm) are under licences that do not ask for it.

load-balancing-lab-609e2fb-build.tar holds guest/packages.txt as the build wrote it at commit 609e2fb, before it was
corrected by hand; the corrected list, which names the kernel's source package linux 6.1.195-1 and five more packages, is
guest/packages.txt at commit b6af3cd34c86ce92d3ac5010db9c8b43cb6739fc:
https://github.com/snowch-labs/load-balancing-lab/blob/b6af3cd34c86ce92d3ac5010db9c8b43cb6739fc/guest/packages.txt

Each file is pinned by its SHA-256 and size in sources.json in this repository, which says, for each binary the site
serves, each part's licence, which of these files is its source, and how that source was verified. SOURCE.txt beside
the binaries on the site (https://snowch-labs.github.io/load-balancing-lab/machine/SOURCE.txt) lists the same files.
Each debian-source_*.tar holds one Debian source package, unchanged, in one folder: unpack it and run dpkg-source -x
on its .dsc, which checks its files.

The files of this release are never replaced or deleted (shared's licence compliance policy).
This is engineering towards the shared licensing policy, not a legal opinion.

To report a missing source or a licence problem:
  - Report a concern or missing source, in private, by the route that shared's licence policy gives:
    https://github.com/snowch-labs/course-and-lab-shared/blob/main/docs/licence-compliance-and-remediation.md#report-a-concern
  - for a problem that is not sensitive, such as a broken link, open an issue (issues are public):
    https://github.com/snowch-labs/load-balancing-lab/issues/new
