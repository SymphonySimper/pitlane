// A reactive media query, for the few places that need the answer in script as well as in CSS.
function media(query: string) {
	let matches = $state(typeof window !== 'undefined' && window.matchMedia(query).matches);
	if (typeof window !== 'undefined') {
		const list = window.matchMedia(query);
		matches = list.matches;
		list.addEventListener('change', () => (matches = list.matches));
	}
	return {
		get matches() {
			return matches;
		}
	};
}

/** A phone or tablet held upright. The rotate gate covers this case. */
export const upright = media('(orientation: portrait) and (hover: none) and (pointer: coarse)');

/** A phone or tablet, in either orientation. Touch layouts use this. */
export const touch = media('(hover: none) and (pointer: coarse)');
