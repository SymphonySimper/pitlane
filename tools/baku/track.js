// Builds one track from its definition in tracks.js and exports, under static/tracks/<id>/:
//   track.glb      road, centre line, kerbs, rough patches, ground, walls, start arch, bunting, water and the
//                  land round it (hills, mesas, mountains or the sea), all dressed for the track's biome
//   circuit.json   the centreline the game drives on (three.js coordinates, see below)
//   scenery.json   where the game scatters the props from static/models/props.glb (see props.js)
// The track is flat (z = 0), so the game needs no physics engine: cars ride the centreline data.
import bpy from 'bpy';
import { MeshBuilder, clearScene } from './lib.js';
import { PROP_KINDS } from './props.js';

export const STEP = 2.0; // metres between centreline samples
export const HALF_WIDTH = 7.0; // road half width
const KERB_WIDTH = 1.4;
const RUNOFF = 16.0; // ground between road edge and wall
const GRAVEL_RUNOFF = 30.0; // on the outside of slow corners
const GRID_SLOTS = 12;
const GRID_GAP = 8.0; // metres between consecutive grid slots
const GRID_OFFSET = 3.0; // lateral stagger
const HILLS_FROM = 300; // metres beyond the track's bounding box where the hills start
const HILLS_OUT = 2.5; // the far edge of the hills, as a multiple of where they start
const FLAG_COLOURS = ['KerbRed', 'FlagYellow', 'FlagBlue', 'FlagGreen', 'FlagPink', 'KerbWhite'];

// Seeded random numbers, so every build scatters the same scenery.
function random(seed) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// --- Centreline --------------------------------------------------------------

function catmullRom(p0, p1, p2, p3, t) {
  // Centripetal Catmull-Rom (alpha 0.5): no cusps or loops between close points.
  const d = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.5) || 1e-4;
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const lerp = (a, b, ta, tb) => {
    const k = (tt - ta) / (tb - ta);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const a1 = lerp(p0, p1, t0, t1), a2 = lerp(p1, p2, t1, t2), a3 = lerp(p2, p3, t2, t3);
  const b1 = lerp(a1, a2, t0, t2), b2 = lerp(a2, a3, t1, t3);
  return lerp(b1, b2, t1, t2);
}

function sampleCentreline(CONTROL, START) {
  const n = CONTROL.length;
  const dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i], p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    const steps = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.25);
    for (let k = 0; k < steps; k++) dense.push(catmullRom(p0, p1, p2, p3, k / steps));
  }
  // Resample at an even STEP of arc length.
  let total = 0;
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(total);
  }
  const count = Math.round(total / STEP);
  const step = total / count;
  const pts = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const s = i * step;
    while (cum[j + 1] < s) j++;
    const a = dense[j], b = dense[(j + 1) % dense.length];
    const k = (s - cum[j]) / (cum[j + 1] - cum[j]);
    pts.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
  }
  // Start the lap at the sample nearest START.
  let best = 0;
  for (let i = 0; i < pts.length; i++) {
    if (Math.hypot(pts[i][0] - START[0], pts[i][1] - START[1]) < Math.hypot(pts[best][0] - START[0], pts[best][1] - START[1])) best = i;
  }
  return { pts: pts.slice(best).concat(pts.slice(0, best)), step, length: total };
}

function frames(pts) {
  const n = pts.length;
  const tan = [], left = [], curv = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    tan.push([(b[0] - a[0]) / l, (b[1] - a[1]) / l]);
  }
  for (let i = 0; i < n; i++) {
    left.push([-tan[i][1], tan[i][0]]);
    const a = tan[(i - 1 + n) % n], b = tan[(i + 1) % n];
    const turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
    curv.push(turn / (2 * STEP)); // signed: + turns left
  }
  return { tan, left, curv: smooth(curv, 3) };
}

function smooth(values, passes, radius = 2) {
  let v = values.slice();
  const n = v.length;
  for (let p = 0; p < passes; p++) {
    const out = [];
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = -radius; k <= radius; k++) s += v[(i + k + n) % n];
      out.push(s / (2 * radius + 1));
    }
    v = out;
  }
  return v;
}

function dilate(flags, radius) {
  const n = flags.length;
  return flags.map((_, i) => {
    for (let k = -radius; k <= radius; k++) if (flags[(i + k + n) % n]) return true;
    return false;
  });
}

// Spatial hash of centreline samples, to find nearby parts of the lap quickly.
function grid(pts, cell) {
  const map = new Map();
  pts.forEach((p, i) => {
    const key = `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(i);
  });
  return {
    near(q, radius, fn) {
      const r = Math.ceil(radius / cell);
      const cx = Math.floor(q[0] / cell), cy = Math.floor(q[1] / cell);
      for (let x = cx - r; x <= cx + r; x++) {
        for (let y = cy - r; y <= cy + r; y++) {
          const list = map.get(`${x},${y}`);
          if (list) for (const i of list) fn(i);
        }
      }
    },
  };
}

// Distance from q to the nearest sample more than `skip` samples away from sample i.
function otherRoadDistance(hash, pts, i, q, skip, radius) {
  const n = pts.length;
  let best = Infinity;
  hash.near(q, radius, (j) => {
    const di = Math.min(Math.abs(i - j), n - Math.abs(i - j));
    if (di <= skip) return;
    const d = Math.hypot(pts[j][0] - q[0], pts[j][1] - q[1]);
    if (d < best) best = d;
  });
  return best;
}

// Barrier offsets per side: RUNOFF (more on the outside of slow corners), never past halfway to another
// part of the lap, and never past the centre of a tight corner on its inside.
function walls(pts, fr) {
  const n = pts.length;
  const hash = grid(pts, 20);
  const skip = Math.ceil(80 / STEP);
  const gravel = { left: [], right: [] };
  const out = { left: [], right: [] };
  for (const [side, sign] of [['left', 1], ['right', -1]]) {
    for (let i = 0; i < n; i++) {
      const outside = fr.curv[i] * sign < 0; // this side is the outside of the turn
      const radius = 1 / Math.max(Math.abs(fr.curv[i]), 1e-5);
      const slow = radius < 160;
      let want = outside && slow ? GRAVEL_RUNOFF : RUNOFF;
      want += HALF_WIDTH;
      if (!outside) want = Math.min(want, 0.7 * radius);
      let d = HALF_WIDTH + KERB_WIDTH + 1.5;
      for (let t = d; t <= want; t += 0.5) {
        const q = [pts[i][0] + fr.left[i][0] * sign * t, pts[i][1] + fr.left[i][1] * sign * t];
        const other = otherRoadDistance(hash, pts, i, q, skip, want + 40);
        if (other - HALF_WIDTH < t - HALF_WIDTH + 1.0) break;
        d = t;
      }
      out[side].push(d);
      gravel[side].push(outside && slow);
    }
    // Barriers ease in and out instead of stepping.
    const mins = out[side].map((_, i) => {
      let m = Infinity;
      for (let k = -6; k <= 6; k++) m = Math.min(m, out[side][(i + k + n) % n]);
      return m;
    });
    out[side] = smooth(mins, 3);
    gravel[side] = dilate(gravel[side], 8);
  }
  return { walls: out, gravel };
}

// --- Geometry ----------------------------------------------------------------

function at(pts, fr, i, offset, z = 0) {
  const k = ((i % pts.length) + pts.length) % pts.length;
  return [pts[k][0] + fr.left[k][0] * offset, pts[k][1] + fr.left[k][1] * offset, z];
}

// A strip along the lap between two offsets (functions of the sample index), facing up.
function strip(b, pts, fr, from, to, z, mat, { when = () => true, matAt = null } = {}) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (!when(i) || !when(j)) continue;
    const a = from(i), c = to(i), a2 = from(j), c2 = to(j);
    const lo = Math.min(a, c) === a;
    const q = [b.v(at(pts, fr, i, a, z(i, 0))), b.v(at(pts, fr, i, c, z(i, 1))),
      b.v(at(pts, fr, j, c2, z(j, 1))), b.v(at(pts, fr, j, a2, z(j, 0)))];
    // Faces up (+Z): left offsets are positive, so the winding flips with the strip's direction.
    b.f(lo ? q.slice().reverse() : q, matAt ? matAt(i) : mat);
  }
}

function buildRoad(pts, fr, side, biome) {
  const road = new MeshBuilder();
  strip(road, pts, fr, () => -HALF_WIDTH, () => HALF_WIDTH, () => 0, biome.road);
  road.build('Road');

  const lines = new MeshBuilder();
  // A dashed centre line, like a country road: 4 m dashes every 10 m, none on the grid.
  const n = pts.length;
  for (let k = 4; k < n - (GRID_SLOTS * GRID_GAP) / STEP - 10; k += 5) {
    const q = [at(pts, fr, k, 0.15, 0.01), at(pts, fr, k, -0.15, 0.01), at(pts, fr, k + 2, -0.15, 0.01), at(pts, fr, k + 2, 0.15, 0.01)];
    lines.f(q.map((p) => lines.v(p)), biome.centre);
  }
  // Chequered start/finish line: two rows of squares across the road.
  {
    const cells = 14;
    const size = (2 * HALF_WIDTH) / cells;
    const t = fr.tan[0], l = fr.left[0];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < cells; c++) {
        const u0 = -HALF_WIDTH + c * size, u1 = u0 + size, v0 = (r - 1) * size, v1 = v0 + size;
        const p = (u, v) => lines.v([pts[0][0] + l[0] * u + t[0] * v, pts[0][1] + l[1] * u + t[1] * v, 0.012]);
        lines.f([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)].reverse(), (r + c) % 2 ? 'Carbon' : 'KerbWhite');
      }
    }
  }
  // Grid boxes: an open bracket in front of each slot.
  for (const slot of side.grid) {
    const { x, y, fx, fy } = slot.blender;
    const lx = -fy, ly = fx;
    const box = (u0, u1, v0, v1) => {
      const p = (u, v) => lines.v([x + fx * u + lx * v, y + fy * u + ly * v, 0.012]);
      lines.f([p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)], 'Line');
    };
    box(2.6, 2.9, -1.2, 1.2);
    box(1.6, 2.9, 1.0, 1.2);
    box(1.6, 2.9, -1.2, -1.0);
  }
  lines.build('Lines');
}

function buildKerbs(pts, fr, flags, colours) {
  const b = new MeshBuilder();
  for (const [side, s] of [['left', 1], ['right', -1]]) {
    strip(b, pts, fr, () => s * HALF_WIDTH, () => s * (HALF_WIDTH + KERB_WIDTH),
      (i, edge) => (edge === 0 ? 0.03 : 0.005), colours[0], {
        when: (i) => flags[side][i],
        matAt: (i) => colours[Math.floor(i / 2) % 2],
      });
  }
  b.build('Kerbs');
}

// Rough patches outside slow corners, and the ground under everything (the island style makes its own).
function buildGround(pts, fr, w, biome) {
  const rough = new MeshBuilder();
  for (const [side, s] of [['left', 1], ['right', -1]]) {
    strip(rough, pts, fr, () => s * (HALF_WIDTH + KERB_WIDTH + 2), (i) => s * (w.walls[side][i] - 1),
      () => 0.004, biome.rough, { when: (i) => w.gravel[side][i] });
  }
  rough.build('Rough');

  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
  }
  const m = 400;
  if (biome.hills !== 'island') {
    const ground = new MeshBuilder();
    ground.f([ground.v([x0 - m, y0 - m, -0.02]), ground.v([x1 + m, y0 - m, -0.02]),
      ground.v([x1 + m, y1 + m, -0.02]), ground.v([x0 - m, y1 + m, -0.02])], biome.ground);
    ground.build('Ground');
  }
  return { min: [x0, y0], max: [x1, y1] };
}

// The walls the cars bounce off, in the biome's style: lumpy hedges, rock or snowbanks with a rounded
// top, or a straight fence. Drawn every other sample (the wall offsets are smooth), from the wall's
// offset outwards so the car touches the inner face where the physics says it is.
function buildWalls(pts, fr, w, style) {
  const b = new MeshBuilder();
  const n = pts.length;
  const T = style.thick;
  const profile = style.round
    ? [[0, 0], [0.12, 0.8], [0.5, 1], [0.88, 0.8], [1, 0]]
    : [[0, 0], [0, 1], [1, 1], [1, 0]];
  for (const [side, s] of [['left', 1], ['right', -1]]) {
    const off = w.walls[side];
    const seed = s > 0 ? 0.3 : 2.1;
    const ring = (k) => {
      const i = k % n;
      const h = style.height * (1 + style.lump * (0.6 * Math.sin(k * 0.9 + seed) + 0.4 * Math.sin(k * 2.7 + seed * 3)));
      return profile.map(([u, v]) => at(pts, fr, i, s * (off[i] + u * T), v * h));
    };
    for (let i = 0; i < n; i += 2) {
      const band = Math.floor(i / (2 * (style.band ?? 1)));
      const mat = style.mats[band % style.mats.length];
      const r0 = ring(i).map((p) => b.v(p)), r1 = ring(i + 2).map((p) => b.v(p));
      for (let e = 0; e + 1 < r0.length; e++) b.f([r0[e], r0[e + 1], r1[e + 1], r1[e]], mat);
    }
    // Candy-cane poles along snowbanks.
    if (style.poles) {
      for (let i = 0; i < n; i += 25) {
        const base = at(pts, fr, i, s * (off[i] + T * 0.5), 0);
        for (let k = 0; k < 5; k++) {
          b.strut([base[0], base[1], k * 0.5], [base[0], base[1], (k + 1) * 0.5], 0.07, style.poles[k % 2]);
        }
        b.blob([base[0], base[1], 2.6], [0.14, 0.14, 0.14], 0, style.poles[0]);
      }
    }
  }
  return b.build('Walls');
}

// Start arch over the line: two posts and a chequered banner, with five light pods (Lamp1..Lamp5) facing
// the grid.
function buildArch(pts, fr, style) {
  const g = new MeshBuilder();
  const p = (off, z, fwd = 0) => {
    const q = at(pts, fr, 0, off, z);
    return [q[0] + fr.tan[0][0] * fwd, q[1] + fr.tan[0][1] * fwd, z];
  };
  const span = HALF_WIDTH + 2.5;
  for (const s of [1, -1]) {
    g.tube(p(s * span, 0), p(s * span, 9.2), 0.55, 8, style.post, 0.45);
    g.blob(p(s * span, 9.4), [0.7, 0.7, 0.7], 1, style.beam);
  }
  g.strut(p(span, 8.6), p(-span, 8.6), 0.3, style.beam);
  g.strut(p(span, 6.6), p(-span, 6.6), 0.3, style.beam);
  g.strut(p(3.2, 6.2), p(-3.2, 6.2), 0.35, 'Carbon');
  g.build('Arch');
  // Chequered banner between the beams, on both faces (wound by hand: a quad's normal faces the grid
  // unless reversed).
  const banner = new MeshBuilder();
  const cells = 18;
  for (const face of [-0.32, 0.32]) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < cells; c++) {
        const u0 = span - (c * 2 * span) / cells, u1 = span - ((c + 1) * 2 * span) / cells;
        const z0 = 6.9 + r * 0.53, z1 = z0 + 0.53;
        const quad = [p(u0, z0, face), p(u1, z0, face), p(u1, z1, face), p(u0, z1, face)];
        banner.f((face < 0 ? quad : quad.reverse()).map((q) => banner.v(q)), (r + c) % 2 ? 'Carbon' : 'KerbWhite');
      }
    }
  }
  banner.build('Banner');
  for (let k = 0; k < 5; k++) {
    const lamp = new MeshBuilder();
    const off = 2.4 - k * 1.2;
    for (const z of [5.75, 6.2]) lamp.strut(p(off, z - 0.17, -0.36), p(off, z + 0.17, -0.36), 0.16, 'Lamp');
    lamp.build(`Lamp${k + 1}`);
  }
}

// Fans standing behind the walls either side of the start, a few rows deep, facing the track.
function buildCrowd(pts, fr, w, wallThick) {
  const fans = [];
  const rnd = random(4242);
  const n = pts.length;
  for (const [side, s, from, to] of [['left', 1, -45, 50], ['right', -1, -30, 20]]) {
    for (let k = from; k < to; k++) {
      const i = (k + n) % n;
      const back = w.walls[side][i] + wallThick + 1.2;
      for (let row = 0; row < 4; row++) {
        if (rnd() < 0.35) continue;
        const q = at(pts, fr, i, s * (back + row * 0.9 + rnd() * 0.4));
        const t = fr.tan[i];
        const x = q[0] + t[0] * rnd() * STEP, y = q[1] + t[1] * rnd() * STEP;
        const facing = [-fr.left[i][0] * s, -fr.left[i][1] * s];
        fans.push([round(x), 0, round(-y), round(Math.atan2(-facing[0], facing[1]) + (rnd() - 0.5) * 0.5)]);
      }
    }
  }
  return fans;
}

// --- Scenery -----------------------------------------------------------------

// The land round the track. Coordinates are an ellipse round it: `a` the angle, `u` 0 where the
// hills start to 1 at the far edge. Each style has its own height: rolling green hills rising to snowy
// peaks, terraced mesas, tall alpine mountains, or (island) the sea.
function hillFrame(bounds, style) {
  const from = style === 'island' ? 170 : HILLS_FROM;
  const cx = (bounds.min[0] + bounds.max[0]) / 2, cy = (bounds.min[1] + bounds.max[1]) / 2;
  const rx = (bounds.max[0] - bounds.min[0]) / 2 + from, ry = (bounds.max[1] - bounds.min[1]) / 2 + from;
  const point = (a, u) => {
    const k = 1 + u * (HILLS_OUT - 1);
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  };
  const ridge = (a) => 0.55 + 0.25 * Math.sin(3 * a + 1.3) + 0.12 * Math.sin(7 * a + 0.4) + 0.08 * Math.sin(17 * a + 2.1);
  const heights = {
    rolling(a, u) {
      if (u <= 0) return -1.5;
      const roll = 26 * smoothstep(0, 0.3, u) * (0.55 + 0.45 * Math.sin(11 * a + u * 14));
      const peaks = 310 * ridge(a) * Math.pow(smoothstep(0.22, 1.0, u), 1.6) * (0.7 + 0.3 * Math.sin(29 * a + u * 9));
      return -1.5 + roll + peaks;
    },
    alpine(a, u) {
      if (u <= 0) return -1.5;
      const roll = 34 * smoothstep(0, 0.25, u) * (0.5 + 0.5 * Math.sin(13 * a + u * 11));
      const jag = 0.55 + 0.45 * Math.abs(Math.sin(23 * a + u * 7));
      const peaks = 460 * ridge(a) * Math.pow(smoothstep(0.12, 1.0, u), 1.3) * jag;
      return -1.5 + roll + peaks;
    },
    // Flat-topped buttes in clumps, stepped into terraces with steep cliffs between.
    mesas(a, u) {
      if (u <= 0) return -1.5;
      const clump = smoothstep(0.1, 0.5, Math.sin(5 * a + 1.1 + 2 * Math.sin(3 * a)) * 0.5 + 0.5 + 0.25 * Math.sin(19 * a));
      const raw = 10 + 190 * ridge(a) * clump * smoothstep(0.04, 0.5, u) * (0.75 + 0.25 * Math.sin(9 * a + u * 6));
      const step = 32;
      const f = raw / step;
      return -1.5 + (Math.floor(f) + smoothstep(0.72, 1.0, f - Math.floor(f))) * step;
    },
    island: () => -6,
  };
  const height = heights[style];
  // Ground height anywhere: 0 inside the hills (on the island: dry land), negative in the sea.
  const ground = (x, y) => {
    const ex = (x - cx) / rx, ey = (y - cy) / ry;
    const u = (Math.hypot(ex, ey) - 1) / (HILLS_OUT - 1);
    if (style === 'island') return u <= -0.03 ? 0 : -6;
    return u <= 0 ? 0 : Math.max(height(Math.atan2(ey, ex), u), 0);
  };
  return { point, height, ground, center: [cx, cy], radii: [rx, ry], style };
}

function buildHills(hills, biome) {
  if (hills.style === 'island') return buildIsland(hills, biome);
  const b = new MeshBuilder();
  const fine = hills.style === 'mesas';
  const segs = fine ? 260 : 180;
  const us = fine
    ? Array.from({ length: 27 }, (_, k) => Math.pow(k / 26, 1.35))
    : [0, 0.03, 0.07, 0.12, 0.18, 0.25, 0.33, 0.42, 0.52, 0.62, 0.72, 0.82, 0.91, 1];
  const ids = us.map((u) => {
    const row = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const [x, y] = hills.point(a, u);
      row.push(b.v([x, y, hills.height(a, u)]));
    }
    return row;
  });
  const shade = (tri) => {
    const p = tri.map((k) => b.verts[k]);
    const z = (p[0][2] + p[1][2] + p[2][2]) / 3;
    const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
    const e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const flat = Math.abs(nz) / Math.hypot(nx, ny, nz);
    if (hills.style === 'mesas') {
      if (z < 4) return biome.ground;
      return ['Mesa1', 'Mesa2', 'Mesa3'][Math.floor(z / 14) % 3];
    }
    if (hills.style === 'alpine') {
      if (z < 10) return biome.ground;
      return flat < 0.72 && z < 330 ? 'Rock' : 'Snow';
    }
    if (z < 14) return 'Grass';
    if (z < 85) return 'HillFar';
    return z < 190 ? 'Rock' : 'Snow';
  };
  for (let j = 0; j + 1 < us.length; j++) {
    for (let i = 0; i < segs; i++) {
      const k = (i + 1) % segs;
      // Faces up: outward then round (counter-clockwise from above).
      for (const tri of [[ids[j][i], ids[j + 1][i], ids[j + 1][k]], [ids[j][i], ids[j + 1][k], ids[j][k]]]) {
        b.f(tri, shade(tri));
      }
    }
  }
  b.build('Hills');
}

// The island: jungle grass inside a sandy beach that slopes into the sea, which runs to the horizon,
// with a few small islands and a smoking volcano out in it.
function buildIsland(hills, biome) {
  const segs = 160;
  const land = new MeshBuilder();
  const [cx, cy] = hills.center;
  const ring = (u, z) => {
    const row = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const wob = 0.025 * Math.sin(5 * a + 0.4) + 0.015 * Math.sin(11 * a + 1.7);
      const [x, y] = hills.point(a, u + wob);
      row.push(land.v([x, y, z]));
    }
    return row;
  };
  const mid = land.v([cx, cy, -0.02]);
  const inner = ring(-0.06, -0.02), shore = ring(-0.03, -0.02), wet = ring(0.0, -0.9), deep = ring(0.05, -5);
  for (let i = 0; i < segs; i++) {
    const k = (i + 1) % segs;
    land.f([mid, inner[i], inner[k]], biome.ground);
    for (const [r0, r1, mat] of [[inner, shore, 'Beach'], [shore, wet, 'Beach'], [wet, deep, 'Beach']]) {
      land.f([r0[i], r1[i], r1[k], r0[k]], mat);
    }
  }
  land.build('Ground');

  const sea = new MeshBuilder();
  const sm = sea.v([cx, cy, -0.6]);
  const rim = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    rim.push(sea.v([cx + Math.cos(a) * 7000, cy + Math.sin(a) * 7000, -0.6]));
  }
  for (let i = 0; i < 48; i++) sea.f([sm, rim[i], rim[(i + 1) % 48]], 'Sea');
  sea.build('Sea');

  const rnd = random(77);
  const isles = new MeshBuilder();
  const mound = (c, r, h, top) => {
    const rows = [[1.15, -3, 'Beach'], [1.0, 1.5, 'Beach'], [0.85, h * 0.55, top], [0.45, h, top]];
    const ids = rows.map(([k, z]) => {
      const row = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const w = 1 + 0.15 * Math.sin(3 * a + c[0]);
        row.push(isles.v([c[0] + Math.cos(a) * r * k * w, c[1] + Math.sin(a) * r * k * w, z]));
      }
      return row;
    });
    for (let j = 0; j + 1 < rows.length; j++) {
      for (let i = 0; i < 14; i++) {
        const k = (i + 1) % 14;
        isles.f([ids[j][i], ids[j + 1][i], ids[j + 1][k], ids[j][k]].reverse(), rows[j + 1][2]);
      }
    }
    isles.f([...ids[ids.length - 1]], top);
  };
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + rnd() * 0.7;
    mound(hills.point(a, 0.35 + rnd() * 0.5), 60 + rnd() * 90, 14 + rnd() * 30, 'JungleGrass');
  }
  isles.build('Islands');

  // The volcano: a cone with a glowing crater.
  const volcano = new MeshBuilder();
  const vc = hills.point(2.2, 0.95);
  const vrows = [[620, -3, 'Beach'], [560, 4, 'JungleGrass'], [380, 90, 'JungleGrass'], [200, 230, 'Rock'], [85, 330, 'Rock'], [60, 315, 'Rock']];
  const vids = vrows.map(([r, z]) => {
    const row = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const w = 1 + 0.08 * Math.sin(4 * a) + 0.05 * Math.sin(9 * a + 1);
      row.push(volcano.v([vc[0] + Math.cos(a) * r * w, vc[1] + Math.sin(a) * r * w, z]));
    }
    return row;
  });
  for (let j = 0; j + 1 < vrows.length; j++) {
    for (let i = 0; i < 24; i++) {
      const k = (i + 1) % 24;
      volcano.f([vids[j][i], vids[j + 1][i], vids[j + 1][k], vids[j][k]].reverse(), vrows[j + 1][2]);
    }
  }
  volcano.f([...vids[vids.length - 1]], 'Lava');
  volcano.build('Volcano');
}

// Inside the lap (even-odd test on the centreline).
function insideLap(pts, q) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > q[1]) !== (yj > q[1]) && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// A lake (or a frozen one) in the biggest open space on the infield, away from the start, with a shore.
function buildLake(pts, w, water) {
  let best = null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
  }
  const maxWall = Math.max(...w.walls.left, ...w.walls.right);
  for (let x = x0; x <= x1; x += 15) {
    for (let y = y0; y <= y1; y += 15) {
      if (!insideLap(pts, [x, y]) || Math.hypot(x - pts[0][0], y - pts[0][1]) < 220) continue;
      let d = Infinity;
      for (const p of pts) d = Math.min(d, Math.hypot(p[0] - x, p[1] - y));
      if (!best || d > best.d) best = { c: [x, y], d };
    }
  }
  // The shore's furthest wobble stays 15 m clear of the walls.
  const r = Math.min(water.max, (best.d - maxWall - 24) / 1.2);
  const edge = (a, k) => {
    const wobble = 1 + 0.12 * Math.sin(3 * a + 0.7) + 0.07 * Math.sin(5 * a + 2.0);
    return [best.c[0] + Math.cos(a) * r * wobble * k, best.c[1] + Math.sin(a) * r * wobble * k];
  };
  const segs = 64;
  const lake = new MeshBuilder();
  const mid = lake.v([best.c[0], best.c[1], 0.05]);
  const rim = [];
  for (let i = 0; i < segs; i++) rim.push(lake.v([...edge((i / segs) * Math.PI * 2, 1), 0.05]));
  for (let i = 0; i < segs; i++) lake.f([mid, rim[i], rim[(i + 1) % segs]], water.kind === 'ice' ? 'Ice' : 'Water');
  lake.build('Lake');
  const shore = new MeshBuilder();
  const inner = [], outer = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    inner.push(shore.v([...edge(a, 0.96), 0.02]));
    outer.push(shore.v([...edge(a, 1 + 9 / r), 0.0]));
  }
  for (let i = 0; i < segs; i++) {
    const k = (i + 1) % segs;
    shore.f([inner[i], outer[i], outer[k], inner[k]], water.shore);
  }
  shore.build('Shore');
  return { c: best.c, r: r * 1.2 + 10, edge };
}

// Strings of pennants above the walls either side of the start, on poles every 24 m.
function buildBunting(pts, fr, w) {
  const b = new MeshBuilder();
  const n = pts.length;
  let flag = 0;
  for (const [side, s] of [['left', 1], ['right', -1]]) {
    for (let i = n - 72; i <= n + 84; i += 12) {
      const a = i % n, c = (i + 12) % n;
      const off = (k) => s * (w.walls[side][k] + 0.7);
      b.strut(at(pts, fr, a, off(a), 0), at(pts, fr, a, off(a), 4.6), 0.08, 'Steel');
      if (i + 12 > n + 84) break;
      const p0 = at(pts, fr, a, off(a), 0), p1 = at(pts, fr, c, off(c), 0);
      const along = (t) => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, 4.4 - 1.0 * Math.sin(Math.PI * t)];
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const count = Math.floor(len / 1.1);
      for (let f = 0; f < count; f++) {
        const t0 = (f + 0.1) / count, t1 = (f + 0.9) / count, tm = (f + 0.5) / count;
        const mid = along(tm);
        b.twoSided([along(t0), along(t1), [mid[0], mid[1], mid[2] - 0.75]], FLAG_COLOURS[flag++ % FLAG_COLOURS.length]);
      }
      for (let f = 0; f < 8; f++) b.strut(along(f / 8), along((f + 1) / 8), 0.015, 'Carbon');
    }
  }
  b.build('Bunting');
}

// Deterministic prop positions, in three.js coordinates.
//   props    [x, z, scale, yaw, kind, height, tint]: kind indexes `kinds` (props.js), tint is 0xRRGGBB.
//            Outside every wall by 10 m, off the lake, clear of the start, some up the hills; smaller
//            ones also line the walls.
//   clouds   [x, y, z, scale, yaw]
//   balloons [x, y, z, phase]
function scatterScenery(pts, fr, w, hills, lake, biome) {
  const hash = grid(pts, 25);
  const rnd = random(1337);
  const n = pts.length;
  const maxWall = Math.max(...w.walls.left, ...w.walls.right) + biome.wall.thick;
  const clear = (q, margin) => {
    let ok = Math.hypot(q[0] - lake.c[0], q[1] - lake.c[1]) > lake.r;
    if (Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) < 120) ok = false;
    hash.near(q, maxWall + 40, (i) => {
      const off = Math.max(w.walls.left[i], w.walls.right[i]) + biome.wall.thick;
      if (Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) < off + margin) ok = false;
    });
    return ok;
  };
  const pick = (list) => {
    let total = 0;
    for (const p of list) total += p.weight;
    let r = rnd() * total;
    for (const p of list) if ((r -= p.weight) < 0) return p;
    return list[list.length - 1];
  };
  const props = [];
  const add = (q, h, p, scale = null) => {
    const s = scale ?? p.size[0] + rnd() * (p.size[1] - p.size[0]);
    const tint = parseInt(p.tints[Math.floor(rnd() * p.tints.length)].slice(1), 16);
    props.push([...toGame(q), round(s), round(rnd() * Math.PI * 2), PROP_KINDS.indexOf(p.kind), round(h), tint]);
  };
  // How high a prop may stand on the hills, and what grows up there.
  const maxHeight = { rolling: 60, alpine: 140, mesas: 2, island: 0 }[hills.style];
  const hillProp = { rolling: 'TreePine', alpine: 'SnowPine' }[hills.style];
  const span = [hills.radii[0] * 1.5, hills.radii[1] * 1.5];
  const want = Math.round(1100 * biome.density);
  for (let tries = 0; tries < 20000 && props.length < want; tries++) {
    const q = [hills.center[0] + (rnd() * 2 - 1) * span[0], hills.center[1] + (rnd() * 2 - 1) * span[1]];
    const h = hills.ground(q[0], q[1]);
    if (h < 0 || h > maxHeight || !clear(q, 12)) continue;
    const onHill = h > 4 && hillProp && rnd() < 0.75;
    const p = onHill ? biome.props.find((x) => x.kind === hillProp) : pick(biome.props);
    add(q, h > 0 ? h - 1.5 : 0, p);
  }
  for (let k = 0; k < Math.round(500 * biome.density); k++) {
    const i = Math.floor(rnd() * n);
    const s = rnd() < 0.5 ? 1 : -1;
    const off = (s > 0 ? w.walls.left[i] : w.walls.right[i]) + biome.wall.thick + 1.5 + rnd() * 7;
    const q = at(pts, fr, i, s * off);
    if (clear(q, 1) && hills.ground(q[0], q[1]) === 0) add(q, 0, pick(biome.edge));
  }
  // An oasis gets a ring of palms.
  if (biome.water.palms) {
    const palm = { kind: 'Palm', tints: ['#3fae4a', '#5cc24a', '#2f9a5a'], size: [0.8, 1.2] };
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + rnd() * 0.3;
      add(lake.edge(a, 1.12 + rnd() * 0.12), 0, palm);
    }
  }
  const clouds = [];
  for (let k = 0; k < biome.clouds; k++) {
    const a = rnd() * Math.PI * 2, u = 0.25 + rnd() * 1.6;
    const q = [hills.center[0] + Math.cos(a) * hills.radii[0] * u, hills.center[1] + Math.sin(a) * hills.radii[1] * u];
    clouds.push([round(q[0]), round(170 + rnd() * 160), round(-q[1]), round(0.8 + rnd() * 1.4), round(rnd() * 6.28)]);
  }
  const balloons = [];
  for (let k = 0; k < biome.balloons; k++) {
    const a = (k / biome.balloons) * Math.PI * 2 + rnd() * 0.6, u = 0.75 + rnd() * 0.5;
    const q = [hills.center[0] + Math.cos(a) * hills.radii[0] * u, hills.center[1] + Math.sin(a) * hills.radii[1] * u];
    balloons.push([round(q[0]), round(55 + rnd() * 90), round(-q[1]), round(rnd() * 6.28)]);
  }
  return { kinds: PROP_KINDS, props, clouds, balloons };
}

// Minimum-curvature racing line as a lateral offset per sample: each point is pulled towards the midpoint
// of its neighbours, coarse spacing first, within the road less a car's width.
function racingLine(pts, fr) {
  const n = pts.length;
  const lim = HALF_WIDTH - 1.8;
  let off = new Array(n).fill(0);
  const pos = (i) => {
    const k = ((i % n) + n) % n;
    return [pts[k][0] + fr.left[k][0] * off[k], pts[k][1] + fr.left[k][1] * off[k]];
  };
  for (const [k, passes] of [[30, 120], [15, 120], [7, 120], [3, 120]]) {
    for (let p = 0; p < passes; p++) {
      const next = off.slice();
      for (let i = 0; i < n; i++) {
        const a = pos(i - k), b = pos(i + k);
        const mx = (a[0] + b[0]) / 2 - pts[i][0], my = (a[1] + b[1]) / 2 - pts[i][1];
        const want = mx * fr.left[i][0] + my * fr.left[i][1];
        next[i] = Math.max(-lim, Math.min(lim, off[i] + (want - off[i]) * 0.5));
      }
      off = next;
    }
  }
  return smooth(off, 2);
}

// --- Export ------------------------------------------------------------------

// three.js is Y-up with -Z forward: Blender (x, y) becomes three.js (x, -y) on the XZ plane.
const toGame = (p) => [round(p[0]), round(-p[1])];
const round = (v) => Math.round(v * 1000) / 1000;

export async function buildTrack(ba, fs, root, def, biome) {
  clearScene();
  const { pts, length } = sampleCentreline(def.control, def.start);
  const fr = frames(pts);
  const n = pts.length;

  const kerb = { left: [], right: [] };
  for (let i = 0; i < n; i++) {
    const r = 1 / Math.max(Math.abs(fr.curv[i]), 1e-5);
    kerb.left.push((fr.curv[i] > 0 && r < 300) || (fr.curv[i] < 0 && r < 110));
    kerb.right.push((fr.curv[i] < 0 && r < 300) || (fr.curv[i] > 0 && r < 110));
  }
  kerb.left = dilate(kerb.left, 6);
  kerb.right = dilate(kerb.right, 6);
  const w = walls(pts, fr);

  // Grid slots behind the line: pole on the left of the straight, staggered.
  const grid = [];
  for (let k = 0; k < GRID_SLOTS; k++) {
    const back = 6 + k * GRID_GAP;
    const i = (n - Math.round(back / STEP)) % n;
    const lat = k % 2 === 0 ? GRID_OFFSET : -GRID_OFFSET;
    const p = at(pts, fr, i, lat);
    grid.push({ blender: { x: p[0], y: p[1], fx: fr.tan[i][0], fy: fr.tan[i][1] } });
  }

  buildRoad(pts, fr, { grid }, biome);
  buildKerbs(pts, fr, kerb, biome.kerb);
  const bounds = buildGround(pts, fr, w, biome);
  buildWalls(pts, fr, w, biome.wall);
  buildArch(pts, fr, biome.arch);
  const fans = buildCrowd(pts, fr, w, biome.wall.thick);
  buildBunting(pts, fr, w);
  const hills = hillFrame(bounds, biome.hills);
  buildHills(hills, biome);
  const lake = buildLake(pts, w, biome.water);
  const objects = Array.from(bpy.data.objects).map((o) => o.name);
  // Lofted parts get outward normals; flat strips and two-sided pennants are wound by hand.
  for (const name of ['Walls', 'Arch', 'Lamp1', 'Lamp2', 'Lamp3', 'Lamp4', 'Lamp5']) {
    await ba.mesh.bmesh_ops({ object: name, ops: [{ op: 'recalc_normals' }] });
  }
  const dir = `static/tracks/${def.id}`;
  const out = await ba.asset.export({ path: `${root}/${dir}/track.glb`, format: 'GLB', objects });

  const scenery = scatterScenery(pts, fr, w, hills, lake, biome);
  scenery.fans = fans;
  scenery.note = 'Generated by tools/baku/track.js. three.js coordinates, metres. See scatterScenery for the fields.';
  fs.write(`${dir}/scenery.json`, JSON.stringify(scenery));

  const circuit = {
    note: 'Generated by tools/baku/track.js. three.js XZ coordinates, metres. left/right are the driver\'s.',
    id: def.id,
    name: def.name,
    biome: def.biome,
    length: round(length),
    step: round(length / n),
    half_width: HALF_WIDTH,
    kerb_width: KERB_WIDTH,
    points: pts.map(toGame),
    wall_left: w.walls.left.map(round),
    wall_right: w.walls.right.map(round),
    kerb_left: kerb.left.map((v) => (v ? 1 : 0)),
    kerb_right: kerb.right.map((v) => (v ? 1 : 0)),
    gravel_left: w.gravel.left.map((v) => (v ? 1 : 0)),
    gravel_right: w.gravel.right.map((v) => (v ? 1 : 0)),
    racing_line: racingLine(pts, fr).map(round),
    grid: grid.map((g) => ({ pos: toGame([g.blender.x, g.blender.y]), dir: toGame([g.blender.fx, g.blender.fy]) })),
  };
  fs.write(`${dir}/circuit.json`, JSON.stringify(circuit));

  let minRadius = Infinity;
  for (const c of fr.curv) minRadius = Math.min(minRadius, 1 / Math.max(Math.abs(c), 1e-5));
  let tris = 0;
  for (const name of objects) for (const p of bpy.data.objects.get(name).data.polygons) tris += p.vertices.length - 2;
  return {
    length: Math.round(length), samples: n, minRadius: Math.round(minRadius), tris,
    minWall: Math.min(...w.walls.left, ...w.walls.right).toFixed(1), props: scenery.props.length,
    fans: fans.length, lake: lake.r.toFixed(0), bytes: out.bytes,
  };
}
