/**
 * Generates individual, clearly identifiable WebP photo placeholders for:
 * - Principal portrait (1)
 * - Faculty members Faculty 01..12 (12)
 * - Class Toppers Pre-Nursery..Class 6 x 1st/2nd/3rd Position (30)
 *
 * Run with: node scripts/generate_people_placeholders.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const PLACEHOLDER_BASE = path.join(ROOT, 'public', 'images', 'placeholders');

const TOPPER_CLASSES = [
  { slug: 'pre-nursery', name: 'Pre-Nursery' },
  { slug: 'nursery', name: 'Nursery' },
  { slug: 'lkg', name: 'LKG' },
  { slug: 'ukg', name: 'UKG' },
  { slug: 'class-1', name: 'Class 1' },
  { slug: 'class-2', name: 'Class 2' },
  { slug: 'class-3', name: 'Class 3' },
  { slug: 'class-4', name: 'Class 4' },
  { slug: 'class-5', name: 'Class 5' },
  { slug: 'class-6', name: 'Class 6' },
];

const POSITIONS = [
  { key: '1st', label: '1st Position', accent: '#D97706' },
  { key: '2nd', label: '2nd Position', accent: '#475569' },
  { key: '3rd', label: '3rd Position', accent: '#9A3412' },
];

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPortraitSvg({ badge, heading, subheading, relativePath, accent = '#16213E' }) {
  const safeBadge = escapeXml(badge);
  const safeHeading = escapeXml(heading);
  const safeSubheading = escapeXml(subheading);
  const safePath = escapeXml(relativePath);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="800" height="600" viewBox="0 0 800 600" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="800" height="600" fill="#F1EFEA"/>
  <rect x="20" y="20" width="760" height="560" rx="18" fill="#FFFFFF" stroke="#E2DFD7" stroke-width="2"/>

  <!-- Top institutional stripe -->
  <rect x="20" y="20" width="760" height="56" rx="18" fill="#16213E"/>
  <rect x="20" y="54" width="760" height="22" fill="#16213E"/>
  <text x="400" y="55" font-family="sans-serif" font-size="14" font-weight="bold" fill="#FFFFFF" text-anchor="middle" letter-spacing="2.5">S.B. PUBLIC SCHOOL • PHOTO PLACEHOLDER</text>

  <!-- Silhouette avatar frame -->
  <circle cx="400" cy="215" r="88" fill="#F7F5F0" stroke="${accent}" stroke-width="3" stroke-dasharray="6 5"/>
  <circle cx="400" cy="190" r="30" fill="#CBD5E1"/>
  <path d="M342 272 C342 238, 458 238, 458 272" fill="#CBD5E1"/>

  <!-- Identifiable pill badge -->
  <rect x="260" y="324" width="280" height="32" rx="16" fill="${accent}"/>
  <text x="400" y="345" font-family="sans-serif" font-size="14" font-weight="bold" fill="#FFFFFF" text-anchor="middle" letter-spacing="1">${safeBadge}</text>

  <text x="400" y="396" font-family="sans-serif" font-size="24" font-weight="bold" fill="#16213E" text-anchor="middle">${safeHeading}</text>
  <text x="400" y="430" font-family="sans-serif" font-size="16" fill="#5A6679" text-anchor="middle">${safeSubheading}</text>

  <rect x="75" y="468" width="650" height="72" rx="10" fill="#F7F5F0" stroke="#E2DFD7" stroke-width="1"/>
  <text x="400" y="498" font-family="monospace" font-size="13" fill="#16213E" text-anchor="middle">${safePath}</text>
  <text x="400" y="523" font-family="sans-serif" font-size="12" fill="#B5122B" font-weight="bold" text-anchor="middle">REPLACE THIS FILE WITH ACTUAL PHOTOGRAPH (800×600 WEBP)</text>
</svg>`;
}

async function writePlaceholder(subDir, fileName, svgData) {
  const targetDir = path.join(PLACEHOLDER_BASE, subDir);
  fs.mkdirSync(targetDir, { recursive: true });
  const webpPath = path.join(targetDir, fileName);
  const svgString = buildPortraitSvg({
    ...svgData,
    relativePath: `public/images/placeholders/${subDir}/${fileName}`,
  });

  const buffer = await sharp(Buffer.from(svgString)).webp({ quality: 86 }).toBuffer();
  fs.writeFileSync(webpPath, buffer);
}

async function main() {
  let count = 0;

  // 1. Principal portrait placeholder
  await writePlaceholder('principal', 'principal-photo-placeholder.webp', {
    badge: 'PRINCIPAL',
    heading: "Add Principal's Photograph",
    subheading: 'Official Portrait Placeholder — Principal Desk',
    accent: '#B5122B',
  });
  count++;

  // 2. Faculty 01 to Faculty 12 placeholders
  for (let i = 1; i <= 12; i++) {
    const code = String(i).padStart(2, '0');
    await writePlaceholder('faculty', `faculty-${code}-placeholder.webp`, {
      badge: `FACULTY ${code}`,
      heading: 'Add Faculty Photograph',
      subheading: `Individual Staff Slot — Faculty ${code}`,
      accent: '#16213E',
    });
    count++;
  }

  // 3. Class Toppers: 10 classes x 3 positions = 30 placeholders
  let slotNum = 1;
  for (const cls of TOPPER_CLASSES) {
    for (const pos of POSITIONS) {
      const slotStr = String(slotNum).padStart(2, '0');
      await writePlaceholder('toppers', `${cls.slug}-${pos.key}.webp`, {
        badge: `${cls.name.toUpperCase()} • ${pos.label.toUpperCase()}`,
        heading: 'Add Student Photograph',
        subheading: `Topper Slot ${slotStr} of 30 — ${cls.name} (${pos.label})`,
        accent: pos.accent,
      });
      slotNum++;
      count++;
    }
  }

  console.log(`Successfully generated ${count} WebP portrait placeholders.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
