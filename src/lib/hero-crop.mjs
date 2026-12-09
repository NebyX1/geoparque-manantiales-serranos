export const heroFiles = {
  'arequita-rio': 'arequita-cover',
  aguas: 'aguas-cover',
  salus: 'salus',
  parque: 'parque-cover',
};

// The native height preserves detail at higher densities. Parque uses the
// carousel's mobile aspect ratio to keep the whole tower in the frame.
export function heroCrop(width, height, key) {
  const isParque = key === 'parque';
  const ratio = isParque ? 4 / 3 : 620 / 780;
  const croppedWidth = Math.min(width, Math.ceil(height * ratio));
  const position = isParque ? 0.16 : 0.68;
  return {
    left: Math.round((width - croppedWidth) * position),
    top: 0,
    width: croppedWidth,
    height,
  };
}
