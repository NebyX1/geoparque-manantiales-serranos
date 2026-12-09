import { mkdtemp, rm, rmdir, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import photoService from '../../src/integrations/photoImageService';

vi.mock('astro/assets/services/sharp', () => ({
  default: {
    getURL({ src, width }: { src: { src: string }; width: number }) {
      return `/_image?${new URLSearchParams({ href: src.src, w: String(width) })}`;
    },
  },
}));

it('invalida la variante de desarrollo al sustituir una foto con el mismo nombre y dimensiones', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'geoparque-photo-'));
  const file = join(directory, 'parque.webp');
  const vitePath = `/@fs${process.platform === 'win32' ? '/' : ''}${file.replaceAll('\\', '/')}`;
  const options = {
    src: {
      src: `${vitePath}?origWidth=3840&origHeight=2160&origFormat=webp`,
      width: 3840,
      height: 2160,
      format: 'webp' as const,
    },
    width: 960,
    format: 'webp' as const,
  };
  const config = {
    endpoint: { route: '/_image', entrypoint: undefined },
    service: { entrypoint: 'src/integrations/photoImageService.ts', config: {} },
    dangerouslyProcessSVG: false,
    domains: [],
    remotePatterns: [],
    responsiveStyles: false,
  };
  const logger = { info() {}, warn() {}, error() {} };

  try {
    await writeFile(file, 'edición anterior');
    const previous = await photoService.getURL(options, config, logger);
    expect(await photoService.getURL(options, config, logger)).toBe(previous);

    await writeFile(file, 'edición vigente!');
    const time = new Date(Date.now() - 60_000);
    await utimes(file, time, time);
    const current = await photoService.getURL(options, config, logger);
    const resolved = new URL(current, 'http://localhost');

    expect(current).not.toBe(previous);
    expect(resolved.pathname).toBe('/_image');
    expect(resolved.searchParams.get('href')).toBe(options.src.src);
    expect(resolved.searchParams.get('w')).toBe('960');
  } finally {
    await rm(file, { force: true });
    await rmdir(directory);
  }
});
