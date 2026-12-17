// Sky, sun and haze for a biome, shared by the menu backdrop and the race.
// Kept cheap for weak machines: one gradient sky, one sun with a single crisp shadow map that follows the
// camera's target over a short range, and exponential haze that turns the far land into soft silhouettes.

import * as THREE from 'three';
import { biome, type Biome } from './biomes.ts';

const SKY_RADIUS = 2800;
/** Half the width of the square the sun's shadow covers, in metres. */
const SHADOW_RANGE = 60;

// A procedural sky: horizon to zenith with a sharp curve, the ground colour below the horizon, a soft sun.
const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
	vDir = position;
	vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
	gl_Position = p.xyww; // on the far plane
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 top, horizon, ground, sunColor, sunDir;
varying vec3 vDir;
void main() {
	vec3 d = normalize( vDir );
	float c = 1.0 - acos( clamp( d.y, -1.0, 1.0 ) ) / 1.5707963;
	vec3 col;
	if ( c >= 0.0 ) col = mix( horizon, top, clamp( 1.0 - pow( 1.0 - c, 1.0 / 0.12 ), 0.0, 1.0 ) );
	else col = mix( horizon, ground, clamp( 1.0 - pow( 1.0 + c, 50.0 ), 0.0, 1.0 ) );
	// A gentle glow round the sun.
	float sun = max( dot( d, -sunDir ), 0.0 );
	col += sunColor * ( pow( sun, 400.0 ) * 0.9 + pow( sun, 12.0 ) * 0.08 );
	gl_FragColor = vec4( col, 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;

export class World {
	readonly group = new THREE.Group();
	readonly sun: THREE.DirectionalLight;
	readonly hemi: THREE.HemisphereLight;
	readonly fog: THREE.FogExp2;
	readonly biome: Biome;
	private readonly sky: THREE.Mesh;
	/** Unit vector the sunlight travels along. */
	private readonly sunDir = new THREE.Vector3();
	/** The shadow map's axes. */
	private readonly right = new THREE.Vector3();
	private readonly up = new THREE.Vector3();

	constructor(name: string) {
		const b = (this.biome = biome(name));
		const pitch = THREE.MathUtils.degToRad(b.sunPitch);
		const yaw = THREE.MathUtils.degToRad(b.sunYaw);
		this.sunDir.set(
			-Math.cos(pitch) * Math.sin(yaw),
			-Math.sin(pitch),
			-Math.cos(pitch) * Math.cos(yaw)
		);

		this.right.crossVectors(this.sunDir, THREE.Object3D.DEFAULT_UP).normalize();
		this.up.crossVectors(this.right, this.sunDir);

		const top = new THREE.Color(b.skyTop);
		const horizon = new THREE.Color(b.horizon);
		const ground = new THREE.Color(b.ground);
		const sunColor = new THREE.Color(b.sun);
		this.sky = new THREE.Mesh(
			new THREE.SphereGeometry(SKY_RADIUS, 32, 16),
			new THREE.ShaderMaterial({
				vertexShader: SKY_VERT,
				fragmentShader: SKY_FRAG,
				uniforms: {
					top: { value: top },
					horizon: { value: horizon },
					ground: { value: ground },
					sunColor: { value: sunColor },
					sunDir: { value: this.sunDir }
				},
				side: THREE.BackSide,
				depthWrite: false,
				fog: false
			})
		);
		this.sky.name = 'Sky';
		this.sky.frustumCulled = false;
		this.sky.renderOrder = -1;
		this.group.add(this.sky);

		// Ambient from the sky: a pale sky blue from above, the land colour from below.
		this.hemi = new THREE.HemisphereLight(
			horizon.clone().lerp(top, 0.35),
			ground.clone().lerp(horizon, 0.3),
			b.ambient * Math.PI
		);
		this.group.add(this.hemi);

		const sun = (this.sun = new THREE.DirectionalLight(sunColor, b.sunIntensity * Math.PI));
		sun.castShadow = true;
		const cam = sun.shadow.camera;
		cam.left = cam.bottom = -SHADOW_RANGE;
		cam.right = cam.top = SHADOW_RANGE;
		cam.near = 1;
		cam.far = 400;
		sun.shadow.mapSize.set(2048, 2048);
		sun.shadow.bias = -0.0004;
		sun.shadow.normalBias = 0.04;
		this.group.add(sun, sun.target);

		this.fog = new THREE.FogExp2(new THREE.Color(b.fog), 0.0006);
	}

	/** Keep the sky round the camera and the sun's shadow box round what it looks at. */
	follow(camera: THREE.Camera, focus: THREE.Vector3): void {
		this.sky.position.copy(camera.position);
		// Snap to shadow texels in the light's own frame, so shadow edges don't crawl as the box moves.
		const texel = (SHADOW_RANGE * 2) / this.sun.shadow.mapSize.x;
		const r = Math.round(focus.dot(this.right) / texel) * texel;
		const u = Math.round(focus.dot(this.up) / texel) * texel;
		const t = this.sun.target.position;
		t.copy(this.sunDir).multiplyScalar(focus.dot(this.sunDir));
		t.addScaledVector(this.right, r).addScaledVector(this.up, u);
		this.sun.position.copy(t).addScaledVector(this.sunDir, -200);
		this.sun.target.updateMatrixWorld();
	}

	apply(scene: THREE.Scene): void {
		scene.add(this.group);
		scene.fog = this.fog;
		scene.background = null;
	}
}
