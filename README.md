# DEMO IA · SIAF-RP

Arquetipo para clases demostrativas: muestra cómo se arman las pantallas del SIAF-RP con los componentes del diseño de
Figma y **datos simulados**, sin backend. Trae el login, el escritorio virtual y un proceso de ejemplo completo
(Documentos y registros, la solicitud con su formulario y Consultas y reportes), con usuarios de demostración para
alternar roles y perfiles.

> Es material de clase: corre solo en local y no se mantiene como producto. Nada de lo que se graba sale del navegador.

## Requisitos

- Node.js 24 (ver `.nvmrc`) y npm.

## Cómo correrlo

```bash
npm ci
npm start
```

Abrir <http://127.0.0.1:4200>. Otro puerto: `npm start -- --port 4300`.

## Usuarios de demostración

La contraseña de todos es **`Demo-DGTP2026`** y se entra con el correo como usuario. En el login, al enfocar «Usuario»
aparecen como «Cuentas guardadas» (simulan el autocompletar del navegador), agrupadas con los tags **DGTP** y **Entidad**
(se recuerda el último elegido), y llenan el usuario y la contraseña con un clic. «Reiniciar datos de la demo» vuelve a
los datos iniciales.

| Usuario | Correo | Grupo | Perfil | Qué puede hacer |
| --- | --- | --- | --- | --- |
| Victoria Mendoza Paredes | `dgtp-creador@mef.gob.pe` | DGTP | Creador | Crear, grabar, editar, verificar y eliminar solicitudes |
| Mateo Flores Gutiérrez | `dgtp-aprobador@mef.gob.pe` | DGTP | Aprobador | Aprobar, observar (con comentario) o rechazar lo verificado |
| Valentina Espinoza Rojas | `dgtp-visualizador@mef.gob.pe` | DGTP | Visualizador de documentos | Solo consulta: ve documentos y registros de todos los procesos, sin ninguna acción ni notificaciones |
| Santiago Castillo Vargas | `dgtp-autorizador@mef.gob.pe` | DGTP | Creador autorizador | Oculto en las cuentas guardadas del login (entra con su correo). Crea y autoriza (sin aprobador) los documentos de autorización excepcional (RAUT); los demás perfiles solo los consultan |
| Renato Salinas Cárdenas | `dgtp-evaluador@mef.gob.pe` | DGTP | Evaluador | Valida, observa o rechaza los formatos de Asignación financiera Verificados de las entidades y UE; los Validados los aprueba Mateo. Los formatos de la DGTP van directo del creador al aprobador |
| Sofía Ramírez Castillo | `dgtp-superusuario@mef.gob.pe` | DGTP | Super usuario | En el tag «Personalizado» del login, solo para simular el proceso. Perfiles Creador, Evaluador y Aprobador; cambia entre ellos desde «Perfil» en el menú de usuario y vuelve a la pestaña Documentos del proceso abierto |
| Lucía Huamán Quispe | `entidad-creador@mef.gob.pe` | Entidad (Presidencia del Consejo de Ministros) | Creador | Registra y verifica el formato de Asignación financiera de su entidad; lo valida Renato (DGTP) |
| Diego Paredes Salazar | `entidad-visualizador@mef.gob.pe` | Entidad (Presidencia del Consejo de Ministros) | Visualizador | Solo consulta |
| Camila Rojas Medina | `ue-creador@mef.gob.pe` | UE (MINCETUR) | Creador | Registra y verifica el formato de Asignación financiera de su UE; lo valida Renato (DGTP) |
| Andrés Chávez Torres | `ue-visualizador@mef.gob.pe` | UE (MINCETUR) | Visualizador | Solo consulta |

«Olvidé mi contraseña» también funciona: con el correo de un usuario (por ejemplo `dgtp-creador@mef.gob.pe`) el código de
verificación es `654321`.

## Recorrido sugerido para la clase

1. **Login** como Victoria. El escritorio virtual muestra la bandeja, los contadores y sus notificaciones.
2. **Procesos → Conciliación bancaria → Traspasos entre cuentas de registros → Documento de Traspasos entre cuentas de
   registros**. La pestaña Documentos es la bandeja; Registros, los traslados ya procesados.
3. **Crear documento → Solicitud de Reporte de Traslado de Recursos entre Cuentas de Registro**: elegir la cuenta
   bancaria (por ejemplo, MEF - DGTP - CUT, en soles), marcar los orígenes (débito) y destinos (crédito) con sus importes
   y ver cómo cuadran los totales; **Grabar**. El documento recibe su número (`TR-DTCR-00007-2026-MEF-DGTP`) y queda
   Elaborado. **Verificar** con un débito mayor que el saldo abre el panel de errores; corregido, queda Verificado.
4. **Cerrar sesión** y entrar como Mateo: tiene la notificación «Solicitud por aprobar». Abrir la solicitud y
   **Aprobar** (el sistema revalida el saldo y el documento queda Procesado: las libretas cambian y el traslado aparece
   en Registros), **Observar** o **Rechazar** (piden comentario).
5. Volver a entrar como Victoria: le llega el aviso. Una solicitud observada se corrige y se vuelve a verificar, pero ya no
   se puede eliminar.
6. **Consultas y reportes**: elegir el rango de fechas de procesamiento y consultar. Probar los filtros, la **vista de
   gráficas** (KPI, barras, dona y línea) y **Exportar** a Excel, CSV o PDF.
7. **Catálogo de componentes** en `/ui-kit` (enlace «Ver componentes» del login): cada componente con su ficha, sus
   entradas y su ejemplo.

Para empezar de cero: **Reiniciar datos** en el login (o borrar el almacenamiento del sitio).

## Pantallas

| Ruta | Pantalla | Plantilla o componente principal |
| --- | --- | --- |
| `/login` | Inicio de sesión y usuarios de demostración | `siaf-tabs`, `siaf-input`, `siaf-list` |
| `/login/recuperar-contrasena` | Recuperar contraseña con código | — |
| `/panel` | Escritorio virtual | `siaf-desk-card` |
| `/procesos/traspasos-cuentas-registros` | Documentos y registros | `siaf-documents-records-page` |
| `/procesos/traspasos-cuentas-registros/solicitud` y `/solicitud/:id` | Solicitud de Reporte de Traslado de Recursos entre Cuentas de Registro | `siaf-solicitude-page-layout` |
| `/procesos/traspasos-cuentas-registros/consultas` | Consultas y reportes | `siaf-query-report-page` |
| `/ui-kit` | Catálogo de componentes (sin sesión) | — |

## Cómo funcionan los datos simulados

- **`src/app/mock/mock-backend.interceptor.ts`** hace de backend: responde las llamadas a `/api/v1` con las mismas
  rutas y respuestas que el backend real del SIAF-RP, y aplica sus reglas (quién puede hacer cada cambio de estado,
  comentario obligatorio al observar o rechazar, sustento obligatorio para elaborar, número al elaborar, registro al
  aprobar, notificaciones para cada rol). Simula 250 ms de latencia. Si una pantalla llama a una ruta que no simula,
  lo avisa en la consola con `[mock] Endpoint no simulado`.
- **`src/app/mock/mock-db.ts`** guarda los datos en el `localStorage` del navegador (clave `taller-siaf-rp:datos`): lo
  que graba un usuario lo ve otro al entrar, en el mismo navegador. Trae 12 solicitudes en todos los estados, 8 cuentas
  registradas y notificaciones. Si cambian la forma de los datos, suban `VERSION` y se regeneran solos.
- **`src/app/mock/usuarios-demo.ts`** define los usuarios y sus perfiles. El token es un JWT sin firma: la app solo lee
  su vencimiento.
- Las notificaciones en tiempo real (socket) están apagadas: la campana se actualiza al iniciar sesión y al abrirla.

## Estructura

```text
src/app/
├── core/            API, sesión y permisos, interceptores, estado de las solicitudes y notificaciones
├── features/        login, recuperar contraseña y catálogo /ui-kit
├── layout/          armazón: barra superior, menú lateral, menú de procesos, bandeja y escritorio virtual
├── mock/            backend simulado, datos iniciales y usuarios de demostración
├── modules/
│   └── tesoreria/traspasos-cuentas-registros/
│       ├── api/     llamadas del proceso
│       ├── config/  rutas, columnas y filtros de Documentos y registros
│       ├── models/  tipos y catálogos (bancos, monedas, tipos de cuenta)
│       ├── pages/   documents · solicitud · consultas
│       └── utils/   exportación a Excel, CSV y PDF
└── shared/
    ├── ui/          componentes del diseño de Figma (sin dependencias del dominio)
    ├── components/  componentes compuestos y plantillas de pantalla
    └── utils/       árbol de procesos del menú, migas de pan, fechas…
```

## Cómo sumar un proceso

Tomen como modelo `modules/tesoreria/traspasos-cuentas-registros/`:

1. **Modelo y API** del proceso en `modules/<área>/<proceso>/`.
2. **Backend simulado**: sus rutas en `RUTAS` de `mock-backend.interceptor.ts` y sus datos iniciales en `mock-db.ts`.
3. **Pantallas** con las plantillas: `siaf-documents-records-page` (se arma con una configuración),
   `siaf-solicitude-page-layout` para la solicitud y `siaf-query-report-page` para las consultas.
4. **Rutas** en `modules/<área>/<área>.routes.ts`, cargadas desde `app.routes.ts`.
5. **Menú y migas de pan**: sus hojas en `shared/utils/process-tree.util.ts` (`DEFAULT_PROCESS_TREE`).
6. **Crear documento y notificaciones**: el tipo de documento en `/tipos-documento` del backend simulado, sus opciones
   en `layout/shell/app-shell.component.ts` (`ROUTE_BY_PROCESO`) y la ruta que abre cada aviso en
   `layout/notifications-panel` y `layout/tray-notifications-view` (`resolveRoute`).

Antes de escribir markup, busquen el componente en `/ui-kit`: casi todo ya existe.

## Comandos

| Comando | Para qué |
| --- | --- |
| `npm start` | Servidor de desarrollo |
| `npx ng build --configuration=development` | Compilar |
| `npx ng test --watch=false --browsers=ChromeHeadless` | Pruebas unitarias |
| `npm run ui-kit:manifest` | Regenerar las fichas del catálogo tras crear o cambiar un componente |
| `npm run ui-kit:check` | Verificar que el catálogo está al día |
| `npm run icons:check` | Verificar que los íconos existen en Material Icons |
| `npm run tokens:build` | Regenerar los tokens de color desde `src/tokens/` |
