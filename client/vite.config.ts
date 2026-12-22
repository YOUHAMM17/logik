import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

/** Deux éditions issues du même code : « web » (moteur dans le navigateur) et locale (moteur sur le serveur). */
export default defineConfig(({ mode }) => ({
  plugins: [vue()],
  base: './',
  build: { outDir: mode === 'web' ? '../dist-web' : '../dist', emptyOutDir: true, target: 'es2024' },
  server: { proxy: { '/api': 'http://127.0.0.1:4000' } },
}));
