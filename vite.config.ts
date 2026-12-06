import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

// VITE_BASE_PATH must match the GitHub Pages project sub-path, e.g. "/mrs-sarra-teacher-studio/".
// The deployment workflow sets it automatically from the repository name.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const base = env.VITE_BASE_PATH || '/';
  return {
    base,
    // Shown at the bottom of the sidebar, so it is easy to check which version is open.
    define: { __APP_VERSION__: JSON.stringify((process.env.GITHUB_SHA ?? 'local').slice(0, 7)) },
    resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false, // registered in src/main.tsx (checks for updates and reloads)
        includeAssets: ['brand/persona-192.png', 'brand/persona-512.png', 'fonts/*.ttf'],
        manifest: {
          name: 'Mrs Sarra — Teacher Studio',
          short_name: 'Teacher Studio',
          description: 'A private, teachable educational workspace.',
          theme_color: '#4A1D4F',
          background_color: '#FBF8F6',
          display: 'standalone',
          start_url: base,
          scope: base,
          icons: [
            { src: 'brand/persona-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'brand/persona-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'brand/persona-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
          ]
        },
        workbox: {
          // Cache the app shell, fonts and branding. API calls to Supabase are never cached.
          globPatterns: ['**/*.{js,css,html,ttf,png,svg,woff2}'],
          globIgnores: ['**/brand/persona.png'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/functions\//]
        }
      })
    ],
    build: { chunkSizeWarningLimit: 1500 },
    test: { environment: 'node' }
  };
});
