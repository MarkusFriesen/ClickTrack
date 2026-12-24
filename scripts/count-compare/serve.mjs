// Serves the before/after listening page of the count-in voice (this folder only). Not part of the app.
//
//   node scripts/count-compare/serve.mjs [--lan] [port]      then open http://localhost:4173
//
// The page also opens straight from disk (index.html); this is for listening on another device:
// with --lan it is reachable from the phone in the same Wi-Fi at http://<this computer's address>:4173.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2),
  lan = args.includes('--lan');
const port = Number(args.find((a) => /^\d+$/.test(a)) ?? 4173);
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/data.js': ['data.js', 'text/javascript; charset=utf-8'],
};

http
  .createServer((req, res) => {
    const file = FILES[new URL(req.url, 'http://x').pathname];
    if (!file || !fs.existsSync(path.join(here, file[0]))) {
      res.writeHead(404).end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': file[1], 'cache-control': 'no-store' });
    fs.createReadStream(path.join(here, file[0])).pipe(res);
  })
  .listen(port, lan ? '0.0.0.0' : '127.0.0.1', () =>
    console.log(`count-compare: http://localhost:${port}${lan ? ' (also from other devices in this network)' : ''}`),
  );
