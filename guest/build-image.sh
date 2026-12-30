# Builds the one guest of the course: Debian 12 (i386), its kernel, and the programs that the lessons use, kept compressed
# in memory (SquashFS). Run by guest/build.sh in a debian:bookworm (linux/386) container: /src is guest/, /out is guest/out/.
# It writes /out/bzImage, /out/initrd.img and /out/packages.txt. It comes from Network Lab's spike/v86/guest/build-min.sh.
set -e
# DEBIAN_SNAPSHOT=YYYYMMDDTHHMMSSZ installs from snapshot.debian.org as the archive was at that time,
# so that a build can be repeated. Without it the build uses deb.debian.org as it is today.
if [ -n "${DEBIAN_SNAPSHOT:-}" ]; then
  sed -i -e "s#http://deb.debian.org/debian-security#https://snapshot.debian.org/archive/debian-security/$DEBIAN_SNAPSHOT#" \
    -e "s#http://deb.debian.org/debian#https://snapshot.debian.org/archive/debian/$DEBIAN_SNAPSHOT#" /etc/apt/sources.list.d/debian.sources
  echo 'Acquire::Check-Valid-Until "false";' > /etc/apt/apt.conf.d/99snapshot
else
  sed -i "s#http://#https://#g" /etc/apt/sources.list.d/debian.sources
fi
apt-get update -qq
export DEBIAN_FRONTEND=noninteractive
apt-get install -y -qq --no-install-recommends linux-image-686 kmod busybox-static coreutils \
  iproute2 tcpdump nftables iputils-ping procps cpio xz-utils util-linux tini \
  nginx haproxy curl openssl socat apache2-utils dnsmasq-base keepalived ipvsadm redis-server redis-tools \
  nfs-kernel-server nfs-common squashfs-tools >/dev/null
R=/min; mkdir -p $R/bin $R/lib $R/etc $R/root $R/proc $R/sys $R/dev $R/run $R/tmp $R/var/run
ln -s bin $R/sbin; ln -s . $R/usr
cp /bin/busybox $R/bin/; for a in $(/bin/busybox --list); do [ -e $R/bin/$a ] || ln -s busybox $R/bin/$a; done
# real tools (override busybox applets where both exist)
for b in dash bash ip bridge tc ss tcpdump nft ping nginx haproxy curl openssl socat ab dnsmasq keepalived ipvsadm \
  redis-server redis-cli rpc.mountd rpc.nfsd exportfs mount.nfs pkill ps free kmod date seq pgrep nsenter unshare mount umount setsid timeout tini sysctl hostname; do
  p=$(command -v $b); rm -f $R/bin/$b; cp -L $p $R/bin/$b; echo $p >> /tmp/guest-files
  ldd $p 2>/dev/null | awk '/=>/ {print $3} /ld-linux/ {print $1}' | while read l; do [ -f "$l" ] && echo "$l" >> /tmp/guest-files && cp -Ln "$l" $R/lib/ 2>/dev/null || true; done
done
mkdir -p $R/lib/i386-linux-gnu; cp -L /lib/ld-linux.so.2 $R/lib/; for l in $R/lib/*.so*; do ln -sf ../$(basename $l) $R/lib/i386-linux-gnu/; done
echo /bin/busybox /lib/ld-linux.so.2 /boot/vmlinuz-* | tr ' ' '\n' >> /tmp/guest-files
for m in modprobe insmod lsmod depmod; do rm -f $R/bin/$m; ln -s kmod $R/bin/$m; done
rm -f $R/bin/sh; ln -s dash $R/bin/sh
echo 'export PS1="\h:\w# "' > $R/root/.bashrc
printf 'export HOME=/root\n. /root/.bashrc\n' > $R/root/.profile
cp -r /usr/lib/tc $R/lib/ 2>/dev/null || true; cp -r /etc/iproute2 $R/etc/ 2>/dev/null || true
echo 'root:x:0:0:root:/root:/bin/sh' > $R/etc/passwd; echo 'root:x:0:' > $R/etc/group
printf 'hosts: files\n' > $R/etc/nsswitch.conf; printf '127.0.0.1 localhost\n' > $R/etc/hosts
# tcpdump gives up root for this user, and does not start without it
echo 'tcpdump:x:100:102::/nonexistent:/usr/sbin/nologin' >> $R/etc/passwd; echo 'tcpdump:x:102:' >> $R/etc/group
# only the kernel modules the labs need, with dependencies
K=$(ls /lib/modules); mkdir -p $R/lib/modules/$K
for m in veth bridge sch_netem sch_tbf nf_tables nft_chain_nat nft_ct nft_masq nft_nat nft_numgen nft_hash nft_limit dummy \
  ip_vs ip_vs_rr ip_vs_wrr ip_vs_lc ip_vs_sh ip_vs_mh nfsd nfs nfsv4; do
  modprobe -S $K --show-depends $m 2>/dev/null | awk '/^insmod/ {print $2}'
done | sort -u | while read f; do mkdir -p $R$(dirname $f); cp $f $R$f; done
cp /lib/modules/$K/modules.order /lib/modules/$K/modules.builtin* $R/lib/modules/$K/
depmod -b $R $K
cp /src/init $R/init; chmod +x $R/init
cp -r /src/skel $R/root/skel; cp -r /src/skel/nginx /src/skel/haproxy $R/etc/; mkdir -p $R/etc/keepalived $R/etc/lab $R/srv $R/root/skel/keepalived
mkdir -p $R/var/lib/nginx $R/var/lib/haproxy $R/var/log $R/var/lib/nfs/v4recovery $R/var/lib/nfs/rpc_pipefs $R/etc/ssl $R/lib/ssl
touch $R/var/lib/nfs/etab $R/var/lib/nfs/rmtab; ln -sf mount.nfs $R/bin/mount.nfs4; cp /etc/nginx/mime.types $R/etc/nginx/
cp /etc/ssl/openssl.cnf $R/etc/ssl/; ln -sf /etc/ssl/openssl.cnf $R/lib/ssl/openssl.cnf
cp /etc/netconfig /etc/protocols /etc/services $R/etc/
# These files are in the guest too, so their packages are in packages.txt (below).
echo /etc/netconfig /etc/protocols /etc/services /etc/nginx/mime.types /etc/ssl/openssl.cnf /etc/iproute2/rt_tables | tr ' ' '\n' >> /tmp/guest-files
printf 'hosts: files dns\n' > $R/etc/nsswitch.conf
printf 'www-data:x:33:33::/var/www:/usr/sbin/nologin\nhaproxy:x:103:103::/var/lib/haproxy:/usr/sbin/nologin\nnobody:x:65534:65534::/nonexistent:/usr/sbin/nologin\n' >> $R/etc/passwd
printf 'www-data:x:33:\nhaproxy:x:103:\nnogroup:x:65534:\n' >> $R/etc/group
mkdir -p $R/root/scn; cp -r /src/out/scn/. $R/root/scn/; cp /src/bin/* $R/bin/
# gcc is not in the guest, but newseed is linked statically: it holds parts of libc.a (libc6-dev, GNU LGPL) and of
# libgcc (libgcc-12-dev), so their packages are in packages.txt. newseed.c is the course's own (MIT).
apt-get install -y -qq --no-install-recommends gcc libc6-dev >/dev/null; gcc -Os -static -s -o $R/bin/newseed /src/newseed.c
gcc -print-file-name=libc.a >> /tmp/guest-files; gcc -print-libgcc-file-name >> /tmp/guest-files
# The Debian packages whose files are now in the guest, with their versions.
# Each line: binary package, its version, its source package, the source version.
{
  echo "# The Debian packages whose files are in the guest. Each line: binary package, its version, its source"
  echo "# package, the source version. Written by guest/build-image.sh in the same build as the guest"
  echo "# image (initrd.img and bzImage), from these archives (the Date of each archive's InRelease file):"
  for f in /var/lib/apt/lists/*_InRelease; do
    echo "#   $(basename "$f" _InRelease | sed 's#_dists_# #; s#_#/#g'): $(sed -n 's/^Date: //p' "$f")"
  done
  echo "# Base image: debian:bookworm (linux/386), Debian $(cat /etc/debian_version)."
  echo "# Built at $(date -u +%Y%m%dT%H%M%SZ)${DEBIAN_SNAPSHOT:+, from snapshot.debian.org at $DEBIAN_SNAPSHOT}. To repeat the build, run it with"
  echo "# DEBIAN_SNAPSHOT set to a snapshot.debian.org time that has all the archive dates above, such as the"
  echo "# build time. Each source package is at https://snapshot.debian.org/package/SOURCE/VERSION/"
  echo "# The kernel's image is from Debian's linux-signed-i386, which holds only its signatures and packaging. Its source"
  echo "# is the package linux that the image names in Built-Using, so its line names that."
} > /out/packages.txt
sort -u /tmp/guest-files | while read f; do
  for g in "$f" "$(readlink -f "$f")" "${f#/usr}" "/usr$f"; do dpkg -S "$g" 2>/dev/null && break; done
done | cut -d: -f1 | tr ', ' '\n\n' | grep -v '^$' | sort -u |
  xargs dpkg-query -W -f='${Package} ${Version} ${source:Package} ${source:Version} ${Built-Using}\n' |
  sed -E 's/^([^ ]+ [^ ]+) linux-signed-[^ ]+ [^ ]+ linux \(= ([^)]+)\).*$/\1 linux \2/; s/^([^ ]+ [^ ]+ [^ ]+ [^ ]+) .*$/\1/' |
  sort >> /out/packages.txt
# The image: a small first system mounts root.sqfs with a layer in memory above it, and starts /init from there.
Q=/sq; mkdir -p $Q/bin $Q/m $Q/proc $Q/dev $Q/low $Q/up $Q/new; cp /bin/busybox $Q/bin/
mksquashfs $R $Q/root.sqfs -comp zstd -Xcompression-level 19 -b 131072 -noappend -quiet -no-progress
n=10; for m in loop squashfs overlay; do modprobe -S $K --show-depends $m | awk '/^insmod/ {print $2}'; done | awk '!s[$0]++' > /tmp/mods
while read f; do cp $f $Q/m/$n-$(basename $f); n=$((n + 1)); done < /tmp/mods
cat > $Q/init <<'I'
#!/bin/busybox sh
b=/bin/busybox
$b mount -t proc proc /proc; $b mount -t devtmpfs dev /dev
for f in /m/*; do $b insmod $f; done
$b mknod /dev/loop0 b 7 0 2>/dev/null
$b losetup -r /dev/loop0 /root.sqfs && $b mount -t squashfs -o ro /dev/loop0 /low
$b mount -t tmpfs -o size=60m tmpfs /up; $b mkdir /up/u /up/w
$b mount -t overlay -o lowerdir=/low,upperdir=/up/u,workdir=/up/w overlay /new
$b umount /proc; $b umount /dev
exec $b switch_root /new /init
I
chmod +x $Q/init; (cd $Q && find . | cpio -o -H newc --quiet | xz --check=crc32 --lzma2=preset=1,dict=1MiB) > /out/initrd.img
cp /boot/vmlinuz-* /out/bzImage; ls -la /out
