// Pop-up Road: small toys by the edges (a circuit, a strip of road, a rocket) and lettering on the open air.
{
	const ROAD = '#f7f8fb';
	const SIDE = '#33406a';
	const GOLD = '#ffcf33';
	const KERB = '#f07ab4';

	/** A road with thickness: a stack of darker copies under kerbs and a white top. */
	const ribbon = (d, w, deep, done) =>
		line(
			d,
			'#0b1226',
			w * 1.5,
			`transform="translate(0 ${deep * 2.1})" opacity=".3" filter="url(#lift)"`
		) +
		each(range(Math.ceil(deep / 1.5)), (i) =>
			line(d, INK, w * 1.46, `transform="translate(0 ${deep - i * 1.5})"`)
		) +
		each(range(Math.ceil((deep - 3) / 1.5)), (i) =>
			line(d, SIDE, w * 1.2, `transform="translate(0 ${deep - 3 - i * 1.5})"`)
		) +
		line(d, INK, w * 1.46) +
		line(d, '#fff', w * 1.2) +
		`<path d="${d}" fill="none" stroke="${KERB}" stroke-width="${w * 1.2}" stroke-dasharray="${w * 0.75} ${w * 0.75}"/>` +
		line(d, INK, w * 0.92) +
		line(d, ROAD, w * 0.76) +
		(done ? line(done, GOLD, w * 0.76) : '');

	/** You, on the map: a white puck. */
	const puck = () => ball(0, 0, 8.2, '#ffffff', '#c3cfe2', `stroke="${INK}" stroke-width="3.4"`);

	/**
	 * The map: Coconut Cove as a toy road, `s` pixels to the map unit. It fills with gold as the lap goes by.
	 * `mark` sizes your puck, `dot` the other cars and `road` the width, which shrink less than the map does.
	 */
	const map = (cx, cy, s, mark, dot, road = 1) => {
		const u = s / 1.94;
		const c = tilt(cx, cy, s, -8, 0.76);
		const me = c.spot(ME);
		const start = c.spot(0);
		const strip = (stroke, width, drop = 0, more = '') =>
			line(c.d, stroke, width * road * u, `transform="translate(0 ${drop * u})" ${more}`);
		return (
			strip('#0b1226', 17, 13, 'opacity=".28"') +
			strip(INK, 16.5, 8) +
			strip(INK, 16.5, 4) +
			strip(SIDE, 13, 5) +
			strip(INK, 16.5) +
			strip('#fff', 13.5) +
			`<path d="${c.d}" fill="none" stroke="${KERB}" stroke-width="${13.5 * road * u}" stroke-dasharray="${7 * u}"/>` +
			strip(INK, 10) +
			strip(ROAD, 7.8) +
			line(c.part(0, ME), GOLD, 7.8 * road * u, 'style="stroke-linecap:butt"') +
			at(
				start.x,
				start.y,
				line('M-8 0H8', INK, 6.5, 'style="stroke-linecap:butt"') +
					line('M-6.5 0H6.5', '#fff', 3.6, 'stroke-dasharray="2.6" style="stroke-linecap:butt"'),
				`rotate(${start.turn}) scale(${u})`
			) +
			each([...ORDER].reverse(), (car) => {
				if (car.me) return '';
				const p = c.spot(lapShare(car));
				return ball(
					p.x,
					p.y,
					dot,
					car.main,
					car.dark,
					`stroke="${INK}" stroke-width="${dot * 0.5}"`
				);
			}) +
			at(me.x, me.y, puck(), `scale(${mark})`)
		);
	};

	/** One driver of the order, on a line `h` tall: place, face, name, gap. */
	const entry = (car, i, x, y, w, size) => {
		const fill = car.me ? GOLD : '#fff';
		const weight = car.me ? 700 : 600;
		return (
			quiet(x, y, i + 1, { size, anchor: 'middle', fill, weight: 700 }) +
			driver(car, x + size * 1.15, y - size * 0.36, size * 0.52) +
			quiet(x + size * 1.95, y, car.name, { size, fill, weight }) +
			quiet(x + w, y, car.gap, { size: size * 0.92, fill, weight, anchor: 'end' })
		);
	};

	/** Under the map, ending at `x`: this lap's time, then the lap and the best lap on one line. */
	const clock = (x, y, big, size) =>
		quiet(x, y, CLOCK.now, { size: big, weight: 700, anchor: 'end', wide: 104 }) +
		quiet(x, y + size * 1.5, CLOCK.best, { size, weight: 700, anchor: 'end' }) +
		quiet(x - size * 3.45, y + size * 1.5, 'Best', { size, anchor: 'end' }) +
		quiet(x - size * 6.2, y + size * 1.5, 'Lap 3/5', {
			size,
			weight: 700,
			fill: GOLD,
			anchor: 'end'
		});

	/** Speed over a short climb. The gold stretch is the revs, and the end of the road is the red line. */
	const speed = (x, y, u, unit) =>
		at(
			x,
			y,
			ribbon(
				'M-150 8C-80 14 -40 -4 14 -4S110 2 160 -34',
				17,
				11,
				'M-150 8C-80 14 -40 -4 14 -4C56 -4 84 -2 112 -9'
			) +
				line('M134 -18C144 -23 152 -28 160 -34', '#ee3b42', 12.9) +
				quiet(74, -32, CAR.speed, {
					size: 112,
					anchor: 'end',
					weight: 700,
					wide: 104,
					edgeWidth: 13
				}) +
				quiet(86, -36, 'km/h', { size: unit, edgeWidth: 8 }) +
				circle(-148, 4, 31, INK) +
				ball(-148, 0, 27, GOLD, '#f0a51c', `stroke="${INK}" stroke-width="6"`) +
				text(-148, 17, CAR.gear, { size: 49, weight: 700, anchor: 'middle' }),
			`scale(${u})`
		);

	/**
	 * What you're holding: a rocket `size` tall and its name, with no outlines. A soft shadow keeps them
	 * readable on sand and snow.
	 */
	const boost = (x, y, size, label) => g('filter="url(#lift)"', rocket(x, y, size, 'none'), label);
	const boostName = (x, y, size, anchor) =>
		text(x, y, 'Boost', { size, weight: 700, fill: '#fff', anchor });

	// Desktop: the order top left, the map and the clock top right, the speed bottom centre.
	frame(
		'pc-1',
		each(ORDER.slice(0, 5), (car, i) => entry(car, i, 46, 52 + i * 27, 194, 18)) +
			map(1462, 78, 1.94, 1, 5) +
			clock(1564, 200, 40, 17) +
			boost(1486, 842, 72, boostName(1520, 866, 17)) +
			keycap(1533, 836, 'E', 22) +
			speed(797, 862, 0.36, 46)
	);

	// --- Phone controls: a plain white ring and two see-through slabs with white edges.

	const stick = ([x, y], lean) => {
		const r = 45;
		const kx = x + lean;
		return (
			circle(x, y, r, INK, 'opacity=".22"') +
			circle(x, y, r, 'none', `stroke="${INK}" stroke-width="8.5" opacity=".35"`) +
			circle(x, y, r, 'none', 'stroke="#fff" stroke-width="5.5"') +
			line(lean > 0 ? arc(x, y, r, 56, 124) : arc(x, y, r, -124, -56), GOLD, 5.5) +
			chevron(x - 34, y, -90, 5, '#fff', 3.4) +
			chevron(x + 34, y, 90, 5, '#fff', 3.4) +
			ball(kx, y, 21, '#ffffff', '#c3cfe2', `stroke="${INK}" stroke-width="4"`) +
			path(
				'M0 -11L9 7L0 3L-9 7Z',
				'#e0262d',
				`transform="translate(${kx} ${y})" stroke="#e0262d" stroke-width="2" stroke-linejoin="round"`
			)
		);
	};

	const pedal = ([x, y], size, color, label) => {
		const [l, t] = [x - size / 2, y - size / 2];
		const edge = (w, stroke, more = '') =>
			rect(l, t, size, size, 17, 'none', `stroke="${stroke}" stroke-width="${w}" ${more}`);
		return (
			rect(l, t, size, size, 17, color, 'opacity=".62"') +
			edge(7, INK, 'opacity=".35"') +
			edge(4, '#fff') +
			chevron(x, y - 11, label === 'Gas' ? 0 : 180, 10, '#fff', 4.6) +
			quiet(x, y + 18, label, { size: 16, weight: 700, anchor: 'middle' })
		);
	};

	// Phone: the same corners, with the bottom ones left to the thumbs.
	const phone = (flip) => {
		const hand = THUMBS(flip);
		return (
			each(ORDER.slice(0, 3), (car, i) => entry(car, i, 55, 30 + i * 19, 124, 14)) +
			system() +
			map(741, 42, 0.98, 0.66, 3.1, 1.2) +
			clock(795, 107, 25, 13) +
			speed(417.4, 362, 0.25, 54) +
			stick(hand.stick, flip ? -5 : 5) +
			boost(
				hand.item[0],
				hand.item[1] - 12,
				54,
				boostName(hand.item[0], hand.item[1] + 30, 15, 'middle')
			) +
			pedal(hand.gas, 62, '#2f9a62', 'Gas') +
			pedal(hand.brake, 56, '#d42f3b', 'Brake')
		);
	};
	frame('m-1', phone(false));
	frame('m-1-mirrored', phone(true));
}
