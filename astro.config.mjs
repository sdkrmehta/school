import { createRequire } from 'node:module';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import cloudflare from '@astrojs/cloudflare';
import node from '@astrojs/node';

const require = createRequire(import.meta.url);
const useNodeAdapter = process.env.BUILD_TARGET === 'node';
const outDir = process.env.ASTRO_OUT_DIR?.trim() || './dist';

const cloudflareCompatPlugin = {
  name: 'prisma-cloudflare-wasm',
  hooks: {
    'astro:build:setup': ({ vite, target }) => {
      if (!useNodeAdapter && target === 'server') {
        vite.resolve ??= {};
        vite.resolve.alias ??= {};
        const aliases = {
          '.prisma/client/default': require.resolve('.prisma/client/wasm'),
          '@prisma/client/default': require.resolve('@prisma/client/wasm'),
        };
        if (Array.isArray(vite.resolve.alias)) {
          for (const [find, replacement] of Object.entries(aliases)) {
            vite.resolve.alias.push({ find, replacement });
          }
        } else {
          Object.assign(vite.resolve.alias, aliases);
        }

        // Workerd with nodejs_compat exposes a native-looking global process object
        // (`[object process]`), causing Astro 5 to pick renderToAsyncIterable instead
        // of renderToReadableStream. Cloudflare's Response rejects async iterables
        // and coerces them to "[object Object]", so force Web ReadableStream SSR.
        vite.plugins ??= [];
        vite.plugins.push({
          name: 'cloudflare-workerd-readable-stream-fix',
          transform(code, id) {
            const normalizedId = id.replace(/\\/g, '/');
            if (
              normalizedId.endsWith('/astro/dist/runtime/server/render/util.js') &&
              code.includes('Object.prototype.toString.call(process)')
            ) {
              return code.replace(/const isNode\s*=[^;]+;/, 'const isNode = false;');
            }
            return null;
          },
        });
      }
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || 'https://sbpssindri.com',
  outDir,
  output: 'server',
  // Dynamic runtime CSRF Origin checks across all mutating /api/* routes (including JSON)
  // are enforced in src/middleware.ts using runtime Host, PUBLIC_SITE_URL, and TRUST_PROXY.
  security: {
    checkOrigin: false,
  },
  // Auth sessions use HMAC-signed cookies backed by the database AdminSession table,
  // avoiding any mandatory Cloudflare KV "SESSION" namespace dependency.
  session: {
    driver: 'memory',
  },
  adapter: useNodeAdapter
    ? node({
        mode: 'standalone',
      })
    : cloudflare({
        imageService: 'passthrough',
        platformProxy: {
          enabled: true,
        },
      }),
  integrations: [react(), cloudflareCompatPlugin],
});
