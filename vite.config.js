import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  // Rutas relativas: funciona en usuario.github.io/<repo>/ y también adentro de un APK.
  base: './',
  // El APK ya trae los archivos adentro: con la caché de la app web, al actualizarlo se vería la versión vieja.
  plugins: mode === 'apk' ? [] : [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'CFK Taller Mecánico',
        short_name: 'CFK Taller',
        lang: 'es-AR',
        display: 'standalone',
        background_color: '#121315',
        theme_color: '#121315',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // El video de la portada queda afuera: sin conexión se ve el logo fijo.
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,jpg}'] },
    }),
  ],
}));
