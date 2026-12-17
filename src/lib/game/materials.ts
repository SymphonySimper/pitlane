// Materials for the Baku models, looked up by the material names in the GLBs.
// Everything is toon shaded: a lit tone and a shade tone with a crisp, antialiased edge between them.
// One shared instance per name keeps the programs and state changes few.

import * as THREE from 'three';
import { loadTexture } from './assets.ts';

// The picture's final look: a filmic curve with a white point of 6. The materials are tuned with it.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
	'vec3 CustomToneMapping( vec3 color ) { return color; }',
	/* glsl */ `
	vec3 filmicCurve( vec3 x ) {
		return ( x * ( 0.88 * x + 0.06 ) + 0.002 ) / ( x * ( 0.88 * x + 0.6 ) + 0.06 ) - 0.0333333;
	}
	vec3 CustomToneMapping( vec3 color ) {
		color = filmicCurve( color ) / filmicCurve( vec3( 6.0 ) );
		return max( color, 0.0 );
	}`
);

/** Seconds, for the animated shaders. Advanced by the renderer each frame. */
export const time = { value: 0 };

/** Painted, world-space ground: [texture, tint, metres per repeat, large patches, flowers]. */
const GROUND: Record<string, [string, [number, number, number], number, number, number]> = {
	Asphalt: ['asphalt', [1, 1, 1], 7, 0.5, 0],
	RoadDesert: ['asphalt', [1.3, 1, 0.86], 7, 0.5, 0],
	RoadSnow: ['asphalt', [0.96, 1, 1.12], 7, 0.5, 0],
	RoadTropic: ['asphalt', [1.14, 1.08, 1], 7, 0.5, 0],
	Grass: ['grass', [0.95, 0.74, 1.05], 9, 0.6, 1],
	JungleGrass: ['grass', [0.76, 0.72, 0.95], 9, 0.6, 0.35],
	Dirt: ['dirt', [1, 1, 1], 6, 0.4, 0],
	Slush: ['dirt', [0.78, 0.84, 1], 6, 0.4, 0],
	Dunes: ['sand', [0.94, 0.86, 0.8], 14, 0.6, 0],
	DeepSand: ['sand', [0.9, 0.8, 0.74], 7, 0.4, 0],
	Beach: ['sand', [1.16, 1.14, 1.06], 10, 0.4, 0],
	Snowfield: ['snow', [0.92, 0.94, 0.97], 14, 0.5, 0]
};

/** Flat colours. The second value marks shiny parts, which get a hard glint. */
const FLAT: Record<string, [number, boolean]> = {
	Carbon: [0x26272e, true],
	Tyre: [0x2c2b33, false],
	Rim: [0xc9ccd4, true],
	Stripe: [0xf0c419, false],
	Line: [0xf4f4ee, false],
	KerbRed: [0xe8392b, false],
	KerbWhite: [0xf7f7f2, false],
	Steel: [0x8b9099, true],
	Bark: [0x7a4f2a, false],
	Visor: [0x0c1220, true],
	Eye: [0xfbfbf6, true],
	Pupil: [0x08080a, true],
	FlagBlue: [0x2b6fe0, false],
	FlagYellow: [0xffcc1a, false],
	FlagGreen: [0x2fbf4a, false],
	FlagPink: [0xff5fa2, false],
	HillFar: [0x55825a, false],
	Rock: [0x8e8a99, false],
	Snow: [0xf5f8ff, false],
	Hay: [0xe2bf55, false],
	HayEnd: [0xc9a240, false],
	Carrot: [0xff8a1f, false],
	Hedge: [0x4a7a42, false],
	Sandstone: [0xc8693c, false],
	Mesa1: [0xcc7444, false],
	Mesa2: [0xa9553a, false],
	Mesa3: [0xdd9a62, false],
	Snowbank: [0xeef3ff, false],
	Bamboo: [0xd2b064, false],
	BambooDark: [0x9a7838, false],
	Ice: [0xaee0f2, true],
	ItemBox: [0xffc02e, false],
	ItemRibbon: [0xe8392b, false]
};

/** Materials that never cast shadows (flat ground and far scenery receive them only). */
export const NO_SHADOW_CAST = new Set([
	...Object.keys(GROUND),
	'Water',
	'Sea',
	'Lava',
	'Line',
	'HillFar',
	'Cloud',
	'Flame'
]);

type Shader = THREE.WebGLProgramParametersWithUniforms;

// The two-tone ramp: shade below a light angle just past the terminator, lit above, a pixel-wide edge.
const TOON_RAMP = /* glsl */ `
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	float fw = fwidth( dotNL ) * 0.75 + 0.002;
	return vec3( smoothstep( 0.04 - fw, 0.04 + fw, dotNL ) );
}`;

// A hard white highlight for shiny parts: Blinn-Phong cut to a disc.
const GLINT = /* glsl */ `
	#if NUM_DIR_LIGHTS > 0
	{
		vec3 h = normalize( directionalLights[ 0 ].direction + normalize( vViewPosition ) );
		float spec = pow( max( dot( normal, h ), 0.0 ), 60.0 );
		totalEmissiveRadiance += directionalLights[ 0 ].color * 0.12 * smoothstep( 0.45, 0.55, spec );
	}
	#endif`;

type Patch = (shader: Shader) => void;

/** Moves each copy of an instanced model: `glsl` changes `transformed`, given `origin` and `uTime`. */
const moving =
	(glsl: string): Patch =>
	(s) => {
		s.uniforms.uTime = time;
		s.vertexShader = s.vertexShader
			.replace('#include <common>', '#include <common>\nuniform float uTime;')
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>
				#ifdef USE_INSTANCING
				{
					vec3 origin = ( modelMatrix * instanceMatrix[ 3 ] ).xyz;
					${glsl}
				}
				#endif`
			);
	};

/** A toon material with the game's ramp, plus optional shader patches. `key` names the variant. */
export function toon(
	params: THREE.MeshToonMaterialParameters,
	key: string,
	patch?: Patch
): THREE.MeshToonMaterial {
	const mat = new THREE.MeshToonMaterial(params);
	mat.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <gradientmap_pars_fragment>',
			TOON_RAMP
		);
		patch?.(shader);
	};
	mat.customProgramCacheKey = () => key;
	return mat;
}

const shiny: Patch = (s) => {
	s.fragmentShader = s.fragmentShader.replace(
		'#include <emissivemap_fragment>',
		'#include <emissivemap_fragment>\n' + GLINT
	);
};

const worldPosVarying: Patch = (s) => {
	s.vertexShader = s.vertexShader
		.replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
		.replace(
			'#include <project_vertex>',
			`#include <project_vertex>
			#ifdef USE_INSTANCING
				vWorldPos = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
			#else
				vWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
			#endif`
		);
	s.fragmentShader = s.fragmentShader.replace(
		'#include <common>',
		'#include <common>\nvarying vec3 vWorldPos;\nfloat hash2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }'
	);
};

// three.js keeps the shader program of a material's last draw. If the next mesh with that material needs a
// different one (instanced or not, tinted or not) it works the program out again, and a few dozen of those
// a frame took a fifth of the script time. So each way of drawing gets its own copy of a material.
const cache = new Map<string, THREE.Material>();
/** For the shadow map, where three.js would share one between everything. */
const shadowOf = { plain: new THREE.MeshDepthMaterial(), tinted: new THREE.MeshDepthMaterial() };

/** The game's material for one from a GLB, by its name. Unknown ones stay as they are. */
export function shared(source: THREE.Material, instanced = false): THREE.Material {
	const key = instanced ? `${source.name}/instanced` : source.name;
	let mat = cache.get(key);
	if (!mat) {
		mat = make(source.name) ?? source.clone();
		mat.name = source.name;
		cache.set(key, mat);
	}
	return mat;
}

/** Many copies of a loaded mesh in one draw call, with a colour for each if `tint` is given. */
export function instances(
	mesh: THREE.Mesh,
	material: THREE.Material,
	count: number,
	tint?: (i: number, out: THREE.Color) => THREE.Color
): THREE.InstancedMesh {
	const out = new THREE.InstancedMesh(mesh.geometry, material, count);
	const color = new THREE.Color();
	if (tint) for (let i = 0; i < count; i++) out.setColorAt(i, tint(i, color));
	out.customDepthMaterial = tint ? shadowOf.tinted : shadowOf.plain;
	out.matrixAutoUpdate = false;
	return out;
}

function make(name: string): THREE.Material | null {
	switch (name) {
		case 'Flame':
			return new THREE.MeshBasicMaterial({
				color: 0xffb02e,
				blending: THREE.AdditiveBlending,
				transparent: true,
				depthWrite: false
			});
		case 'Water':
			return water(0x1a73cc, 0x66ccea);
		case 'Sea':
			return water(0x0d66ad, 0x40c7d1);
		case 'Lava':
			return new THREE.MeshBasicMaterial({ color: 0xff7a1a });
		case 'Foliage':
			return foliage();
		case 'Crowd':
			return crowd(true);
		case 'Skin':
			return crowd(false);
		case 'Tint':
			return toon({ color: 0xffffff }, 'tint');
		case 'Cloud':
			return toon({ color: 0xffffff, emissive: 0xc4d6ee, emissiveIntensity: 0.55 }, 'cloud');
		case 'Lamp':
			return lamp(false);
	}
	const ground = GROUND[name];
	if (ground) return groundMaterial(...ground);
	const flat = FLAT[name];
	if (flat)
		return flat[1] ? toon({ color: flat[0] }, 'shiny', shiny) : toon({ color: flat[0] }, 'flat');
	return null;
}

/** The start lights: dark red off, glowing red on. */
export function lamp(on: boolean): THREE.Material {
	const key = on ? 'LampOn' : 'LampOff';
	let mat = cache.get(key);
	if (!mat) {
		mat = on
			? new THREE.MeshBasicMaterial({ color: 0xff3a24 })
			: toon({ color: 0x3a0a08 }, 'shiny', shiny);
		cache.set(key, mat);
	}
	return mat;
}

// Painted ground: a tileable texture from tools/gen_textures.py laid in world space, tinted per material.
// A second, much larger lookup of the same texture shades big soft patches so the tiling never shows.
// Optional cartoon flowers, a dot in some 1.5 m cells. Two texture reads.
function groundMaterial(
	tex: string,
	tint: [number, number, number],
	tile: number,
	patches: number,
	flowers: number
): THREE.Material {
	const uniforms = {
		groundTex: { value: null as THREE.Texture | null },
		groundMean: { value: new THREE.Color(0.5, 0.5, 0.5) },
		groundTint: { value: new THREE.Vector3(...tint) },
		tile: { value: tile },
		patches: { value: patches },
		flowers: { value: flowers }
	};
	// Untextured until the picture arrives.
	const mat = toon({ color: 0xffffff }, `ground${flowers > 0 ? '+flowers' : ''}`, (s) => {
		worldPosVarying(s);
		Object.assign(s.uniforms, uniforms);
		s.defines = { ...s.defines, FLOWERS: flowers > 0 ? 1 : 0 };
		s.fragmentShader = s.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				uniform sampler2D groundTex;
				uniform vec3 groundMean, groundTint;
				uniform float tile, patches, flowers;`
			)
			.replace(
				'#include <map_fragment>',
				/* glsl */ `
				vec2 p = vWorldPos.xz;
				vec3 col = texture2D( groundTex, p / tile ).rgb;
				vec3 big = texture2D( groundTex, p / ( tile * 11.3 ) + vec2( 0.37, 0.71 ) ).rgb;
				col *= mix( vec3( 1.0 ), clamp( big / groundMean, 0.7, 1.3 ), patches );
				#if FLOWERS
				{
					float near = clamp( 1.0 - length( fwidth( p ) ) * 8.0, 0.0, 1.0 );
					vec2 cell = floor( p / 1.5 );
					float meadow = hash2( floor( p / 24.0 ) + 5.0 );
					if ( near > 0.0 && hash2( cell ) > 1.0 - flowers * ( 0.015 + meadow * meadow * 0.12 ) ) {
						vec2 centre = vec2( hash2( cell + 3.1 ), hash2( cell + 7.7 ) ) * 0.6 + 0.2;
						float d = length( fract( p / 1.5 ) - centre ) * 1.5;
						float petal = 1.0 - smoothstep( 0.1, 0.13, d );
						float which = hash2( cell + 11.0 );
						vec3 flower = which < 0.3 ? vec3( 1.0, 0.97, 0.92 ) : which < 0.55 ? vec3( 1.0, 0.85, 0.2 )
							: which < 0.8 ? vec3( 1.0, 0.45, 0.7 ) : vec3( 0.65, 0.5, 1.0 );
						col = mix( col, flower, petal * near );
					}
				}
				#endif
				diffuseColor.rgb *= col * groundTint;`
			);
	});
	void loadTexture(tex).then(({ texture, mean }) => {
		uniforms.groundTex.value = texture;
		uniforms.groundMean.value.copy(mean);
	});
	return mat;
}

// Cartoon water: two flat blues (lighter at grazing angles) and slow ripples with hard sun sparkles.
function water(deep: number, shallow: number): THREE.Material {
	const uniforms = {
		deep: { value: new THREE.Color(deep) },
		shallow: { value: new THREE.Color(shallow) },
		uTime: time
	};
	return toon({ color: 0xffffff }, 'water', (s) => {
		Object.assign(s.uniforms, uniforms);
		shiny(s);
		s.fragmentShader = s.fragmentShader
			.replace(
				'#include <common>',
				/* glsl */ `#include <common>
				uniform vec3 deep, shallow;
				uniform float uTime;
				float vnoise( vec2 p ) {
					vec2 i = floor( p );
					vec2 f = fract( p );
					f = f * f * ( 3.0 - 2.0 * f );
					return mix( mix( hash2( i ), hash2( i + vec2( 1.0, 0.0 ) ), f.x ),
						mix( hash2( i + vec2( 0.0, 1.0 ) ), hash2( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
				}`
			)
			.replace(
				'#include <normal_fragment_maps>',
				/* glsl */ `#include <normal_fragment_maps>
				vec2 wp = vWorldPos.xz * 0.4;
				float wt = uTime * 0.4;
				vec2 slope = vec2( vnoise( wp + vec2( wt, 0.0 ) ), vnoise( wp + vec2( 3.1, wt ) ) ) - 0.5;
				normal = normalize( ( viewMatrix * vec4( normalize( vec3( slope.x * 0.5, 1.0, slope.y * 0.5 ) ), 0.0 ) ).xyz );
				float facing = clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
				diffuseColor.rgb = facing > 0.55 ? deep : shallow;`
			);
		// Last, so hash2 lands above vnoise, which calls it.
		worldPosVarying(s);
	});
}

const breeze = moving(/* glsl */ `
	float sway = sin( uTime * 1.4 + origin.x * 0.07 + origin.z * 0.05 ) * 0.04 * max( transformed.y - 1.5, 0.0 );
	transformed.x += sway;
	transformed.z += sway * 0.5;`);

// Leaves: each tree's colour is its instance colour, and the crowns sway in the breeze.
function foliage(): THREE.Material {
	return toon({ color: 0xffffff }, 'foliage', (s) => {
		breeze(s);
		// Lighter towards the top of the crown, like sunlit leaves.
		s.fragmentShader = s.fragmentShader.replace(
			'#include <lights_toon_fragment>',
			`diffuseColor.rgb *= 0.85 + 0.25 * clamp( ( vec4( normal, 0.0 ) * viewMatrix ).y, 0.0, 1.0 );
			#include <lights_toon_fragment>`
		);
	});
}

const cheer = moving(/* glsl */ `
	float phase = fract( sin( dot( origin.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
	float jump = max( sin( uTime * ( 4.0 + phase * 3.0 ) + phase * 40.0 ), 0.0 );
	transformed.y += jump * jump * 0.3;`);

// Fans in the stands: tinted shirts (the instance colour) and a happy bounce, each to their own beat.
function crowd(shirt: boolean): THREE.Material {
	return toon({ color: shirt ? 0xffffff : 0xeebd94 }, shirt ? 'crowd' : 'skin', cheer);
}

/** Car livery: toon paint with a hard glint and a bright rim that outlines the silhouette. */
export function paint(color: number): THREE.MeshToonMaterial {
	return toon({ color }, 'paint', (s) => {
		s.fragmentShader = s.fragmentShader.replace(
			'#include <emissivemap_fragment>',
			`#include <emissivemap_fragment>
			{
				float rim = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
				totalEmissiveRadiance += mix( diffuseColor.rgb, vec3( 1.0 ), 0.5 ) * smoothstep( 0.62, 0.72, rim ) * 0.35;
			}
			${GLINT}`
		);
	});
}

/** Give a loaded model the game's materials, by their GLB names, and set up its shadows. */
export function dress(root: THREE.Object3D): void {
	root.traverse((node) => {
		if (!(node instanceof THREE.Mesh)) return;
		const { name } = node.material as THREE.Material;
		node.material = shared(node.material as THREE.Material);
		node.castShadow = !NO_SHADOW_CAST.has(name);
		node.receiveShadow = name !== 'Flame' && name !== 'Cloud';
	});
}
