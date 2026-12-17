// Shared mesh helpers for the Pitlane Baku builds.
// Blender space: X right, Y forward, Z up. The glTF exporter turns +Y into three.js -Z (forward).
import bpy from 'bpy';

const D = bpy.data;

// Flat colours only: every part is a solid material, so the game draws a car or track in a handful of draw calls.
export const PALETTE = {
  Paint: [0.85, 0.08, 0.06, 1], // replaced in the game by the team colour
  Accent: [0.95, 0.95, 0.95, 1], // replaced in the game by the team's second colour
  Carbon: [0.025, 0.025, 0.03, 1],
  Tyre: [0.018, 0.018, 0.02, 1],
  Rim: [0.55, 0.56, 0.6, 1],
  Stripe: [0.95, 0.8, 0.1, 1],
  Asphalt: [0.09, 0.09, 0.1, 1],
  Line: [0.92, 0.92, 0.9, 1],
  KerbRed: [0.8, 0.07, 0.06, 1],
  KerbWhite: [0.92, 0.92, 0.9, 1],
  Gravel: [0.62, 0.55, 0.42, 1],
  Grass: [0.16, 0.36, 0.1, 1],
  Barrier: [0.85, 0.85, 0.85, 1],
  BarrierRed: [0.75, 0.06, 0.05, 1],
  Concrete: [0.55, 0.55, 0.53, 1],
  Glass: [0.12, 0.18, 0.25, 1],
  Seat: [0.1, 0.25, 0.6, 1],
  Steel: [0.3, 0.31, 0.33, 1],
  Lamp: [0.15, 0.02, 0.02, 1],
  Bark: [0.25, 0.16, 0.08, 1],
  Leaves: [0.12, 0.3, 0.1, 1],
  Visor: [0.03, 0.05, 0.09, 1],
  Eye: [0.97, 0.97, 0.95, 1],
  Pupil: [0.01, 0.01, 0.015, 1],
  Flame: [1.0, 0.55, 0.1, 1],
  Foliage: [0.9, 0.9, 0.9, 1], // tinted per tree in the game
  Pine: [0.08, 0.3, 0.16, 1],
  Cloud: [0.97, 0.98, 1.0, 1],
  Hill: [0.3, 0.55, 0.2, 1],
  HillFar: [0.24, 0.42, 0.3, 1],
  Rock: [0.5, 0.48, 0.47, 1],
  Snow: [0.95, 0.97, 1.0, 1],
  Water: [0.15, 0.45, 0.7, 1],
  Sand: [0.9, 0.8, 0.55, 1],
  FlagBlue: [0.1, 0.35, 0.9, 1],
  FlagYellow: [1.0, 0.8, 0.1, 1],
  FlagGreen: [0.15, 0.7, 0.25, 1],
  FlagPink: [1.0, 0.35, 0.6, 1],
  Crowd: [0.9, 0.9, 0.9, 1], // tinted per fan in the game
  Tint: [0.9, 0.9, 0.9, 1], // tinted per prop in the game
  Skin: [0.93, 0.74, 0.58, 1],
  Hay: [0.89, 0.75, 0.33, 1],
  HayEnd: [0.79, 0.64, 0.25, 1],
  Carrot: [1.0, 0.5, 0.1, 1],
  Hedge: [0.2, 0.45, 0.18, 1],
  Sandstone: [0.78, 0.42, 0.24, 1],
  Mesa1: [0.8, 0.45, 0.26, 1],
  Mesa2: [0.66, 0.32, 0.2, 1],
  Mesa3: [0.88, 0.6, 0.38, 1],
  Snowbank: [0.93, 0.95, 1.0, 1],
  Bamboo: [0.8, 0.68, 0.38, 1],
  BambooDark: [0.58, 0.45, 0.22, 1],
  Ice: [0.7, 0.86, 0.95, 1],
  Lava: [1.0, 0.4, 0.05, 1],
  JungleGrass: [0.25, 0.55, 0.2, 1],
  Dirt: [0.45, 0.33, 0.22, 1],
  Dunes: [0.85, 0.62, 0.4, 1],
  DeepSand: [0.75, 0.55, 0.36, 1],
  Beach: [0.95, 0.85, 0.62, 1],
  Snowfield: [0.9, 0.93, 1.0, 1],
  Slush: [0.55, 0.55, 0.6, 1],
  RoadDesert: [0.35, 0.25, 0.2, 1],
  RoadSnow: [0.25, 0.27, 0.32, 1],
  RoadTropic: [0.32, 0.3, 0.28, 1],
  Sea: [0.1, 0.5, 0.7, 1],
  ItemBox: [0.98, 0.68, 0.1, 1], // gift box paper
  ItemRibbon: [0.86, 0.12, 0.1, 1], // its ribbon
};

export function material(name) {
  const existing = D.materials.get(name);
  if (existing) return existing;
  const mat = D.materials.new(name);
  mat.use_nodes = true;
  const bsdf = mat.node_tree.nodes.get('Principled BSDF');
  bsdf.inputs.get('Base Color').default_value = PALETTE[name] ?? [1, 0, 1, 1];
  bsdf.inputs.get('Roughness').default_value = name === 'Rim' || name === 'Glass' ? 0.3 : 0.7;
  bsdf.inputs.get('Metallic').default_value = name === 'Rim' || name === 'Steel' ? 0.8 : 0.0;
  return mat;
}

// Accumulates geometry for one object, with a material name per face.
export class MeshBuilder {
  constructor() {
    this.verts = [];
    this.faces = [];
    this.faceMats = [];
    this.matNames = [];
  }

  matIndex(name) {
    let i = this.matNames.indexOf(name);
    if (i < 0) {
      this.matNames.push(name);
      i = this.matNames.length - 1;
    }
    return i;
  }

  v(p) {
    this.verts.push([p[0], p[1], p[2]]);
    return this.verts.length - 1;
  }

  f(indices, mat) {
    this.faces.push(indices);
    this.faceMats.push(this.matIndex(mat));
  }

  // A face seen from both sides (pennants, fronds, canopies): two faces with their own vertices.
  twoSided(points, mat) {
    this.f(points.map((q) => this.v(q)), mat);
    this.f(points.map((q) => this.v(q)).reverse(), mat);
  }

  // Tube through rings of equal size. `rings` are arrays of [x, y, z] points, wound the same way.
  loft(rings, mat, { cap0 = true, cap1 = true, capMat = mat } = {}) {
    const n = rings[0].length;
    const ids = rings.map((ring) => ring.map((p) => this.v(p)));
    for (let r = 0; r + 1 < ids.length; r++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.f([ids[r][i], ids[r][j], ids[r + 1][j], ids[r + 1][i]], mat);
      }
    }
    if (cap0) this.f([...ids[0]].reverse(), capMat);
    if (cap1) this.f([...ids[ids.length - 1]], capMat);
    return ids;
  }

  // Loft along Y: sections are {y, w, z0, z1, x?, c?}: a chamfered box profile `w` half wide.
  loftY(sections, mat, opts = {}) {
    const rings = sections.map((s) => chamferRing(s.x ?? 0, s.y, s.w, s.z0, s.z1, s.c ?? 0.35).reverse());
    return this.loft(rings, mat, opts);
  }

  box(min, max, mat) {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const ring0 = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]];
    const ring1 = ring0.map((p) => [p[0], y1, p[2]]);
    return this.loft([ring0, ring1], mat);
  }

  // Box between two points with a square cross-section `t` (struts, arms, poles).
  strut(a, b, t, mat) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    const d = [dx / len, dy / len, dz / len];
    const up = Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const s = norm(cross(d, up));
    const u = cross(s, d);
    const ring = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [
      p[0] + (s[0] * i + u[0] * j) * t, p[1] + (s[1] * i + u[1] * j) * t, p[2] + (s[2] * i + u[2] * j) * t,
    ]);
    return this.loft([ring(a), ring(b)], mat);
  }

  // Round tube from a to b (any direction), `r` at a tapering to `r2` at b. Open ends unless capped.
  tube(a, b, r, segs, mat, r2 = r, { cap0 = true, cap1 = true } = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    const d = [dx / len, dy / len, dz / len];
    const up = Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const s = norm(cross(d, up));
    const u = cross(s, d);
    const ring = (p, rad) => {
      const pts = [];
      for (let i = 0; i < segs; i++) {
        const t = (i / segs) * Math.PI * 2, c = Math.cos(t) * rad, sn = Math.sin(t) * rad;
        pts.push([p[0] + s[0] * c + u[0] * sn, p[1] + s[1] * c + u[1] * sn, p[2] + s[2] * c + u[2] * sn]);
      }
      return pts;
    };
    return this.loft([ring(a, r), ring(b, r2)], mat, { cap0, cap1 });
  }

  // Cylinder along X centred on `c` (wheels). Side gets `mat`, the two ends `capMat`.
  cylinderX(c, radius, halfWidth, segs, mat, capMat = mat) {
    const ring = (x) => {
      const pts = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push([c[0] + x, c[1] + Math.cos(a) * radius, c[2] + Math.sin(a) * radius]);
      }
      return pts;
    };
    return this.loft([ring(-halfWidth), ring(halfWidth)], mat, { capMat });
  }

  // Cylinder along Z (poles, trunks), optionally tapering to `topRadius`.
  cylinderZ(c, radius, height, segs, mat, topRadius = radius) {
    const ring = (z, r) => {
      const pts = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + z]);
      }
      return pts;
    };
    return this.loft([ring(0, radius), ring(height, topRadius)], mat);
  }

  // Cylinder along Y (exhausts, pipes) from c, `length` long, optionally tapering to `endRadius`.
  cylinderY(c, radius, length, segs, mat, endRadius = radius, capMat = mat) {
    const ring = (y, r) => {
      const pts = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push([c[0] + Math.cos(a) * r, c[1] + y, c[2] + Math.sin(a) * r]);
      }
      return pts;
    };
    return this.loft([ring(0, radius), ring(length, endRadius)], mat, { capMat });
  }

  // Ellipsoid centred on c with radii r = [rx, ry, rz]: `segs` round the Z axis, `bands` pole to pole.
  // `matAt(band, seg)` can paint bands (a visor, a stripe) in another material.
  sphere(c, r, segs, bands, mat, matAt = null) {
    const top = this.v([c[0], c[1], c[2] + r[2]]);
    const bottom = this.v([c[0], c[1], c[2] - r[2]]);
    const rows = [];
    for (let k = 1; k < bands; k++) {
      const a = (Math.PI * k) / bands;
      const row = [];
      for (let i = 0; i < segs; i++) {
        const t = (i / segs) * Math.PI * 2;
        row.push(this.v([c[0] + Math.cos(t) * Math.sin(a) * r[0], c[1] + Math.sin(t) * Math.sin(a) * r[1],
          c[2] + Math.cos(a) * r[2]]));
      }
      rows.push(row);
    }
    const m = (k, i) => (matAt ? matAt(k, i) : mat);
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      this.f([top, rows[0][j], rows[0][i]], m(0, i));
      for (let k = 0; k + 1 < rows.length; k++) this.f([rows[k][i], rows[k][j], rows[k + 1][j], rows[k + 1][i]], m(k + 1, i));
      this.f([bottom, rows[rows.length - 1][i], rows[rows.length - 1][j]], m(bands - 1, i));
    }
  }

  // Faceted blob: an icosphere (subdivided `level` times) scaled by r, each vertex pushed in or out by
  // up to `lumpy` of its radius with the seeded `rnd`. Trees, bushes and clouds.
  blob(c, r, level, mat, { lumpy = 0, rnd = Math.random } = {}) {
    const t = (1 + Math.sqrt(5)) / 2;
    let verts = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
    let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2],
      [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11],
      [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let l = 0; l < level; l++) {
      const cache = new Map();
      const mid = (a, b) => {
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        if (!cache.has(key)) {
          verts.push(norm([(verts[a][0] + verts[b][0]) / 2, (verts[a][1] + verts[b][1]) / 2, (verts[a][2] + verts[b][2]) / 2]));
          cache.set(key, verts.length - 1);
        }
        return cache.get(key);
      };
      const next = [];
      for (const [a, b, d] of faces) {
        const ab = mid(a, b), bd = mid(b, d), da = mid(d, a);
        next.push([a, ab, da], [b, bd, ab], [d, da, bd], [ab, bd, da]);
      }
      faces = next;
    }
    const ids = verts.map((p) => {
      const k = 1 + (rnd() * 2 - 1) * lumpy;
      return this.v([c[0] + p[0] * r[0] * k, c[1] + p[1] * r[1] * k, c[2] + p[2] * r[2] * k]);
    });
    for (const f of faces) this.f(f.map((i) => ids[i]), mat);
  }

  // Loft along Y through rounded (superellipse) sections {y, w, z0, z1, x?}: `segs` points round,
  // `p` 2 for an ellipse, higher for a squarer, chunkier section.
  roundLoftY(sections, segs, p, mat, opts = {}) {
    const e = 2 / p;
    const rings = sections.map((s) => {
      const cx = s.x ?? 0, cz = (s.z0 + s.z1) / 2, h = (s.z1 - s.z0) / 2;
      const ring = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const c = Math.cos(a), sn = Math.sin(a);
        ring.push([cx + s.w * Math.sign(c) * Math.abs(c) ** e, s.y, cz + h * Math.sign(sn) * Math.abs(sn) ** e]);
      }
      return ring.reverse();
    });
    return this.loft(rings, mat, opts);
  }

  // Mirror everything built since `start` across X = 0 (keeps winding outward).
  mirrorX(startVert, startFace) {
    const vEnd = this.verts.length;
    const fEnd = this.faces.length;
    const offset = vEnd - startVert;
    for (let i = startVert; i < vEnd; i++) {
      const p = this.verts[i];
      this.verts.push([-p[0], p[1], p[2]]);
    }
    for (let i = startFace; i < fEnd; i++) {
      this.faces.push(this.faces[i].map((k) => k + offset).reverse());
      this.faceMats.push(this.faceMats[i]);
    }
  }

  mark() {
    return [this.verts.length, this.faces.length];
  }

  build(name, { collection = null, smooth = false } = {}) {
    const me = D.meshes.new(name);
    me.from_pydata(this.verts, [], this.faces);
    me.update();
    for (const m of this.matNames) me.materials.append(material(m));
    me.polygons.foreach_set('material_index', this.faceMats);
    if (smooth) me.shade_smooth();
    else me.shade_flat();
    const ob = D.objects.new(name, me);
    (collection ?? bpy.context.scene.collection).objects.link(ob);
    return ob;
  }
}

// Eight-point chamfered box profile in the XZ plane at y, wound counter-clockwise seen from +Y.
export function chamferRing(cx, y, w, z0, z1, c) {
  const ch = Math.min(c * Math.min(w, (z1 - z0) / 2) * 2, w * 0.9, (z1 - z0) * 0.45);
  return [
    [cx + w, y, z0 + ch], [cx + w, y, z1 - ch], [cx + w - ch, y, z1], [cx - w + ch, y, z1],
    [cx - w, y, z1 - ch], [cx - w, y, z0 + ch], [cx - w + ch, y, z0], [cx + w - ch, y, z0],
  ];
}

export function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

export function clearScene() {
  for (const ob of Array.from(D.objects)) D.objects.remove(ob);
  for (const me of Array.from(D.meshes)) D.meshes.remove(me);
  for (const m of Array.from(D.materials)) D.materials.remove(m);
  for (const c of Array.from(D.collections)) D.collections.remove(c);
}
