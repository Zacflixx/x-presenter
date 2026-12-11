/// <reference types="vitest/config" />
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const __dirname = import.meta.dirname;

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  base: './',
  plugins: [react()],
  build: {
    outDir: resolve(__dirname, 'dist/renderer'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'src/renderer/index.html'),
        projector: resolve(__dirname, 'src/renderer/projector.html'),
        stage: resolve(__dirname, 'src/renderer/stage.html'),
        audio: resolve(__dirname, 'src/renderer/audio.html'),
        follow: resolve(__dirname, 'src/renderer/follow.html'),
        pdf: resolve(__dirname, 'src/renderer/pdf.html')
      }
    }
  },
  test: {
    root: __dirname,
    include: ['src/**/*.test.ts'],
    environment: 'node'
  }
});
