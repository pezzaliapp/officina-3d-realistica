import { defineConfig } from 'vite'

// Percorsi relativi: la copia di prova funziona in qualunque cartella (GitHub Pages compreso)
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
})
