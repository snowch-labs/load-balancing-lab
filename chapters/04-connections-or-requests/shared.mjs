// What the pages of chapter 4 share: servers that say which page they were asked for, the store, and how a check asks.
import { shop, web } from '../../configs.mjs';

const servers = ['web1', 'web2', 'web3'];
// Each server answers "PATH from NAME". page: another answer, http: more lines in nginx's http block.
export const servingPages = ({page = '$uri from $hostname\\n', http = ''} = {}) => ({
  files: Object.fromEntries(servers.map(name => [`${name}:/etc/nginx/nginx.conf`, web({page, http})])),
  setup: servers.map(name => [name, 'nginx -s reload']),
  // nginx goes on with its old file for a moment, so wait until all three have the new one.
  ready: ['lb', 'for n in 1 2 3; do curl -s 10.0.2.1$n/ready | grep -q ^/ready || exit 1; done'],
});
// Redis on inside, the store of the shop. It keeps nothing on disk and asks for no password.
export const store = ['inside', 'redis-server --port 6379 --daemonize yes --protected-mode no --save "" --dir /tmp'];
export const storePart = `
frontend store
  bind :6379
  default_backend store

backend store
  server inside 10.0.2.50:6379 check
`;
// The shop's file with only some of the web servers in the backend "servers", and more parts after it.
export const shopWith = (keep, lines, after) => shop({}, lines).split('\n').filter(line => !/^  server web/.test(line) || keep.some(name => line.includes(name))).join('\n') + after;

// One curl, so one connection, for several pages: the lines that came back. Right after a reload the old process may still
// take a connection, so it asks again for a moment until good(lines).
export async function pagesOf({on, pause}, paths, good) {
  let lines = [];
  for (let i = 0; i < 4; i++) {
    if (i) await pause(500);
    lines = (await on('visitor', `curl -s -m 5 ${paths.map(path => 'shop.example' + path).join(' ')}`)).text.trim().split('\n').filter(line => line.includes(' from web'));
    if (good(lines)) break;
  }
  return lines;
}
export const serverOf = line => /from (web\d)/.exec(line ?? '')?.[1];
export const storeAnswers = async ({on}) => (await on('visitor', 'timeout 5 redis-cli -h shop.example ping')).text.trim() === 'PONG';
export const NO_PAGES = '<p>The shop\'s pages do not come. Choose <strong>Test the file</strong> and read what it says, or choose <strong>Reset</strong>.</p>';
