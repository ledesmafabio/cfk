import { entrar, explicarErrorDeLogin, salir } from '../sesion.js';
import { avisar, h } from '../ui/dom.js';
import { encabezado } from '../ui/piezas.js';

const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;

function fondo() {
  if (sinMovimiento) return h('img', { class: 'portada-fondo', src: './intro-final.jpg', alt: '' });
  const video = h('video', { class: 'portada-fondo', src: './intro.mp4', playsinline: true, autoplay: true, 'aria-hidden': 'true' });
  video.muted = true; // sin esto los celulares no lo reproducen solos
  // Si no se puede reproducir (sin conexión, ahorro de batería), queda el logo final.
  const mostrarLogo = () => video.replaceWith(h('img', { class: 'portada-fondo', src: './intro-final.jpg', alt: '' }));
  video.addEventListener('error', mostrarLogo);
  video.play().catch((e) => { if (e.name === 'NotAllowedError') mostrarLogo(); });
  return video;
}

export function login() {
  const boton = h('button', { class: 'boton principal', type: 'button', onclick: async () => {
    boton.disabled = true;
    try {
      await entrar();
    } catch (error) {
      const texto = explicarErrorDeLogin(error);
      if (texto) avisar(texto, 'error');
    } finally {
      boton.disabled = false;
    }
  } }, 'Entrar con Google');
  return h('main', { class: 'portada' }, fondo(), h('h1', { class: 'oculto' }, 'CFK Taller Mecánico'), h('div', { class: 'portada-pie' }, boton));
}

export function faltaConfigurar() {
  return h('main', { class: 'portada' },
    h('img', { class: 'portada-fondo', src: './intro-final.jpg', alt: 'CFK Taller Mecánico' }),
    h('div', { class: 'portada-pie' },
      h('h1', {}, 'Falta conectar Firebase'),
      h('p', {}, 'Completá src/firebase-config.js con los datos de tu proyecto. Los pasos están en README.md.')));
}

/** La cuenta entró, pero no está en la lista de autorizados de Firebase. */
export function sinPermiso(usuario, reintentar) {
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(usuario.uid);
      avisar('Código copiado');
    } catch {
      avisar('No se pudo copiar. Mantené apretado el código para seleccionarlo.', 'error');
    }
  };
  return h('main', { class: 'pantalla pila' },
    encabezado('Esta cuenta no tiene permiso'),
    h('p', {}, `Entraste con ${usuario.email}. Para usar la app, el administrador tiene que autorizar este código:`),
    h('p', { class: 'codigo' }, usuario.uid),
    h('button', { class: 'boton principal', type: 'button', onclick: copiar }, 'Copiar código'),
    h('button', { class: 'boton', type: 'button', onclick: reintentar }, 'Ya me autorizaron, reintentar'),
    h('button', { class: 'boton', type: 'button', onclick: salir }, 'Entrar con otra cuenta'));
}
