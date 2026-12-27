# CFK Taller Mecánico

App web instalable para llevar clientes, autos y órdenes de trabajo del taller. La especificación completa está en [CONTEXTO.md](CONTEXTO.md).

## Abrirla en Visual Studio Code (Windows)

1. Instalá [Node.js 22 o más nuevo](https://nodejs.org) y [Git](https://git-scm.com).
2. En VS Code: `Ctrl+Shift+P` → **Git: Clone** → `https://github.com/ledesmafabio/cfk`.
3. En la terminal de VS Code (`Ctrl+ñ`):

   ```
   npm install
   npm run dev
   ```

Si PowerShell dice que no puede ejecutar scripts, abrí una terminal **Command Prompt** desde la flecha al lado del `+`.

## Conectar Firebase (una sola vez)

En la [consola de Firebase](https://console.firebase.google.com), con el plan gratis Spark:

1. Creá un proyecto. Google Analytics no hace falta.
2. **Authentication**: activá el proveedor **Google**. En **Configuración → Dominios autorizados** agregá `ledesmafabio.github.io`.
3. **Firestore Database**: creá la base en modo producción. La ubicación no se puede cambiar después; `southamerica-east1` (San Pablo) es la más cercana.
4. **Configuración del proyecto → Tus apps**: agregá una app web y copiá sus datos en `src/firebase-config.js`.
5. Publicá las reglas de seguridad y los índices, con el id de tu proyecto:

   ```
   npx firebase login
   npx firebase deploy --only firestore --project ID-DEL-PROYECTO
   ```

Los datos de `firebase-config.js` pueden estar en un repositorio público: lo que protege la información son las reglas de `firestore.rules`. Nunca subas claves de cuentas de servicio.

## Publicar

En GitHub, **Settings → Pages → Source** tiene que estar en **GitHub Actions**. Después, cada push a `main` corre los tests y publica en <https://ledesmafabio.github.io/cfk/>.

## Comandos

| Comando | Para qué |
| --- | --- |
| `npm run dev` | Desarrollo, con tu Firebase |
| `npm run emuladores` y, en otra terminal, `npm run dev:local` | Probar con Firebase simulado, sin tocar datos reales. Necesita Java 25 |
| `npm test` | Tests de las reglas de negocio |
| `npm run test:reglas` | Tests de seguridad de Firestore. Necesita Java 25 |
| `npm run build` | Genera la versión para publicar en `dist/` |

## Cómo está organizada

- `src/logica/`: cálculos y reglas del taller, sin pantalla ni base de datos. Todo con tests.
- `src/datos/`: lectura y escritura en Firestore.
- `src/pantallas/` y `src/ui/`: la interfaz.
- `src/sesion.js`: el login. Es lo único que cambia al pasar a APK.

## Qué falta

- En la orden: ítems, tickets, presupuesto por WhatsApp, pagos y registro de service. Los cálculos ya están en `src/logica/`.
- Pantalla de clientes que deben.

## Más adelante: APK

La idea es envolver esta misma app con [Capacitor](https://capacitorjs.com). Las rutas ya son relativas, así que funciona sin servidor. Google no permite su login con ventana emergente dentro de una app de Android: ahí `entrar()` de `src/sesion.js` pasa a usar el login nativo, con [@capacitor-firebase/authentication](https://github.com/capawesome-team/capacitor-firebase).
