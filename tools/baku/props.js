// Scenery props for every track, each at the origin of static/models/props.glb. the game scatters them with
// MultiMeshes and tints each one: 'Foliage' (swaying leaves), 'Tint' (anything else that takes a colour)
// and 'Crowd' use the MultiMesh instance colour.
import bpy from 'bpy';
import { MeshBuilder } from './lib.js';

export const PROP_KINDS = ['TreeRound', 'TreePine', 'Bush', 'Cloud', 'Fan', 'Balloon', 'Palm', 'Cactus', 'SnowPine',
  'Snowman', 'Boulder', 'HayBale', 'Umbrella'];

function random(seed) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
}

export function buildProps() {
  const rnd = random(99);
  const puffy = new MeshBuilder();
  puffy.cylinderZ([0, 0, 0], 0.4, 3.2, 6, 'Bark', 0.28);
  puffy.blob([0, 0, 5.0], [2.8, 2.8, 2.5], 1, 'Foliage', { lumpy: 0.12, rnd });
  puffy.blob([1.3, 0.6, 6.4], [1.7, 1.7, 1.5], 0, 'Foliage', { lumpy: 0.1, rnd });
  puffy.build('TreeRound');

  const pine = new MeshBuilder();
  pine.cylinderZ([0, 0, 0], 0.35, 2.0, 6, 'Bark', 0.25);
  for (const [z, r, h] of [[1.6, 2.6, 3.4], [3.6, 2.0, 3.0], [5.4, 1.4, 2.8]]) {
    pine.cylinderZ([0, 0, z], r, h, 8, 'Foliage', 0.05);
  }
  pine.build('TreePine');

  const bush = new MeshBuilder();
  for (const [x, y, r] of [[0, 0, 1.2], [0.9, 0.4, 0.9], [-0.8, 0.5, 0.85], [0.2, -0.8, 0.8]]) {
    bush.blob([x, y, r * 0.7], [r, r, r * 0.85], 0, 'Foliage', { lumpy: 0.15, rnd });
  }
  bush.build('Bush');

  const cloud = new MeshBuilder();
  for (const [x, y, z, r] of [[0, 0, 0, 1], [1.1, 0.2, -0.15, 0.75], [-1.05, -0.1, -0.2, 0.7], [0.4, -0.6, 0.2, 0.6],
    [-0.4, 0.6, 0.1, 0.6]]) {
    cloud.blob([x * 18, y * 18, z * 10], [r * 17, r * 15, r * 10], 1, 'Cloud', { lumpy: 0.1, rnd });
  }
  cloud.build('Cloud');

  // A fan: a body and a head. The game tints the body and makes them jump.
  const fan = new MeshBuilder();
  fan.roundLoftY([
    { y: -0.12, w: 0.18, z0: 0.0, z1: 0.75 },
    { y: 0.12, w: 0.18, z0: 0.0, z1: 0.75 },
  ], 6, 2.5, 'Crowd');
  fan.blob([0, 0, 0.95], [0.16, 0.16, 0.18], 0, 'Skin');
  fan.build('Fan');

  // Hot-air balloon: tinted gores between white ones, a wicker basket on ropes.
  const balloon = new MeshBuilder();
  const gores = 12;
  const profile = [[0.0, 2.2], [1.5, 3.4], [4, 6.2], [7, 8.0], [10, 8.4], [13, 7.6], [15.5, 5.4], [17, 2.6], [17.6, 0.3]];
  const rings = profile.map(([z, r]) => {
    const ring = [];
    for (let i = 0; i < gores; i++) {
      const a = (i / gores) * Math.PI * 2;
      ring.push(balloon.v([Math.cos(a) * r, Math.sin(a) * r, z + 4]));
    }
    return ring;
  });
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let i = 0; i < gores; i++) {
      const j = (i + 1) % gores;
      balloon.f([rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]], i % 2 ? 'Tint' : 'KerbWhite');
    }
  }
  balloon.f([...rings[rings.length - 1]], 'Tint');
  balloon.box([-0.8, -0.8, 0], [0.8, 0.8, 1.1], 'Bark');
  for (const [x, y] of [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]]) {
    balloon.strut([x, y, 1.1], [x * 2.6, y * 2.6, 4.0], 0.03, 'Carbon');
  }
  balloon.build('Balloon');

  // Palm: a leaning, ringed trunk and drooping fronds (both sides drawn) round three coconuts.
  const palm = new MeshBuilder();
  const trunk = (z) => [0.05 * z * z * 0.25, 0, z];
  for (let k = 0; k < 6; k++) {
    const z0 = k * 1.25, z1 = z0 + 1.25;
    palm.tube(trunk(z0), trunk(z1), 0.34 - k * 0.03, 7, k % 2 ? 'Bark' : 'HayEnd', 0.3 - k * 0.03);
  }
  const top = trunk(7.5);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.3;
    const dir = [Math.cos(a), Math.sin(a)];
    const side = [-dir[1], dir[0]];
    const len = 4.2 + (k % 3) * 0.4;
    const spine = [];
    for (let t = 0; t <= 4; t++) {
      const u = t / 4;
      spine.push([top[0] + dir[0] * len * u, top[1] + dir[1] * len * u, top[2] + 0.6 * u - 2.6 * u * u, 0.85 * Math.sin(Math.PI * Math.min(u + 0.15, 1))]);
    }
    for (let t = 0; t + 1 < spine.length; t++) {
      const [x0, y0, z0, w0] = spine[t], [x1, y1, z1, w1] = spine[t + 1];
      const edge = (x, y, z, w, s) => [x + side[0] * w * s, y + side[1] * w * s, z - 0.15 * w];
      // A shallow V along the spine, so the two halves of a frond catch the light differently.
      for (const s of [1, -1]) {
        palm.twoSided([edge(x0, y0, z0, w0, s), edge(x1, y1, z1, w1, s), [x1, y1, z1 + 0.12], [x0, y0, z0 + 0.12]], 'Foliage');
      }
    }
  }
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    palm.blob([top[0] + Math.cos(a) * 0.35, top[1] + Math.sin(a) * 0.35, top[2] - 0.35], [0.26, 0.26, 0.3], 0, 'Bark');
  }
  palm.build('Palm');

  // Saguaro: a round column with two arms and a pink flower on top. Tinted green per cactus.
  const cactus = new MeshBuilder();
  cactus.tube([0, 0, 0], [0, 0, 4.0], 0.48, 8, 'Tint', 0.44, { cap1: false });
  cactus.blob([0, 0, 4.0], [0.44, 0.44, 0.4], 1, 'Tint');
  for (const [s, z, out, up] of [[1, 1.6, 1.0, 1.6], [-1, 2.3, 0.85, 1.3]]) {
    cactus.tube([0, 0, z], [s * out, 0, z + 0.15], 0.3, 6, 'Tint', 0.28);
    cactus.tube([s * out, 0, z], [s * out, 0, z + up], 0.28, 6, 'Tint', 0.26, { cap1: false });
    cactus.blob([s * out, 0, z + up], [0.26, 0.26, 0.24], 0, 'Tint');
  }
  cactus.blob([0, 0, 4.42], [0.2, 0.2, 0.12], 0, 'FlagPink');
  cactus.build('Cactus');

  // Snowy pine: tinted tiers, each with a cap of snow.
  const snowPine = new MeshBuilder();
  snowPine.cylinderZ([0, 0, 0], 0.35, 2.0, 6, 'Bark', 0.25);
  for (const [z, r, h] of [[1.6, 2.6, 3.4], [3.6, 2.0, 3.0], [5.4, 1.4, 2.8]]) {
    snowPine.cylinderZ([0, 0, z], r, h, 8, 'Tint', 0.05);
    snowPine.cylinderZ([0, 0, z + h * 0.42], r * 0.62, h * 0.6, 8, 'Snow', 0.02);
  }
  snowPine.build('SnowPine');

  // Snowman with a carrot nose, coal eyes and buttons, stick arms, a top hat and a tinted scarf.
  const snowman = new MeshBuilder();
  snowman.blob([0, 0, 0.9], [1.0, 1.0, 0.95], 1, 'Snow');
  snowman.blob([0, 0, 2.3], [0.72, 0.72, 0.68], 1, 'Snow');
  snowman.blob([0, 0, 3.35], [0.5, 0.5, 0.5], 1, 'Snow');
  snowman.tube([0, 0, 2.85], [0, 0, 3.05], 0.6, 10, 'Tint');
  snowman.tube([0.25, -0.45, 2.85], [0.45, -0.6, 2.2], 0.13, 4, 'Tint', 0.12);
  snowman.cylinderZ([0, 0, 3.75], 0.62, 0.08, 10, 'Carbon');
  snowman.cylinderZ([0, 0, 3.8], 0.4, 0.7, 10, 'Carbon');
  snowman.tube([0, -0.45, 3.35], [0, -1.05, 3.3], 0.1, 6, 'Carrot', 0.01);
  for (const x of [-0.18, 0.18]) snowman.blob([x, -0.44, 3.5], [0.06, 0.04, 0.07], 0, 'Carbon');
  for (const z of [2.1, 2.45, 2.75]) snowman.blob([0, -0.7 + Math.abs(z - 2.4) * 0.15, z], [0.07, 0.04, 0.07], 0, 'Carbon');
  for (const s of [1, -1]) {
    snowman.strut([s * 0.6, 0, 2.5], [s * 1.6, 0, 3.2], 0.05, 'Bark');
    snowman.strut([s * 1.35, 0, 3.03], [s * 1.6, 0.15, 3.45], 0.035, 'Bark');
  }
  snowman.build('Snowman');

  const boulder = new MeshBuilder();
  boulder.blob([0, 0, 0.6], [1.6, 1.3, 1.1], 1, 'Tint', { lumpy: 0.22, rnd });
  boulder.blob([1.3, 0.6, 0.3], [0.7, 0.6, 0.55], 0, 'Tint', { lumpy: 0.2, rnd });
  boulder.build('Boulder');

  const hay = new MeshBuilder();
  hay.cylinderX([0, 0, 0.75], 0.75, 0.8, 10, 'Hay', 'HayEnd');
  hay.build('HayBale');

  // Beach umbrella: a striped canopy (drawn both sides) on a pole.
  const umbrella = new MeshBuilder();
  umbrella.strut([0, 0, 0], [0, 0, 2.7], 0.04, 'KerbWhite');
  const rim = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    rim.push([Math.cos(a) * 1.9, Math.sin(a) * 1.9, 2.2]);
  }
  for (let i = 0; i < 10; i++) umbrella.twoSided([[0, 0, 2.9], rim[i], rim[(i + 1) % 10]], i % 2 ? 'KerbWhite' : 'Tint');
  umbrella.build('Umbrella');

  return PROP_KINDS;
}

export async function exportProps(ba, root) {
  const kinds = buildProps();
  // Two-sided parts are wound by hand; recalculating would turn their back faces round.
  for (const name of kinds) {
    if (name !== 'Palm' && name !== 'Umbrella') await ba.mesh.bmesh_ops({ object: name, ops: [{ op: 'recalc_normals' }] });
  }
  const out = await ba.asset.export({ path: `${root}/static/models/props.glb`, format: 'GLB', objects: kinds });
  for (const name of kinds) bpy.data.objects.remove(bpy.data.objects.get(name));
  return out.bytes;
}
