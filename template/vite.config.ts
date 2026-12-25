import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // rutas relativas: el build funciona en cualquier subcarpeta o hosting
  server: { port: 5188 },
});
