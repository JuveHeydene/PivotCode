import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Phase 24 bis : /api est transmis au serveur de PivotCode (apps/serveur). L'éditeur et le
// serveur partagent ainsi la MÊME origine pour le navigateur : le cookie de session est un
// cookie du site (ni cookie tiers, que Chrome bloque, ni CORS). PIVOT_SERVEUR change la cible.
// Phase 24 bis, étape 4 : /ia mène au service IA, pour la même raison (la conversation exige la
// session). PIVOT_SERVICE_IA change la cible.
const proxy = {
  '/api': {
    target: process.env['PIVOT_SERVEUR'] ?? 'http://127.0.0.1:4400',
    rewrite: (chemin: string) => chemin.replace(/^\/api/, ''),
  },
  '/ia': {
    target: process.env['PIVOT_SERVICE_IA'] ?? 'http://127.0.0.1:4300',
    rewrite: (chemin: string) => chemin.replace(/^\/ia/, ''),
  },
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
