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
| `npm run build:apk` | Prepara el proyecto Android. Necesita Node 24 |

## Cómo está organizada

- `src/logica/`: cálculos y reglas del taller, sin pantalla ni base de datos. Todo con tests.
- `src/datos/`: lectura y escritura en Firestore.
- `src/pantallas/` y `src/ui/`: la interfaz.
- `src/sesion.js`: el login, con ventana de Google en la web y con las cuentas del celular en el APK.

## APK para Android

[Capacitor](https://capacitorjs.com) mete esta misma app adentro de una app de Android. La versión web no cambia. La configuración está en `capacitor.config.json` y el proyecto Android en `android/`.

GitHub arma el APK en cada pull request y en cada cambio de `main`: en **Actions → Generar APK**, abrí la última ejecución y bajá `cfk-taller-apk` de **Artifacts**. Es un zip con el APK adentro. El APK no se actualiza solo: hay que instalar el nuevo encima del anterior.

### Registrar la app en Firebase (una sola vez)

En la [configuración del proyecto](https://console.firebase.google.com/project/taller-cfk/settings/general), **Agregar app → Android**, con el paquete `io.github.ledesmafabio.cfk` y la huella SHA-1 de la clave de firma. Sin eso, Google rechaza el ingreso desde el APK. No hace falta descargar `google-services.json`: los datos ya están en `android/app/src/main/res/values/firebase.xml`.

### Firma

El APK se firma con una clave que **no está en el repositorio**. Si se pierde, para actualizar la app hay que desinstalarla y registrar la huella nueva. GitHub la lee de dos secretos (**Settings → Secrets and variables → Actions**):

- `FIRMA_BASE64`: el archivo de la clave, en base64.
- `FIRMA_CLAVE`: su contraseña.

Sin esos secretos el APK sale sin firmar y no se puede instalar.

### Compilarlo en tu computadora

Necesitás Node 24 y Android Studio. `npm run build:apk` prepara los archivos y `npx cap open android` abre el proyecto. Al ejecutarlo desde Android Studio se firma con otra clave, así que para entrar con Google hay que agregar también esa huella en Firebase.
