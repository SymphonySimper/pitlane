// The home page as a single page of a race comic: the art is one SVG behind real controls, all set out at
// fixed places so nothing moves when the race setup changes. `layoutFor` gives both the drawing and the
// controls the same boxes; `comicArt` draws the panels, lettering and everything that is not a control.

import { TEAMS, TRACK_IDS, TRACK_NAMES, hex, type TrackId } from '#lib/sim/config.ts';

export type ComicMode = 'solo' | 'lobby' | 'wait';

export type ComicOpts = {
	phone: boolean;
	mode: ComicMode;
	track: TrackId;
	team: number;
	room: string;
	leaderName: string;
	/** Whether there is a status or notice to say. The solo tagline no longer draws a bubble. */
	bubble: boolean;
};

export type Pt = [number, number];
export type Box = { x: number; y: number; w: number; h: number };

type LayoutBase = {
	phone: boolean;
	w: number;
	h: number;
	splash: Pt[];
	driver: Pt[];
	go: Pt[];
	trackTop: (x: number) => number;
	trackBottom: number;
	tracks: [number, number][];
	trackRef: number;
	setupTop: number;
	setupBottom: number;
	setup: [number, number][];
	setupRef: number;
	scene: number;
	road: number;
	kart: number;
};

export type ComicLayout = LayoutBase & {
	splashBox: Box;
	controls: {
		status: Box;
		name: Box;
		teams: Box;
		roster: Box;
		copy: Box;
		tracks: (Box & { clip: string; name: TrackId })[];
		steps: [Box, Box, Box];
		primary: Box;
		secondary: Box;
		settings: Box;
	};
};

const INK = '#1a2138';
const LEAN = 0.098; // every upright gutter leans the same way, with the car
const COLORS = TEAMS.map(([main, trim]) => [hex(main), hex(trim)] as const);

/** The two fixed pages the comic is drawn on. Everything is scaled to fit the window. */
export function layoutFor(phone: boolean): ComicLayout {
	const base: LayoutBase = phone
		? {
				phone,
				w: 844,
				h: 390,
				splash: [
					[-9, -9],
					[453, -9],
					[434, 183.3],
					[-9, 192]
				],
				driver: [
					[462, -9],
					[853, -9],
					[853, 175],
					[443, 183.1]
				],
				go: [
					[482, 191],
					[853, 183.5],
					[853, 399],
					[462, 399]
				],
				trackTop: (x) => 200.5 - 0.02 * x,
				trackBottom: 291,
				tracks: [
					[-9, 144],
					[152, 249],
					[257, 354],
					[362, 474]
				],
				trackRef: 195,
				setupTop: 300,
				setupBottom: 399,
				setup: [
					[-9, 174],
					[182, 315],
					[323, 463]
				],
				setupRef: 300,
				scene: 0.47,
				road: 271,
				kart: 0.5
			}
		: {
				phone,
				w: 1600,
				h: 900,
				splash: [
					[26, 26],
					[1056, 26],
					[1006, 534.2],
					[26, 564]
				],
				driver: [
					[1072, 26],
					[1574, 26],
					[1574, 517],
					[1022, 533.7]
				],
				go: [
					[1020, 547.8],
					[1574, 531],
					[1574, 874],
					[988, 874]
				],
				trackTop: (x) => 578.8 - 0.0304 * x,
				trackBottom: 766,
				tracks: [
					[26, 259],
					[273, 504],
					[518, 749],
					[763, 1004]
				],
				trackRef: 560,
				setupTop: 780,
				setupBottom: 874,
				setup: [
					[26, 336],
					[350, 660],
					[674, 983]
				],
				setupRef: 780,
				scene: 1,
				road: 734,
				kart: 1
			};

	const lean = (x: number, y: number, ref: number) => (x <= 26 ? x : x - LEAN * (y - ref));
	const trackShape = ([a, b]: [number, number]): Pt[] => {
		const top = (x: number) => base.trackTop(x);
		return [
			[lean(a, top(a), base.trackRef), top(a)],
			[lean(b, top(b), base.trackRef), top(b)],
			[lean(b, base.trackBottom, base.trackRef), base.trackBottom],
			[lean(a, base.trackBottom, base.trackRef), base.trackBottom]
		];
	};
	const pick = (pc: Box, phoneBox: Box): Box => (phone ? phoneBox : pc);
	const stepBoxes: [Box, Box, Box] = phone
		? [
				{ x: 46, y: 305, w: 116, h: 64 },
				{ x: 186, y: 305, w: 116, h: 64 },
				{ x: 324, y: 305, w: 124, h: 64 }
			]
		: [
				{ x: 46, y: 801, w: 262, h: 52 },
				{ x: 368, y: 801, w: 262, h: 52 },
				{ x: 690, y: 801, w: 264, h: 52 }
			];

	const xs = base.splash.map(([x]) => x);
	const ys = base.splash.map(([, y]) => y);
	const minX = Math.min(...xs);
	const minY = Math.min(...ys);
	const maxX = Math.max(...xs);
	const maxY = Math.max(...ys);

	return {
		...base,
		splashBox: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
		controls: {
			status: phone ? { x: 62, y: 78, w: 182, h: 40 } : { x: 658, y: 108, w: 336, h: 78 },
			name: pick({ x: 1292, y: 142, w: 258, h: 66 }, { x: 530, y: 9, w: 266, h: 41 }),
			teams: pick({ x: 1062, y: 324, w: 488, h: 178 }, { x: 466, y: 62, w: 330, h: 105 }),
			roster: pick({ x: 1066, y: 178, w: 486, h: 328 }, { x: 466, y: 62, w: 330, h: 106 }),
			copy: pick({ x: 1320, y: 46, w: 226, h: 60 }, { x: 662, y: 7, w: 134, h: 40 }),
			tracks: TRACK_IDS.map((name, i) => {
				const p = trackShape(base.tracks[i]!);
				const x = Math.min(p[0]![0], p[3]![0]);
				const y = Math.min(p[0]![1], p[1]![1]);
				const w = Math.max(p[1]![0], p[2]![0]) - x;
				const h = base.trackBottom - y;
				const points = p.map(([a, b]) => `${a - x}px ${b - y}px`).join(',');
				return { x, y, w, h, name, clip: `polygon(${points})` };
			}),
			steps: stepBoxes,
			primary: pick({ x: 1034, y: 664, w: 512, h: 94 }, { x: 492, y: 247, w: 302, h: 62 }),
			secondary: pick({ x: 1026, y: 778, w: 252, h: 68 }, { x: 489, y: 320, w: 150, h: 48 }),
			settings: pick({ x: 1294, y: 778, w: 252, h: 68 }, { x: 648, y: 320, w: 146, h: 48 })
		}
	};
}

export const COMIC_ICONS = {
	play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.6v16.8L20.5 12z" fill="currentColor" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/></svg>',
	people:
		'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c.4-3.9 2.9-6 6.5-6s6.1 2.1 6.5 6M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.6c2.1.8 3.3 2.7 3.5 5.4"/></svg>',
	gear: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z"/></svg>',
	leave:
		'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H4v16h6M15 7.5l4.5 4.5-4.5 4.5M19 12H9"/></svg>',
	link: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.3-3.3a4.5 4.5 0 0 0-6.4-6.4L12 5.6M14 10a4.5 4.5 0 0 0-6.4 0l-3.3 3.3a4.5 4.5 0 0 0 6.4 6.4L12 18.4"/></svg>',
	laps: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 22V3" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/><path d="M5 3.5h15v10H5z" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M6 4.5h4.5v4H6zM15 4.5h4v4h-4zM10.5 8.5H15v4h-4.5z" fill="${INK}"/></svg>`,
	bots: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6V2.5" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="2.8" r="1.8" fill="#e63036"/><rect x="2.5" y="6" width="19" height="15" rx="4.5" fill="#9fb4d6" stroke="${INK}" stroke-width="2.2"/><circle cx="8.3" cy="12.8" r="3.2" fill="#fff"/><circle cx="15.7" cy="12.8" r="3.2" fill="#fff"/><circle cx="9.3" cy="13" r="1.5" fill="${INK}"/><circle cx="16.7" cy="13" r="1.5" fill="${INK}"/><path d="M9 18h6" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/></svg>`,
	gift: `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="${INK}" stroke-width="2" stroke-linejoin="round"><path d="M12 7C5 7 5 1.5 8.5 2 11 2.5 12 7 12 7s1-4.5 3.5-5C19 1.5 19 7 12 7Z" fill="#e63036"/><path d="M3.5 11h17v10.5h-17z" fill="#ffd23f"/><path d="M2 7h20v4.5H2z" fill="#ffd23f"/><path d="M10 7h4v14.5h-4z" fill="#e63036"/></svg>`,
	star: `<svg class="star" viewBox="0 0 24 24" role="img" aria-label="Leads the lobby"><path d="M12 1.8 15 8.6l7.3.7-5.5 4.9 1.6 7.2L12 17.6l-6.4 3.8 1.6-7.2L1.7 9.3 9 8.6Z" fill="#e63036" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/></svg>`
} as const;

export function comicArt(o: ComicOpts, L: ComicLayout): string {
	const phone = o.phone;
	const locked = o.mode === 'wait';
	const track = TRACK_IDS.indexOf(o.track);
	const team = o.team;

	const pts = (p: readonly Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
	const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
	let ids = 0;

	const lean = (x: number, y: number, ref: number) => (x <= 26 ? x : x - LEAN * (y - ref));
	const trackShape = ([a, b]: [number, number]): Pt[] => {
		const top = (x: number) => L.trackTop(x);
		return [
			[lean(a, top(a), L.trackRef), top(a)],
			[lean(b, top(b), L.trackRef), top(b)],
			[lean(b, L.trackBottom, L.trackRef), L.trackBottom],
			[lean(a, L.trackBottom, L.trackRef), L.trackBottom]
		];
	};
	const setupShape = ([a, b]: [number, number]): Pt[] => [
		[a, L.setupTop],
		[b, L.setupTop],
		[lean(b, L.setupBottom, L.setupRef), L.setupBottom],
		[lean(a, L.setupBottom, L.setupRef), L.setupBottom]
	];

	/** A panel drawn with a brush: the ink is a second shape behind, a little different at every corner. */
	function panel(
		p: Pt[],
		inside: string,
		{
			w = phone ? 1.5 : 2.6,
			seed = 1,
			edge = ''
		}: { w?: number; seed?: number; edge?: string } = {}
	) {
		const id = `clip${ids++}`;
		const cx = p.reduce((a, q) => a + q[0], 0) / p.length;
		const cy = p.reduce((a, q) => a + q[1], 0) / p.length;
		const ink = p.map(([x, y], i) => {
			const t = w * (0.85 + 0.55 * Math.abs(Math.sin(seed * 12.9 + i * 4.1)));
			const u = w * (0.85 + 0.55 * Math.abs(Math.sin(seed * 7.3 + i * 2.7)));
			return [x + Math.sign(x - cx) * t, y + Math.sign(y - cy) * u] as Pt;
		});
		return `<polygon points="${pts(ink)}" fill="${INK}" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
			<clipPath id="${id}"><polygon points="${pts(p)}"/></clipPath><g clip-path="url(#${id})">${inside}<polygon points="${pts(p)}" fill="none" stroke="${INK}" stroke-width="${w * 2}"/></g>${edge}`;
	}

	/** The big panel is a hole in the paper: the live track shows through it. */
	function splashFrame(p: Pt[], inside: string, { w = phone ? 1.5 : 2.6, seed = 3 } = {}) {
		const id = `clip${ids++}`;
		const cx = p.reduce((a, q) => a + q[0], 0) / p.length;
		const cy = p.reduce((a, q) => a + q[1], 0) / p.length;
		const ink = p.map(([x, y], i) => {
			const t = w * (0.85 + 0.55 * Math.abs(Math.sin(seed * 12.9 + i * 4.1)));
			const u = w * (0.85 + 0.55 * Math.abs(Math.sin(seed * 7.3 + i * 2.7)));
			return [x + Math.sign(x - cx) * t, y + Math.sign(y - cy) * u] as Pt;
		});
		const ring = [...ink, ink[0]!] as Pt[];
		const inner = [...p, p[0]!] as Pt[];
		const path = (q: Pt[]) =>
			q.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + 'Z';
		return `<path d="${path(ring)} ${path(inner)}" fill="${INK}" fill-rule="evenodd" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
			<clipPath id="${id}"><polygon points="${pts(p)}"/></clipPath>
			<g clip-path="url(#${id})">${inside}</g>
			<polygon points="${pts(p)}" fill="none" stroke="${INK}" stroke-width="${w * 2}" stroke-linejoin="round"/>`;
	}

	const ruler = document.createElement('canvas').getContext('2d');
	const measure = (text: string, size: number) => {
		if (!ruler) return text.length * size * 0.55;
		ruler.font = `700 ${size}px "Fredoka Variable"`;
		return ruler.measureText(text).width;
	};
	/** Cut a name short so the line it is in keeps to its box. */
	function fit(name: string, size: number, room: number) {
		if (measure(name, size) <= room) return name;
		while (measure(name + '…', size) > room) name = name.slice(0, -1);
		return name + '…';
	}

	/** Hand lettering: each letter has its own size and lean, over a solid side and one outline round it all. */
	function lettering(
		text: string,
		{
			x,
			y,
			size,
			grow = 1,
			tilt = [0],
			hop = [0],
			tight = 0.94,
			rotate = 0,
			skew = 0,
			fill,
			side,
			depth = [6, 8],
			line = 10,
			dots = ''
		}: {
			x: number;
			y: number;
			size: number;
			grow?: number;
			tilt?: number[];
			hop?: number[];
			tight?: number;
			rotate?: number;
			skew?: number;
			fill: string;
			side: string;
			depth?: [number, number];
			line?: number;
			dots?: string;
		}
	) {
		let at = 0;
		const letters = [...text]
			.map((c, i) => {
				const s = size * (1 + (grow - 1) * (i / Math.max(1, text.length - 1)));
				const cw = measure(c, s);
				const t = `translate(${(at + cw / 2).toFixed(1)} ${hop[i % hop.length]}) rotate(${tilt[i % tilt.length]})`;
				at += cw * tight;
				return `<text transform="${t}" font-size="${s.toFixed(1)}" text-anchor="middle">${esc(c)}</text>`;
			})
			.join('');
		const steps = 6;
		const run = (attrs: string, from: number, to: number) => {
			let out = '';
			for (let k = to; k >= from; k--)
				out += `<g ${attrs} transform="translate(${((depth[0] * k) / steps).toFixed(1)} ${((depth[1] * k) / steps).toFixed(1)})">${letters}</g>`;
			return out;
		};
		return `<g transform="translate(${x} ${y}) rotate(${rotate}) skewX(${skew})" font-weight="700" stroke-linejoin="round">
			${run(`fill="${INK}" stroke="${INK}" stroke-width="${line}"`, 0, steps)}
			${run(`fill="${side}" stroke="${side}" stroke-width="${line * 0.18}"`, 1, steps)}
			<g fill="${INK}" stroke="${INK}" stroke-width="${line * 0.5}">${letters}</g>
			<g fill="${fill}">${letters}</g>${dots ? `<mask id="half"><rect x="-20" y="${-size}" width="${at + 60}" height="${size * 1.05}" fill="url(#up)"/></mask><g fill="url(#${dots})" mask="url(#half)">${letters}</g>` : ''}</g>`;
	}

	/** Thin wedges that run in from the edges and stop short of what matters. */
	function speedLines(
		cx: number,
		cy: number,
		rx: number,
		ry: number,
		out: number,
		n: number,
		fill: string,
		opacity: number
	) {
		let d = '';
		for (let i = 0; i < n; i++) {
			const r = (k: number) => Math.abs(Math.sin(i * 127.1 + k * 311.7) * 43758.5) % 1;
			const a = ((i + r(1) * 0.8) / n) * Math.PI * 2;
			const t = 0.004 + r(2) * 0.012;
			const k = 1 + r(3) * 0.5;
			d += `M${cx + Math.cos(a) * rx * k} ${cy + Math.sin(a) * ry * k}L${cx + Math.cos(a - t) * out} ${cy + Math.sin(a - t) * out}L${cx + Math.cos(a + t) * out} ${cy + Math.sin(a + t) * out}Z`;
		}
		return `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
	}

	const rays = (cx: number, cy: number, out: number, n: number, fill: string, turn = 0) => {
		let d = '';
		for (let i = 0; i < n; i++) {
			const a = ((i + turn) / n) * Math.PI * 2;
			const b = a + Math.PI / n;
			d += `M${cx} ${cy}L${cx + Math.cos(a) * out} ${cy + Math.sin(a) * out}L${cx + Math.cos(b) * out} ${cy + Math.sin(b) * out}Z`;
		}
		return `<path d="${d}" fill="${fill}"/>`;
	};

	const burst = (cx: number, cy: number, r: number, inner: number, n: number, attrs: string) => {
		const p: Pt[] = [];
		for (let i = 0; i < n * 2; i++) {
			const a = (i / (n * 2)) * Math.PI * 2 - 0.3;
			const k = i % 2 ? inner : r * (1 - (i % 4 ? 0.1 : 0));
			p.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k]);
		}
		return `<polygon points="${pts(p)}" ${attrs} stroke-linejoin="round"/>`;
	};

	/** A narrator's box. `w` is fixed by what it may have to hold, so it never changes size. */
	const caption = (
		x: number,
		y: number,
		w: number,
		h: number,
		text: string,
		size: number,
		fill = '#fffdf6',
		rotate = 0,
		line = phone ? 2 : 3
	) =>
		`<g transform="translate(${x} ${y}) rotate(${rotate})"><path d="M${line} ${line * 1.3}H${w + line}V${h + line * 1.3}H${line}Z" fill="${INK}" stroke="${INK}" stroke-width="${line}" stroke-linejoin="round"/>
		<path d="M0 0H${w}V${h}H0Z" fill="${fill}" stroke="${INK}" stroke-width="${line}" stroke-linejoin="round"/>
		<text x="${w / 2}" y="${h / 2 + size * 0.35}" font-size="${size}" font-weight="700" text-anchor="middle" fill="${INK}">${esc(text)}</text></g>`;

	const helmet = (main: string, trim: string) =>
		`<path d="M-11-40C-12-62 10-66 13-42Z" fill="${trim}" stroke="${INK}" stroke-width="6"/>
		<circle r="46" stroke="${INK}" stroke-width="7" style="fill:color-mix(in srgb, ${main} 72%, #10162a)"/>
		<path fill="${main}" d="M31.8-28.9A43 43 0 1 0-39.8 16.3 43 43 0 0 0 31.8-28.9Z"/>
		<path fill="${trim}" d="M-8-42.5C-6-34-6-28-7-18H7C7-28 7-34 9-42.2Z"/>
		<path d="M-40-6C-34-22 34-22 40-6 43 18 26 33 0 33S-43 18-40-6Z" fill="#151a2b"/>
		<circle cx="-16" cy="5" r="15" fill="#fff"/><circle cx="16" cy="5" r="15" fill="#fff"/>
		<circle cx="-11" cy="6" r="7.5" fill="#10131f"/><circle cx="21" cy="6" r="7.5" fill="#10131f"/>`;

	/** The driver down to the shoulders, in a race suit. The origin is the middle of the helmet. */
	function bust(team_: number, x: number, y: number, s: number) {
		const [main, trim] = COLORS[team_]!;
		return `<g transform="translate(${x} ${y}) scale(${s})" stroke-linejoin="round">
			<path d="M-84 130C-86 74-62 52-30 46H30C62 52 86 74 84 130Z" fill="${main}" stroke="${INK}" stroke-width="6"/>
			<path d="M-84 130C-86 92-76 72-60 60L-44 130ZM84 130C86 92 76 72 60 60L44 130Z" fill="${INK}" opacity=".18"/>
			<path d="M-13 50H13L9 130H-9Z" fill="${trim}" stroke="${INK}" stroke-width="4"/>
			<path d="M-34 44C-20 62 20 62 34 44L30 34H-30Z" fill="${trim}" stroke="${INK}" stroke-width="6"/>
			<g transform="rotate(-6)">${helmet(main, trim)}
			<path d="M-33-19C-27-31-17-36-9-37" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75"/></g></g>`;
	}

	/** Your car from the side, 130 wide, wheels on y = 0. */
	function kart(team_: number, x: number, y: number, s: number, turn = 0) {
		const [main, trim] = COLORS[team_]!;
		const wheel = (cx: number, r: number) =>
			`<circle cx="${cx}" cy="${-r}" r="${r}" fill="#262c42" stroke="${INK}" stroke-width="4"/><circle cx="${cx}" cy="${-r}" r="${r * 0.45}" fill="#e9eef6" stroke="${INK}" stroke-width="2.5"/>`;
		return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})" stroke-linejoin="round" stroke-linecap="round">
			<ellipse cx="0" cy="1" rx="66" ry="6" fill="${INK}" opacity=".35"/>
			<path d="M-54-22V-44" stroke="${INK}" stroke-width="7"/>
			<path d="M-66-54H-40L-42-43H-66Z" fill="${main}" stroke="${INK}" stroke-width="4"/>
			<path d="M-58-12C-58-28-40-32-20-31L10-30C30-27 48-20 62-11L60-7H-56Z" fill="${main}" stroke="${INK}" stroke-width="4"/>
			<path d="M14-24C30-22 42-17 52-12L10-13Z" fill="${trim}"/>
			<path d="M46-9H70V-2H48Z" fill="${trim}" stroke="${INK}" stroke-width="3.5"/>
			<g transform="translate(-8 -44) scale(.42)">${helmet(main, trim)}</g>
			<path d="M-27-31H13" stroke="${INK}" stroke-width="5"/>
			${wheel(-38, 15)}${wheel(36, 13.5)}
			<path d="M-78-14H-104M-76-28H-92M-80-40H-112" stroke="#fff" stroke-width="5"/></g>`;
	}

	/** Googly eyes on the scenery: everything watches the panel your car is in. */
	const eyes = (x: number, y: number, r: number, look: [number, number]) =>
		[-1, 1]
			.map(
				(k) =>
					`<circle cx="${x + k * r * 0.98}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="2.4"/><circle cx="${x + k * r * 0.98 + look[0] * r * 0.42}" cy="${y + look[1] * r * 0.42}" r="${r * 0.46}" fill="${INK}"/>`
			)
			.join('');

	/** The four places. Each is drawn 250 wide and 210 tall; the road is added on top, through all four. */
	function place(id: TrackId, look: [number, number]) {
		const s = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
		if (id === 'meadow')
			return `<rect x="-30" width="310" height="230" fill="#9fdcf7"/><circle cx="128" cy="96" r="23" fill="#ffe27a" ${s}/>
				<path d="M-40 128C10 82 66 84 112 112S210 84 290 108V240H-40Z" fill="#bfe39a" ${s}/>
				<path d="M-40 150C30 116 90 148 150 132S240 120 290 134V240H-40Z" fill="#84c95c" ${s}/>
				<path d="M196 142V112" ${s} stroke-width="8"/><circle cx="196" cy="94" r="29" fill="#4fa548" ${s}/>
				<path d="M176 88a22 22 0 0 1 15-15" fill="none" stroke="#8fd279" stroke-width="5" stroke-linecap="round"/>${eyes(196, 98, 9.5, look)}
				<path d="M54 140V124" ${s} stroke-width="6"/><circle cx="54" cy="112" r="16" fill="#f5a3c7" ${s}/>`;
		if (id === 'desert')
			return `<rect x="-30" width="310" height="230" fill="#ffdf9e"/><circle cx="48" cy="108" r="21" fill="#fff6d2" ${s}/>
				<path d="M64 140 76 92H96L102 78H150L162 104 180 108 192 140Z" fill="#ea8c4b" ${s}/>
				<path d="M84 108H138M108 92H136M124 124H168" fill="none" stroke="#b95c2b" stroke-width="4" stroke-linecap="round"/>
				<path d="M-40 144C30 120 90 146 150 134S240 128 290 136V240H-40Z" fill="#f4b863" ${s}/>
				<path d="M202 146V78M202 128H170V106M202 120H234V96" fill="none" stroke="${INK}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
				<path d="M202 146V78M202 128H170V106M202 120H234V96" fill="none" stroke="#4fa548" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
				${eyes(202, 90, 8.5, look)}`;
		if (id === 'snow')
			return `<rect x="-30" width="310" height="230" fill="#a7cdf3"/>
				<path d="M-20 146 44 66 78 108 116 52 186 146Z" fill="#8594bd" ${s}/>
				<path d="M91 89 116 52 142 87 130 98 117 86 105 101ZM25 90 44 66 62 88 52 95 43 87 34 97Z" fill="#fff" ${s}/>
				<path d="M-40 142C30 118 90 148 150 136S240 124 290 134V240H-40Z" fill="#f6fbff" ${s}/>
				<path d="M204 150V134" ${s} stroke-width="8"/>
				<path d="M204 50 222 78H214L232 104H222L242 136H166L186 104H176L194 78H186Z" fill="#3c9a7c" ${s}/>
				<path d="M204 50 216 69 206 74 193 68Z" fill="#fff" ${s}/>${eyes(204, 104, 9.5, look)}
				<g fill="#fff"><circle cx="70" cy="50" r="3.5"/><circle cx="160" cy="62" r="3"/><circle cx="20" cy="112" r="3"/><circle cx="146" cy="104" r="3"/><circle cx="84" cy="128" r="3"/></g>`;
		return `<rect x="-30" width="310" height="230" fill="#a9e8f5"/><circle cx="60" cy="92" r="20" fill="#ffe27a" ${s}/>
			<path d="M-40 108H290V240H-40Z" fill="#37b7d2" ${s}/>
			<path d="M10 122H34M56 130H84M96 118H116" stroke="#c9f3fa" stroke-width="4" stroke-linecap="round"/>
			<path d="M104 106H144L137 117H112Z" fill="#e63036" ${s}/><path d="M124 103V74L144 97H124" fill="#fff" ${s}/>
			<path d="M-40 152C30 132 90 152 150 136S240 124 290 130V240H-40Z" fill="#f8dd9c" ${s}/>
			<path d="M208 148C212 122 208 100 198 82" fill="none" stroke="${INK}" stroke-width="18" stroke-linecap="round"/>
			<path d="M208 148C212 122 208 100 198 82" fill="none" stroke="#b97d4c" stroke-width="12" stroke-linecap="round"/>
			<path d="M198 80C180 58 160 60 148 76 166 70 176 74 190 80 172 84 162 94 160 110 174 98 184 90 198 82 208 94 218 102 234 104 232 90 220 82 206 80 220 72 234 70 248 78 240 58 220 54 204 72 204 60 212 50 222 46 204 42 194 56 198 80Z" fill="#4fb45a" ${s}/>
			${eyes(198, 88, 9, look)}`;
	}

	function defs() {
		const dots = (id: string, size: number, r: number, fill: string, opacity = 1) =>
			`<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="${fill}" opacity="${opacity}"/></pattern>`;
		const k = phone ? 0.6 : 1;
		return `<defs>
			${dots('dotsInk', 11 * k, 2.6 * k, INK, 0.16)}${dots('dotsWhite', 14 * k, 4 * k, '#fff', 0.55)}${dots('dotsBlue', 15 * k, 4.4 * k, '#1f64b4', 0.42)}
			${dots('dotsOrange', 8 * k, 2.5 * k, '#ff9d1e')}${dots('dotsGold', 15 * k, 4.6 * k, '#f9b81f', 0.75)}${dots('dotsSand', 12 * k, 2.8 * k, '#e3c98d', 0.6)}
			${dots('dotsDeep', 13 * k, 3.6 * k, '#1d50b5', 0.6)}
			<linearGradient id="down" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
			<linearGradient id="up" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
		</defs>`;
	}

	/** Dots that thin out: a pattern under a fading mask. */
	function fade(pattern: string, x: number, y: number, w: number, h: number, dir: string) {
		const id = `fade${ids++}`;
		return `<mask id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${dir})"/></mask><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${pattern})" mask="url(#${id})"/>`;
	}

	const plane = (x: number, y: number, s: number, turn: number) =>
		`<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M0-38 30 24 5 13 0 27-5 13-30 24Z" fill="#fff" stroke="${INK}" stroke-width="12" stroke-linejoin="round" paint-order="stroke"/><path d="M0-38 30 24 5 13Z" fill="#d5e0ee"/><path d="M0-38 5 13 0 27-5 13Z" fill="#9fb2cf"/></g>`;

	let out = defs();

	// The splash panel is the live track, seen through a hole in the paper.
	out += splashFrame(
		L.splash,
		phone
			? fade('dotsBlue', 0, 0, 460, 70, 'down') +
					speedLines(350, 110, 130, 80, 520, 60, '#fff', 0.34)
			: fade('dotsBlue', 26, 26, 1040, 190, 'down') +
					speedLines(700, 380, 440, 270, 1100, 90, '#fff', 0.34)
	);

	// Who: the driver, or the cast.
	const d = L.driver;
	if (o.mode === 'solo') {
		const base = phone ? 56 : 296;
		const [cx, cy] = phone ? [494, 34] : [1172, 168];
		const tint = COLORS[team]![0];
		out += panel(
			d,
			`<g><rect x="${d[3]![0]}" y="-9" width="700" height="${base + 9}" fill="${tint}"/><rect x="${d[3]![0]}" y="-9" width="700" height="${base + 9}" fill="#fff" opacity=".62"/>
			${rays(cx, cy, 720, 18, 'rgb(255 255 255 / .55)')}${fade('dotsInk', d[3]![0], phone ? -10 : 60, 700, base + (phone ? 10 : -60), 'up')}
			${bust(team, cx, cy, phone ? 0.5 : 1.62)}</g>
			<path d="M${d[3]![0] - 20} ${base + (phone ? 3 : 8)}L${d[1]![0] + 10} ${base - (phone ? 4 : 9)}V600H${d[3]![0] - 20}Z" fill="#fdf0cd" stroke="${INK}" stroke-width="${phone ? 2.5 : 5}"/>
			${fade('dotsSand', d[3]![0], phone ? 90 : 360, 600, phone ? 100 : 190, 'up')}`,
			{ seed: 5 }
		);
	} else {
		const base = phone ? 54 : 150;
		out += panel(
			d,
			`<rect x="${d[3]![0] - 10}" y="-9" width="700" height="300" fill="#3f86f2"/>${rays(phone ? 530 : 1180, phone ? 30 : 88, 720, 20, 'rgb(255 255 255 / .16)')}${fade('dotsDeep', d[3]![0], phone ? -10 : 26, 700, base, 'up')}
			<path d="M${d[3]![0] - 20} ${base + (phone ? 6 : 16)}L${d[1]![0] + 10} ${base - (phone ? 4 : 16)}V600H${d[3]![0] - 20}Z" fill="#fdf0cd" stroke="${INK}" stroke-width="${phone ? 2.5 : 5}"/>${fade('dotsSand', d[3]![0], phone ? 90 : 320, 600, phone ? 100 : 230, 'up')}`,
			{ seed: 5 }
		);
		const code = o.room || 'Open';
		out += phone
			? lettering(code, {
					x: 474,
					y: 41,
					size: 37,
					tight: 1,
					fill: '#ffd23f',
					side: '#c98a10',
					depth: [2, 2.5],
					line: 6
				})
			: lettering(code, {
					x: 1084,
					y: 136,
					size: 70,
					tight: 1.02,
					tilt: [-3, 2, -2, 3],
					fill: '#ffd23f',
					side: '#c98a10',
					depth: [4, 5],
					line: 12
				});
	}

	// Where: four panels and one road through all of them.
	const road = phone
		? `M-20 273C60 262 120 280 200 271S340 264 400 271 470 273 500 270`
		: `M0 738C90 718 190 748 290 734S470 722 560 734 760 746 840 732 980 728 1040 734`;
	const rw = phone ? 0.5 : 1;
	const order = [0, 1, 2, 3].filter((i) => i !== track).concat(track);
	for (const i of order) {
		const p = trackShape(L.tracks[i]!);
		const on = i === track;
		const left = phone && i === 0 ? 22 : L.tracks[i]![0] - (phone ? 14 : 22);
		const look: [number, number] = [Math.sign(track - i) || -0.6, 0.5];
		const top = L.trackBottom - 210 * L.scene + 4;
		const inner = `<g transform="translate(${left} ${top}) scale(${L.scene})"><rect x="-120" y="-40" width="500" height="150" fill="${['#9fdcf7', '#ffdf9e', '#a7cdf3', '#a9e8f5'][i]}"/>${phone && i === 0 ? '<g transform="translate(-200)"><path d="M0 60H180V200H0Z" fill="#9fdcf7"/><path d="M-40 128C10 82 90 84 162 128V240H-40Z" fill="#bfe39a"/><path d="M-40 150C60 120 120 130 170 140V240H-40Z" fill="#84c95c"/></g>' : ''}${place(TRACK_IDS[i]!, look)}</g>
			<g fill="none"><path d="${road}" stroke="${INK}" stroke-width="${46 * rw}"/><path d="${road}" stroke="#fff" stroke-width="${40 * rw}"/><path d="${road}" stroke="#ef4b52" stroke-width="${40 * rw}" stroke-dasharray="${13 * rw}"/><path d="${road}" stroke="${INK}" stroke-width="${32 * rw}"/><path d="${road}" stroke="#6d7389" stroke-width="${27 * rw}"/><path d="${road}" stroke="#fff" stroke-width="${3 * rw}" stroke-dasharray="${16 * rw} ${14 * rw}"/></g>
			${on ? '' : `<polygon points="${pts(p)}" fill="${INK}" opacity="${locked ? 0.2 : 0.06}"/>`}
			${on ? `<polygon points="${pts(p)}" fill="none" stroke="${INK}" stroke-width="${phone ? 14 : 25}"/><polygon points="${pts(p)}" fill="none" stroke="#ffd23f" stroke-width="${phone ? 10 : 19}"/>` : ''}`;
		out += panel(p, inner, { seed: 7 + i });
		const mid = (p[0]![0] + p[1]![0]) / 2 + (phone ? (i === 0 ? 30 : 4) : 4);
		if (on) out += kart(team, mid, L.road + (phone ? 3 : 7), L.kart, -2);
		const size = phone ? 12.5 : 20;
		const name = TRACK_NAMES[TRACK_IDS[i]!];
		const labelW = measure(name, size) + (phone ? 10 : 24);
		const cx = phone ? (i === 0 ? 46 : p[0]![0] + 4) : p[0]![0] + 12;
		out += caption(
			cx,
			p[0]![1] + (phone ? 5 : 12),
			labelW,
			phone ? 18 : 34,
			name,
			size,
			on ? '#ffd23f' : '#fffdf6',
			0,
			phone ? 1.8 : 3
		);
		if (on) {
			const [tx, ty, r] = phone
				? [p[2]![0] - 13, p[2]![1] - 11, 11]
				: [p[1]![0] - 34, p[1]![1] + 30, 27];
			out +=
				burst(
					tx,
					ty,
					r,
					r * 0.74,
					10,
					`fill="#2f9a62" stroke="${INK}" stroke-width="${phone ? 2 : 3.5}"`
				) +
				`<path d="M${tx - r * 0.36} ${ty + r * 0.04}l${r * 0.26} ${r * 0.27} ${r * 0.46} ${-r * 0.54}" fill="none" stroke="#fff" stroke-width="${r * 0.22}" stroke-linecap="round" stroke-linejoin="round"/>`;
		}
	}
	// How: three short panels.
	['#bfe4f5', '#ffd9a6', '#cdeab0'].forEach((fill, i) => {
		const p = setupShape(L.setup[i]!);
		const x = p[3]![0] - 20;
		out += panel(
			p,
			`<rect x="${x}" y="${L.setupTop}" width="380" height="130" fill="${fill}"/>${fade('dotsWhite', x, L.setupTop - 10, 380, phone ? 110 : 120, 'up')}${locked ? `<rect x="${x}" y="${L.setupTop}" width="380" height="130" fill="#8d8f9c" opacity=".28"/>` : ''}`,
			{ seed: 12 + i }
		);
	});

	// Go: the last panel is what the page leads to.
	const [gx, gy] = phone ? [650, 222] : [1290, 596];
	out += panel(
		L.go,
		`<rect x="${L.go[3]![0] - 10}" y="${phone ? 180 : 520}" width="700" height="400" fill="#ffcf33"/>${rays(gx, gy, 700, 22, '#ffe27a', 0.2)}${fade('dotsGold', L.go[3]![0], phone ? 260 : 640, 640, phone ? 140 : 240, 'up')}`,
		{ seed: 17 }
	);

	// Lettering on top of it all.
	if (phone) {
		out += lettering('PITLANE', {
			x: 46,
			y: 52,
			size: 43,
			grow: 1.22,
			tilt: [-5, 0, -2, 3, -2, 2, 4],
			hop: [3, 0, 1, -1, 0, -1, -2],
			tight: 0.97,
			rotate: -3,
			skew: -5,
			fill: '#ffd23f',
			side: '#e63036',
			depth: [3, 4],
			line: 8
		});
		out += plane(266, 22, 0.28, 62);
		out += lettering('VROOM!', {
			x: 50,
			y: 178,
			size: 25,
			grow: 1.7,
			tilt: [-8, 4, -4, 5, -3, 8],
			tight: 0.97,
			rotate: -5,
			skew: -8,
			fill: '#fffdf6',
			side: '#e63036',
			depth: [2, 3],
			line: 6
		});
		out +=
			lettering('3', {
				x: 508,
				y: 232,
				size: 24,
				tilt: [-8],
				fill: '#fffdf6',
				side: '#e63036',
				depth: [2, 2.5],
				line: 5
			}) +
			lettering('2', {
				x: 540,
				y: 234,
				size: 31,
				tilt: [6],
				fill: '#fffdf6',
				side: '#e63036',
				depth: [2, 3],
				line: 6
			}) +
			lettering('1', {
				x: 578,
				y: 235,
				size: 38,
				tilt: [-5],
				fill: '#fffdf6',
				side: '#e63036',
				depth: [2, 3],
				line: 6
			});
		out += lettering('GO!', {
			x: 612,
			y: 236,
			size: 50,
			grow: 1.1,
			tilt: [-5, 4, 8],
			rotate: -3,
			fill: '#fffdf6',
			side: '#e63036',
			depth: [3, 4],
			line: 8
		});
	} else {
		out +=
			`<path d="M620 62C642 40 664 46 664 66S638 92 630 72 652 44 684 56" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="9 8" stroke-linecap="round"/>` +
			plane(702, 62, 0.6, 78);
		out += lettering('PITLANE', {
			x: 52,
			y: 164,
			size: 122,
			grow: 1.26,
			tilt: [-5, 0, -2, 3, -2, 2, 4],
			hop: [8, 0, 3, -2, 1, -3, -6],
			tight: 0.96,
			rotate: -4,
			skew: -6,
			fill: '#ffd23f',
			dots: 'dotsOrange',
			side: '#e63036',
			depth: [9, 12],
			line: 20
		});
		out += lettering('VROOM!', {
			x: 62,
			y: 516,
			size: 66,
			grow: 1.75,
			tilt: [-8, 4, -4, 5, -3, 8],
			hop: [0, -2, 2, -2, 0, -4],
			tight: 0.96,
			rotate: -8,
			skew: -8,
			fill: '#fffdf6',
			side: '#e63036',
			depth: [6, 8],
			line: 15
		});
		out +=
			lettering('3', {
				x: 1052,
				y: 628,
				size: 50,
				tilt: [-8],
				fill: '#fffdf6',
				side: '#e63036',
				depth: [4, 5],
				line: 11
			}) +
			lettering('2', {
				x: 1116,
				y: 632,
				size: 66,
				tilt: [6],
				fill: '#fffdf6',
				side: '#e63036',
				depth: [4, 6],
				line: 12
			}) +
			lettering('1', {
				x: 1194,
				y: 634,
				size: 82,
				tilt: [-5],
				fill: '#fffdf6',
				side: '#e63036',
				depth: [5, 7],
				line: 13
			});
		out += lettering('GO!', {
			x: 1268,
			y: 638,
			size: 112,
			grow: 1.1,
			tilt: [-5, 4, 8],
			rotate: -4,
			fill: '#fffdf6',
			side: '#e63036',
			depth: [7, 9],
			line: 17
		});
	}

	// What the driver says when there is something to say, and the tab over the tracks.
	if (o.bubble) {
		const tail = phone
			? 'M262 92C252 78 220 72 154 72S48 76 46 98 70 124 154 124 244 121 256 111L276 99Z'
			: 'M690 196C640 184 634 162 634 146 634 104 690 94 826 94S1018 104 1018 146 962 198 826 198C780 198 752 197 734 203L662 262Z';
		out += `<path d="${tail}" transform="translate(${phone ? '2 3' : '5 7'})" fill="${INK}" stroke="${INK}" stroke-width="${phone ? 2.5 : 4}" stroke-linejoin="round"/><path d="${tail}" fill="#fffdf6" stroke="${INK}" stroke-width="${phone ? 2.5 : 4}" stroke-linejoin="round"/>`;
	}
	if (!phone) {
		const tab = locked ? `${fit(`${o.leaderName} picks the race`, 21, 170)}` : 'Pick a track';
		out += caption(36, 541, 218, 36, tab, 21, '#e63036', -2).replace(
			/(<text[^>]*fill=")[^"]*/,
			'$1#fff'
		);
	}

	return `<svg class="art" viewBox="0 0 ${L.w} ${L.h}" font-family="Fredoka Variable" aria-hidden="true">${out}</svg>`;
}
