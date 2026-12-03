/**
 * Generates web-optimized brand logo and favicon PNGs from public/logo.png
 * without clipping the circular crest or bottom ribbon.
 *
 * Run with: node scripts/process_logo_assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const SOURCE = path.join(ROOT, 'public', 'logo.png');
const OUT_LOGO = path.join(ROOT, 'public', 'images', 'branding', 'logo.png');
const OUT_FAVICON = path.join(ROOT, 'public', 'favicon.png');

async function renderSquarePng(sourceBuffer, size, outPath) {
  await sharp(sourceBuffer)
    .resize(size, size, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9, palette: true, quality: 95 })
    .toFile(outPath);
}

async function main() {
  if (!fs.existsSync(SOURCE)) {
    throw new Error(`Missing source logo at ${SOURCE}`);
  }

  fs.mkdirSync(path.dirname(OUT_LOGO), { recursive: true });

  const trimmed = await sharp(SOURCE).trim().toBuffer({ resolveWithObject: true });
  const pad = Math.round(Math.max(trimmed.info.width, trimmed.info.height) * 0.03);
  const squareSide = Math.max(trimmed.info.width, trimmed.info.height) + pad * 2;
  const padLeft = Math.floor((squareSide - trimmed.info.width) / 2);
  const padRight = squareSide - trimmed.info.width - padLeft;
  const padTop = Math.floor((squareSide - trimmed.info.height) / 2);
  const padBottom = squareSide - trimmed.info.height - padTop;

  const squaredBuffer = await sharp(trimmed.data)
    .extend({
      top: padTop,
      bottom: padBottom,
      left: padLeft,
      right: padRight,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  await renderSquarePng(squaredBuffer, 256, OUT_LOGO);
  await renderSquarePng(squaredBuffer, 180, OUT_FAVICON);

  const logoSizeKb = (fs.statSync(OUT_LOGO).size / 1024).toFixed(1);
  const favSizeKb = (fs.statSync(OUT_FAVICON).size / 1024).toFixed(1);
  console.log(`Generated ${OUT_LOGO} (256x256, ${logoSizeKb} KB)`);
  console.log(`Generated ${OUT_FAVICON} (180x180, ${favSizeKb} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
