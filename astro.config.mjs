import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';

// https://astro.build/config
export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || 'https://sbpublicschool.in',
  output: 'server',
  // Dynamic runtime CSRF Origin checks across all mutating /api/* routes (including JSON)
  // are enforced in src/middleware.ts using runtime Host, PUBLIC_SITE_URL, and TRUST_PROXY.
  security: {
    checkOrigin: false,
  },
  adapter: node({
    mode: 'standalone'
  }),
  integrations: [
    react()
  ],
  vite: {
    ssr: {
      noExternal: ['lucide-react']
    }
  }
});
