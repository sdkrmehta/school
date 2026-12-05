/**
 * Cross-platform helper to run `astro dev` against the Node.js adapter
 * so local development seamlessly uses Prisma + SQLite (`file:./dev.db`) or PostgreSQL
 * and native Argon2id/Redis without requiring a remote Cloudflare D1 setup.
 * Use `npm run dev:cf` to preview the Cloudflare Workers `workerd` runtime locally.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const astroPkgPath = require.resolve('astro/package.json');
const astroPkg = JSON.parse(fs.readFileSync(astroPkgPath, 'utf8'));
const binRel = typeof astroPkg.bin === 'string' ? astroPkg.bin : astroPkg.bin?.astro || './bin/astro.mjs';
const astroBin = path.resolve(path.dirname(astroPkgPath), binRel);

const extraArgs = process.argv.slice(2);
const child = spawn(process.execPath, [astroBin, 'dev', ...extraArgs], {
  stdio: 'inherit',
  env: {
    ...process.env,
    BUILD_TARGET: 'node',
    ASTRO_TELEMETRY_DISABLED: process.env.ASTRO_TELEMETRY_DISABLED || '1',
    WRANGLER_WRITE_LOGS: process.env.WRANGLER_WRITE_LOGS || 'false',
  },
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
