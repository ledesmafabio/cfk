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

## Firebase

La app usa el proyecto [taller-cfk](https://console.firebase.google.com/project/taller-cfk), en el plan gratis Spark. Los datos de conexión están en `src/firebase-config.js`. En la consola tiene que estar configurado:

1. **Authentication → Método de acceso**: **Google** habilitado.
2. **Authentication → Configuración → Dominios autorizados**: `ledesmafabio.github.io`.
3. **Firestore Database**: base creada en modo producción. La ubicación no se puede cambiar después; `southamerica-east1` (San Pablo) es la más cercana.
4. **Firestore Database → Reglas**: el contenido de [firestore.rules](firestore.rules). Si cambia ese archivo, hay que volver a pegarlo y publicarlo.

Los datos de `firebase-config.js` pueden estar en un repositorio público: lo que protege la información son esas reglas. Nunca subas claves de cuentas de servicio.

### Autorizar una cuenta

Solo entran las cuentas que están en la colección `autorizados` de Firestore:

1. La persona entra a la app con Google. Va a ver que no tiene permiso, con un código (su UID).
2. En [Firestore → Datos](https://console.firebase.google.com/project/taller-cfk/firestore/data), en la colección `autorizados`, agregá un documento. El **ID del documento** es ese código, y como campo poné `nombre` con el nombre de la persona.
3. La persona toca **Reintentar**.

Para quitarle el acceso, borrá su documento.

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

## Más adelante: APK

La idea es envolver esta misma app con [Capacitor](https://capacitorjs.com). Las rutas ya son relativas, así que funciona sin servidor. Google no permite su login con ventana emergente dentro de una app de Android: ahí `entrar()` de `src/sesion.js` pasa a usar el login nativo, con [@capacitor-firebase/authentication](https://github.com/capawesome-team/capacitor-firebase).
