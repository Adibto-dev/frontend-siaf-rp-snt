# Taller IA · SIAF-RP — Frontend con datos simulados (Angular 20)

Arquetipo para **clases demostrativas**: pantallas del SIAF-RP armadas con los componentes del diseño de Figma y un
backend simulado. Corre solo en local; no hay backend, despliegue ni datos reales. Ver [README.md](README.md) para los
usuarios de demostración, el recorrido de la clase y cómo sumar un proceso.

## Reglas de trabajo

- Comunicación, UI, comentarios y commits **en español**.
- **Confirmar entendimiento antes de implementar** un cambio pedido.
- Commitear, hacer push o PR **solo cuando el usuario lo pida**. Commits `tipo(scope): descripción`.
- Antes de commitear, todo en verde:
  - `npx ng build --configuration=development`
  - `npx ng test --watch=false --browsers=ChromeHeadless`
  - `npm run ui-kit:check`, `npm run icons:check` y `npm run menu:check`
- Los diseños llegan como URLs de Figma con `node-id`: leerlos con el MCP de Figma (`get_design_context`) y adaptarlos
  a los componentes del kit, nunca pegar el código generado.

## Mapa

- `src/app/mock/`: **backend simulado**. `mock-backend.interceptor.ts` responde `/api/v1` (tabla `RUTAS`: método,
  patrón y manejador) con las reglas del flujo de la solicitud; `mock-db.ts` guarda los datos en `localStorage`
  (clave `taller-siaf-rp:datos`, con `VERSION`: al cambiar la forma de los datos, subirla); `usuarios-demo.ts`, los
  usuarios (contraseña común `Demo-DGTP2026`). Su spec documenta las reglas: si se cambia una, actualizarlo.
- `src/app/modules/tesoreria/traspasos-cuentas-registros/`: **proceso de ejemplo** «Traslado de recursos entre cuentas de
  registros» (documento RTCR, número `TR-DTCR-…`; usa las cuentas y libretas de Saldos iniciales). Es el modelo para un proceso nuevo: `api/`, `config/`, `models/`, `pages/{documents,solicitud,consultas}` y
  `utils/`.
- `src/app/core/`: API (`core/api`, mismo contrato que el backend real), sesión, permisos por rol
  (`ROLE_PERMISSIONS`: creador y aprobador), interceptores, estado de solicitudes y notificaciones. El socket de
  notificaciones está apagado (`notifications-socket.service.ts` no hace nada).
- `src/app/layout/`: armazón, barra superior (menú de usuario con cambio de perfil), menú de procesos, bandeja y
  escritorio virtual.
- `src/app/shared/utils/process-tree.util.ts`: árbol del menú de procesos y base de las migas de pan
  (`buildProcessBreadcrumbs`). Un proceso nuevo es una hoja más, no otro componente.
- `/ui-kit` (`features/ui-kit/`): catálogo de componentes, generado desde el código.

### Un proceso nuevo, paso a paso

1. Modelo y API en `modules/<área>/<proceso>/`.
2. Rutas del backend simulado en `RUTAS` y datos iniciales en `mock-db.ts`.
3. Pantallas con las plantillas: `siaf-documents-records-page` (configuración + filas), `siaf-solicitude-page-layout`
   y `siaf-query-report-page` (configuración + `(queried)` + `(exported)`: el archivo lo genera la pantalla).
4. Rutas en `modules/<área>/<área>.routes.ts` y en `app.routes.ts`.
5. Filas en `docs/menu-procesos.xlsx` y `npm run menu:build` (ver «Menú de procesos»). Si el MFD crea documentos,
   su entrada en `DATOS_EXTRA_POR_ID` (`process-tree.util.ts`).
6. Tipo de documento en `/tipos-documento` (simulado), `ROUTE_BY_PROCESO` en `layout/shell/app-shell.component.ts` y
   `resolveRoute` en `layout/notifications-panel` y `layout/tray-notifications-view`.

## Menú de procesos

- **Fuente**: `docs/menu-procesos.xlsx` (hoja «Menú»; `padre`, `estado` y `tipo` son listas desplegables;
  hoja «Instrucciones» para el usuario). Columnas: `id, nombre, padre, orden, estado, tipo, ruta, abierto_al_inicio,
  descripcion`. Para editarlo con código usar `exceljs` (conserva las listas); el usuario debe tener Excel cerrado. `npm run menu:build` valida y genera
  `shared/utils/menu-procesos.generado.ts` (no editar a mano); `construirArbolDeProcesos` arma `DEFAULT_PROCESS_TREE`.
- **Reglas al integrar filas que pasa el usuario**:
  - Sin `padre`: preguntar, no deducir. Si dan el nombre del padre, convertirlo a su `id`.
  - Sin `orden`: al final de sus hermanos (último + 10).
  - Sin `id`: generarlo desde el padre + nombre (minúsculas, guiones, sin tildes) e informarlo.
  - `activo` sin ruta o con una ruta que no existe en ningún `*.routes.ts`: cargarlo como `proximamente` y avisar.
  - Nunca renombrar un `id` existente: para quitar algo, `estado` = `oculto`. Si el usuario lo renombra, actualizar
    las constantes `*PROCESS_ID` y `DATOS_EXTRA_POR_ID` (`menu:build` lista cuáles).
- **Título y migas de pan de un MFD salen del menú**: título con `nombreDeProceso(PROCESS_ID, respaldo)` y migas con
  `buildProcessBreadcrumbs(PROCESS_ID, ruta)`. Para cambiar el nombre visible, editar solo la columna `nombre`.
  - Después: `npm run menu:build`, build, tests y mostrar el menú.

## Componentes y diseño

- **Antes de escribir markup, buscar el componente en `/ui-kit`**. Un componente compuesto usa los del kit por dentro
  (menús con `siaf-menu`, pestañas con `siaf-tabs`, etiquetas con `siaf-status-tag`…).
- **Capas**: `shared/ui` es el design system agnóstico: no importa `core/api`, `core/state` ni `layout/`. Lo que
  necesita HTTP o dominio va en `shared/components/`.
- **Componentes**: standalone, `ChangeDetectionStrategy.OnPush`, `inject()`, estado en `signal()`/`computed()`,
  `@if`/`@for`. Un `computed()` que depende de un `@Input()` necesita `@Input() set` a una signal. En specs OnPush,
  `fixture.componentRef.setInput(...)`.
- **Colores: nunca hex crudo**. `var(--sys-color-*)` (`src/styles/tokens/figma.css`) o clases Tailwind conectadas a
  tokens; buscar el color en `/ui-kit#color`. Espaciado con `siaf-xs/sm/md/lg/xl` (8/12/16/24/32 px).
- **Íconos: solo Material Icons con `siaf-icon`**. Un nombre inexistente no falla al compilar: `npm run icons:check`.
- **Botones** (`siaf-button`): `filled` / `outline` / `text`, tamaños `md` y `sm`. No hay `danger`: lo destructivo es
  `filled` con modal de confirmación.
- **Tablas**: paginación con `siaf-pagination`; filas por página de 25 a 100 (`FILAS_POR_PAGINA_OPCIONES`, inicial
  `FILAS_POR_PAGINA`, en `pagination.component.ts`). Con 25 filas o menos el paginador se oculta solo. No pasar
  `rowsPerPageOptions` propias ni tamaños de 10. **Excepción, las bandejas** (pestañas Documentos / Registros de cada
  proceso y Bandeja de documentos): `FILAS_POR_PAGINA_BANDEJA_OPCIONES` (5, 10, 25, 50, 100), inicial
  `FILAS_POR_PAGINA_BANDEJA` (10) y `[alwaysVisible]="true"` (el paginador se ve con al menos una fila).
- **Abreviaturas en cabeceras**: salen del glosario `ABREVIATURAS` (`shared/utils/abreviaturas.util.ts`), nunca a mano.
  La cabecera muestra la abreviatura y el tooltip el término completo (`[siafTooltip]="abrev.x.termino"` en un `th`;
  `tooltip` en `DocumentsRecordsColumn`); el Excel exportado usa el término completo. Hoy: Sec., F. Operación, F. Traslado, F. Procesamiento, F. Asignación,
  Imp. M. Cuenta, Imp. M. Nacional, ID Corr., Saldo act., Saldo m. cuenta, Imp. a trasladar, Imp. débito a trasladar, Imp. crédito a trasladar, Importe, Imp. a asignar, FF/SUB FF y, en el grupo «Saldo», Inicial y Act. Un término nuevo se agrega primero al glosario.
- **Estados**: `siaf-flow-status-tag` (documento) y `siaf-record-status-tag` (registro).
- **Formularios de solicitud**: «Grabar» solo con cambios (foto del formulario con `shared/utils/form-snapshot.util.ts`
  al entrar a editar); el sustento se toma en `(confirmed)` de `siaf-upload-side-nav`; las acciones de aprobar,
  observar y rechazar van con `siaf-request-approval-modals`.
- **Salida de una solicitud**: el componente declara `readonly salida = new SalidaProtegida(enCurso, pendiente)`
  (`core/state/salida-protegida.ts`) y sus rutas `canDeactivate: [salidaProtegidaGuard]`. Mientras se crea o edita, el
  armazón deshabilita la navegación (menú lateral, ☰, notificaciones y cambio de perfil); con datos o cambios sin grabar,
  «Cancelar» y la flecha atrás abren `siaf-modal variant="cancel"` («¿Cancelar documento?»). Tras grabar,
  `salida.permitirSalida()` antes de navegar. Las migas de pan son solo informativas (sin enlaces).
- **Modales, paneles y desplegables**: foco con la directiva `siafFoco`, no a mano.
- **Gráficos** (Chart.js): los arma `siaf-query-report-page` desde `charts` de su configuración.
- **Al crear o cambiar un componente**: JSDoc sobre la clase (es su ficha), `npm run ui-kit:manifest`, su categoría en
  `ui-kit.catalogo.ts` y su ejemplo en `features/ui-kit/ejemplos/`.

## Windows

- `EPERM rmdir` sobre `.angular`: un proceso de node viejo tiene el lock; cerrarlo, borrar la carpeta y reiniciar.
