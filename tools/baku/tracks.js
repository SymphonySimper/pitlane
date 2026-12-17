// The tracks and the biomes that dress them. Edit a track's `control` points to reshape it (clockwise, metres,
// Blender XY: +Y is north), then `just models`. The game picks the sky and light for each biome (src/lib/game/biomes.ts)
// and the ground textures for each material name (scripts/materials.gd).

// A prop to scatter: `kind` from props.js, a relative `weight`, the colours to pick from for its
// tinted parts, and a size range.
const prop = (kind, weight, tints = ['#ffffff'], size = [0.7, 1.4]) => ({ kind, weight, tints, size });

export const BIOMES = {
  // Rolling green countryside: hedges, hay bales and a lake, snowy peaks on the horizon.
  meadow: {
    ground: 'Grass', rough: 'Dirt', road: 'Asphalt', centre: 'Line', kerb: ['FlagYellow', 'KerbWhite'],
    wall: { mats: ['Hedge'], height: 1.5, thick: 1.8, lump: 0.25, round: true },
    arch: { post: 'Bark', beam: 'FlagGreen' },
    hills: 'rolling', water: { kind: 'lake', shore: 'Beach', max: 110 },
    props: [
      prop('TreeRound', 45, ['#4fae3a', '#6cc43f', '#3d9a48', '#9fd34a', '#f0a23a', '#ff9ec7']),
      prop('TreePine', 25, ['#2f7a45', '#27693f', '#3d8a4f']),
      prop('Bush', 30, ['#4fae3a', '#6cc43f', '#ff7fb0', '#ffd84a', '#c38bff'], [0.6, 1.2]),
    ],
    edge: [prop('Bush', 55, ['#4fae3a', '#6cc43f', '#ff7fb0', '#ffd84a'], [0.6, 1.2]), prop('HayBale', 45, ['#ffffff'], [0.9, 1.1])],
    clouds: 34, balloons: 6, density: 1.0,
  },
  // Red rock canyon: sandstone walls, cacti and boulders, flat-topped mesas, a palm-fringed oasis.
  desert: {
    ground: 'Dunes', rough: 'DeepSand', road: 'RoadDesert', centre: 'FlagYellow', kerb: ['FlagBlue', 'KerbWhite'],
    wall: { mats: ['Sandstone', 'Mesa2'], band: 5, height: 1.3, thick: 1.8, lump: 0.35, round: true },
    arch: { post: 'Sandstone', beam: 'FlagBlue' },
    hills: 'mesas', water: { kind: 'lake', shore: 'Grass', max: 55, palms: true },
    props: [
      prop('Cactus', 55, ['#4f8f3a', '#5e9b45', '#3f7d3a', '#6aa84f']),
      prop('Boulder', 35, ['#c8703f', '#b55e35', '#d98b55', '#a9573a'], [0.8, 2.6]),
      prop('Bush', 10, ['#8a8a3a', '#9c8c45', '#7a7d3a'], [0.5, 0.9]),
    ],
    edge: [prop('Boulder', 50, ['#c8703f', '#b55e35', '#d98b55'], [0.5, 1.2]), prop('Cactus', 25, ['#4f8f3a', '#5e9b45'], [0.6, 1.0]),
      prop('Bush', 25, ['#8a8a3a', '#9c8c45'], [0.5, 0.8])],
    clouds: 10, balloons: 3, density: 0.7,
  },
  // Snowy mountain pass: snowbanks with candy-cane poles, snowy pines, snowmen and a frozen lake.
  snow: {
    ground: 'Snowfield', rough: 'Slush', road: 'RoadSnow', centre: 'Line', kerb: ['KerbRed', 'KerbWhite'],
    wall: { mats: ['Snowbank'], height: 1.4, thick: 2.2, lump: 0.3, round: true, poles: ['KerbRed', 'KerbWhite'] },
    arch: { post: 'Ice', beam: 'KerbRed' },
    hills: 'alpine', water: { kind: 'ice', shore: 'Snow', max: 110 },
    props: [
      prop('SnowPine', 80, ['#2f6a4a', '#2a5d45', '#3b7a52', '#356b55']),
      prop('Boulder', 14, ['#8e8a99', '#7d7a88', '#9a97a6'], [0.8, 2.2]),
      prop('Snowman', 6, ['#e8392b', '#2b6fe0', '#2fbf4a', '#ffcc1a'], [0.9, 1.2]),
    ],
    edge: [prop('SnowPine', 45, ['#2f6a4a', '#3b7a52'], [0.4, 0.7]), prop('Snowman', 20, ['#e8392b', '#2b6fe0', '#2fbf4a', '#ffcc1a'], [0.8, 1.1]),
      prop('Boulder', 35, ['#8e8a99', '#7d7a88'], [0.5, 1.0])],
    clouds: 40, balloons: 0, density: 1.0,
  },
  // Tropical island: bamboo fences, palms and beach umbrellas, a lagoon, the sea all round and a volcano.
  tropic: {
    ground: 'JungleGrass', rough: 'Beach', road: 'RoadTropic', centre: 'Line', kerb: ['FlagPink', 'KerbWhite'],
    wall: { mats: ['Bamboo', 'BambooDark'], band: 1, height: 1.1, thick: 0.5, lump: 0.04, round: false },
    arch: { post: 'Bamboo', beam: 'FlagPink' },
    hills: 'island', water: { kind: 'lake', shore: 'Beach', max: 90 },
    props: [
      prop('Palm', 55, ['#3fae4a', '#5cc24a', '#2f9a5a', '#7acc3f']),
      prop('Bush', 30, ['#3fae4a', '#5cc24a', '#ff5fa2', '#ffcc1a', '#ff8a1f'], [0.7, 1.4]),
      prop('Boulder', 15, ['#5a5560', '#6b6470', '#4d4a55'], [0.7, 1.8]),
    ],
    edge: [prop('Umbrella', 30, ['#e8392b', '#2b6fe0', '#ffcc1a', '#2fbf4a', '#ff5fa2'], [0.9, 1.1]),
      prop('Bush', 40, ['#3fae4a', '#ff5fa2', '#ffcc1a'], [0.6, 1.1]), prop('Palm', 30, ['#3fae4a', '#5cc24a'], [0.7, 1.0])],
    clouds: 30, balloons: 2, density: 0.9,
  },
};

export const TRACKS = [
  {
    id: 'meadow', name: 'Clover Hills', biome: 'meadow', start: [-100, 0],
    control: [[-300, 0], [100, 0], [380, 0], [452, -32], [446, -104], [380, -134], [250, -112], [150, -150],
      [70, -228], [88, -318], [170, -378], [300, -400], [420, -432], [470, -512], [420, -582],
      [300, -604], [0, -600], [-250, -590], [-330, -556], [-362, -496], [-424, -466], [-482, -396],
      [-494, -250], [-472, -120], [-422, -40], [-360, -5]],
  },
  {
    id: 'desert', name: 'Cactus Canyon', biome: 'desert', start: [-150, 0],
    control: [[-350, 0], [0, 0], [250, 0], [370, -35], [405, -150], [345, -245], [215, -262], [120, -215],
      [40, -262], [-50, -232], [-125, -300], [-140, -410], [-200, -505], [-300, -520], [-375, -455],
      [-420, -340], [-445, -200], [-430, -80], [-395, -20]],
  },
  {
    id: 'snow', name: 'Frosty Pass', biome: 'snow', start: [-80, 0],
    control: [[-250, 0], [50, 0], [200, 10], [300, -40], [320, -130], [260, -200], [150, -190], [90, -250],
      [110, -340], [200, -390], [290, -430], [300, -520], [220, -590], [100, -560], [0, -480], [-100, -500],
      [-200, -560], [-300, -520], [-340, -400], [-300, -300], [-360, -200], [-380, -90], [-330, -20]],
  },
  {
    id: 'tropic', name: 'Coconut Cove', biome: 'tropic', start: [-120, 0],
    control: [[-300, 0], [100, 0], [300, 30], [450, -20], [500, -140], [430, -240], [330, -220], [250, -280],
      [260, -380], [350, -440], [380, -540], [300, -620], [150, -630], [0, -580], [-120, -620], [-260, -600],
      [-360, -520], [-380, -400], [-300, -330], [-260, -230], [-340, -160], [-420, -90], [-380, -20]],
  },
];
