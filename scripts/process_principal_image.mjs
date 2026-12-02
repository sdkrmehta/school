/**
 * Converts the official Principal photograph (Gallery/School/principal.png)
 * into a web-optimized full-scene WebP asset without cropping or distorting proportions.
 *
 * Run with: node scripts/process_principal_image.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const SOURCE = path.join(ROOT, 'Gallery', 'School', 'principal.png');
const OUT_DIR = path.join(ROOT, 'public', 'images', 'school');

async function main() {
  if (!fs.existsSync(SOURCE)) {
    throw new Error(`Missing source principal photo: ${SOURCE}`);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });

  const meta = await sharp(SOURCE).metadata();
  console.log(`Source principal.png: ${meta.width}x${meta.height}`);

  const outPath = path.join(OUT_DIR, 'principal.webp');
  await sharp(SOURCE)
    .rotate()
    .resize({ width: 1200, withoutEnlargement: true })
    .webp({ quality: 88 })
    .toFile(outPath);

  const outMeta = await sharp(outPath).metadata();
  const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`Generated principal.webp: ${outMeta.width}x${outMeta.height} (${sizeKb} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
