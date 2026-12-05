import { createRequire } from 'node:module';
import path from 'node:path';
import { defineConfig, sessionDrivers } from 'astro/config';
import react from '@astrojs/react';
import cloudflare from '@astrojs/cloudflare';
import node from '@astrojs/node';

const require = createRequire(import.meta.url);
const useNodeAdapter = process.env.BUILD_TARGET === 'node';
const outDir = process.env.ASTRO_OUT_DIR?.trim() || './dist';

const serverCompatAliases = useNodeAdapter
  ? {
      'cloudflare:workers': path.resolve(process.cwd(), 'src/lib/cfWorkersStub.ts'),
    }
  : {
      '.prisma/client/default': require.resolve('.prisma/client/wasm'),
      '@prisma/client/default': require.resolve('@prisma/client/wasm'),
      argon2: path.resolve(process.cwd(), 'src/lib/nodeOnlyStub.ts'),
      ioredis: path.resolve(process.cwd(), 'src/lib/nodeOnlyStub.ts'),
    };

const runtimeCompatPlugin = {
  name: 'runtime-compat-aliases',
  hooks: {
    'astro:config:setup': ({ updateConfig }) => {
      updateConfig({
        vite: {
          plugins: [
            {
              name: 'runtime-compat-env-aliases',
              enforce: 'pre',
              resolveId(source, _importer, options) {
                const envName = this?.environment?.name;
                if (
                  envName === 'client' ||
                  (!options?.ssr && envName && !['ssr', 'prerender', 'astro'].includes(envName))
                ) {
                  return;
                }
                if (Object.prototype.hasOwnProperty.call(serverCompatAliases, source)) {
                  return serverCompatAliases[source];
                }
              },
              configEnvironment(name) {
                if (!['ssr', 'prerender', 'astro'].includes(name)) return;
                return {
                  resolve: {
                    alias: serverCompatAliases,
                  },
                  ...(!useNodeAdapter
                    ? {
                        optimizeDeps: {
                          exclude: ['argon2', 'ioredis'],
                        },
                      }
                    : {}),
                };
              },
            },
          ],
        },
      });
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || 'https://sbpssindri.com',
  outDir,
  output: 'server',
  // Dynamic runtime CSRF Origin + CSRF token checks across mutating routes
  // are enforced in src/middleware.ts using trusted origin config & signed CSRF tokens.
  markdown: {
    syntaxHighlight: false,
  },
  security: {
    checkOrigin: false,
    csp: {
      algorithm: 'SHA-256',
      directives: [
        "default-src 'self'",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data: https:",
        "connect-src 'self' https://challenges.cloudflare.com",
        "frame-src https://challenges.cloudflare.com https://www.google.com https://maps.google.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ],
      scriptDirective: {
        resources: ["'self'", 'https://challenges.cloudflare.com'],
      },
      styleDirective: {
        resources: [
          { resource: "'self'", kind: 'element' },
          { resource: 'https://fonts.googleapis.com', kind: 'element' },
          { resource: "'unsafe-inline'", kind: 'attribute' },
        ],
      },
    },
  },
  // Auth sessions use HMAC-signed cookies backed by the database AdminSession table,
  // avoiding any mandatory Cloudflare KV "SESSION" namespace dependency.
  session: {
    driver: sessionDrivers.memory(),
  },
  adapter: useNodeAdapter
    ? node({
        mode: 'standalone',
      })
    : cloudflare({
        imageService: 'passthrough',
        configPath: './wrangler.workers.toml',
      }),
  integrations: [react(), runtimeCompatPlugin],
});
