// After `vite build`: compress the models and sounds, which adapter-static leaves alone (it only does text).
// The server sends the .br or .gz copy to browsers that take it.

import { globSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const build = resolve(import.meta.dirname, '../build');
let before = 0;
let after = 0;
for (const name of globSync('**/*.{glb,wav}', { cwd: build })) {
	const file = join(build, name);
	const data = readFileSync(file);
	writeFileSync(
		`${file}.br`,
		brotliCompressSync(data, {
			params: {
				[constants.BROTLI_PARAM_SIZE_HINT]: data.length,
				[constants.BROTLI_PARAM_QUALITY]: 11
			}
		})
	);
	writeFileSync(`${file}.gz`, gzipSync(data, { level: 9 }));
	before += data.length;
	after += statSync(`${file}.br`).size;
}
console.log(
	`Models and sounds: ${(before / 1e6).toFixed(1)} MB, ${(after / 1e6).toFixed(1)} MB compressed`
);
