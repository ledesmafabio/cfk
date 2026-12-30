import { esApk } from './firebase.js';

/** En la web baja el archivo. En el APK no hay descargas: se abre el menú de compartir de Android. */
export async function entregarArchivo(nombre, contenido) {
  if (esApk) {
    const [{ Directory, Encoding, Filesystem }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const { uri } = await Filesystem.writeFile({ path: nombre, data: contenido, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try {
      await Share.share({ title: nombre, files: [uri] });
    } catch (error) {
      if (!/cancel/i.test(error.message)) throw error;
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
