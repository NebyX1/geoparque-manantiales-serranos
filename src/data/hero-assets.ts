import type { ImageMetadata } from 'astro';
import { heroFiles } from '../lib/hero-crop.mjs';

const files = import.meta.glob<ImageMetadata>('../assets/images/hero/{*,mobile/*}.webp', {
  eager: true,
  import: 'default',
});

export type HeroAssetKey = keyof typeof heroFiles;

export function heroAssets(key: HeroAssetKey) {
  const desktop = files[`../assets/images/hero/${heroFiles[key]}.webp`];
  const mobile = files[`../assets/images/hero/mobile/${key}.webp`];
  if (!desktop || !mobile) throw new Error(`Faltan variantes del carrusel para ${key}`);
  return { desktop, mobile };
}
