// Tap handlers that also work with a second finger while another touch control is held. The browser
// suppresses `click` for that second touch, but still sends its own `pointerup`.
export type TapHandlers = {
	onpointerdown: (e: PointerEvent) => void;
	onpointerup: (e: PointerEvent) => void;
	onclick: () => void;
};

export function tap(run: () => void): TapHandlers {
	let lastPointer = -Infinity;
	return {
		onpointerdown(e) {
			// Touches shouldn't select text or wait for a double-tap zoom. Mouse and keyboard keep normal focus.
			if (e.pointerType !== 'mouse') e.preventDefault();
		},
		onpointerup(e) {
			if (e.pointerType === 'mouse') return; // `click` handles the mouse.
			lastPointer = performance.now();
			run();
		},
		onclick() {
			if (performance.now() - lastPointer < 600) return;
			run();
		}
	};
}
