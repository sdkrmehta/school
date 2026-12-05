/**
 * Cross-platform helper to build the Node standalone SSR target (@astrojs/node)
 * either into `./dist` (Docker / VPS deploy) or `.test-dist` (local integration tests)
 * without clobbering the Cloudflare Pages `./dist` bundle.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const targetOutDir = process.argv[2]?.trim() || './dist';
const astroPkgPath = require.resolve('astro/package.json');
const astroPkg = JSON.parse(fs.readFileSync(astroPkgPath, 'utf8'));
const binRel = typeof astroPkg.bin === 'string' ? astroPkg.bin : astroPkg.bin?.astro || './bin/astro.mjs';
const astroBin = path.resolve(path.dirname(astroPkgPath), binRel);

execFileSync(process.execPath, [astroBin, 'build'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    BUILD_TARGET: 'node',
    ASTRO_OUT_DIR: targetOutDir,
    ASTRO_TELEMETRY_DISABLED: process.env.ASTRO_TELEMETRY_DISABLED || '1',
    WRANGLER_WRITE_LOGS: process.env.WRANGLER_WRITE_LOGS || 'false',
  },
});
