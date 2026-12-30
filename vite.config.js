import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { firebaseConfig } from './src/firebase-config.js';

/**
 * Política de contenido: el navegador solo corre código y abre conexiones de estos lugares. GitHub Pages no deja
 * mandar cabeceras, así que va adentro de la página. apis.google.com y firebaseapp.com son del login con Google;
 * cleardot.gif lo pide Firestore para saber si hay internet.
 */
const POLITICA = [
  "default-src 'self'",
  "script-src 'self' https://apis.google.com",
  "style-src 'self'",
  "img-src 'self' data: https://www.google.com/images/cleardot.gif",
  "connect-src 'self' https://*.googleapis.com",
  `frame-src https://${firebaseConfig.authDomain}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const politicaDeContenido = {
  name: 'politica-de-contenido',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLITICA }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'strict-origin-when-cross-origin' }, injectTo: 'head-prepend' },
  ],
};

export default defineConfig(({ mode }) => ({
  // Se anota en la auditoría, para saber con qué versión pasó cada cosa.
  define: { __VERSION__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'local') },
  // Rutas relativas: funciona en usuario.github.io/<repo>/ y también adentro de un APK.
  base: './',
  // El APK ya trae los archivos adentro: con la caché de la app web, al actualizarlo se vería la versión vieja.
  plugins: mode === 'apk' ? [] : [
    politicaDeContenido,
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
