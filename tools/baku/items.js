// Powerup pickups: the gift box that spins over the road (static/models/items.glb).
// One object, two materials (paper and ribbon), so the game draws every box on a track in two calls.
import bpy from 'bpy';
import { MeshBuilder, clearScene } from './lib.js';

export function buildItems() {
  const box = new MeshBuilder();
  // A 1.2 m cube round the origin: the game floats it at bumper height.
  box.box([-0.6, -0.6, -0.6], [0.6, 0.6, 0.6], 'ItemBox');
  // Red ribbon: two bands round the cube, standing a little proud of the paper.
  box.box([-0.085, -0.635, -0.635], [0.085, 0.635, 0.635], 'ItemRibbon');
  box.box([-0.635, -0.085, -0.635], [0.635, 0.085, 0.635], 'ItemRibbon');
  // A bow on top: two fat loops and a knot.
  for (const side of [-1, 1]) {
    box.sphere([side * 0.27, 0, 0.73], [0.27, 0.12, 0.15], 8, 5, 'ItemRibbon');
    box.sphere([side * 0.19, 0, 0.83], [0.16, 0.09, 0.11], 8, 5, 'ItemRibbon');
  }
  box.sphere([0, 0, 0.74], [0.11, 0.12, 0.12], 6, 4, 'ItemRibbon');
  return box.build('ItemBox');
}

export async function exportItems(ba, root) {
  clearScene();
  buildItems();
  await ba.mesh.bmesh_ops({ object: 'ItemBox', ops: [{ op: 'recalc_normals' }] });
  const out = await ba.asset.export({ path: `${root}/static/models/items.glb`, format: 'GLB', objects: ['ItemBox'] });
  return { path: out.path, bytes: out.bytes };
}
