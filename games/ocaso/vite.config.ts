import { defineConfig } from 'vite';

export default defineConfig({
  build: { target: 'es2022' }, // los modelos se esperan con await en el módulo principal
  base: './', // rutas relativas: el build funciona en cualquier subcarpeta o hosting
  server: { port: 5188 },
});
