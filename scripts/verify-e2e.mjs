import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const artifactDir = path.join(rootDir, '.playwright-artifacts');
const BASE_PREFIX = '/localpdf-studio';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const reqUrl = (req.url || '/').split('?')[0];
      if (reqUrl === '/' || reqUrl === BASE_PREFIX) {
        res.writeHead(302, { Location: `${BASE_PREFIX}/` });
        res.end();
        return;
      }
      const relative = reqUrl.startsWith(BASE_PREFIX) ? reqUrl.slice(BASE_PREFIX.length) : reqUrl;
      const safePath = path.normalize(relative).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(distDir, safePath === '/' || safePath === '' ? 'index.html' : safePath);
      try {
        const info = await stat(filePath);
        if (info.isDirectory()) filePath = path.join(filePath, 'index.html');
        const content = await readFile(filePath);
        const ext = path.extname(filePath);
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(content);
      } catch {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}${BASE_PREFIX}/` });
    });
  });
}

async function launchBrowser() {
  const candidates = [
    { channel: 'chrome', headless: true },
    { channel: 'msedge', headless: true },
  ];
  for (const opts of candidates) {
    try {
      return await chromium.launch(opts);
    } catch {
      // Try next browser channel
    }
  }
  throw new Error('Could not launch system Chrome or Edge via playwright-core');
}

async function main() {
  mkdirSync(artifactDir, { recursive: true });
  const targetUrl = process.env.E2E_URL || null;
  let server = null;
  let url = targetUrl;

  if (!url) {
    const started = await startStaticServer();
    server = started.server;
    url = started.url;
  }

  const browser = await launchBrowser();
  const errors = [];
  const externalRequests = [];

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => {
      errors.push(`pageerror: ${err.message}`);
    });
    page.on('request', (req) => {
      const reqUrl = req.url();
      if (!reqUrl.startsWith(new URL(url).origin) && !reqUrl.startsWith('data:') && !reqUrl.startsWith('blob:')) {
        externalRequests.push(reqUrl);
      }
    });

    console.log(`Navigating to ${url}`);
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');

    // 1. Watermark tool: load synthetic ID card sample + verify canvas rendered
    await page.getByRole('button', { name: '载入示例身份证样张' }).click();
    await page.waitForSelector('canvas[aria-label="防盗水印实时预览"]');
    await page.getByRole('button', { name: '租房合同' }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(artifactDir, '01-watermark.png'), fullPage: false });

    // 2. PDF Toolbox: generate sample PDFs in merge, split, rotate
    await page.getByRole('button', { name: 'PDF 工具箱' }).click();
    await page.getByRole('button', { name: '生成 2 份示例 PDF' }).click();
    await page.waitForSelector('text=共 2 份文件 · 8 页');
    await page.screenshot({ path: path.join(artifactDir, '02-pdf-merge.png'), fullPage: false });

    await page.getByRole('button', { name: '拆分 / 提取页' }).click();
    await page.getByRole('button', { name: '生成 4 页示例 PDF' }).first().click();
    await page.waitForSelector('text=共 4 页');
    await page.getByLabel('页码范围').fill('1, 3-4');
    await page.getByRole('button', { name: '按范围勾选' }).click();
    await page.waitForSelector('text=已按范围选中 3 页');

    await page.getByRole('button', { name: '旋转与重排' }).click();
    await page.getByRole('button', { name: '全部右旋' }).click();
    await page.waitForSelector('text=90°');
    await page.waitForTimeout(200);

    // 3. Image Compressor: generate high-res photo and verify WebP compression result
    await page.getByRole('button', { name: '图片压缩转换' }).click();
    await page.getByRole('button', { name: '生成示例高清图体验' }).click();
    await page.waitForSelector('text=队列 1 张');
    await page.waitForSelector('text=webp', { timeout: 10000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(artifactDir, '03-compressor.png'), fullPage: false });

    // 4. ID Photo tool: load sample portrait, switch to red background, preview 6-inch print sheet
    await page.getByRole('button', { name: '证件照换底' }).click();
    await page.getByRole('button', { name: '载入示例人像体验' }).click();
    await page.waitForSelector('canvas[aria-label="证件照换底预览"]');
    await page.getByRole('button', { name: '证件红' }).click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(artifactDir, '04-idphoto-single.png'), fullPage: false });

    await page.getByRole('button', { name: '6寸冲印排版' }).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(artifactDir, '05-idphoto-sheet6.png'), fullPage: false });

    // 5. Pro Modal links check
    await page.getByRole('button', { name: '升级 Pro' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const aifadianHref = await dialog.getByRole('link', { name: /爱发电赞助买断/ }).getAttribute('href');
    const xianyuHref = await dialog.getByRole('link', { name: /闲鱼担保直拍/ }).getAttribute('href');
    if (aifadianHref !== 'https://ifdian.net/item/b330d68c04ca11f2833e525400c8052f') {
      throw new Error(`Unexpected Aifadian link: ${aifadianHref}`);
    }
    if (xianyuHref !== 'https://www.goofish.com/item?id=1110698019365') {
      throw new Error(`Unexpected Xianyu link: ${xianyuHref}`);
    }
    await page.screenshot({ path: path.join(artifactDir, '06-pro-modal.png'), fullPage: false });

    // Close modal and check MoCard backlink
    await page.getByRole('button', { name: '关闭弹窗' }).click();
    const mocardHref = await page.getByRole('link', { name: /MoCard/ }).getAttribute('href');
    if (mocardHref !== 'https://2455418937wang-coder.github.io/mocard/') {
      throw new Error(`Unexpected MoCard link: ${mocardHref}`);
    }

    // Check mobile viewport overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(artifactDir, '07-mobile.png'), fullPage: false });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    if (overflow) {
      throw new Error('Horizontal overflow detected at 390px mobile viewport');
    }

    if (externalRequests.length > 0) {
      throw new Error(`Unexpected external network requests detected: ${externalRequests.join(', ')}`);
    }
    if (errors.length > 0) {
      throw new Error(`Runtime errors detected:\n${errors.join('\n')}`);
    }

    console.log('E2E PASS: All 4 tools, Pro modal, links, mobile layout, zero external requests, zero console/page errors.');
  } finally {
    await browser.close();
    if (server) server.close();
  }
}

main().catch((err) => {
  console.error('E2E FAIL:', err);
  process.exit(1);
});
