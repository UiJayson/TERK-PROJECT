/**
 * Rasterise the TERK mark into install icons.
 * Run from web/: node scripts/generate-pwa-icons.mjs
 */
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const MARK =
  "M9 8h14a1.2 1.2 0 0 1 0 2.4H17.2V24a1.2 1.2 0 0 1-2.4 0V10.4H9a1.2 1.2 0 0 1 0-2.4z";

function icon(size, { maskable }) {
  const pad = maskable ? size * 0.22 : size * 0.12;
  const inner = size - pad * 2;
  const radius = maskable ? 0 : Math.round(size * 0.22);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <rect width="${size}" height="${size}" rx="${radius}" fill="#2c3036"/>
    <g transform="translate(${pad} ${pad}) scale(${inner / 32})">
      <path fill="#e7e4dc" d="${MARK}"/>
    </g>
  </svg>`);
}

const files = [
  ["public/pwa-192.png", icon(192, { maskable: false })],
  ["public/pwa-512.png", icon(512, { maskable: false })],
  ["public/pwa-maskable-512.png", icon(512, { maskable: true })],
  ["public/apple-touch-icon.png", icon(180, { maskable: false })],
];

for (const [path, svg] of files) {
  const png = await sharp(svg).png().toBuffer();
  await writeFile(path, png);
  console.log(path, png.length);
}
