import '../app.css';

// One client-side page: there is nothing to render on a server.
export const ssr = false;
export const prerender = true;

/** Have the font before drawing any text: swapping it in later would move everything. */
export async function load() {
	await document.fonts.load('500 1rem "Fredoka Variable"').catch(() => {});
}
