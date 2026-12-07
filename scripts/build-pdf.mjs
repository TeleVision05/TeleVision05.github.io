// Prints dist/portfolio/index.html to dist/portfolio.pdf with headless Chrome.
//
// Runs after `astro build` (see the build script in package.json), so the PDF is rebuilt
// from the current project collection on every deploy. It serves dist/ on a local port,
// because the page loads its fonts and images from root paths that file:// cannot resolve.
// Set CHROME_PATH to use a specific browser binary.
import { execFile, spawnSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';

// Async on purpose: a sync call would block the event loop, and with it the server Chrome reads from.
const run = promisify(execFile);

const DIST = path.resolve('dist');
const PAGE = '/portfolio/';
const OUT = path.join(DIST, 'portfolio.pdf');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ];
  for (const c of candidates) if (c && existsSync(c)) return c;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const found = spawnSync('which', [name], { encoding: 'utf8' });
    if (found.status === 0 && found.stdout.trim()) return found.stdout.trim();
  }
  return null;
}

function serve(root) {
  const server = createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(root, urlPath);
    if (!file.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
    });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const chrome = findChrome();
if (!chrome) {
  console.error('build-pdf: no Chrome or Chromium found. Install one or set CHROME_PATH.');
  process.exit(1);
}
if (!existsSync(path.join(DIST, PAGE, 'index.html'))) {
  console.error(`build-pdf: ${PAGE} was not built. Run astro build first.`);
  process.exit(1);
}

const server = await serve(DIST);
const { port } = server.address();
try {
  await run(
    chrome,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--no-first-run',
      '--hide-scrollbars',
      '--no-pdf-header-footer',
      // Gives web fonts and images time to arrive before the page is printed.
      '--virtual-time-budget=10000',
      `--print-to-pdf=${OUT}`,
      `http://127.0.0.1:${port}${PAGE}`,
    ],
    { timeout: 120_000 },
  );
} finally {
  server.close();
}

if (!existsSync(OUT) || statSync(OUT).size < 10_000) {
  console.error('build-pdf: Chrome did not produce a usable PDF.');
  process.exit(1);
}
console.log(
  `build-pdf: wrote ${path.relative(process.cwd(), OUT)} (${Math.round(statSync(OUT).size / 1024)} KB)`,
);
