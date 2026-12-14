import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApiRequest } from './lib/backend.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;
const PORT = Number(process.env.PORT || 8080);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function serveStatic(req, res, reqPath) {
  let cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  if (cleanPath === '/ring-sizer' || cleanPath === '/ring-sizer/') {
    cleanPath = '/ring-sizer/index.html';
  }

  const normalized = path.posix.normalize(cleanPath);
  if (normalized.includes('..')) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  if (
    normalized.startsWith('/data') ||
    normalized.startsWith('/tests') ||
    normalized.startsWith('/lib') ||
    normalized.startsWith('/api') ||
    normalized.endsWith('.sqlite') ||
    normalized.endsWith('.php') ||
    normalized.endsWith('.mjs') ||
    normalized.endsWith('.bat') ||
    path.basename(normalized).startsWith('.')
  ) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  let filePath = path.join(ROOT_DIR, normalized);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (!path.extname(filePath) && fs.existsSync(filePath + '.html')) {
      filePath = filePath + '.html';
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
  }

  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const etag = `W/"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
  const cacheControl = ext === '.html' ? 'no-cache' : 'public, max-age=3600';

  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cacheControl });
    return res.end();
  }

  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    ETag: etag,
    'Cache-Control': cacheControl
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  if (url.pathname.startsWith('/api/')) {
    await handleApiRequest(req, res);
  } else {
    serveStatic(req, res, decodeURIComponent(url.pathname));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`INARA server running at http://127.0.0.1:${PORT}`);
});
