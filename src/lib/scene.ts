/* ==========================================================================
   DERRETE — 3D Scene (REWORK, 05/12)
   One continuous scene, one vertical pour story:
   soft-serve cone -> glass taça -> sundae cup. The camera travels
   DOWNWARD as the visitor scrolls (y decreases, x stays centred);
   nothing ever slides sideways. The pour is the star: a continuous
   ribbon of soft-serve flows down from the vessel above and coils
   into the vessel below, revealed progressively by scroll progress.

   Realism work (v1 was rejected as too artificial):
   - Soft-serve is ONE continuous swept coil (parallel-transport tube
     along a helix + curled tip), never stacked torus rings.
   - Creamy material: procedural noise bump + roughness variation,
     sheen, soft clearcoat — no flat plastic shine.
   - Glass is a real double-walled lathe (outer + inner wall + rim)
     with transmission, ior 1.5 and a slight green edge tint.
   - Environment is a custom studio softbox scene (warm key panel,
     cool window, pink accent) so glass and cream have something
     believable to reflect — the plain RoomEnvironment is gone.
   - Waffle cone gets a real bump map so the grid reads as baked relief.

   Everything is hand-rolled: no external 3D models or textures.
   ========================================================================== */

import * as THREE from 'three';

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  /** Reduce visual load on low-power devices */
  quality?: 'high' | 'medium' | 'low';
  reducedMotion?: boolean;
}

const PALETTE = {
  mint: 0x7fd8b8,
  mintDeep: 0x4fb894,
  berry: 0xf28ba8,
  berryDeep: 0xd96a89,
  cream: 0xfff3d6,
  waffle: 0xc98a4b,
  waffleDark: 0x8a5a26,
  chocolate: 0x4a2c1a,
  strawberry: 0xe85d75,
  cherry: 0xb01e28,
  pistachio: 0xa8c686,
  lemon: 0xf2e394,
  sky: 0x6ea8fe,
  sun: 0xffd166,
};

/** Vertical layout — the whole story happens on the centre axis. */
const LAYOUT = {
  coneY: 0,
  tacaY: -4.2,
  cupY: -8.4,
  /** Camera travel from hero to the last vessel */
  drop: 8.4,
  /** Focus heights used to pick the vessel the user is looking at */
  focusY: [1.45, -3.15, -7.3],
};

/* ------------------------------------------------------------------ */
/* Procedural canvas textures                                          */
/* ------------------------------------------------------------------ */

function waffleTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c98a4b';
  ctx.fillRect(0, 0, size, size);

  // Diagonal crosshatch — the waffle grid
  ctx.strokeStyle = 'rgba(138, 90, 38, 0.85)';
  ctx.lineWidth = 7;
  for (let i = -size; i < size * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  // Warm speckle so the grid doesn't read as flat print
  for (let i = 0; i < 500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255, 220, 160, 0.16)' : 'rgba(90, 50, 15, 0.14)';
    ctx.fillRect(x, y, 2.5, 2.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Grayscale waffle bump: dark grooves on a light field, so the grid
    reads as baked relief instead of a printed pattern. */
function waffleBumpTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b8b8b8';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#404040';
  ctx.lineWidth = 9;
  for (let i = -size; i < size * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  // Raised diamonds between the grooves
  ctx.fillStyle = 'rgba(230, 230, 230, 0.5)';
  for (let x = 0; x < size; x += 32) {
    for (let y = 0; y < size; y += 32) {
      ctx.beginPath();
      ctx.arc(x + 16, y + 16, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

/** Soft grayscale noise — bump + roughness variation for cream.
    Mean grey ~0.6 so it modulates rather than flattens the base. */
function creamNoiseTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#999999';
  ctx.fillRect(0, 0, size, size);

  // Soft blotches
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 2 + Math.random() * 13;
    const v = 110 + Math.floor(Math.random() * 90);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${v}, ${v}, ${v}, 0.35)`);
    grad.addColorStop(1, `rgba(${v}, ${v}, ${v}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine speckle
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 90 + Math.floor(Math.random() * 110);
    ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.5)`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.needsUpdate = true;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Shared materials                                                    */
/* ------------------------------------------------------------------ */

let creamNoise: THREE.CanvasTexture | null = null;
function getCreamNoise() {
  if (!creamNoise) creamNoise = creamNoiseTexture();
  return creamNoise;
}

/** Creamy soft-serve: noise bump + roughness variation, sheen for the
    soft matte-gloss of real cream, gentle clearcoat — never flat plastic. */
function iceCreamMaterial(color: number) {
  const noise = getCreamNoise();
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.68,
    roughnessMap: noise,
    bumpMap: noise,
    bumpScale: 0.25,
    metalness: 0,
    clearcoat: 0.28,
    clearcoatRoughness: 0.55,
    sheen: 0.6,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xffffff),
    envMapIntensity: 0.55,
    specularIntensity: 0.5,
  });
}

function glassMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.03,
    metalness: 0,
    transmission: 1,
    thickness: 0.03,
    ior: 1.5,
    transparent: true,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.1,
    specularIntensity: 1,
    attenuationColor: new THREE.Color(0xcfe8d8),
    attenuationDistance: 2.5,
    side: THREE.DoubleSide,
  });
}

function syrupMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: PALETTE.berry,
    roughness: 0.06,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    transmission: 0.35,
    thickness: 0.25,
    attenuationColor: new THREE.Color(0xe85d75),
    attenuationDistance: 0.5,
    ior: 1.4,
    envMapIntensity: 1.4,
  });
}

function cherryMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: PALETTE.cherry,
    roughness: 0.08,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.6,
  });
}

const SPRINKLE_COLORS = [
  PALETTE.berry,
  PALETTE.mint,
  PALETTE.cream,
  PALETTE.sun,
  PALETTE.sky,
  PALETTE.strawberry,
];

function sprinkleMaterial(color: number) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.55,
    clearcoat: 0.25,
    clearcoatRoughness: 0.4,
    envMapIntensity: 0.5,
  });
}

/* ------------------------------------------------------------------ */
/* Swept tube — one continuous ribbon along a path, parallel-transport */
/* frames so the tube never twists. Indices run along the path, so     */
/* setDrawRange reveals the tube progressively (the pour).             */
/* ------------------------------------------------------------------ */

interface PathSample {
  p: THREE.Vector3;
  r: number;
}

function sweepTube(samples: PathSample[], radialSegments: number, material: THREE.Material) {
  const n = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Tangents by finite difference
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const a = samples[Math.max(0, i - 1)].p;
    const b = samples[Math.min(n - 1, i + 1)].p;
    tangents.push(new THREE.Vector3().subVectors(b, a).normalize());
  }

  // Parallel-transport frames
  const normals: THREE.Vector3[] = [];
  const binormals: THREE.Vector3[] = [];
  let normal = new THREE.Vector3(0, 0, 1);
  if (Math.abs(tangents[0].z) > 0.9) normal.set(1, 0, 0);
  normal.addScaledVector(tangents[0], -normal.dot(tangents[0])).normalize();
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      normal = normal.clone().addScaledVector(tangents[i], -normal.dot(tangents[i])).normalize();
    }
    const binormal = new THREE.Vector3().crossVectors(tangents[i], normal).normalize();
    // Re-orthogonalise the normal against the fresh binormal
    normal = new THREE.Vector3().crossVectors(binormal, tangents[i]).normalize();
    normals.push(normal.clone());
    binormals.push(binormal);
  }

  for (let i = 0; i < n; i++) {
    const { p, r } = samples[i];
    for (let j = 0; j <= radialSegments; j++) {
      const theta = (j / radialSegments) * Math.PI * 2;
      const dir = new THREE.Vector3()
        .addScaledVector(normals[i], Math.cos(theta))
        .addScaledVector(binormals[i], Math.sin(theta));
      positions.push(p.x + dir.x * r, p.y + dir.y * r, p.z + dir.z * r);
      uvs.push(j / radialSegments, (i / (n - 1)) * 8);
    }
  }

  const ring = radialSegments + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ring + j;
      const b = (i + 1) * ring + j;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return { mesh, indexCount: indices.length };
}

/* ------------------------------------------------------------------ */
/* Soft-serve paths                                                    */
/* ------------------------------------------------------------------ */

/** The classic soft-serve swirl: a descending helix that shrinks as it
    rises, ending in a curled tip. One continuous path, no rings. */
function swirlPath(opts: {
  turns: number;
  height: number;
  radiusBottom: number;
  radiusTop: number;
  tubeBottom: number;
  tubeTop: number;
  phase?: number;
}): PathSample[] {
  const samples: PathSample[] = [];
  const helixN = 170;
  const tEnd = 0.92;
  for (let i = 0; i <= helixN; i++) {
    const t = (i / helixN) * tEnd;
    const angle = (opts.phase ?? 0) + t * opts.turns * Math.PI * 2;
    const rr = THREE.MathUtils.lerp(opts.radiusBottom, opts.radiusTop, Math.pow(t, 0.85));
    samples.push({
      p: new THREE.Vector3(Math.cos(angle) * rr, t * opts.height, Math.sin(angle) * rr),
      r:
        THREE.MathUtils.lerp(opts.tubeBottom, opts.tubeTop, t) *
        (1 + 0.045 * Math.sin(t * opts.turns * Math.PI * 4)),
    });
  }
  // Curled tip — bends sideways and tapers to a point
  const last = samples[samples.length - 1].p;
  const tipN = 14;
  for (let i = 1; i <= tipN; i++) {
    const s = i / tipN;
    samples.push({
      p: new THREE.Vector3(
        last.x + 0.26 * s * s,
        last.y + 0.2 * s - 0.05 * s * s,
        last.z + 0.04 * s
      ),
      r: THREE.MathUtils.lerp(opts.tubeTop, 0.012, s),
    });
  }
  return samples;
}

/** The pour: a wobbling ribbon falls straight down, then coils flat
    into the vessel below and piles up. One continuous path — the
    stream and the fill are the same ribbon. */
function pourPath(opts: {
  startY: number;
  landY: number;
  wiggleRadius: number;
  wiggleTurns: number;
  tube: number;
  coilTurns: number;
  coilRadiusMax: number;
  coilRise: number;
  phase?: number;
}): { samples: PathSample[]; coilStart: number } {
  const samples: PathSample[] = [];
  const phase = opts.phase ?? 0.6;

  const descentN = 120;
  let angle = phase;
  for (let i = 0; i <= descentN; i++) {
    const t = i / descentN;
    angle = phase + t * opts.wiggleTurns * Math.PI * 2;
    const wob = opts.wiggleRadius * (1 - t * 0.3);
    samples.push({
      p: new THREE.Vector3(
        Math.cos(angle) * wob,
        THREE.MathUtils.lerp(opts.startY, opts.landY, t),
        Math.sin(angle) * wob
      ),
      r:
        opts.tube *
        (1 + 0.05 * Math.sin(t * opts.wiggleTurns * Math.PI * 6)) *
        (1 - 0.12 * t),
    });
  }

  const coilStart = samples.length;
  const coilN = 150;
  for (let i = 0; i <= coilN; i++) {
    const s = i / coilN;
    const a = angle + s * opts.coilTurns * Math.PI * 2;
    const coilR = THREE.MathUtils.lerp(0.06, opts.coilRadiusMax, Math.pow(s, 0.8));
    samples.push({
      p: new THREE.Vector3(
        Math.cos(a) * coilR,
        opts.landY + opts.coilRise * s,
        Math.sin(a) * coilR
      ),
      r: THREE.MathUtils.lerp(opts.tube * 0.92, opts.tube * 0.72, s),
    });
  }

  return { samples, coilStart };
}

/** Sprinkles resting on a path: pick samples, offset out to the tube
    surface in a random radial direction. */
function scatterSprinklesOnPath(
  parent: THREE.Group | THREE.Object3D,
  samples: PathSample[],
  fromIndex: number,
  count: number
) {
  const geo = new THREE.CapsuleGeometry(0.018, 0.05, 4, 8);
  const group = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const idx = fromIndex + Math.floor(Math.random() * (samples.length - fromIndex));
    const s = samples[Math.min(samples.length - 1, idx)];
    // Random outward direction (mostly up/out, so they sit on top)
    const dir = new THREE.Vector3(
      (Math.random() - 0.5) * 1.4,
      0.7 + Math.random() * 0.6,
      (Math.random() - 0.5) * 1.4
    ).normalize();
    const mesh = new THREE.Mesh(
      geo,
      sprinkleMaterial(SPRINKLE_COLORS[Math.floor(Math.random() * SPRINKLE_COLORS.length)])
    );
    mesh.position.copy(s.p).addScaledVector(dir, s.r * 0.95);
    mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    mesh.castShadow = true;
    group.add(mesh);
  }
  parent.add(group);
  return group;
}

/* ------------------------------------------------------------------ */
/* Builders                                                            */
/* ------------------------------------------------------------------ */

function buildCone() {
  const group = new THREE.Group();

  /* Waffle cone — lathe profile from the tip up to the rim */
  const profile: Array<[number, number]> = [
    [0.02, 0],
    [0.16, 0.1],
    [0.3, 0.42],
    [0.42, 0.8],
    [0.5, 1.12],
    [0.55, 1.36],
    [0.56, 1.45],
  ];
  const coneGeo = new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    64
  );
  coneGeo.computeVertexNormals();
  const waffleMat = new THREE.MeshStandardMaterial({
    map: waffleTexture(),
    bumpMap: waffleBumpTexture(),
    bumpScale: 0.6,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(coneGeo, waffleMat);
  cone.castShadow = true;
  cone.receiveShadow = true;
  group.add(cone);

  // Rim ring
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 14, 48), waffleMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.45;
  rim.castShadow = true;
  group.add(rim);

  // Cap the opening so you never see inside the cone
  const cap = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 48),
    new THREE.MeshStandardMaterial({ color: PALETTE.waffleDark, roughness: 0.9 })
  );
  cap.rotation.x = -Math.PI / 2;
  cap.position.y = 1.43;
  group.add(cap);

  /* The swirl on top — one continuous coil, not stacked rings */
  const swirlSamples = swirlPath({
    turns: 4.5,
    height: 1.1,
    radiusBottom: 0.52,
    radiusTop: 0.1,
    tubeBottom: 0.175,
    tubeTop: 0.05,
    phase: 0.4,
  });
  const swirl = sweepTube(swirlSamples, 20, iceCreamMaterial(PALETTE.mint));
  swirl.mesh.position.y = 1.38;
  group.add(swirl.mesh);
  scatterSprinklesOnPath(group, swirlSamples.map((s) => ({ p: s.p.clone().add(new THREE.Vector3(0, 1.38, 0)), r: s.r })), 0, 30);

  /* Strawberry drizzle — a helix tube draped ON the swirl surface,
     hugging the coil instead of floating around it */
  const helix: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const angle = t * Math.PI * 4;
    // Same profile as the swirl: centre radius + tube radius, minus a hair
    const radius =
      THREE.MathUtils.lerp(0.52, 0.1, Math.pow(t, 0.85)) +
      THREE.MathUtils.lerp(0.175, 0.05, t) -
      0.01;
    helix.push(
      new THREE.Vector3(Math.cos(angle) * radius, 1.5 + t * 0.95, Math.sin(angle) * radius)
    );
  }
  const drizzleCurve = new THREE.CatmullRomCurve3(helix);
  const drizzle = new THREE.Mesh(
    new THREE.TubeGeometry(drizzleCurve, 96, 0.028, 8, false),
    syrupMaterial()
  );
  drizzle.castShadow = true;
  group.add(drizzle);

  return group;
}

/** Classic dessert bowl on a stem — real double-walled glass:
    the lathe profile runs up the outside, over the rim and back down
    the inside, so the wall has true thickness. */
function buildTacaGlass() {
  const profile: Array<[number, number]> = [
    [0.0, 0.0],
    [0.3, 0.0],
    [0.42, 0.02],
    [0.44, 0.06],
    [0.38, 0.1],
    [0.2, 0.16],
    [0.16, 0.3],
    [0.15, 0.42],
    [0.2, 0.55],
    [0.38, 0.68],
    [0.62, 0.85],
    [0.78, 1.0],
    [0.82, 1.08],
    [0.8, 1.12],
    [0.76, 1.12],
    [0.74, 1.06],
    [0.7, 0.96],
    [0.55, 0.82],
    [0.36, 0.72],
    [0.2, 0.68],
    [0.0, 0.66],
  ];
  const geo = new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    72
  );
  geo.computeVertexNormals();
  const glass = new THREE.Mesh(geo, glassMaterial());
  glass.castShadow = true;
  return glass;
}

/** Tall sundae cup — same double-wall construction. */
function buildCupGlass() {
  const profile: Array<[number, number]> = [
    [0.0, 0.0],
    [0.3, 0.0],
    [0.36, 0.03],
    [0.38, 0.08],
    [0.37, 0.3],
    [0.39, 0.7],
    [0.41, 1.1],
    [0.43, 1.4],
    [0.44, 1.48],
    [0.4, 1.48],
    [0.38, 1.4],
    [0.36, 1.0],
    [0.34, 0.5],
    [0.33, 0.15],
    [0.0, 0.1],
  ];
  const geo = new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    72
  );
  geo.computeVertexNormals();
  const glass = new THREE.Mesh(geo, glassMaterial());
  glass.castShadow = true;
  return glass;
}

function buildCherry() {
  const group = new THREE.Group();
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.14, 32, 24), cherryMaterial());
  cherry.castShadow = true;
  group.add(cherry);

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.12, 0),
    new THREE.Vector3(0.07, 0.26, -0.02),
    new THREE.Vector3(0.19, 0.32, 0.02),
  ]);
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(stemCurve, 12, 0.015, 6, false),
    new THREE.MeshStandardMaterial({ color: 0x5a7d3c, roughness: 0.7 })
  );
  group.add(stem);
  return group;
}

/** Syrup helix draped over a fill — revealed with the pour. */
function buildSyrupHelix(radiusTop: number, radiusBottom: number, yBottom: number, yTop: number, turns: number) {
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const angle = t * Math.PI * 2 * turns;
    const radius = THREE.MathUtils.lerp(radiusBottom, radiusTop, t);
    points.push(
      new THREE.Vector3(Math.cos(angle) * radius, THREE.MathUtils.lerp(yBottom, yTop, t), Math.sin(angle) * radius)
    );
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, 120, 0.026, 8, false);
  const mesh = new THREE.Mesh(geo, syrupMaterial());
  mesh.castShadow = true;
  return { mesh, indexCount: geo.index ? geo.index.count : 0 };
}

/* ------------------------------------------------------------------ */
/* Studio environment — softbox panels the glass and cream reflect     */
/* ------------------------------------------------------------------ */

function buildStudioEnvironment(renderer: THREE.WebGLRenderer) {
  const envScene = new THREE.Scene();

  const panel = (
    w: number,
    h: number,
    color: [number, number, number],
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), side: THREE.DoubleSide })
    );
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    envScene.add(mesh);
  };

  // Big warm softbox overhead, offset so its reflection in the glass
  // is a streak, not a flood — a centred panel washes the taça bowl white
  panel(7, 4.5, [3.2, 2.8, 2.2], -3.5, 7, 1.5, Math.PI / 2.15, 0);
  // Cool window on the left
  panel(4, 7, [1.1, 1.9, 3.1], -7.5, 2, 0, 0, Math.PI / 2);
  // Warm strip on the right
  panel(2.5, 6, [3.6, 2.2, 1.1], 7.5, 1.5, 1, 0, -Math.PI / 2);
  // Bright panel behind the vessels (what the camera-facing glass shows)
  panel(9, 4.5, [2.6, 2.6, 2.9], 0, 2.5, -7.5, 0, 0);
  // Pink accent for a kiss of colour in the reflections
  panel(3, 3, [3.0, 1.1, 1.5], 4.5, 4.5, -4.5, 0, -0.5);
  // Low front fill so the cream never goes muddy
  panel(8, 2, [1.4, 1.5, 1.4], 0, -1, 6, -0.6, 0);
  // Dark floor
  panel(20, 20, [0.05, 0.09, 0.09], 0, -9.5, 0, Math.PI / 2, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  return envRT;
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

export function createScene({ canvas, quality = 'high', reducedMotion = false }: SceneOptions) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: quality === 'high',
    alpha: true,
    powerPreference: 'high-performance',
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, quality === 'high' ? 2 : 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 100);

  /* Environment — custom studio softboxes, used only as a reflection
     source. Without bright panels the glass has nothing to catch. */
  const envRT = buildStudioEnvironment(renderer);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.9;

  /* Lighting — warm key with soft shadows, cool rim, pink fill */
  const ambient = new THREE.AmbientLight(0xd8fff0, 0.7);
  scene.add(ambient);

  const key = new THREE.DirectionalLight(0xfff2e0, 3.0);
  key.position.set(-4, 9, 5);
  key.target.position.set(0, -4, 0);
  scene.add(key.target);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 32;
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 9;
  key.shadow.camera.bottom = -9;
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x7fd8b8, 1.8);
  rim.position.set(5, 0, -4);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0xf2a0b5, 1.0);
  fill.position.set(4, -2, 5);
  scene.add(fill);

  const warmPoint = new THREE.PointLight(0xffe8c8, 18, 22, 2);
  warmPoint.position.set(0, 2.5, 4.5);
  scene.add(warmPoint);

  /* ============================================================
     VESSELS — stacked vertically on the centre axis
     ============================================================ */
  const coneGroup = buildCone();
  coneGroup.position.set(0, LAYOUT.coneY, 0);
  const tacaGroup = new THREE.Group();
  tacaGroup.position.set(0, LAYOUT.tacaY, 0);
  tacaGroup.add(buildTacaGlass());
  const cupGroup = new THREE.Group();
  cupGroup.position.set(0, LAYOUT.cupY, 0);
  cupGroup.add(buildCupGlass());
  scene.add(coneGroup, tacaGroup, cupGroup);

  const vignettes = [
    { group: coneGroup, focusY: LAYOUT.focusY[0], rotation: 0 },
    { group: tacaGroup, focusY: LAYOUT.focusY[1], rotation: 0 },
    { group: cupGroup, focusY: LAYOUT.focusY[2], rotation: 0 },
  ];

  /* ============================================================
     POUR 1 — cone -> taça (world coords: y 0 down to the bowl)
     ============================================================ */
  const pour1Path = pourPath({
    startY: -0.02,
    landY: -3.15,
    wiggleRadius: 0.13,
    wiggleTurns: 2.5,
    tube: 0.14,
    coilTurns: 2.4,
    coilRadiusMax: 0.5,
    coilRise: 0.45,
  });
  const pour1 = sweepTube(pour1Path.samples, 18, iceCreamMaterial(PALETTE.mint));
  pour1.mesh.visible = false;
  scene.add(pour1.mesh);

  // Creamy pool under the coil so the fill reads as one mass
  const pool1 = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 40, 24),
    iceCreamMaterial(PALETTE.mint)
  );
  pool1.scale.set(1, 0.45, 1);
  pool1.position.set(0, -3.12, 0);
  pool1.castShadow = true;
  pool1.visible = false;
  scene.add(pool1);

  // Syrup + cherry finish on the taça fill
  const syrup1 = buildSyrupHelix(0.1, 0.38, -2.68, -2.48, 1.5);
  syrup1.mesh.visible = false;
  scene.add(syrup1.mesh);
  const cherry1 = buildCherry();
  cherry1.position.set(0.05, -2.35, 0.05);
  cherry1.scale.setScalar(0.001);
  scene.add(cherry1);
  const sprinkles1 = scatterSprinklesOnPath(scene, pour1Path.samples, pour1Path.coilStart, 14);
  sprinkles1.visible = false;

  /* ============================================================
     POUR 2 — taça -> sundae cup (world coords: below the taça foot
     down into the cup)
     ============================================================ */
  const pour2Path = pourPath({
    startY: -4.35,
    landY: -8.05,
    wiggleRadius: 0.12,
    wiggleTurns: 2.5,
    tube: 0.13,
    coilTurns: 2.0,
    coilRadiusMax: 0.3,
    coilRise: 1.0,
    phase: 2.2,
  });
  const pour2 = sweepTube(pour2Path.samples, 18, iceCreamMaterial(PALETTE.mint));
  pour2.mesh.visible = false;
  scene.add(pour2.mesh);

  const pool2 = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 40, 24),
    iceCreamMaterial(PALETTE.mint)
  );
  pool2.scale.set(1, 0.4, 1);
  pool2.position.set(0, -7.95, 0);
  pool2.castShadow = true;
  pool2.visible = false;
  scene.add(pool2);

  const syrup2 = buildSyrupHelix(0.08, 0.28, -7.0, -6.82, 1.5);
  syrup2.mesh.visible = false;
  scene.add(syrup2.mesh);
  const cherry2 = buildCherry();
  cherry2.position.set(0.03, -6.62, 0.03);
  cherry2.scale.setScalar(0.001);
  scene.add(cherry2);
  const sprinkles2 = scatterSprinklesOnPath(scene, pour2Path.samples, pour2Path.coilStart, 10);
  sprinkles2.visible = false;

  /* ============================================================
     SYRUP DRIPS — pink beads sliding down the outside of the taça
     ============================================================ */
  const bowlRadiusAt = (worldY: number) => {
    const local = worldY - LAYOUT.tacaY;
    const t = THREE.MathUtils.clamp((local - 0.55) / 0.53, 0, 1);
    return 0.2 + t * 0.62;
  };
  const drips: Array<{ mesh: THREE.Mesh; angle: number; y: number; speed: number }> = [];
  for (let i = 0; i < 3; i++) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), syrupMaterial());
    mesh.scale.y = 1.5;
    const angle = (i / 3) * Math.PI * 2 + 0.6;
    const y = -3.1 - i * 0.18;
    mesh.position.set(
      Math.cos(angle) * (bowlRadiusAt(y) + 0.02),
      y,
      Math.sin(angle) * (bowlRadiusAt(y) + 0.02)
    );
    scene.add(mesh);
    drips.push({ mesh, angle, y, speed: 0.1 + i * 0.03 });
  }

  /* ============================================================
     FALLING SPRINKLES — above the taça and above the cup, looping
     ============================================================ */
  const makeFalling = (count: number, yTop: number, yBottom: number) => {
    const group = new THREE.Group();
    const items: Array<{ mesh: THREE.Mesh; speed: number; sway: number; phase: number }> = [];
    const geo = new THREE.CapsuleGeometry(0.02, 0.055, 4, 8);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        geo,
        sprinkleMaterial(SPRINKLE_COLORS[Math.floor(Math.random() * SPRINKLE_COLORS.length)])
      );
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.3 + Math.random() * 0.85;
      mesh.position.set(
        Math.cos(angle) * radius,
        yBottom + Math.random() * (yTop - yBottom),
        Math.sin(angle) * radius
      );
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      group.add(mesh);
      items.push({
        mesh,
        speed: 0.45 + Math.random() * 0.55,
        sway: 0.1 + Math.random() * 0.2,
        phase: Math.random() * Math.PI * 2,
      });
    }
    scene.add(group);
    return { group, items, yTop, yBottom };
  };
  const fallingCount = quality === 'low' ? 24 : quality === 'medium' ? 36 : 48;
  const fallingTaca = makeFalling(fallingCount, -1.6, -3.1);
  const fallingCup = makeFalling(Math.floor(fallingCount * 0.7), -5.3, -6.8);

  /* ============================================================
     FROST SPARKLES (cone) — tiny points drifting upward
     ============================================================ */
  const frostCount = quality === 'low' ? 30 : 60;
  const frostPositions = new Float32Array(frostCount * 3);
  const frostPhases = new Float32Array(frostCount);
  for (let i = 0; i < frostCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.6 + Math.random() * 1.1;
    frostPositions[i * 3] = Math.cos(angle) * radius;
    frostPositions[i * 3 + 1] = Math.random() * 3;
    frostPositions[i * 3 + 2] = Math.sin(angle) * radius;
    frostPhases[i] = Math.random() * Math.PI * 2;
  }
  const frostGeometry = new THREE.BufferGeometry();
  frostGeometry.setAttribute('position', new THREE.BufferAttribute(frostPositions, 3));
  const frost = new THREE.Points(
    frostGeometry,
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.035,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  coneGroup.add(frost);

  /* ============================================================
     GROUND — one invisible shadow catcher under each vessel
     ============================================================ */
  for (const gy of [LAYOUT.coneY - 0.02, LAYOUT.tacaY - 0.02, LAYOUT.cupY - 0.02]) {
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(1.8, 48),
      new THREE.ShadowMaterial({ opacity: 0.32, color: 0x000000 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = gy;
    ground.receiveShadow = true;
    scene.add(ground);
  }

  /* ============================================================
     SCROLL — camera travels DOWN the stack, x stays centred
     ============================================================ */
  const smooth01 = (a: number, b: number, x: number) => {
    const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  let scrollTarget = 0; // 0 = cone, 1 = sundae cup
  let scrollCurrent = 0;
  let heroFactorTarget = 1; // 1 = top of the page (hero), 0 = journey
  let heroFactorCurrent = 1;

  const setScrollProgress = (p: number) => {
    scrollTarget = THREE.MathUtils.clamp(p, 0, 1);
    if (reducedMotion) scrollCurrent = 0;
  };

  const setHeroFactor = (f: number) => {
    heroFactorTarget = THREE.MathUtils.clamp(f, 0, 1);
    if (reducedMotion) heroFactorCurrent = 0;
  };

  const lookYNow = () => 1.05 + heroFactorCurrent * 0.25 - scrollCurrent * LAYOUT.drop;

  const focusedVignette = () => {
    const ly = lookYNow();
    let best = vignettes[0];
    let bestD = Infinity;
    for (const v of vignettes) {
      const d = Math.abs(v.focusY - ly);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  };

  /* ============================================================
     INTERACTION — drag spins the focused vessel, hover tilts it
     ============================================================ */
  let pointerX = 0;
  let pointerY = 0;
  let dragging = false;
  let dragLastX = 0;
  let dragVelocity = 0;
  let velocity = 0;

  const onPointerMove = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (dragging) {
      const dx = event.clientX - dragLastX;
      dragLastX = event.clientX;
      dragVelocity = dx * 0.012;
      const focused = focusedVignette();
      focused.rotation += dragVelocity;
      pointerX = (event.clientX - rect.left) / rect.width - 0.5;
      pointerY = (event.clientY - rect.top) / rect.height - 0.5;
      return;
    }
    pointerX = (event.clientX - rect.left) / rect.width - 0.5;
    pointerY = (event.clientY - rect.top) / rect.height - 0.5;
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragging = true;
    dragLastX = event.clientX;
    dragVelocity = 0;
    canvas.setPointerCapture?.(event.pointerId);
    canvas.style.cursor = 'grabbing';
  };

  const onPointerUp = (event: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    canvas.releasePointerCapture?.(event.pointerId);
    canvas.style.cursor = 'grab';
    velocity = dragVelocity * 12;
  };

  const onPointerLeave = () => {
    if (dragging) return;
    pointerX = 0;
    pointerY = 0;
  };

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);

  /* ============================================================
     RESIZE — frame the focused model for the viewport shape
     ============================================================ */
  let baseZ = 7.4;
  let baseY = 2.1;
  let lookY = 1.05;
  let heroLift = 0.25;
  let aspectScale = 1;

  const resize = () => {
    const parent = canvas.parentElement;
    if (!parent) return;
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    if (width === 0 || height === 0) return;

    renderer.setSize(width, height, false);
    camera.aspect = width / height;

    const aspect = width / height;
    if (aspect < 0.9) {
      // Tall & narrow — pull back, look higher so the model clears the text card;
      // shrink the models a touch so the tall cone fits the phone frame.
      baseZ = 11.0;
      baseY = 2.6;
      lookY = 1.4;
      heroLift = 0.9;
      aspectScale = 0.8;
      camera.fov = 40;
    } else if (aspect < 1.25) {
      baseZ = 8.8;
      baseY = 2.4;
      lookY = 1.2;
      heroLift = 0.5;
      aspectScale = 0.95;
      camera.fov = 36;
    } else {
      // Square or wide — desktop
      baseZ = 7.4;
      baseY = 2.1;
      lookY = 1.05;
      heroLift = 0.25;
      aspectScale = 1;
      camera.fov = 33;
    }

    camera.updateProjectionMatrix();
  };

  const observer = new ResizeObserver(resize);
  if (canvas.parentElement) observer.observe(canvas.parentElement);
  resize();

  /* ============================================================
     ANIMATION LOOP
     ============================================================ */
  const clock = new THREE.Clock();
  let elapsed = 0;
  let rafId = 0;
  let running = true;

  const updateFalling = (
    set: { items: Array<{ mesh: THREE.Mesh; speed: number; sway: number; phase: number }>; yTop: number; yBottom: number },
    delta: number
  ) => {
    for (const s of set.items) {
      s.mesh.position.y -= s.speed * delta;
      s.mesh.position.x += Math.sin(elapsed * 1.2 + s.phase) * s.sway * delta;
      s.mesh.rotation.x += delta * 2;
      s.mesh.rotation.z += delta * 1.4;
      if (s.mesh.position.y < set.yBottom) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 0.3 + Math.random() * 0.85;
        s.mesh.position.set(
          Math.cos(angle) * radius,
          set.yTop + Math.random() * 0.4,
          Math.sin(angle) * radius
        );
      }
    }
  };

  const render = () => {
    if (!running) return;
    rafId = requestAnimationFrame(render);

    const delta = Math.min(clock.getDelta(), 0.5);
    // The cap is generous (0.5s) on purpose: on very slow renderers a
    // tight cap would starve the scroll smoothing — the pan must converge
    // even at a few frames per second.
    elapsed += delta;

    /* Smooth the scroll pan — frame-rate independent so slow devices
       converge just as fast as fast ones. */
    const smooth = 1 - Math.exp(-delta * 4.5);
    scrollCurrent += (scrollTarget - scrollCurrent) * smooth;
    if (Math.abs(scrollTarget - scrollCurrent) < 0.0005) scrollCurrent = scrollTarget;
    heroFactorCurrent += (heroFactorTarget - heroFactorCurrent) * smooth;
    if (Math.abs(heroFactorTarget - heroFactorCurrent) < 0.0005) {
      heroFactorCurrent = heroFactorTarget;
    }

    // Camera travels straight DOWN the stack; x never moves.
    const lookYTarget = lookY + heroFactorCurrent * heroLift - scrollCurrent * LAYOUT.drop;
    camera.position.set(0, baseY - scrollCurrent * LAYOUT.drop, baseZ);
    camera.lookAt(0, lookYTarget, 0);

    const focused = focusedVignette();

    /* Idle auto-rotation + flick inertia on the focused vessel */
    if (!reducedMotion) {
      if (!dragging) {
        focused.rotation += 0.12 * delta;
        velocity *= 0.94;
      } else {
        velocity *= 0.9;
      }
      focused.rotation += velocity * delta;
      focused.group.rotation.y = focused.rotation;
      focused.group.rotation.x = -pointerY * 0.12;
    }

    /* Neighbours ease back to rest */
    for (const v of vignettes) {
      if (v === focused) continue;
      v.group.rotation.y += (0 - v.group.rotation.y) * 0.03;
      v.group.rotation.x += (0 - v.group.rotation.x) * 0.03;
      // The unfocused vessels sit a touch smaller
      const targetScale = aspectScale * 0.96;
      v.group.scale.setScalar(v.group.scale.x + (targetScale - v.group.scale.x) * 0.03);
    }
    focused.group.scale.setScalar(
      focused.group.scale.x + (aspectScale - focused.group.scale.x) * 0.05
    );

    /* Gentle bob on the cone only (the vessels below are tied to the
       pour streams, so they stay put) */
    coneGroup.position.y = LAYOUT.coneY + Math.sin(elapsed * 0.7) * 0.015;

    /* ---- Pours, driven by scroll progress ---- */
    const pour1Progress = smooth01(0.3, 0.58, scrollCurrent);
    const pour2Progress = smooth01(0.66, 0.92, scrollCurrent);

    pour1.mesh.visible = pour1Progress > 0.002;
    if (pour1.mesh.visible) {
      pour1.mesh.geometry.setDrawRange(0, Math.floor(pour1.indexCount * pour1Progress));
    }
    pool1.visible = pour1Progress > 0.5;
    if (pool1.visible) {
      const s = 0.01 + 0.99 * smooth01(0.5, 1, pour1Progress);
      pool1.scale.set(s, 0.45 * s, s);
    }
    syrup1.mesh.visible = pour1Progress > 0.7;
    if (syrup1.mesh.visible) {
      syrup1.mesh.geometry.setDrawRange(
        0,
        Math.floor(syrup1.indexCount * smooth01(0.7, 1, pour1Progress))
      );
    }
    cherry1.scale.setScalar(Math.max(0.001, smooth01(0.85, 1, pour1Progress)));
    sprinkles1.visible = pour1Progress > 0.85;

    pour2.mesh.visible = pour2Progress > 0.002;
    if (pour2.mesh.visible) {
      pour2.mesh.geometry.setDrawRange(0, Math.floor(pour2.indexCount * pour2Progress));
    }
    pool2.visible = pour2Progress > 0.5;
    if (pool2.visible) {
      const s = 0.01 + 0.99 * smooth01(0.5, 1, pour2Progress);
      pool2.scale.set(s, 0.4 * s, s);
    }
    syrup2.mesh.visible = pour2Progress > 0.7;
    if (syrup2.mesh.visible) {
      syrup2.mesh.geometry.setDrawRange(
        0,
        Math.floor(syrup2.indexCount * smooth01(0.7, 1, pour2Progress))
      );
    }
    cherry2.scale.setScalar(Math.max(0.001, smooth01(0.85, 1, pour2Progress)));
    sprinkles2.visible = pour2Progress > 0.85;

    if (!reducedMotion) {
      updateFalling(fallingTaca, delta);
      updateFalling(fallingCup, delta);

      /* Syrup drips sliding down the taça glass */
      for (const drip of drips) {
        drip.y -= drip.speed * delta;
        if (drip.y < -3.65) drip.y = -3.08;
        const r = bowlRadiusAt(drip.y) + 0.02;
        drip.mesh.position.set(Math.cos(drip.angle) * r, drip.y, Math.sin(drip.angle) * r);
      }

      /* Frost sparkles drifting up around the cone */
      const pos = frostGeometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < frostCount; i++) {
        let y = pos.getY(i) + delta * 0.12;
        if (y > 3.1) y = 0;
        pos.setY(i, y);
        pos.setX(i, pos.getX(i) + Math.sin(elapsed * 0.5 + frostPhases[i]) * 0.0006);
      }
      pos.needsUpdate = true;
    }

    renderer.render(scene, camera);
  };

  render();

  /* ============================================================
     PAUSE WHEN HIDDEN — save battery and CPU
     ============================================================ */
  const onVisibilityChange = () => {
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(rafId);
    } else {
      running = true;
      clock.getDelta();
      render();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  /* ============================================================
     CLEANUP
     ============================================================ */
  const destroy = () => {
    running = false;
    cancelAnimationFrame(rafId);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);

    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
    });

    renderer.dispose();
    envRT.dispose();
  };

  return { destroy, renderer, scene, camera, setScrollProgress, setHeroFactor };
}
