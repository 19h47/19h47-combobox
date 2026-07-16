import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ command }) => ({
	// Serve `public/` in dev; keep it out of the library build output.
	publicDir: 'serve' === command ? 'public' : false,
	test: {
		environment: 'happy-dom',
	},
	build: {
		lib: {
			entry: resolve(__dirname, 'lib/index.ts'),
			fileName: 'combobox',
			name: 'Combobox',
			formats: ['es', 'umd'],
		},
		rollupOptions: {
			output: {
				exports: 'named',
			},
		},
		outDir: './dist',
		minify: true,
	},
}));
