// Sky, sun and haze for each biome, shared by the menu backdrop and the race.

export type Biome = {
	skyTop: number;
	horizon: number;
	/** Below the horizon. */
	ground: number;
	fog: number;
	sun: number;
	/** Irradiance: π is a white surface lit to its full colour. */
	sunIntensity: number;
	/** Degrees below the horizon the sun shines down at, and its compass yaw. */
	sunPitch: number;
	sunYaw: number;
	ambient: number;
};

export const BIOMES: Record<string, Biome> = {
	meadow: {
		skyTop: 0x3f86d8,
		horizon: 0xbfe0f2,
		ground: 0x587f3e,
		fog: 0xc4dcec,
		sun: 0xffe7c4,
		sunIntensity: 1.2,
		sunPitch: 40,
		sunYaw: -35,
		ambient: 0.95
	},
	desert: {
		skyTop: 0x4a8fd0,
		horizon: 0xf3d7b0,
		ground: 0xa7643c,
		fog: 0xecd2b0,
		sun: 0xffd9a8,
		sunIntensity: 1.3,
		sunPitch: 52,
		sunYaw: 20,
		ambient: 0.9
	},
	snow: {
		skyTop: 0x5b8fcf,
		horizon: 0xdfe9f5,
		ground: 0xc9d6e6,
		fog: 0xdae5f1,
		sun: 0xfff1e0,
		sunIntensity: 1.05,
		sunPitch: 24,
		sunYaw: -60,
		ambient: 0.9
	},
	tropic: {
		skyTop: 0x2f8fe0,
		horizon: 0xb8ecf2,
		ground: 0x2d8aa0,
		fog: 0xbfe6ee,
		sun: 0xfff0d0,
		sunIntensity: 1.25,
		sunPitch: 58,
		sunYaw: 120,
		ambient: 0.95
	}
};

export const biome = (name: string): Biome => BIOMES[name] ?? BIOMES.meadow!;
