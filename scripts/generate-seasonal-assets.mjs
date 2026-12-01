import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// Asset authoring only: use Sharp already installed with the companion Next.js site.
// Releases consume the committed assets and do not need this script or Sharp.
const requireFromSite = createRequire(
  new URL('../../launched-site/package.json', import.meta.url),
);
const sharp = requireFromSite('sharp');
const root = fileURLToPath(new URL('../', import.meta.url));
const site = fileURLToPath(new URL('../../launched-site/', import.meta.url));
const seasons = ['winter', 'halloween', 'easter', 'birthday', 'valentine'];
const logo = await readFile(join(root, 'public/icon.png'));
const windowsIcons = join(root, 'src-tauri/icons');
const overlays = join(root, 'public/seasonal');
const siteAssets = join(site, 'public/seasonal');
if (existsSync(site)) await mkdir(siteAssets, { recursive: true });

async function encodeIco(png) {
  const sizes = [16, 32, 48, 128, 256];
  const images = await Promise.all(
    sizes.map((size) => sharp(png).resize(size, size).png().toBuffer()),
  );
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  for (let i = 0; i < images.length; i++) {
    const entry = 6 + i * 16;
    header[entry] = sizes[i] % 256;
    header[entry + 1] = sizes[i] % 256;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(images[i].length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += images[i].length;
  }
  return Buffer.concat([header, ...images]);
}

await writeFile(
  join(windowsIcons, 'normal.rgba'),
  await sharp(logo).resize(128, 128).ensureAlpha().raw().toBuffer(),
);
for (const season of seasons) {
  const svg = await readFile(join(overlays, `${season}.svg`));
  const decoration = await sharp(svg).resize(512, 512).png().toBuffer();
  const png = await sharp(logo)
    .resize(512, 512)
    .composite([{ input: decoration }])
    .png()
    .toBuffer();
  await writeFile(join(overlays, `logo-${season}.png`), png);
  await writeFile(
    join(windowsIcons, `${season}.rgba`),
    await sharp(png).resize(128, 128).ensureAlpha().raw().toBuffer(),
  );
  await writeFile(join(windowsIcons, `${season}.ico`), await encodeIco(png));
  if (existsSync(site)) {
    await copyFile(
      join(overlays, `${season}.svg`),
      join(siteAssets, `${season}.svg`),
    );
    await writeFile(join(siteAssets, `logo-${season}.png`), png);
  }
  console.log(`Generated ${season}: SVG, PNG, Windows ICO (16–256px), RGBA.`);
}
