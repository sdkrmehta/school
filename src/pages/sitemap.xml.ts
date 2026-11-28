import type { APIRoute } from 'astro';
import prisma from '../db/prisma';

const STATIC_PUBLIC_PATHS = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/about', changefreq: 'monthly', priority: '0.8' },
  { path: '/about/principal-message', changefreq: 'monthly', priority: '0.7' },
  { path: '/about/our-faculty', changefreq: 'monthly', priority: '0.8' },
  { path: '/academics', changefreq: 'monthly', priority: '0.8' },
  { path: '/academics/class-toppers', changefreq: 'monthly', priority: '0.7' },
  { path: '/academics/results-achievements', changefreq: 'monthly', priority: '0.7' },
  { path: '/facilities', changefreq: 'weekly', priority: '0.9' },
  { path: '/admissions', changefreq: 'weekly', priority: '0.9' },
  { path: '/gallery', changefreq: 'monthly', priority: '0.7' },
  { path: '/news', changefreq: 'daily', priority: '0.8' },
  { path: '/mandatory-disclosure', changefreq: 'monthly', priority: '0.8' },
  { path: '/contact', changefreq: 'monthly', priority: '0.8' },
  { path: '/privacy-policy', changefreq: 'yearly', priority: '0.4' },
  { path: '/safeguarding', changefreq: 'yearly', priority: '0.4' },
  { path: '/accessibility', changefreq: 'yearly', priority: '0.4' },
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

  let dynamicNews: { slug: string; updatedAt: Date }[] = [];
  try {
    dynamicNews = await prisma.newsPost.findMany({
      where: { isPublished: true },
      select: { slug: true, updatedAt: true },
      orderBy: { publishedAt: 'desc' },
      take: 200,
    });
  } catch {
    // Fallback to static URL list if DB is unavailable
  }

  const staticEntries = STATIC_PUBLIC_PATHS.map(
    (entry) => `  <url>
    <loc>${escapeXml(`${origin}${entry.path}`)}</loc>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`
  );

  const newsEntries = dynamicNews.map(
    (post) => `  <url>
    <loc>${escapeXml(`${origin}/news/${encodeURIComponent(post.slug)}`)}</loc>
    <lastmod>${post.updatedAt.toISOString()}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>`
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...staticEntries, ...newsEntries].join('\n')}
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
