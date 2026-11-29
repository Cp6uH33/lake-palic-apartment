// Generiše responzivne varijante slika galerije (WebP + AVIF) za srcset.
//
// Ulaz:  _originals/<ime>.<ext>  (originali visoke rezolucije, nisu u gitu)
// Izlaz: public/img/<ime>-<širina>.webp i .avif
//
// Pokretanje:  npm run optimize-images
// Novu sliku dodaj u _originals/ i njeno ime u IMAGES ispod.

import sharp from 'sharp';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';

const SRC_DIR = '_originals';
const OUT_DIR = 'public/img';
const WIDTHS = [480, 800, 1200];
const IMAGES = [
  'petkov1.webp',
  'petkov2.webp',
  'petkov3.webp',
  'petkov4.webp',
  'petkov5.webp',
  'petkov6.webp',
  'petkov7.webp',
  'petkov8.webp',
  'PSlika6.webp',
];

const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;

await mkdir(OUT_DIR, { recursive: true });

for (const file of IMAGES) {
  const name = path.parse(file).name;
  const input = path.join(SRC_DIR, file);
  const { width: srcWidth } = await sharp(input).metadata();

  for (const width of WIDTHS) {
    if (width > srcWidth) continue; // nikad ne uvećavaj
    const base = sharp(input).rotate().resize({ width, withoutEnlargement: true });

    const webp = path.join(OUT_DIR, `${name}-${width}.webp`);
    const avif = path.join(OUT_DIR, `${name}-${width}.avif`);
    await base.clone().webp({ quality: 75, effort: 6 }).toFile(webp);
    await base.clone().avif({ quality: 55, effort: 6 }).toFile(avif);

    console.log(
      `${name}-${width}: webp ${kb((await stat(webp)).size)}, avif ${kb((await stat(avif)).size)}`
    );
  }
}
