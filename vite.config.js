import { defineConfig } from 'vite';
export default defineConfig({ base: './', server: { port: 5516, strictPort: true }, preview: { port: 5517 }, build: { target: 'es2022', chunkSizeWarningLimit: 3000 } });
