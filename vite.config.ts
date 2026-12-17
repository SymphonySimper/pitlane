import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Runes everywhere except libraries. Can go in Svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// One client-rendered page, prerendered as a shell. precompress writes .br and .gz
			// next to every file, which server/main.ts serves when the browser accepts them.
			adapter: adapter({ precompress: true })
		})
	],
	server: {
		// `pnpm dev` talks to the game server on 7777 for online races.
		proxy: { '/ws': { target: 'ws://localhost:7777', ws: true } }
	},
	build: { target: 'es2023', chunkSizeWarningLimit: 800 },
	test: {
		expect: { requireAssertions: true },
		include: ['src/**/*.{test,spec}.ts', 'server/**/*.test.ts'],
		environment: 'node'
	}
});
