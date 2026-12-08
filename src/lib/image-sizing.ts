import type { ImageMetadata } from 'astro';

export function responsiveWidths(width: number, limit = 3840): number[] {
  const maximum = Math.min(limit, width);
  return [...new Set([320, 640, 960, 1280, 1600, 1920, 2560, 3200, maximum])]
    .filter((candidate) => candidate <= maximum)
    .sort((a, b) => a - b);
}

/** Use the source width required by the frame defined in pages.css. */
export function placePhotoSizes(width: number, height: number): string {
  const ratio = width / height;
  const heightWidth = `clamp(${(260 * ratio).toFixed(2)}px, ${(45 * ratio).toFixed(2)}vw, ${(650 * ratio).toFixed(2)}px)`;
  return `max(100vw, ${heightWidth})`;
}

/** Cover consumes the entire scaled image, including the pixels cropped off-screen. */
export function storyPhotoSizes(asset: Pick<ImageMetadata, 'width' | 'height'>): string {
  const ratio = asset.width / asset.height;
  const scale = (frameRatio: number) => Math.max(1, ratio / frameRatio) * 1.04;
  const mobile = scale(1.48),
    narrow = scale(0.85),
    tablet = scale(1.1),
    desktop = scale(1.35);
  return [
    `(max-width: 620px) ${(100 * mobile).toFixed(3)}vw`,
    `(max-width: 900px) ${(50 * narrow).toFixed(3)}vw`,
    `(max-width: 1100px) ${(50 * tablet).toFixed(3)}vw`,
    `min(${(50 * desktop).toFixed(3)}vw, ${(698 * desktop).toFixed(3)}px)`,
  ].join(', ');
}

// The image can be wider than its window when cover scales it by height.
// Keep the frame ratios and breakpoints aligned with hero.css.
export function heroSizes(asset: Pick<ImageMetadata, 'width' | 'height'>): string {
  const ratio = asset.width / asset.height;
  const mobile = Math.max(1, ratio / (4 / 3));
  const wide = Math.max(1, ratio / (16 / 10));
  return `(max-width: 620px) ${(100 * mobile).toFixed(3)}vw, (max-width: 900px) ${(100 * wide).toFixed(3)}vw, min(${(54 * wide).toFixed(3)}vw, ${(760 * wide).toFixed(3)}px)`;
}
