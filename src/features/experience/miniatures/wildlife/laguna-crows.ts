import * as THREE from 'three';

type Point = [x: number, y: number, z: number];

function featherSurface(crest: Point, edge: Point[]) {
  const positions: number[] = [];
  for (let i = 0; i < edge.length; i++) {
    positions.push(...crest, ...edge[i]!, ...edge[(i + 1) % edge.length]!);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function addLagunaCrows(frame: THREE.Group, size: THREE.Vector3) {
  const flock = new THREE.Group();
  flock.name = 'Cuervos de la laguna';
  frame.add(flock);

  // The two birds share resources within this miniature instance.
  const oval = new THREE.IcosahedronGeometry(1, 1);
  const bill = new THREE.ConeGeometry(1, 1, 6).rotateX(Math.PI / 2);
  const innerWing = featherSurface(
    [0.25, 0.07, 0.01],
    [
      [0, 0, 0.16],
      [0.33, 0.015, 0.17],
      [0.48, 0, 0.06],
      [0.45, -0.015, -0.19],
      [0.23, -0.033, -0.27],
      [0, 0, -0.16],
    ],
  );
  // The notches separate the primary feathers into a recognizable silhouette.
  const outerWing = featherSurface(
    [0.2, 0.04, -0.11],
    [
      [0, 0, 0.08],
      [0.22, 0.002, 0],
      [0.54, -0.03, -0.22],
      [0.42, -0.02, -0.19],
      [0.47, -0.036, -0.31],
      [0.35, -0.026, -0.26],
      [0.36, -0.043, -0.38],
      [0.24, -0.027, -0.3],
      [0.22, -0.045, -0.39],
      [0.1, -0.026, -0.28],
      [0, 0, -0.17],
    ],
  );
  const tail = featherSurface(
    [0, 0.025, -0.54],
    [
      [-0.11, 0, -0.32],
      [0.11, 0, -0.32],
      [0.21, -0.035, -0.74],
      [0.08, -0.05, -0.8],
      [-0.08, -0.05, -0.8],
      [-0.21, -0.035, -0.74],
    ],
  );
  const plumage = new THREE.MeshStandardMaterial({ color: '#374354', flatShading: true });
  const wingCoverts = new THREE.MeshStandardMaterial({
    color: '#495a70',
    side: THREE.DoubleSide,
  });
  const flightFeathers = new THREE.MeshStandardMaterial({
    color: '#202a37',
    side: THREE.DoubleSide,
  });
  const dark = new THREE.MeshStandardMaterial({ color: '#141c26', flatShading: true });
  const eyes = new THREE.MeshStandardMaterial({ color: '#e7ddba', roughness: 0.45 });

  const birds = [
    { scale: 0.62, offset: -0.46, clearance: 0.86, wingOffset: 1.1 },
    { scale: 0.53, offset: 2.22, clearance: 0.69, wingOffset: 2.72 },
  ].map(({ scale, offset, clearance, wingOffset }, index) => {
    const bird = new THREE.Group();
    bird.name = `Cuervo ${index + 1}`;
    bird.scale.setScalar(scale);
    bird.rotation.order = 'YXZ';
    flock.add(bird);

    function addPart(
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      parent: THREE.Group,
      position: Point = [0, 0, 0],
      proportions: Point = [1, 1, 1],
    ) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      mesh.scale.set(...proportions);
      // Decorative birds leave the terrain selectable through them in inspection.
      mesh.raycast = () => {};
      parent.add(mesh);
    }

    addPart(oval, plumage, bird, [0, 0, -0.09], [0.27, 0.23, 0.44]);
    addPart(oval, plumage, bird, [0, 0.123, 0.335], [0.24, 0.222, 0.24]);
    addPart(bill, dark, bird, [0, 0.098, 0.632], [0.112, 0.079, 0.32]);
    addPart(tail, flightFeathers, bird);

    const wings = [-1, 1].map((side) => {
      addPart(oval, eyes, bird, [side * 0.183, 0.184, 0.484], [0.069, 0.07, 0.06]);
      addPart(oval, dark, bird, [side * 0.222, 0.186, 0.517], [0.039, 0.046, 0.044]);

      const shoulder = new THREE.Group();
      shoulder.name = side < 0 ? 'Ala izquierda' : 'Ala derecha';
      shoulder.position.set(side * 0.18, 0.045, 0);
      shoulder.scale.x = side;
      bird.add(shoulder);
      addPart(innerWing, wingCoverts, shoulder);

      const tip = new THREE.Group();
      tip.position.set(0.4, 0.004, -0.011);
      shoulder.add(tip);
      addPart(outerWing, flightFeathers, tip);
      return { side, shoulder, tip };
    });
    return { bird, wings, offset, clearance, wingOffset };
  });

  const radiusX = size.x * 0.28;
  const radiusZ = size.z * 0.22;
  const centerZ = size.z * 0.07;
  let elapsed = 0;
  let previous: number | undefined;

  function pose() {
    for (const { bird, wings, offset, clearance, wingOffset } of birds) {
      const orbit = elapsed * 0.55 + offset;
      const cos = Math.cos(orbit);
      const sin = Math.sin(orbit);
      bird.position.set(
        radiusX * cos,
        size.y + clearance + 0.08 * Math.cos(orbit * 2),
        centerZ + radiusZ * sin,
      );
      bird.rotation.set(
        0.055 * Math.sin(orbit * 2),
        Math.atan2(-radiusX * sin, radiusZ * cos),
        0.16 + 0.065 * sin,
      );

      const phase = elapsed * (Math.PI * 2 * 2.6) + wingOffset;
      const beats = 0.28 + 0.72 * ((1 + Math.cos(elapsed * 1.7 + wingOffset)) / 2) ** 2;
      for (const { side, shoulder, tip } of wings) {
        shoulder.rotation.z = side * (0.13 + 0.56 * beats * Math.sin(phase));
        tip.rotation.z = 0.24 * beats * Math.sin(phase - 0.65) - 0.03;
      }
    }
  }

  pose();
  return {
    update(time: number) {
      if (!Number.isFinite(time)) return;
      // The scene keeps its current poses when its clock pauses, resets or resumes.
      const delta = previous === undefined ? 0 : time - previous;
      previous = time;
      if (delta <= 0 || delta > 0.5) return;
      elapsed += delta;
      pose();
    },
  };
}
