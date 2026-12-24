import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = resolve(ROOT, 'dist');

const BUDGETS = {
  indexHtmlMaxBytes: 50 * 1024,
  appChunkMaxBytes: 400 * 1024,
  watercolorTotalMaxBytes: 1200 * 1024,
  modelsTotalMaxBytes: 1024 * 1024,
};

function walkFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

const failures = [];

// 1. Verify dist/index.html is a lean shell (not an inlined singlefile megabundle)
const indexPath = resolve(DIST, 'index.html');
const indexBytes = statSync(indexPath).size;
if (indexBytes > BUDGETS.indexHtmlMaxBytes) {
  failures.push(
    `dist/index.html is ${(indexBytes / 1024).toFixed(1)} KB (budget <= ${(BUDGETS.indexHtmlMaxBytes / 1024).toFixed(0)} KB)`,
  );
}

// 2. Verify JS chunk split (three-vendor separated from main app chunk + lazy zone chunks)
const assetFiles = walkFiles(resolve(DIST, 'assets'));
const jsFiles = assetFiles.filter((file) => extname(file) === '.js');
const vendorChunk = jsFiles.find((file) => file.includes('three-vendor'));
const nonVendorJs = jsFiles.filter((file) => !file.includes('three-vendor'));
const appChunk = nonVendorJs.find((file) => /\/index-[^/]+\.js$/.test(file)) || nonVendorJs[0];
const lazyChunks = nonVendorJs.filter((file) => file !== appChunk);

if (!vendorChunk) {
  failures.push('Expected a separate three-vendor JS chunk in dist/assets/ for browser caching');
}
if (!appChunk) {
  failures.push('Expected an application JS chunk in dist/assets/');
} else {
  const appBytes = statSync(appChunk).size;
  if (appBytes > BUDGETS.appChunkMaxBytes) {
    failures.push(
      `Main app JS chunk is ${(appBytes / 1024).toFixed(1)} KB (budget <= ${(BUDGETS.appChunkMaxBytes / 1024).toFixed(0)} KB)`,
    );
  }
}
let lazyTotalBytes = 0;
for (const chunk of lazyChunks) {
  const bytes = statSync(chunk).size;
  lazyTotalBytes += bytes;
  if (bytes > 160 * 1024) {
    failures.push(`Lazy chunk ${chunk} is ${(bytes / 1024).toFixed(1)} KB (budget <= 160 KB)`);
  }
}

// 3. Verify watercolor textures are compressed WebP (< 1.2 MB total) with zero PNGs
const wcFiles = walkFiles(resolve(DIST, 'assets', 'watercolor'));
const rawPngs = wcFiles.filter((file) => extname(file).toLowerCase() === '.png');
if (rawPngs.length > 0) {
  failures.push(`Found uncompressed PNG(s) in dist/assets/watercolor/: ${rawPngs.join(', ')}`);
}
const wcTotalBytes = wcFiles.reduce((sum, file) => sum + statSync(file).size, 0);
if (wcTotalBytes > BUDGETS.watercolorTotalMaxBytes) {
  failures.push(
    `Watercolor textures total ${(wcTotalBytes / 1024).toFixed(1)} KB (budget <= ${(BUDGETS.watercolorTotalMaxBytes / 1024).toFixed(0)} KB)`,
  );
}

// 4. Verify shipped .glb hero models have valid glTF binary headers and fit budget
const modelFiles = walkFiles(resolve(DIST, 'assets', 'models')).filter(
  (file) => extname(file).toLowerCase() === '.glb',
);
if (modelFiles.length < 7) {
  failures.push(`Expected all 7 Zone 1 hero .glb models in dist/assets/models/, found ${modelFiles.length}`);
}
let modelsTotalBytes = 0;
for (const glb of modelFiles) {
  const buf = readFileSync(glb);
  modelsTotalBytes += buf.byteLength;
  if (buf.byteLength < 12 || buf.toString('ascii', 0, 4) !== 'glTF') {
    failures.push(`Invalid GLB magic header in ${glb}`);
  }
}
if (modelsTotalBytes > BUDGETS.modelsTotalMaxBytes) {
  failures.push(
    `Hero GLB models total ${(modelsTotalBytes / 1024).toFixed(1)} KB (budget <= ${(BUDGETS.modelsTotalMaxBytes / 1024).toFixed(0)} KB)`,
  );
}

const vendorKb = vendorChunk ? (statSync(vendorChunk).size / 1024).toFixed(1) : 'MISSING';
const appKb = appChunk ? (statSync(appChunk).size / 1024).toFixed(1) : 'MISSING';

console.log('=== SPINDLE Asset & Bundle Budget Report ===');
console.log(`index.html:          ${(indexBytes / 1024).toFixed(2)} KB (max 50 KB)`);
console.log(`three-vendor chunk:  ${vendorKb} KB (cached separately)`);
console.log(`app JS chunk:        ${appKb} KB (max 400 KB)`);
console.log(`lazy zone chunks:    ${(lazyTotalBytes / 1024).toFixed(1)} KB across ${lazyChunks.length} chunk(s)`);
console.log(`watercolor WebPs:    ${(wcTotalBytes / 1024).toFixed(1)} KB across ${wcFiles.length} files (max 1200 KB)`);
console.log(`hero GLB models:     ${(modelsTotalBytes / 1024).toFixed(1)} KB across ${modelFiles.length} files (max 1024 KB)`);

if (failures.length > 0) {
  console.error('\nBudget violations:');
  for (const msg of failures) console.error(` - ${msg}`);
  process.exit(1);
}
console.log('All SPINDLE v1.0 asset & chunk budgets PASSED.');
