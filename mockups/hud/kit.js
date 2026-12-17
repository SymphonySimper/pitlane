// Shared drawing kit for the HUD mock-ups. Every frame is one SVG, built from strings.

const INK = '#1a2138';

const FRAMES = {};
/** Register a frame. `body` is drawn over the game still. */
const frame = (id, body) => {
	const pc = id.startsWith('pc');
	const [w, h] = pc ? [1600, 900] : [844, 390];
	const still = `assets/bg-${pc ? 'desktop' : 'mobile'}.png`;
	FRAMES[id] =
		`<svg class="hud" viewBox="0 0 ${w} ${h}" role="img" aria-label="HUD mock-up ${id}">` +
		`<image href="${still}" width="${w}" height="${h}"/>${body}</svg>`;
};

// The same moment of the same race in every frame.
const CLOCK = { now: '0:31.48', best: '0:51.62' };
const CAR = { speed: 187, gear: 5, revs: 0.8 };
const ORDER = [
	{ name: 'Ibarra', gap: 'Leader', lead: 3.4, main: '#00a19c', dark: '#007a7c', trim: '#e9f6f2' },
	{
		name: 'Ada',
		gap: '+3.4',
		lead: 0,
		main: '#e0262d',
		dark: '#ab1523',
		trim: '#ffffff',
		me: true
	},
	{ name: 'Tanaka', gap: '+5.1', lead: -1.7, main: '#2a3145', dark: '#171c2c', trim: '#ff5a4d' },
	{ name: 'Petrov', gap: '+8.6', lead: -5.2, main: '#7a35d6', dark: '#5a1fae', trim: '#ff8dbf' },
	{ name: 'Haddad', gap: '+12.0', lead: -8.6, main: '#ffd100', dark: '#dba400', trim: '#1b2a49' },
	{ name: 'Novak', gap: '+15.7', lead: -12.3, main: '#2ec4f1', dark: '#1697c9', trim: '#ffffff' },
	{ name: 'Varga', gap: '+19.3', lead: -15.9, main: '#ff8a00', dark: '#d66700', trim: '#1b2a49' },
	{ name: 'Brennan', gap: '+24.8', lead: -21.4, main: '#2f55ff', dark: '#1b37c4', trim: '#ffd100' }
];

// --- Basics -------------------------------------------------------------------------------------------

const g = (attrs, ...body) => `<g ${attrs}>${body.join('')}</g>`;
const at = (x, y, body, more = '') => `<g transform="translate(${x} ${y}) ${more}">${body}</g>`;
const each = (list, draw) => list.map(draw).join('');
const range = (n) => Array.from({ length: n }, (_, i) => i);
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, stroke, width, more = '') =>
	`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const circle = (x, y, r, fill, more = '') =>
	`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const rect = (x, y, w, h, r, fill, more = '') =>
	`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;

/** Text. `o`: size, weight, wide (75 to 125), fill, anchor, track, edge + edgeWidth, more. */
const text = (x, y, s, o = {}) => {
	const edge = o.edge
		? `stroke="${o.edge}" stroke-width="${o.edgeWidth ?? 6}" stroke-linejoin="round" paint-order="stroke"`
		: '';
	return (
		`<text x="${x}" y="${y}" font-size="${o.size ?? 20}" fill="${o.fill ?? INK}" ` +
		`text-anchor="${o.anchor ?? 'start'}" letter-spacing="${o.track ?? 0}" ${edge} ${o.more ?? ''} ` +
		`style="font-weight:${o.weight ?? 600};font-stretch:${o.wide ?? 100}%">${s}</text>`
	);
};

/** Lettering with a thick edge, for the gallery's notes. */
const air = (x, y, s, o = {}) =>
	text(x, y, s, {
		fill: '#fff',
		edge: INK,
		edgeWidth: (o.size ?? 20) * 0.12 + 3,
		weight: 700,
		...o
	});
/** Lettering straight on the scene: white, with an edge just thick enough to read on sky, grass or sand. */
const quiet = (x, y, s, o = {}) =>
	text(x, y, s, {
		fill: '#fff',
		edge: INK,
		edgeWidth: (o.size ?? 16) * 0.07 + 2.2,
		weight: 600,
		...o,
		more: 'stroke-opacity=".85"'
	});
const polar = (cx, cy, r, deg) => {
	const a = (deg * Math.PI) / 180;
	return [+(cx + r * Math.sin(a)).toFixed(2), +(cy - r * Math.cos(a)).toFixed(2)];
};
/** An arc, clockwise from `a` to `b` in degrees, 0 at the top. */
const arc = (cx, cy, r, a, b) =>
	`M${polar(cx, cy, r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${polar(cx, cy, r, b)}`;
/** What two-tone shading leaves lit of a disc: the disc, less a crescent on the side (dx, dy) points to. */
const lit = (cx, cy, r, dx, dy) => {
	const d = Math.hypot(dx, dy);
	const h = Math.sqrt(r * r - (d * d) / 4);
	const [mx, my] = [cx - dx / 2, cy - dy / 2];
	const [nx, ny] = [(-dy / d) * h, (dx / d) * h];
	return (
		`M${mx + nx} ${my + ny}A${r} ${r} 0 0 1 ${mx - nx} ${my - ny}` +
		`A${r} ${r} 0 0 1 ${mx + nx} ${my + ny}Z`
	);
};
/** A toon-shaded disc. */
const ball = (x, y, r, main, dark, more = '') =>
	circle(x, y, r, dark, more) + path(lit(x, y, r, r * 0.16, r * 0.26), main);

// --- The track ----------------------------------------------------------------------------------------

/** The circuit, drawn by `project`, which takes map units (100 across) to pixels. */
const circuit = (project) => {
	const pts = TRACK.map(([x, y]) => project(x, y));
	const n = pts.length;
	const d = `M${pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;
	/** The place and heading (degrees clockwise from up) a share `t` of the way round. */
	const spot = (t) => {
		const f = (((t % 1) + 1) % 1) * n;
		const i = Math.floor(f);
		const [a, b] = [pts[i], pts[(i + 1) % n]];
		const [p, q] = [pts[(i + n - 2) % n], pts[(i + 3) % n]];
		return {
			x: a[0] + (b[0] - a[0]) * (f - i),
			y: a[1] + (b[1] - a[1]) * (f - i),
			turn: (Math.atan2(q[0] - p[0], p[1] - q[1]) * 180) / Math.PI
		};
	};
	const part = (a, b) =>
		`M${range(41)
			.map((k) => spot(a + ((b - a) * k) / 40))
			.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
			.join('L')}`;
	return { d, spot, part };
};
const ME = 0.583;
/** Where a car of ORDER is on the lap, from its gap and a 52 second lap. */
const lapShare = (car) => ME + car.lead / 52;
/** The circuit as a model on a table, turned by `turn` degrees and seen from above at a slant. */
const tilt = (cx, cy, s, turn = -10, squash = 0.6) => {
	const a = (turn * Math.PI) / 180;
	return circuit((x, y) => [
		cx + (x * Math.cos(a) - y * Math.sin(a)) * s,
		cy + (x * Math.sin(a) + y * Math.cos(a)) * s * squash
	]);
};

// --- Cast ---------------------------------------------------------------------------------------------

/** A driver: the game's round helmet with a crest and googly eyes. */
const driver = (car, x, y, r, look = 1) =>
	at(
		x,
		y,
		path('M-11 -40C-12 -62 10 -66 13 -42Z', car.trim, `stroke="${INK}" stroke-width="6"`) +
			circle(0, 0, 46, car.dark, `stroke="${INK}" stroke-width="7"`) +
			path(lit(0, 0, 43, 8, 12), car.main) +
			path('M-8 -42.5C-6 -34 -6 -28 -7 -18H7C7 -28 7 -34 9 -42.2Z', car.trim) +
			path('M-40 -6C-34 -22 34 -22 40 -6C43 18 26 33 0 33S-43 18 -40 -6Z', '#151a2b') +
			circle(-16, 5, 15, '#fff') +
			circle(16, 5, 15, '#fff') +
			circle(-16 + look * 5, 6, 7.5, '#10131f') +
			circle(16 + look * 5, 6, 7.5, '#10131f') +
			circle(-18 + look * 5, 3, 2.6, '#fff') +
			circle(14 + look * 5, 3, 2.6, '#fff') +
			line('M-29 -24C-25 -31 -19 -35 -13 -37', '#fff', 5, 'opacity=".55"'),
		`scale(${r / 50})`
	);

/** Boost: a stubby rocket with a flame, in a box 100 wide, climbing to the right. */
const rocket = (x, y, size, edge = INK) =>
	at(
		x,
		y,
		g(
			`transform="rotate(38)" stroke="${edge}" stroke-width="6" stroke-linejoin="round"`,
			path('M-15 27C-23 42 -10 48 -8 62C0 57 2 60 3 66C14 58 22 44 15 27Z', '#ff8a1f'),
			path('M-7 28C-11 39 -3 42 0 51C6 44 11 38 7 28Z', '#ffe066', 'stroke="none"'),
			path('M-20 2C-36 10 -37 22 -35 34L-17 24Z', '#c21c2b'),
			path('M20 2C36 10 37 22 35 34L17 24Z', '#c21c2b'),
			path('M0 -58C22 -42 27 -12 17 27H-17C-27 -12 -22 -42 0 -58Z', '#fffdf6'),
			path('M5 -52C21 -38 24 -10 15.5 24H3C11 -4 13 -30 5 -52Z', '#c9d6e6', 'stroke="none"'),
			path(
				'M0 -58C11 -50 18 -39 20.5 -27C8 -22 -8 -22 -20.5 -27C-18 -39 -11 -50 0 -58Z',
				'#f0323a'
			),
			circle(0, -6, 10.5, '#49b7e8'),
			path(
				'M-6 -8A7 7 0 0 1 1 -13',
				'none',
				'stroke="#fff" stroke-width="3.5" stroke-linecap="round"'
			)
		),
		`scale(${size / 112})`
	);

/** System button glyphs, 24 wide and centred on 0,0. */
const GLYPHS = {
	pause: (c) => rect(-8, -9, 5.5, 18, 2, c) + rect(2.5, -9, 5.5, 18, 2, c),
	respawn: (c) => line('M-7.5 -4.5A8.7 8.7 0 1 1 -8.5 2.5', c, 3.4) + path('M-12 -11.5V-1.5H-2Z', c)
};
/**
 * Where the thumbs go on the phone: steering left, pedals and the powerup right. Everything keeps inside the
 * safe area of a phone with a notch (47 at the sides, 21 at the bottom). `flip` mirrors it for left-handers.
 */
const THUMBS = (flip = false) => {
	const x = (v) => (flip ? 844 - v : v);
	return { stick: [x(112), 302], gas: [x(760), 327], brake: [x(686), 330], item: [x(760), 236], x };
};

const glyph = (name, x, y, scale, color) => at(x, y, GLYPHS[name](color), `scale(${scale})`);
/**
 * The phone's two buttons for mid-race, pause and respawn, centred by the top edge. Each takes a 44 pixel touch.
 * Camera and full screen move to the pause menu.
 */
const system = () =>
	each(['pause', 'respawn'], (name, i) => {
		const x = 422 + (i ? 27 : -27);
		return circle(x, 30, 15, INK, 'opacity=".5"') + glyph(name, x, 30, 0.72, '#fff');
	});

/** An arrowhead, pointing up before `turn`. */
const chevron = (x, y, turn, size, color, width = 4) =>
	at(
		x,
		y,
		line(`M${-size} ${size * 0.45}L0 ${-size * 0.45}L${size} ${size * 0.45}`, color, width),
		`rotate(${turn})`
	);

/** A key cap with a letter. */
const keycap = (x, y, letter, size = 34, top = '#fff', side = '#b9c3d6') =>
	rect(x - size / 2, y - size / 2 + 5, size, size, 9, side) +
	rect(x - size / 2, y - size / 2, size, size, 9, top) +
	text(x, y + size * 0.23, letter, { size: size * 0.64, weight: 700, anchor: 'middle' });
