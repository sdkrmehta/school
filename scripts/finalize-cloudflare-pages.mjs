/**
 * Packages `@astrojs/cloudflare` v14 (`dist/client` + `dist/server`) into the
 * Cloudflare Pages Advanced Mode layout (`./dist` + `./dist/_worker.js`):
 *
 * 1. Promotes all static client assets & `_headers` from `dist/client/*` into `dist/`.
 * 2. Bundles `dist/server/entry.mjs` (+ chunks) into a single ES module `dist/_worker.js`
 *    while preserving `.wasm` imports inside `dist/_worker_wasm/` so Wrangler's
 *    Pages uploader collects them into `_worker.bundle` via `CompiledWasm`.
 * 3. Writes `dist/_routes.json` so static files are served directly from Cloudflare Pages
 *    with `_headers` without burning Worker invocations.
 * 4. Writes `dist/.assetsignore` so `_worker.js`, `_worker_wasm`, and `_routes.json` are
 *    never published as public static assets.
 * 5. Removes `.wrangler/deploy/config.json` so Cloudflare Pages uses root `wrangler.toml`
 *    (`pages_build_output_dir = "./dist"`) instead of redirecting to `dist/server/wrangler.json`.
 */

import fs from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import zlib from 'node:zlib';
import * as esbuild from 'esbuild';

const cwd = process.cwd();
const outDir = path.resolve(cwd, process.env.ASTRO_OUT_DIR?.trim() || './dist');
const clientDir = path.join(outDir, 'client');
const serverDir = path.join(outDir, 'server');
const serverEntry = path.join(serverDir, 'entry.mjs');

if (!fs.existsSync(clientDir) || !fs.existsSync(serverEntry)) {
  throw new Error(
    `Expected @astrojs/cloudflare output at "${clientDir}" and "${serverEntry}". Run "astro build" first.`
  );
}

const workerFile = path.join(outDir, '_worker.js');
const workerWasmDir = path.join(outDir, '_worker_wasm');
fs.rmSync(workerFile, { recursive: true, force: true });
fs.rmSync(workerWasmDir, { recursive: true, force: true });

// Stage static client assets cleanly into dist/ root
const staticExcludes = new Set();
const IGNORED_CLIENT_META = new Set(['_headers', '_redirects', '.assetsignore', '_routes.json', '_worker.js']);

for (const entry of fs.readdirSync(clientDir, { withFileTypes: true })) {
  const src = path.join(clientDir, entry.name);
  const dest = path.join(outDir, entry.name);

  if (entry.name === 'client' || entry.name === 'server' || entry.name === '_worker.js') {
    continue;
  }

  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(src, dest, { recursive: true });

  if (!IGNORED_CLIENT_META.has(entry.name)) {
    staticExcludes.add(entry.isDirectory() ? `/${entry.name}/*` : `/${entry.name}`);
  }
}

// Bundle SSR entrypoint + chunks into single ES module `dist/_worker.js`
// while keeping `node:*` / Node builtins, `cloudflare:*`, and `.wasm` external for Wrangler.
const copiedWasmNames = new Map();

const wasmExternalPlugin = {
  name: 'pages-worker-wasm-external',
  setup(build) {
    build.onResolve({ filter: /\.wasm(\?module)?$/ }, (args) => {
      const cleanPath = args.path.split('?')[0];
      const absWasm = path.resolve(args.resolveDir, cleanPath);
      if (!fs.existsSync(absWasm)) {
        return {
          errors: [{ text: `Referenced WASM module not found: ${absWasm}` }],
        };
      }

      let outName = copiedWasmNames.get(absWasm);
      if (!outName) {
        outName = path.basename(absWasm);
        if ([...copiedWasmNames.values()].includes(outName)) {
          const ext = path.extname(outName);
          outName = `${path.basename(outName, ext)}-${copiedWasmNames.size}${ext}`;
        }
        copiedWasmNames.set(absWasm, outName);
        fs.mkdirSync(workerWasmDir, { recursive: true });
        fs.copyFileSync(absWasm, path.join(workerWasmDir, outName));
      }

      return {
        path: `./_worker_wasm/${outName}`,
        external: true,
      };
    });
  },
};

const nodeExternals = Array.from(
  new Set([
    ...builtinModules.map((m) => m.replace(/^node:/, '')),
    ...builtinModules.map((m) => (m.startsWith('node:') ? m : `node:${m}`)),
  ])
);

await esbuild.build({
  entryPoints: [serverEntry],
  outfile: workerFile,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  target: 'es2022',
  minify: false,
  keepNames: false,
  sourcemap: false,
  legalComments: 'none',
  external: ['cloudflare:*', 'node:*', ...nodeExternals],
  plugins: [wasmExternalPlugin],
  logLevel: 'warning',
});

// Merge/ensure `.assetsignore` protects all server/metadata files from static asset exposure
const assetsIgnorePath = path.join(outDir, '.assetsignore');
const existingIgnoreLines = fs.existsSync(assetsIgnorePath)
  ? fs
      .readFileSync(assetsIgnorePath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  : [];
const requiredIgnores = ['_worker.js', '_worker_wasm', '_routes.json', '.assetsignore'];
const mergedIgnores = Array.from(new Set([...existingIgnoreLines, ...requiredIgnores]));
fs.writeFileSync(assetsIgnorePath, `${mergedIgnores.join('\n')}\n`, 'utf8');

// Emit `_routes.json` so static directories & root static files bypass Worker invocations
const routesJsonPath = path.join(outDir, '_routes.json');
const routesConfig = {
  version: 1,
  include: ['/*'],
  exclude: Array.from(staticExcludes).sort(),
};
fs.writeFileSync(routesJsonPath, `${JSON.stringify(routesConfig, null, 2)}\n`, 'utf8');

// Remove intermediate Workers directories so Pages deploys a clean directory
fs.rmSync(clientDir, { recursive: true, force: true });
fs.rmSync(serverDir, { recursive: true, force: true });

// Remove `@cloudflare/vite-plugin` redirect file so Pages reads root `wrangler.toml`
const deployRedirectPath = path.join(cwd, '.wrangler', 'deploy', 'config.json');
fs.rmSync(deployRedirectPath, { force: true });

const workerBytes = fs.readFileSync(workerFile);
const workerGzipBytes = zlib.gzipSync(workerBytes).length;
let wasmRawBytes = 0;
let wasmGzipBytes = 0;
for (const outName of copiedWasmNames.values()) {
  const buf = fs.readFileSync(path.join(workerWasmDir, outName));
  wasmRawBytes += buf.length;
  wasmGzipBytes += zlib.gzipSync(buf).length;
}
const totalGzipKb = ((workerGzipBytes + wasmGzipBytes) / 1024).toFixed(1);

console.log(
  `[pages-build] Packaged Cloudflare Pages output in "${path.relative(cwd, outDir) || '.'}" ` +
    `(_worker.js ${(workerBytes.length / 1024).toFixed(1)} KB raw / ${(workerGzipBytes / 1024).toFixed(1)} KB gzip, ` +
    `${copiedWasmNames.size} wasm module(s) ${(wasmRawBytes / 1024).toFixed(1)} KB raw / ` +
    `${(wasmGzipBytes / 1024).toFixed(1)} KB gzip, total ${totalGzipKb} KB gzip; ` +
    `${routesConfig.exclude.length} static exclusions).`
);
