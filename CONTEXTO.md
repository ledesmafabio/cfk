# CONTEXTO.md — Sistema de gestión de reparaciones del taller

Este archivo es el contexto fijo para trabajar con IA en este repositorio. Pegalo o referencialo en cada pedido. Si el modelo o las reglas cambian, se actualiza este archivo primero y el código después.

## 1. Qué es

Una app web instalable (PWA) para que un mecánico que trabaja solo registre clientes, autos, órdenes de trabajo (reparaciones y services), presupuestos, repuestos y cobros. Todo se carga a mano desde el celular. El cliente no usa la app: lo que necesita ver le llega por WhatsApp.

Volumen esperado: 1 o 2 autos por semana, 4 a la vez como máximo.

## 2. Stack y restricciones

- **Front:** Vite + JavaScript sin framework (HTML, CSS y JS). Interfaz en español rioplatense, pensada primero para celular.
- **Hosting:** GitHub Pages (sitio estático, sin servidor). Deploy con GitHub Actions en cada push a `main`.
  - `base: './'` en Vite (rutas relativas): sirve para cualquier nombre de repo y también para el APK.
  - Ruteo con `#` (hash routing) para que recargar una pantalla no dé 404.
- **Backend:** Firebase, plan Spark (gratis, sin tarjeta).
  - **Auth:** login con Google usando `signInWithPopup` (el login con redirección falla fuera de Firebase Hosting).
  - **Firestore:** única base de datos. Activar la caché persistente sin conexión.
  - **No se usan:** Storage, Cloud Functions ni ningún servicio que pida el plan Blaze.
- **Seguridad:** toda la protección vive en las reglas de Firestore (sección 6). El código del front es público.
- **Secretos:** la configuración web de Firebase no es secreta, pero nunca se suben al repo claves de cuentas de servicio ni archivos `.env` con datos privados.

## 3. Fuera de alcance (no implementar)

Fotos o archivos de cualquier tipo, Google Drive, Firebase Storage, Cloud Functions, factura o datos fiscales, login de clientes, varios usuarios o roles, pagos online, avisos automáticos (push, mails o WhatsApp que salgan solos).

## 4. Modelo de datos (Firestore)

Todo cuelga de `talleres/{t}`, salvo `autorizados` y `auditoria`. Montos en **centavos** (número entero, pesos argentinos). Fechas como `Timestamp`. Nombres de campos en camelCase, sin tildes.

### `talleres/{t}`
| Campo | Tipo | Nota |
| --- | --- | --- |
| duenioUid | string | uid de la cuenta de Google del mecánico |
| nombre, telefono, direccion | string | |
| plazoGarantiaDias | number | 30 |
| intervaloAceiteKm | number | 10000 |
| entregasAviso | number | 4 (solo avisa, no limita) |
| restaurando | Timestamp o null | solo mientras se restaura una copia |
| contadorOrdenes | number | para el número correlativo de orden, se incrementa en transacción |

### `autorizados/{uid}`
Cuentas que pueden usar la app. El id del documento es el UID de Firebase. Se edita solo desde la consola; el campo `nombre` (string) es para reconocerla y `admin` (boolean, opcional) deja ver la auditoría.

### `auditoria/{a}`
Qué se hizo en la app, para rastrear problemas. Nunca lleva nombres, teléfonos, patentes ni montos.
uid, accion (string), orden (number o null, el número de orden), error (string o null), version (string), plataforma (`web` \| `apk`), fecha (la del dispositivo), recibido (la del servidor).

### `talleres/{t}/clientes/{c}`
nombre (string), telefonoWhatsApp (string, formato internacional sin `+`, ej. `549` + característica + número), notas (string).

### `talleres/{t}/autos/{patente}`
El id del documento es la patente normalizada (mayúsculas, sin espacios ni guiones), así la patente es única.
patente, marca, modelo, anio (number), color, vin (opcional), clienteId, kmUltimo (number), proximoCambioKm (number, opcional).

### `talleres/{t}/ordenes/{o}`
| Campo | Tipo / valores |
| --- | --- |
| tipo | `reparacion` \| `service` |
| numero | number (correlativo del taller) |
| autoId, patente | string (patente repetida para listar sin buscar) |
| clienteId, clienteNombre | string (el cliente que la pidió, aunque el auto cambie de dueño) |
| estado | ver sección 5 |
| descripcionCliente, diagnosticoInicial, observacionesIngreso | string |
| estimacionDias | number |
| kmIngreso, kmEgreso | number |
| traslado | `cliente` \| `mecanico` \| `grua` (sin costo para el taller) |
| modoEntrega | `taller` \| `domicilio` |
| fechas | map: consulta, ingreso, entregaEstimada, entrega |
| totales | map: manoObra, repuestos, total, pagado, saldo |
| estadoCobro | `pendiente` \| `parcial` \| `saldado` |
| garantiaHasta | Timestamp (fechas.entrega + plazoGarantiaDias) |
| service | map, solo si tipo = `service`: fecha, km, aceiteMarca, aceiteViscosidad, filtroAceite, filtroAire, filtroCombustible, filtroHabitaculo, engrase, aceiteCaja, aceiteDiferencial (booleanos para filtros y trabajos), kmProximoCambio |

### Subcolecciones de cada orden
- **`items/{i}`:** tipo (`manoObra` \| `repuesto` \| `insumo` \| `tercero` \| `revision`), descripcion, cantidad, precio (centavos), compradoPor (`mecanico` \| `cliente`), ticketId (opcional), costoEnvio (centavos, solo terceros de otra localidad), estadoRepuesto (`pedido` \| `recibido` \| `colocado`), presupuestoId (opcional).
- **`tickets/{tk}`:** proveedorId (opcional), comercio, numero, fecha, importe (centavos), compradoPor. Un ticket puede cubrir varios ítems.
- **`presupuestos/{p}`:** version, total, detalle (copia congelada de los ítems al enviarlo), estado (`borrador` \| `enviado` \| `aceptado` \| `rechazado`), enviadoEn, respondidoEn, canal (`whatsapp`).
- **`pagos/{pg}`:** monto (centavos), medio (`efectivo` \| `transferencia`), numeroEntrega, fecha, saldoDespues, nota.
- **`eventos/{e}`:** estadoAnterior, estadoNuevo, fecha, nota.

### Otras colecciones del taller
- **`proveedores/{pr}`:** nombre, rubro, telefono, direccion, notas.
- **`turnos/{tu}`** (versión 2, no implementar todavía): fecha, autoId, clienteId, motivo, estado.

### Índices
No hacen falta índices compuestos: el historial de un auto (`autoId`) y las deudas (`estadoCobro`) se filtran por un solo campo y se ordenan en la app, porque son pocas órdenes.

## 5. Estados de la orden

Valores: `consulta`, `revisionInicial`, `ingresado`, `diagnosticado`, `presupuestoEnviado`, `enReparacion`, `esperandoRepuestos`, `listaParaRetirar`, `entregada`, `devueltaSinReparar`.

Transiciones válidas (cada cambio crea un documento en `eventos`):
- consulta → revisionInicial | ingresado
- revisionInicial → ingresado
- ingresado → diagnosticado | enReparacion (solo tipo `service`)
- diagnosticado → presupuestoEnviado
- presupuestoEnviado → enReparacion (presupuesto aceptado) | devueltaSinReparar (rechazado)
- enReparacion ⇄ esperandoRepuestos
- enReparacion → presupuestoEnviado (falla grave nueva: presupuesto adicional, nueva versión)
- enReparacion → listaParaRetirar → entregada

**Deshacer:** el último cambio de estado se puede deshacer, incluso con la orden cerrada, y se puede repetir hasta el estado con el que se abrió. No borra eventos: agrega uno con nota `deshecho`. Vuelve atrás también lo que hizo ese cambio:
- a `ingresado`: se borran `fechas.ingreso` y `fechas.entregaEstimada`.
- a `entregada` o `devueltaSinReparar`: se borran `fechas.entrega`, `garantiaHasta` y `kmEgreso`.
- a `presupuestoEnviado`: ese presupuesto queda como `borrador` (el próximo envío es una versión nueva).
- respuesta del cliente: el presupuesto vuelve a `enviado` y, si era un rechazo, sus ítems vuelven a la orden.

## 6. Reglas de negocio

1. **Presupuesto:** se arma con los ítems, se congela en `detalle` al enviarlo y se manda por WhatsApp con un link `https://wa.me/<telefono>?text=<texto codificado>`. El mecánico marca `aceptado` o `rechazado` cuando el cliente contesta, con la fecha.
   - Si se cambia un ítem antes de la respuesta, se manda una versión nueva y la anterior queda `rechazado`.
   - Al rechazar, los ítems de ese presupuesto se eliminan de la orden (quedan en `detalle`), salvo la revisión.
   - Si se rechaza un presupuesto adicional, se puede seguir con lo ya acordado (vuelve a `enReparacion`) o devolver el auto.
2. **Fallas nuevas:** las menores se agregan como ítems sin consultar. Las graves generan un presupuesto adicional (nueva versión).
3. **Mano de obra:** precio por trabajo, sin horas ni tarifa.
4. **Repuestos, insumos y terceros:** se cobran al costo, sin recargo. Un tercero de otra localidad suma su `costoEnvio`. Lo que compra el cliente se registra pero no suma al importe, y su falla o incompatibilidad corre por cuenta del cliente.
5. **Revisión:** ítem opcional, solo para clientes nuevos o que pagan mal. Si el presupuesto se rechaza, la orden pasa a `devueltaSinReparar` y se cobra la revisión si existe.
6. **Totales** (se recalculan con transacción o `writeBatch` cada vez que cambia un ítem o un pago):
   - manoObra = suma de ítems `manoObra` y `revision`
   - repuestos = suma de ítems `repuesto`, `insumo` y `tercero` con compradoPor = `mecanico` (cantidad × precio + costoEnvio)
   - total = manoObra + repuestos
   - pagado = suma de `pagos`; saldo = total − pagado
   - estadoCobro: `pendiente` si pagado = 0, `parcial` si 0 < pagado < total, `saldado` si saldo ≤ 0
7. **Cobro:** sin seña, recargo ni fechas. El cliente entrega dinero cuando puede, antes o después de terminar, incluso con el auto ya entregado. A partir de la entrega número `entregasAviso + 1` la app muestra un aviso, pero deja registrarla. Si un pago supera el saldo, pedir confirmación.
8. **Garantía:** 30 días solo sobre el trabajo, desde `fechas.entrega`. Los repuestos no tienen garantía. Al buscar una patente se muestra si el último trabajo está en garantía.
9. **Service:** al cargarlo, `kmProximoCambio` se propone como `km + intervaloAceiteKm` y el mecánico lo puede corregir. Al guardar, se copian `kmUltimo` y `proximoCambioKm` al auto. Al cargar el `kmIngreso` de una orden nueva, si es mayor o igual que `proximoCambioKm`, avisar que corresponde cambio de aceite.
10. **Patente:** se normaliza siempre antes de buscar o guardar. Se puede corregir: el auto pasa a un documento con la patente nueva y se actualizan `autoId` y `patente` en todas sus órdenes. Necesita conexión, y la patente nueva no puede estar cargada.
11. **Datos de apertura:** se pueden corregir en cualquier estado. Si cambian los días estimados se recalcula `fechas.entregaEstimada`. El tipo no se cambia si ya hay un registro de service.
12. **Último km del auto:** `kmUltimo` toma los km de cada orden (`kmIngreso`, `kmEgreso` y `service.km`, el mayor) si superan a los del auto. Solo baja cuando se corrige la misma orden de la que había salido. Si se cargan menos km que los del auto, la app avisa y deja guardar.
13. **Cerrar sesión:** borra del dispositivo los datos del taller, menos las copias automáticas. Si hay cambios sin subir, la app avisa y no sale.
14. **Copia de seguridad:** es para recuperarse si la base de datos falla o pierde datos. Tiene todo lo del taller, incluido lo eliminado. Hay dos formas:
    - **Automática:** se guarda en el dispositivo (IndexedDB `cfk-copias`, aparte de la base de Firestore) cada día, semana o mes, según `frecuenciaCopia` del taller (`nunca` \| `diaria` \| `semanal` \| `mensual`; sin valor, semanal). Como no hay servidor, se hace cuando la app está abierta y con conexión. Quedan las últimas 10, y no se saca una vieja que tenga más órdenes que la última. No se borran al cerrar sesión, y cada cuenta ve solo las suyas. Se pierden si se desinstala la app o se borran sus datos.
    - **Manual:** un archivo JSON que se baja desde Ajustes.

    Se restaura desde Ajustes, con conexión, de dos maneras. Antes siempre se guarda en el dispositivo una copia de lo que hay:
    - **Limpia:** el taller queda igual que en la copia y lo posterior se marca como eliminado.
    - **Aditiva:** lo de la copia vuelve a sus valores y se conserva lo que se cargó después, con los totales rehechos. Una orden que cambió de estado o de presupuesto después de la copia queda como está.
    - `contadorOrdenes` nunca vuelve atrás. Una copia de otra cuenta solo se puede restaurar limpia.
15. **Eliminar:** nada se borra de la base de datos. Lo que se elimina en la app (ítems, pagos, tickets, la patente anterior de un auto, lo que saca una restauración) queda con la fecha en `eliminado`, y las pantallas y los totales no lo tienen en cuenta.

## 7. Reglas de seguridad de Firestore

Un solo usuario por taller: solo la cuenta que lo creó lee y escribe. Además, la cuenta tiene que estar en `autorizados`; al sacarla de ahí pierde el acceso.

Las reglas completas están en `firestore.rules`. En resumen:

- **Acceso:** cada cuenta autorizada lee y escribe solo su taller.
- **Validación:** se controla el tipo y el tamaño de lo que se guarda. Una colección que no figure en las reglas no se puede usar.
- **Nada se borra:** ninguna regla permite borrar documentos, tampoco al restaurar. Ítems, pagos, tickets y autos se pueden marcar con `eliminado`.
- **Historia fija:** órdenes, clientes, presupuestos y eventos no se eliminan. Los pagos no se corrigen: se elimina el último y se carga de nuevo. La excepción es una restauración: mientras `restaurando` tiene la hora de inicio, y como mucho una hora, se permite.
- **`autorizados`:** cada cuenta ve solo su documento. La lista completa la ve el administrador (`admin: true`) y se cambia solo desde la consola.
- **`auditoria`:** cada cuenta agrega registros propios. Solo los lee el administrador, y nadie los cambia ni los borra desde la app.


Toda regla nueva se prueba con `@firebase/rules-unit-testing` en el emulador antes de publicarla.

## 8. Pantallas del MVP

1. Login con Google (la primera vez crea el taller).
2. Tablero: autos en el taller agrupados por estado.
3. Buscar por patente o cliente → ficha del auto con historial y garantía.
4. Alta y edición de cliente y auto.
5. Orden de trabajo: datos, estado, ítems, tickets, presupuesto, pagos, registro de service.
6. Clientes que deben: órdenes con saldo, con link de WhatsApp para recordar.

Criterio de diseño: el mecánico no siempre puede mirar el celular, así que cargar o actualizar una orden tiene que llevar pocos toques. Botones grandes, formularios cortos, valores por defecto.

## 9. Cómo trabajar con la IA en este repo

- Pedir un cambio chico por vez, de a una funcionalidad o pantalla.
- Usar exactamente las colecciones, campos y valores de este archivo. No inventar campos: si hace falta uno nuevo, proponerlo y actualizar este archivo primero.
- Separar la lógica (cálculo de totales, transiciones de estado, normalización de patente, armado del mensaje de WhatsApp) de la interfaz, con tests unitarios.
- Revisar cada diff antes de aceptarlo.
- No pegar datos reales de clientes ni claves en los pedidos.
