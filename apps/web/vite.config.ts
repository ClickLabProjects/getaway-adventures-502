import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const envDir = fileURLToPath(new URL('../..', import.meta.url));

// BASE_PATH lo define el workflow de GitHub Pages (p. ej. /getaway-adventures-502/)
// envDir: el .env vive en la raíz del monorepo
export default defineConfig(({ command, mode }) => {
  // Sin sitekey real el build llevaría la clave de prueba de Turnstile (siempre pasa): se aborta.
  if (command === 'build') {
    const env = { ...loadEnv(mode, envDir, 'VITE_'), ...process.env };
    if (!env.VITE_TURNSTILE_SITEKEY?.trim()) {
      throw new Error('Falta VITE_TURNSTILE_SITEKEY: el build de producción no puede usar la clave de prueba de Turnstile.');
    }
  }
  return {
    base: process.env.BASE_PATH ?? '/',
    plugins: [react()],
    envDir,
    // En local, /api se reenvía a la API (VITE_API_PROXY, por defecto http://localhost:3000)
    server: {
      proxy: { '/api': { target: process.env.VITE_API_PROXY ?? 'http://localhost:3000', changeOrigin: true } },
    },
  };
});
