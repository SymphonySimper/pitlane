// Models every asset. Run `just models`, which calls:
//   ba --session pitlane script --root . --module_paths tools/baku --params '{"root": "<project>"}' tools/baku/build.js
// Writes static/models/car.glb, static/models/props.glb, static/models/items.glb and
// static/tracks/<id>/ for every track in tracks.js.
// Pass `"only": "<track id>"` in --params to rebuild one track, or `"only": "items"` for the item boxes.
import { buildCar } from './car.js'
import { exportItems } from './items.js'
import { exportProps } from './props.js'
import { buildTrack } from './track.js'
import { BIOMES, TRACKS } from './tracks.js'

const root = params.root
const result = {}
if (!params.only) {
  result.car = await buildCar(ba, `${root}/static/models/car.glb`)
  result.propsBytes = await exportProps(ba, root)
}
if (!params.only || params.only === 'items') {
  result.items = await exportItems(ba, root)
}
for (const def of TRACKS) {
  if (params.only && params.only !== def.id) continue
  result[def.id] = await buildTrack(ba, fs, root, def, BIOMES[def.biome])
}
return result
