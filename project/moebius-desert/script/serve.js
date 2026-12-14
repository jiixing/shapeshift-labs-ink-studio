// serve.js - tiny static server for the moebius-desert viewer.
//
//   node project/moebius-desert/script/serve.js
//   open http://localhost:5557/project/moebius-desert/viewer.html
//
// It serves the repository root and generates the browser toolkit bundle
// (/ink-studio.browser.js) in memory on first request, so the 15 MB bundle
// never has to be committed. Set PORT to change the port.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..', '..');
const port = Number(process.env.PORT) || 5557;

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream'
};

let bundle;
const toolkitBundle = () => {
  if (bundle === undefined) bundle = require(root).bundle();
  return bundle;
};

http.createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');

  if (pathname === '/ink-studio.browser.js') {
    response.writeHead(200, { 'Content-Type': types['.js'] });
    response.end(toolkitBundle());
    return;
  }

  const file = path.resolve(root, '.' + decodeURIComponent(pathname));
  if (file !== root && !file.startsWith(root + path.sep)) {
    response.writeHead(403).end('forbidden');
    return;
  }

  fs.readFile(file, (error, data) => {
    if (error) {
      response.writeHead(404).end('not found');
      return;
    }
    response.writeHead(200, { 'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    response.end(data);
  });
}).listen(port, () => {
  console.log(`http://localhost:${port}/project/moebius-desert/viewer.html`);
});
