// Builds the cartoon racer and exports static/models/car.glb.
// Run with `just models` (see the justfile). Low poly and flat shaded: about 3k triangles.
// A chunky toy take on an open-wheel car: fat balloon tyres, a big-headed driver with eyes, a whip antenna.
// The game animates the parts separately, so each one is its own object with its origin on its pivot:
//   Body     tub, sidepods, wings, exhaust (Paint, Accent, Carbon, Rim). Bounces on its springs.
//   Driver   helmet, pivoting at the neck. Bobs and leans.
//   Eyes     the whites, centred on the eyes so a squash along Z is a blink.
//   Pupils   look into turns.
//   Antenna  a whip with a pennant, pivoting at its base.
//   Flame    exhaust backfire, pointing back from the pipe's mouth. Hidden until a gear change.
//   WheelFL/FR/RL/RR, each with its origin on the hub.
// Origin: ground level, midway between the axles. Forward is +Y here, -Z in three.js.
import bpy from 'bpy';
import { MeshBuilder, clearScene } from './lib.js';

export const FRONT_AXLE = 1.5;
export const REAR_AXLE = -1.5;
const WHEELS = {
  WheelFL: { x: 0.95, y: FRONT_AXLE, r: 0.46, hw: 0.22 },
  WheelFR: { x: -0.95, y: FRONT_AXLE, r: 0.46, hw: 0.22 },
  WheelRL: { x: 0.98, y: REAR_AXLE, r: 0.56, hw: 0.3 },
  WheelRR: { x: -0.98, y: REAR_AXLE, r: 0.56, hw: 0.3 },
};
const NECK = [0, -0.3, 0.95];
const EYES = [0, 0.06, 1.4];
const PUPILS = [0, 0.12, 1.39];
const ANTENNA = [0.36, -1.45, 0.98];
const EXHAUST = [0, -2.38, 0.66];

function body() {
  const b = new MeshBuilder();

  // A fat, rounded tub from the tail to a bulbous nose.
  b.roundLoftY([
    { y: -2.05, w: 0.34, z0: 0.42, z1: 0.76 },
    { y: -1.8, w: 0.5, z0: 0.34, z1: 0.94 },
    { y: -1.2, w: 0.6, z0: 0.3, z1: 1.04 },
    { y: -0.6, w: 0.62, z0: 0.28, z1: 1.0 },
    { y: 0.05, w: 0.62, z0: 0.28, z1: 0.92 },
    { y: 0.75, w: 0.55, z0: 0.3, z1: 0.82 },
    { y: 1.45, w: 0.43, z0: 0.32, z1: 0.72 },
    { y: 2.0, w: 0.33, z0: 0.34, z1: 0.64 },
    { y: 2.32, w: 0.22, z0: 0.37, z1: 0.55 },
  ], 14, 2.6, 'Paint');
  // Nose bumper, like a clown's nose.
  b.sphere([0, 2.34, 0.46], [0.24, 0.16, 0.13], 10, 5, 'Accent');
  // Cockpit rim round the driver, and the airbox hump behind them.
  b.sphere([0, -0.28, 0.94], [0.44, 0.58, 0.12], 12, 5, 'Carbon');
  b.roundLoftY([
    { y: -0.8, w: 0.2, z0: 0.8, z1: 1.36 },
    { y: -1.25, w: 0.17, z0: 0.8, z1: 1.26 },
    { y: -1.85, w: 0.07, z0: 0.72, z1: 0.98 },
  ], 10, 2.4, 'Accent');
  // Racing stripe down the nose.
  b.roundLoftY([
    { y: 0.45, w: 0.12, z0: 0.82, z1: 0.875 },
    { y: 1.45, w: 0.1, z0: 0.69, z1: 0.735 },
    { y: 2.05, w: 0.08, z0: 0.6, z1: 0.645 },
  ], 8, 3, 'Accent');

  // Floor and a chunky diffuser.
  b.box([-0.7, -1.9, 0.22], [0.7, 1.1, 0.3], 'Carbon');
  b.box([-0.45, -2.3, 0.26], [0.45, -1.85, 0.46], 'Carbon');

  // Big rear wing: pylons, main plane, flap.
  for (const x of [-0.22, 0.22]) b.strut([x, -1.95, 0.85], [x, -2.15, 1.38], 0.04, 'Carbon');
  b.roundLoftY([
    { y: -2.5, w: 0.98, z0: 1.34, z1: 1.38 },
    { y: -2.3, w: 0.98, z0: 1.33, z1: 1.45 },
    { y: -2.0, w: 0.98, z0: 1.35, z1: 1.41 },
  ], 8, 4, 'Accent');
  b.box([-0.98, -2.5, 1.5], [0.98, -2.28, 1.57], 'Paint');

  // Front wing, swept up at the tips.
  b.roundLoftY([
    { y: 2.15, w: 1.15, z0: 0.18, z1: 0.22 },
    { y: 2.4, w: 1.15, z0: 0.17, z1: 0.27 },
    { y: 2.68, w: 1.15, z0: 0.19, z1: 0.23 },
  ], 8, 4, 'Accent');
  for (const x of [-0.18, 0.18]) b.strut([x, 2.1, 0.36], [x, 2.35, 0.24], 0.03, 'Carbon');

  // Exhaust: one fat chrome pipe out of the tail.
  b.cylinderY([EXHAUST[0], EXHAUST[1] + 0.42, EXHAUST[2]], 0.1, -0.42, 10, 'Rim', 0.13, 'Carbon');

  // Left-hand parts, mirrored to the right below.
  const [v0, f0] = b.mark();
  // Sidepods: chubby, with a contrasting intake mouth.
  b.roundLoftY([
    { x: 0.62, y: -0.85, w: 0.1, z0: 0.34, z1: 0.56 },
    { x: 0.7, y: -0.5, w: 0.22, z0: 0.3, z1: 0.72 },
    { x: 0.72, y: 0.15, w: 0.26, z0: 0.3, z1: 0.76 },
    { x: 0.72, y: 0.5, w: 0.24, z0: 0.32, z1: 0.72 },
  ], 12, 2.6, 'Paint', { capMat: 'Accent' });
  b.sphere([0.98, -0.2, 0.55], [0.03, 0.22, 0.22], 10, 5, 'Accent'); // roundel on the pod
  // Wing endplates.
  b.roundLoftY([
    { x: 1.0, y: -2.58, w: 0.035, z0: 1.0, z1: 1.55 },
    { x: 1.0, y: -1.92, w: 0.035, z0: 1.1, z1: 1.68 },
  ], 8, 4, 'Paint');
  b.roundLoftY([
    { x: 1.17, y: 2.08, w: 0.035, z0: 0.14, z1: 0.36 },
    { x: 1.17, y: 2.72, w: 0.035, z0: 0.14, z1: 0.5 },
  ], 8, 4, 'Paint');
  // Wing mirror on a stalk.
  b.strut([0.5, 0.15, 0.82], [0.68, 0.2, 0.98], 0.02, 'Carbon');
  b.sphere([0.72, 0.2, 1.0], [0.09, 0.04, 0.06], 8, 4, 'Paint');
  // Stubby suspension arms out to the hubs.
  for (const [y, hubX, z] of [[FRONT_AXLE, 0.75, 0.46], [REAR_AXLE, 0.7, 0.56]]) {
    b.strut([0.3, y - 0.18, z + 0.04], [hubX, y, z], 0.035, 'Carbon');
    b.strut([0.3, y + 0.18, z - 0.04], [hubX, y, z], 0.035, 'Carbon');
  }
  b.mirrorX(v0, f0);
  return b.build('Body');
}

// A big round helmet with a visor, a crest on top and a chin strap, pivoting at the neck.
function driver() {
  const b = new MeshBuilder();
  b.cylinderZ([0, 0, -0.05], 0.13, 0.22, 8, 'Carbon');
  // Visor band across the front of the helmet.
  // Segments 1-5 face forward (+Y); bands 2-3 straddle the equator.
  b.sphere([0, 0, 0.44], [0.36, 0.38, 0.36], 14, 6, 'Accent',
    (k, i) => (k >= 2 && k <= 3 && i >= 1 && i <= 5 ? 'Visor' : 'Accent'));
  b.roundLoftY([
    { y: -0.34, w: 0.04, z0: 0.6, z1: 0.72 },
    { y: -0.05, w: 0.05, z0: 0.72, z1: 0.92 },
    { y: 0.24, w: 0.04, z0: 0.68, z1: 0.84 },
  ], 6, 2.4, 'Paint');
  const ob = b.build('Driver');
  ob.location = NECK;
  return ob;
}

// Two tall oval eye whites, sitting on the visor.
function eyes() {
  const b = new MeshBuilder();
  for (const x of [-0.13, 0.13]) b.sphere([x, 0, 0], [0.11, 0.06, 0.13], 10, 6, 'Eye');
  const ob = b.build('Eyes');
  ob.location = EYES;
  return ob;
}

function pupils() {
  const b = new MeshBuilder();
  for (const x of [-0.13, 0.13]) b.sphere([x, 0, 0], [0.055, 0.025, 0.07], 8, 4, 'Pupil');
  const ob = b.build('Pupils');
  ob.location = PUPILS;
  return ob;
}

// A whip antenna with a pennant and a ball on the tip.
function antenna() {
  const b = new MeshBuilder();
  b.strut([0, 0, 0], [0, 0, 1.15], 0.015, 'Carbon');
  b.sphere([0, 0, 1.2], [0.07, 0.07, 0.07], 8, 4, 'Paint');
  const flag = [[0, 0, 1.12], [0, -0.42, 1.02], [0, 0, 0.88]];
  const ids = flag.map((p) => b.v(p));
  const back = flag.map((p) => b.v([p[0] + 0.01, p[1], p[2]]));
  b.f(ids, 'Accent');
  b.f([...back].reverse(), 'Accent');
  const ob = b.build('Antenna');
  ob.location = ANTENNA;
  return ob;
}

// Backfire: a yellow core inside an orange cone, pointing out of the exhaust.
function flame() {
  const b = new MeshBuilder();
  b.cylinderY([0, 0, 0], 0.12, -0.75, 8, 'Flame', 0.01);
  b.blob([0, -0.1, 0], [0.16, 0.2, 0.16], 0, 'Flame');
  const ob = b.build('Flame');
  ob.location = EXHAUST;
  return ob;
}

// Balloon tyre (bulging sidewalls), a team-coloured dished rim and a chrome hub nut.
function wheel(name, { x, y, r, hw }) {
  const b = new MeshBuilder();
  const segs = 18;
  const ring = (px, pr) => {
    const pts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push([px, Math.cos(a) * pr, Math.sin(a) * pr]);
    }
    return pts;
  };
  b.loft([ring(-hw, r * 0.8), ring(-hw * 0.65, r), ring(hw * 0.65, r), ring(hw, r * 0.8)], 'Tyre');
  const side = Math.sign(x);
  b.cylinderX([side * hw * 0.55, 0, 0], r * 0.6, hw * 0.5, 12, 'Accent');
  b.cylinderX([side * hw * 1.08, 0, 0], r * 0.2, hw * 0.08, 6, 'Rim');
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    b.box([side * hw * 1.0, Math.cos(a) * r * 0.4 - 0.035, Math.sin(a) * r * 0.4 - 0.035],
      [side * hw * 1.1, Math.cos(a) * r * 0.4 + 0.035, Math.sin(a) * r * 0.4 + 0.035], 'Rim');
  }
  const ob = b.build(name);
  ob.location = [x, y, r];
  return ob;
}

export async function buildCar(ba, outPath) {
  clearScene();
  body();
  driver();
  eyes();
  pupils();
  antenna();
  flame();
  const names = ['Body', 'Driver', 'Eyes', 'Pupils', 'Antenna', 'Flame'];
  for (const [name, w] of Object.entries(WHEELS)) {
    wheel(name, w);
    names.push(name);
  }
  for (const name of names) {
    await ba.mesh.bmesh_ops({ object: name, ops: [{ op: 'recalc_normals' }] });
  }
  const out = await ba.asset.export({ path: outPath, format: 'GLB', objects: names });
  let tris = 0;
  for (const name of names) {
    for (const p of bpy.data.objects.get(name).data.polygons) tris += p.vertices.length - 2;
  }
  return { path: out.path, bytes: out.bytes, tris };
}
