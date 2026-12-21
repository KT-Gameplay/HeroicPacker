import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { chromium } from './runtime/node_modules/playwright/index.mjs';

const root = process.cwd();
const inputFolder = path.resolve(root, process.env.INPUT_FOLDER || 'assets');
const outputDir = path.join(root, 'optimized-output');
const distDir = path.join(root, 'dist');
const port = 4173;

function assertInsideRoot(target) {
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Input folder must be a subfolder of the repository: ${target}`);
  }
}

async function walk(dir, base = dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const full = path.join(dir, entry.name);

    if (entry.isSymbolicLink()) continue;

    if (entry.isDirectory()) {
      files.push(...await walk(full, base));
    } else if (entry.isFile()) {
      files.push({
        relative: path.relative(base, full),
        buffer: await fs.readFile(full)
      });
    }
  }

  return files;
}

assertInsideRoot(inputFolder);

const stat = await fs.stat(inputFolder).catch(() => null);

if (!stat?.isDirectory()) {
  throw new Error(`Folder does not exist: ${process.env.INPUT_FOLDER}`);
}

const inputFiles = await walk(inputFolder);

if (!inputFiles.length) {
  throw new Error(`No files found in ${process.env.INPUT_FOLDER}`);
}

// Create a real staging directory for Playwright's webkitdirectory input.
const stagingParent = await fs.mkdtemp(
  path.join(os.tmpdir(), 'heroic-packer-bulk-')
);

const stagingFolder = path.join(
  stagingParent,
  path.basename(inputFolder)
);

await fs.mkdir(stagingFolder, { recursive: true });

for (const file of inputFiles) {
  const destination = path.join(stagingFolder, file.relative);

  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, file.buffer);
}

await fs.rm(outputDir, { recursive: true, force: true });
await fs.mkdir(outputDir, { recursive: true });

const server = await import('node:http');

const httpServer = server.createServer(async (req, res) => {
  try {
    const requested = decodeURIComponent(
      new URL(req.url, `http://localhost:${port}`).pathname
    );

    const filePath = path.resolve(
      distDir,
      `.${requested === '/' ? '/index.html' : requested}`
    );

    if (!filePath.startsWith(distDir + path.sep)) {
      throw new Error('Invalid path');
    }

    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath);

    const types = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.png': 'image/png',
      '.wasm': 'application/wasm',
      '.svg': 'image/svg+xml'
    };

    res.writeHead(200, {
      'Content-Type': types[ext] || 'application/octet-stream'
    });

    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise(resolve =>
  httpServer.listen(port, '127.0.0.1', resolve)
);

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox']
});

try {
  const context = await browser.newContext({
    acceptDownloads: true
  });

  const page = await context.newPage();

  const packOptions = {
    fileName: 'texture',
    textureFormat: 'png',
    removeFileExtension: true,
    prependFolderName: true,
    scale: 1,
    filter: 'none',
    exporter: 'Sparrow',
    fitToSize: false,
    tightPack: false,
    base64Export: false,

    width: Number(process.env.ATLAS_WIDTH) || 8192,
    height: Number(process.env.ATLAS_HEIGHT) || 8192,

    fixedSize: false,
    powerOfTwo: false,
    spritePadding: 3,
    borderPadding: 1,

    allowRotation: process.env.ALLOW_ROTATION === 'true',
    allowTrim: process.env.ALLOW_TRIMMING === 'true',
    trimMode: 'trim',

    optimizePNG: process.env.OPTIMIZE_PNG === 'true',

    characterFile: 'none',
    modLayout: false,
    alphaThreshold: 0,
    detectIdentical: true,
    sortExportedRows: true,
    repackUpdateFileName: true,
    statsSI: 1024,

    packer: process.env.PACKER || 'OptimalPacker'
  };

  await page.addInitScript(options => {
    localStorage.setItem(
      't-packer-pack-options',
      JSON.stringify(options)
    );

    localStorage.setItem('t-packer-language', 'en');
  }, packOptions);

  const errors = [];

  page.on('pageerror', error => errors.push(error.message));

  await page.goto(`http://127.0.0.1:${port}`, {
    waitUntil: 'networkidle'
  });

  await page.getByText('TOOLS', { exact: false }).first().click();

  await page.getByText('Bulk optimize', {
    exact: true
  }).click();

  const folderInput = page.locator(
    '.bulk-overlay input[type="file"]'
  ).nth(1);

  // IMPORTANT: Pass a directory path, not an array of files.
  await folderInput.setInputFiles(stagingFolder);

  await page.waitForFunction(() => {
    const status =
      document.querySelector('.bulk-status')?.textContent || '';

    return !status.includes('Reading files');
  }, null, { timeout: 120000 });

  const status = await page.locator('.bulk-status').innerText();

  console.log(`Bulk plan: ${status}`);

  const downloadPromise = page.waitForEvent('download', {
    timeout: 55 * 60 * 1000
  });

  await page.locator('.bulk-footer .btn').first().click();

  await page.waitForFunction(() => {
    const status =
      document.querySelector('.bulk-status')?.textContent || '';

    return status.startsWith('Done:') ||
      status.toLowerCase().includes('error');
  }, null, { timeout: 55 * 60 * 1000 });

  const finalStatus = await page.locator('.bulk-status').innerText();

  console.log(`Bulk result: ${finalStatus}`);

  const rows = await page.locator('.bulk-list tbody tr').allInnerTexts();

  for (const row of rows) {
    console.log(row.replace(/\s+/g, ' ').trim());
  }

  const download = await downloadPromise;

  await download.saveAs(
    path.join(outputDir, download.suggestedFilename())
  );

  if (errors.length) {
    console.warn('Browser warnings:', errors.join('\n'));
  }

  console.log(`Saved artifact ZIP in ${outputDir}`);

} finally {
  await browser.close();

  await new Promise(resolve => httpServer.close(resolve));

  await fs.rm(stagingParent, {
    recursive: true,
    force: true
  });
}
