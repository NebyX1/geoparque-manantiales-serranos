import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import {
  createMiniature,
  disposeMiniature,
  updateMiniature,
} from '../../src/features/experience/miniatures';

it('anima dos cuervos sobre la maqueta de la laguna y conserva su pose durante una pausa', async () => {
  const file = new URL('../../public/models/geosites/rebuilt/gms-52.glb', import.meta.url);
  const asset = await new GLTFLoader().parseAsync(Uint8Array.from(await readFile(file)).buffer, '');
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(asset);
  let model: THREE.Group | undefined;
  try {
    model = await createMiniature(52);
    expect(loader).toHaveBeenCalledWith(expect.stringContaining('gms-52.glb'));
    const land = new THREE.Box3().setFromObject(model.children[0]!);
    const flock = model.getObjectByName('Cuervos de la laguna')!;
    expect(flock.children).toHaveLength(2);
    const [lead, follow] = flock.children;
    const wing = lead!.getObjectByName('Ala izquierda')!;
    const origin = lead!.position.clone();
    const initialWing = wing.rotation.z;
    const envelope = new THREE.Box3();
    updateMiniature(model, 10);
    updateMiniature(model, 10.08);
    expect(wing.rotation.z).not.toBeCloseTo(initialWing, 3);
    for (let i = 1; i <= 150; i++) {
      updateMiniature(model, 10.08 + i / 10);
      envelope.setFromObject(flock);
      expect(envelope.min.x).toBeGreaterThan(land.min.x);
      expect(envelope.max.x).toBeLessThan(land.max.x);
      expect(envelope.min.z).toBeGreaterThan(land.min.z);
      expect(envelope.max.z).toBeLessThan(land.max.z);
      expect(envelope.min.y).toBeGreaterThan(land.max.y);
      expect(lead!.position.distanceTo(follow!.position)).toBeGreaterThan(2);
    }
    const stopped = lead!.position.clone();
    const stoppedWing = wing.rotation.z;
    expect(stopped.distanceTo(origin)).toBeGreaterThan(1);
    updateMiniature(model, 25.08);
    updateMiniature(model, 0);
    updateMiniature(model, 200);
    expect(lead!.position.equals(stopped)).toBe(true);
    expect(wing.rotation.z).toBe(stoppedWing);
    updateMiniature(model, 200 + 1 / 60);
    const resumed = lead!.position.distanceTo(stopped);
    expect(resumed).toBeGreaterThan(0);
    expect(resumed).toBeLessThan(0.04);
  } finally {
    if (model) disposeMiniature(model);
    loader.mockRestore();
  }
});
