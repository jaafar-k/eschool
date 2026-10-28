/**
 * One-shot: rasterize apps/mobile/assets/branding/app_icon.svg into
 * Android / iOS / Flutter web launcher sizes.
 */
import { readFileSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const svgPath = join(root, 'apps/mobile/assets/branding/app_icon.svg');
const svg = readFileSync(svgPath);

function renderPng(size) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
  });
  return Buffer.from(resvg.render().asPng());
}

async function writePng(rel, size) {
  const out = join(root, rel);
  mkdirSync(dirname(out), { recursive: true });
  const png = await sharp(renderPng(size)).png().toBuffer();
  writeFileSync(out, png);
  console.log(`wrote ${rel} (${size}x${size})`);
}

const android = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192,
};

const ios = [
  ['Icon-App-20x20@1x.png', 20],
  ['Icon-App-20x20@2x.png', 40],
  ['Icon-App-20x20@3x.png', 60],
  ['Icon-App-29x29@1x.png', 29],
  ['Icon-App-29x29@2x.png', 58],
  ['Icon-App-29x29@3x.png', 87],
  ['Icon-App-40x40@1x.png', 40],
  ['Icon-App-40x40@2x.png', 80],
  ['Icon-App-40x40@3x.png', 120],
  ['Icon-App-60x60@2x.png', 120],
  ['Icon-App-60x60@3x.png', 180],
  ['Icon-App-76x76@1x.png', 76],
  ['Icon-App-76x76@2x.png', 152],
  ['Icon-App-83.5x83.5@2x.png', 167],
  ['Icon-App-1024x1024@1x.png', 1024],
];

const web = [
  ['apps/mobile/web/favicon.png', 32],
  ['apps/mobile/web/icons/Icon-192.png', 192],
  ['apps/mobile/web/icons/Icon-512.png', 512],
  ['apps/mobile/web/icons/Icon-maskable-192.png', 192],
  ['apps/mobile/web/icons/Icon-maskable-512.png', 512],
];

const master = 'apps/mobile/assets/branding/app_icon.png';

for (const [folder, size] of Object.entries(android)) {
  await writePng(
    `apps/mobile/android/app/src/main/res/${folder}/ic_launcher.png`,
    size,
  );
}

const iosDir = 'apps/mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset';
for (const [name, size] of ios) {
  await writePng(`${iosDir}/${name}`, size);
}

for (const [rel, size] of web) {
  await writePng(rel, size);
}

await writePng(master, 1024);

// Drop unused Vite React mark if present
const reactSvg = join(root, 'apps/admin/src/assets/react.svg');
const viteSvg = join(root, 'apps/admin/public/vite.svg');
for (const p of [reactSvg, viteSvg]) {
  try {
    unlinkSync(p);
    console.log(`removed ${p.slice(root.length + 1)}`);
  } catch {
    /* missing is fine */
  }
}

console.log('done');
