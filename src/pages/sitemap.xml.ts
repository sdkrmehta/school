import type { APIRoute } from 'astro';

const STATIC_PUBLIC_PATHS = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/about', changefreq: 'monthly', priority: '0.8' },
  { path: '/academics', changefreq: 'monthly', priority: '0.8' },
  { path: '/academics/results-achievements', changefreq: 'monthly', priority: '0.7' },
  { path: '/facilities', changefreq: 'weekly', priority: '0.9' },
  { path: '/admissions', changefreq: 'weekly', priority: '0.9' },
  { path: '/gallery', changefreq: 'monthly', priority: '0.7' },
  { path: '/contact', changefreq: 'monthly', priority: '0.8' },
  { path: '/privacy-policy', changefreq: 'yearly', priority: '0.4' },
];

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = async ({ site, url }) => {
  const origin = (site ? site.toString() : url.origin).replace(/\/$/, '');

  const staticEntries = STATIC_PUBLIC_PATHS.map(
    (entry) => `  <url>
    <loc>${escapeXml(`${origin}${entry.path}`)}</loc>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${staticEntries.join('\n')}
</urlset>
`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
    },
  });
};
