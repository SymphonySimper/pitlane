// The filter and the pattern the frames use. They sit in one hidden SVG at the top of the page.

const shadow = (id, dy, blur, opacity) => `
	<filter id="${id}" x="-20%" y="-20%" width="140%" height="160%" color-interpolation-filters="sRGB">
		<feDropShadow dx="0" dy="${dy}" stdDeviation="${blur}" flood-color="#0b1226" flood-opacity="${opacity}"/>
	</filter>`;

const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
	${shadow('lift', 3, 2, 0.5)}
	<pattern id="chequer-s" width="9" height="9" patternUnits="userSpaceOnUse">
		<rect width="9" height="9" fill="#fff"/><path d="M0 0H4.5V9H9V4.5H0Z" fill="${INK}"/>
	</pattern>
</defs></svg>`;
