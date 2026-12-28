/* newseed: reads 32 bytes from standard input, gives them to the kernel's random numbers as new entropy, and makes it use
   them at once. A guest restored from a saved state would otherwise repeat its random numbers, and so its private keys. */
#include <fcntl.h>
#include <linux/random.h>
#include <string.h>
#include <sys/ioctl.h>
#include <unistd.h>
int main(void) {
  struct { int entropy_count, buf_size; unsigned char buf[32]; } seed = {256, 32, {0}};
  int fd = open("/dev/urandom", O_RDWR);
  if (fd < 0 || read(0, seed.buf, 32) != 32) return 1;
  return ioctl(fd, RNDADDENTROPY, &seed) || ioctl(fd, RNDRESEEDCRNG) ? 1 : 0;
}
