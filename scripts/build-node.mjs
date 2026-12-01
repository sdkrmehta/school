/**
 * Cross-platform helper to build the Node standalone SSR target (@astrojs/node)
 * either into `./dist` (Docker / VPS deploy) or `.test-dist` (local integration tests)
 * without clobbering the Cloudflare Pages `./dist` bundle.
 */

import { execFileSync } from 'node:child_process';
import path from 'node:path';

const targetOutDir = process.argv[2]?.trim() || './dist';
const astroBin = path.resolve(process.cwd(), 'node_modules/astro/astro.js');

execFileSync(process.execPath, [astroBin, 'build'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    BUILD_TARGET: 'node',
    ASTRO_OUT_DIR: targetOutDir,
    ASTRO_TELEMETRY_DISABLED: process.env.ASTRO_TELEMETRY_DISABLED || '1',
  },
});
