import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { ModalComponent } from '../../../../../shared/ui/modal/modal.component';
import { ConSalidaProtegida, SalidaProtegida } from '../../../../../core/state/salida-protegida';

import { CatalogosApiService, TipoDocumentoResponse } from '../../../../../core/api/catalogos-api.service';
import { SolicitudResponse, SolicitudesApiService } from '../../../../../core/api/solicitudes-api.service';
import { CurrentUserService } from '../../../../../core/auth/current-user.service';
import { PermissionService } from '../../../../../core/auth/permission.service';
import { ESTADO, MOTIVOS_RECHAZO } from '../../../../../core/models/documento.model';
import { SolicitudesFacadeService } from '../../../../../core/state/solicitudes-facade.service';
import { BreadcrumbItem } from '../../../../../shared/components/breadcrumb/breadcrumb.component';
import { DetailHistoryTabsComponent } from '../../../../../shared/components/detail-history-tabs/detail-history-tabs.component';
import { HistorialSource, buildCurrentComment, buildHistoryEntries } from '../../../../../shared/components/detail-history-tabs/detail-history-tabs.utils';
import { RequestApprovalModalsComponent } from '../../../../../shared/components/request-approval-modals/request-approval-modals.component';
import { SelectionColumn, SelectionSideNavComponent, ordenarSegunColumnas } from '../../../../../shared/components/selection-side-nav/selection-side-nav.component';
import type { OrdenTabla } from '../../../../../shared/utils/orden-tabla.util';
import { SolicitudeFormCardComponent } from '../../../../../shared/components/solicitude-form-card/solicitude-form-card.component';
import { SolicitudeHeaderState } from '../../../../../shared/components/solicitude-header/solicitude-header.component';
import { SolicitudeInfoCardComponent, SolicitudeInfoField } from '../../../../../shared/components/solicitude-info-card/solicitude-info-card.component';
import { SolicitudePageLayoutComponent } from '../../../../../shared/components/solicitude-page-layout/solicitude-page-layout.component';
import { ActionTrackerComponent, ActionTrackerSummary } from '../../../../../shared/ui/action-tracker/action-tracker.component';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { CollapsibleCardComponent } from '../../../../../shared/ui/collapsible-card/collapsible-card.component';
import { DocumentSummaryCardComponent } from '../../../../../shared/ui/document-summary-card/document-summary-card.component';
import { EmptySectionComponent } from '../../../../../shared/ui/empty-section/empty-section.component';
import { FlowStatus } from '../../../../../shared/ui/flow-status-tag/flow-status-tag.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { AlertComponent } from '../../../../../shared/ui/alert/alert.component';
import { FilterPillComponent, type FilterPillOption } from '../../../../../shared/components/filter-pill/filter-pill.component';
import { MessageBoxComponent } from '../../../../../shared/ui/message-box/message-box.component';
import { PopoverComponent } from '../../../../../shared/ui/popover/popover.component';
import { RadioComponent, RadioOption } from '../../../../../shared/ui/radio/radio.component';
import { SidePanelComponent } from '../../../../../shared/ui/side-panel/side-panel.component';
import { SnackbarVariant } from '../../../../../shared/ui/snackbar/snackbar.component';
import { SummaryCardComponent, type SummaryCardField } from '../../../../../shared/ui/summary-card/summary-card.component';
import { TextAreaControlComponent } from '../../../../../shared/ui/text-area-control/text-area-control.component';
import { TextFieldComponent, TextFieldOption } from '../../../../../shared/ui/text-field/text-field.component';
import { TooltipDirective } from '../../../../../shared/ui/tooltip/tooltip.directive';
import { ReadonlyFieldComponent } from '../../../../../shared/ui/readonly-field/readonly-field.component';
import { ColumnVisibilityPanelComponent } from '../../../../../shared/ui/column-visibility-panel/column-visibility-panel.component';
import { ColumnasVisibles } from '../../../../../shared/utils/columnas-visibles';
import { ABREVIATURAS } from '../../../../../shared/utils/abreviaturas.util';
import { buildProcessBreadcrumbs } from '../../../../../shared/utils/breadcrumbs.util';
import { FormTableSearchComponent } from '../../../../../shared/components/form-table-search/form-table-search.component';
import { FILAS_POR_PAGINA } from '../../../../../shared/components/pagination/pagination.component';
import {
  DEPENDIENTES,
  FILTROS_VACIOS,
  FiltrosCuenta,
  clasificacionDe,
  codigo,
  codigoFuente,
  cumpleFiltros,
  nombreConcepto,
  SEPARADOR_FILTRO,
  valoresFiltro,
  beneficiarioRecaudacion,
  codigoBeneficiario,
  nombreLegible,
  opcionesFiltro,
  textoFuenteSubfuente,
  etiquetasDeFiltros,
  quitarFiltro,
} from '../../../asignacion-financiera/utils/clasificacion-cuentas.util';
import { fechaElaboracion, formatFechaHora } from '../../../../../shared/utils/fecha.util';
import { crearSnapshotFormulario, hayCambiosRespectoAlSnapshot } from '../../../../../shared/utils/form-snapshot.util';
import { MIN_CARACTERES_TEXTO_LIBRE, cumpleMinimoTextoLibre } from '../../../../../shared/utils/texto-libre.util';
import { TipoCambioComponent } from '../../../saldos-iniciales/components/tipo-cambio/tipo-cambio.component';
import { CUENTAS_BANCARIAS, CUENTA_DEMOSTRACION, CUENTA_SOLES, conSaldoPrevio, cuentasRegistroDe, cuentaPorNumero, entidadPorCodigo, formatoImporte, importeConSigno, redondear, tipoCambioDeDocumento } from '../../../saldos-iniciales/models/saldo-inicial.model';
import { TrasladosApiService } from '../../api/traslados-api.service';
import { PROCESS_ID, PROCESS_ROUTE, REQUEST_SEGMENT } from '../../config/traslados.rutas';
import { descripcionPerderCuentas } from '../../utils/aviso-cuenta-bancaria.util';
import {
  AsignacionTraslado,
  CODIGO_DOCUMENTO,
  ErrorTraslado,
  FormaSeleccion,
  MOVIMIENTO_INTERNO,
  NOMBRE_TIPO_MOVIMIENTO,
  type TipoMovimiento,
  NOMBRE_TIPO_TRASLADO,
  TipoTraslado,
  LibretaSaldo,
  NOMBRE_DOCUMENTO,
  TrasladoDatos,
  asignacionesDe,
  movimientosDe,
  sumar,
  validarTraslado,
  TrasladoRegistro,
  EstadoProcesamientoTraslado,
  anioMesDePeriodo,
  ERROR_ANIO,
  PATRON_ANIO,
  cuentaPermitidaEnTraslado,
  origenesSinSaldo,
  sinSaldo,
} from '../../models/traslado.model';
import { StatusTagComponent, type StatusTagTone } from '../../../../../shared/ui/status-tag/status-tag.component';
import { entidadDeCabecera, soloConsulta } from '../../../../../shared/utils/entidad-cabecera.util';

const SIMBOLO: Record<string, string> = { PEN: 'S/', USD: 'US$' };

/** Fila del panel de cuentas bancarias. */
interface FilaCuentaBancaria {
  numero: string;
  denominacion: string;
  moneda: string;
  entidad: string;
}

/** Textos que cambian según se elija primero el origen o el destino. */
interface TextosForma {
  principales: string;
  secundarias: string;
  panelPrincipales: string;
  panelSecundarias: string;
  importePrincipal: string;
  importePrincipalTermino: string;
  importeSecundaria: string;
  importeSecundariaTermino: string;
  plural: string;
  singular: string;
  sinSecundarias: string;
}

const TEXTOS: Record<FormaSeleccion, TextosForma> = {
  origen: {
    principales: 'Cuentas de origen - Débito',
    secundarias: 'Cuentas de destino - Crédito',
    panelPrincipales: 'Seleccionar cuentas de registros de origen',
    panelSecundarias: 'Seleccionar cuentas de registros de destino',
    importePrincipal: ABREVIATURAS.importeDebito.abreviatura,
    importePrincipalTermino: ABREVIATURAS.importeDebito.termino,
    importeSecundaria: ABREVIATURAS.importeCredito.abreviatura,
    importeSecundariaTermino: ABREVIATURAS.importeCredito.termino,
    plural: 'destinos',
    singular: 'destino',
    sinSecundarias: 'No se agregaron cuentas de destino. Haga clic en el botón para agregar cuentas de destino.',
  },
  destino: {
    principales: 'Cuentas de destino - Crédito',
    secundarias: 'Cuentas de origen - Débito',
    panelPrincipales: 'Seleccionar cuentas de registros de destino',
    panelSecundarias: 'Seleccionar cuentas de registros de origen',
    importePrincipal: ABREVIATURAS.importeCredito.abreviatura,
    importePrincipalTermino: ABREVIATURAS.importeCredito.termino,
    importeSecundaria: ABREVIATURAS.importeDebito.abreviatura,
    importeSecundariaTermino: ABREVIATURAS.importeDebito.termino,
    plural: 'orígenes',
    singular: 'origen',
    sinSecundarias: 'No se agregaron cuentas de origen. Haga clic en el botón para agregar cuentas de origen.',
  },
};

/**
 * Solicitud de Traslado entre Cuentas de Registro (RTCR), según el Figma del flujo:
 *
 * 1. Cuenta bancaria: se elige en un panel (una sola).
 * 2. Modalidad: «Por cuenta de origen» (elige orígenes y a cada uno le asigna destinos) o «Por cuenta de destino» (al
 *    revés). Cada cuenta principal es una tarjeta desplegable con sus cuentas asignadas y el importe de cada par.
 * 3. Los indicadores (orígenes, destinos y total) se arman mientras se escribe. La cuenta principal es una sola (RN-1045):
 *    por origen, 1 a 1 o 1 a N; por destino, 1 a 1 o N a 1. Varias a varias (N a N) no existe (duda 64).
 * 4. Motivo del traslado.
 *
 * Se graban los pares origen → destino y su resumen por cuenta (`movimientos`, lo que mueve el saldo). Verificar
 * revisa todas las reglas a la vez y, si algo falla, abre el panel de errores. El aprobador aprueba (el sistema
 * revalida el saldo y el documento queda Procesado), observa o rechaza.
 */
/** Mes actual en formato AAAA-MM. */
function periodoActual(): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
}

@Component({
  selector: 'siaf-traslado-request',
  standalone: true,
  imports: [
    ColumnVisibilityPanelComponent,
    FormTableSearchComponent,
    TipoCambioComponent,
    StatusTagComponent,
    ModalComponent,
    ActionTrackerComponent,
    ButtonComponent,
    CollapsibleCardComponent,
    DetailHistoryTabsComponent,
    DocumentSummaryCardComponent,
    EmptySectionComponent,
    IconComponent,
    AlertComponent,
    MessageBoxComponent,
    FilterPillComponent,
    PopoverComponent,
    RadioComponent,
    RequestApprovalModalsComponent,
    SelectionSideNavComponent,
    SidePanelComponent,
    SolicitudeFormCardComponent,
    SolicitudeInfoCardComponent,
    SolicitudePageLayoutComponent,
    SummaryCardComponent,
    TextAreaControlComponent,
    TextFieldComponent,
    TooltipDirective,
    ReadonlyFieldComponent,
  ],
  templateUrl: './traslado-request.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrasladoRequestComponent implements OnInit, ConSalidaProtegida {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly currentUser = inject(CurrentUserService);
  private readonly permissions = inject(PermissionService);
  private readonly catalogosApi = inject(CatalogosApiService);
  private readonly solicitudesApi = inject(SolicitudesApiService);
  private readonly solicitudesFacade = inject(SolicitudesFacadeService);
  private readonly trasladosApi = inject(TrasladosApiService);

  readonly heading = NOMBRE_DOCUMENTO;
  readonly breadcrumbs: BreadcrumbItem[] = buildProcessBreadcrumbs(PROCESS_ID, PROCESS_ROUTE, NOMBRE_DOCUMENTO);
  readonly minCaracteresTexto = MIN_CARACTERES_TEXTO_LIBRE;
  readonly abrev = ABREVIATURAS;
  readonly formatoImporte = formatoImporte;

  /** Movimiento interno del traslado (RN-1047): automático y no editable. */
  readonly movimientoInterno = computed((): SummaryCardField[] => {
    const t = this.tipoMovimiento();
    if (!t) return [];
    const m = MOVIMIENTO_INTERNO[t];
    return [
      { label: 'Código', value: m.codigo, compact: true },
      { label: 'Denominación', value: m.denominacion },
      { label: 'Naturaleza del movimiento', value: m.naturaleza, compact: true },
      { label: 'Sigla', value: m.sigla, compact: true },
    ];
  });

  // ── Tipo de traslado (propuesta 2026-12-26): Traslado o Devolución; define el movimiento interno. ──
  readonly tipoMovimiento = signal<TipoMovimiento | ''>('');
  readonly nombreTipoMovimiento = computed(() => {
    const t = this.tipoMovimiento();
    return t ? NOMBRE_TIPO_MOVIMIENTO[t] : '';
  });
  readonly opcionesTipoMovimiento: TextFieldOption[] = [
    { label: NOMBRE_TIPO_MOVIMIENTO.traslado, value: 'traslado' },
    { label: NOMBRE_TIPO_MOVIMIENTO.devolucion, value: 'devolucion' },
  ];
  /** Cambia al cancelar: vuelve a crear el combo para que muestre el tipo anterior. */
  readonly claveTipoMovimiento = signal(0);

  /**
   * La primera vez desbloquea las secciones y carga los valores por defecto (cuenta en soles, período en curso y «Por
   * cuenta de registro de destino»). Cambiarlo con cuentas cargadas pide confirmación.
   */
  elegirTipoMovimiento(evento: string | number | string[]): void {
    const valor = this.asTexto(evento) as TipoMovimiento;
    const anterior = this.tipoMovimiento();
    if (!valor || valor === anterior) return;
    if (anterior && this.principales().length > 0) {
      this.cambioPendiente.set({ tipo: 'movimiento', movimiento: valor });
      return;
    }
    this.tipoMovimiento.set(valor);
    if (anterior) return;
    if (!this.forma()) this.forma.set('destino');
    if (!this.periodo()) this.periodo.set(periodoActual());
    if (!this.cuentaBancaria()) this.elegirCuenta(CUENTA_SOLES);
  }

  /** Período AAAA-MM: un documento nuevo toma el mes en curso al elegir el tipo de traslado; uno grabado conserva el suyo. */
  readonly periodo = signal('');
  readonly anioMes = computed(() => anioMesDePeriodo(this.periodo(), this.solicitud()?.createdAt ?? ''));
  /** Período editable: el año se escribe (2026-12-28) y el mes se elige; vienen con el año y el mes en curso. */
  readonly opcionesMesPeriodo: TextFieldOption[] = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'].map((m, i) => ({ label: m, value: String(i + 1) }));
  readonly anioPeriodo = computed(() => this.periodo().split('-')[0]);
  readonly errorAnio = computed(() => (this.tipoMovimiento() && !PATRON_ANIO.test(this.anioPeriodo()) ? ERROR_ANIO : ''));
  readonly mesPeriodo = computed(() => String(Number(this.periodo().split('-')[1]) || ''));
  cambiarPeriodo(anio: string | number | string[] | null, mes: string | number | string[] | null): void {
    const a = anio === null ? this.anioPeriodo() : String(Array.isArray(anio) ? anio[0] ?? '' : anio);
    const m = mes === null ? this.mesPeriodo() : String(Array.isArray(mes) ? mes[0] ?? '' : mes);
    // Un año a medio escribir conserva el mes; la verificación exige el período completo.
    this.periodo.set(a || m ? `${a}-${m ? m.padStart(2, '0') : ''}` : '');
  }

  /** Ayuda de «Traslado entre cuentas de registro» (Figma, nodo 1006:31948). */
  readonly ayudaTrasladoAbierta = signal(false);

  /** TTR01 (RN-1045): 01 por origen (1 a 1, 1 a N) y 02 por destino (1 a 1, N a 1). N a N no existe. */
  readonly opcionesForma: RadioOption[] = [
    // Destino primero (2026-12-18): es la opción que viene marcada al elegir la cuenta bancaria.
    { value: 'destino', label: NOMBRE_TIPO_TRASLADO.destino, description: 'Varias cuentas de origen entregan a una sola cuenta de destino.' },
    { value: 'origen', label: NOMBRE_TIPO_TRASLADO.origen, description: 'Una cuenta de origen entrega a una o varias cuentas de destino.' },
  ];
  readonly nombreTipo = computed(() => (this.forma() ? NOMBRE_TIPO_TRASLADO[this.forma() as TipoTraslado] : '--'));

  private solicitudId: string | null = null;
  private tiposDocumento: TipoDocumentoResponse[] = [];

  // ── Estado del documento ──────────────────────────────────────────
  /** Última respuesta del backend: de ella salen el estado, el formulario, el historial y la trazabilidad. */
  private readonly solicitud = signal<SolicitudResponse | null>(null);
  readonly estado = computed(() => (this.solicitud()?.estado ?? 'NUEVO').toUpperCase());
  readonly editando = signal(false);
  readonly cargando = signal(false);
  readonly saving = signal(false);

  readonly headerRole = computed<'creator' | 'approver'>(() => (this.permissions.currentRole() === 'approver' ? 'approver' : 'creator'));
  /** Visualizador de documentos: ve el documento sin ninguna acción. */
  /** Solo consulta: visualizador, documento de otra entidad o aprobador que no es de la DGTP. */
  readonly visualizador = computed(() =>
    soloConsulta(this.permissions.currentRole(), this.currentUser.user(), this.solicitud()?.entidadCreadora?.id),
  );
  readonly elaborado = computed(() => this.estado() !== 'NUEVO');
  readonly soloLectura = computed(() => this.elaborado() && !this.editando());
  readonly puedeVerificar = computed(() => ['ELABORADO', 'OBSERVADO'].includes(this.estado()));
  readonly numeroDocumento = computed(() => this.solicitud()?.numero ?? '');

  readonly headerState = computed<SolicitudeHeaderState>(() => {
    if (this.editando()) return 'edit';
    switch (this.estado()) {
      case 'PROCESADO': return 'processed';
      case 'APROBADO': return 'approved';
      case 'OBSERVADO': return 'observed';
      case 'RECHAZADO': return 'rejected';
      case 'VERIFICADO': return 'verified';
      case 'ELIMINADO': return 'deleted';
      case 'ELABORADO': return 'elaborated';
      default: return 'new';
    }
  });

  readonly estadoDocumento = computed<FlowStatus>(() => {
    const etiquetas: Record<string, FlowStatus> = {
      PROCESADO: ESTADO.PROCESADO,
      APROBADO: ESTADO.APROBADO,
      OBSERVADO: ESTADO.OBSERVADO,
      RECHAZADO: ESTADO.RECHAZADO,
      VERIFICADO: ESTADO.VERIFICADO,
      ELIMINADO: ESTADO.ELIMINADO,
    };
    return etiquetas[this.estado()] ?? ESTADO.ELABORADO;
  });

  // ── Cabecera de la solicitud ──────────────────────────────────────
  readonly camposEntidad = computed<SolicitudeInfoField[]>(() => [
    { label: 'Fecha', value: fechaElaboracion(this.solicitud()?.historialEstados) },
    { label: 'Ente rector', value: 'DIRECCIÓN GENERAL DEL TESORO PÚBLICO' },
    // Entidad: solo si la crea una entidad; en los documentos de la DGTP basta el ente rector.
    ...entidadDeCabecera(this.solicitud()?.entidadCreadora, this.currentUser.user(), this.solicitud()?.ueCreadora),
  ]);

  // ── Cuenta bancaria ───────────────────────────────────────────────
  readonly cuentaBancaria = signal('');
  readonly cuentaElegida = computed(() => cuentaPorNumero(this.cuentaBancaria()));
  readonly datosCuenta = computed((): SummaryCardField[] => {
    const c = this.cuentaElegida();
    if (!c) return [];
    return [
      { label: 'Número de cuenta', value: c.numero },
      { label: 'Denominación', value: c.denominacion },
      { label: 'Moneda', value: c.moneda },
      { label: 'Entidad', value: entidadPorCodigo(c.entidadCodigo)?.denominacion ?? '--' },
    ];
  });

  readonly panelCuentaAbierto = signal(false);
  readonly busquedaCuenta = signal('');
  readonly cuentaTemporal = signal<string | null>(null);
  readonly columnasCuenta: SelectionColumn<FilaCuentaBancaria>[] = [
    { key: 'numero', label: 'Número de cuenta', widthClass: 'w-[220px]' },
    // Denominación y entidad financiera, los datos largos, con el mismo ancho (como en Autorizaciones).
    { key: 'denominacion', label: 'Denominación', widthClass: 'w-[35%]' },
    { key: 'moneda', label: 'Moneda', widthClass: 'w-[100px]' },
    { key: 'entidad', label: 'Entidad financiera', widthClass: 'w-[35%]' },
  ];
  /** La cuenta en soles («MEF - DGTP - CUT») primero: es la que tiene las cuentas de registros de demostración. */
  // Solo las cuentas bancarias con cuentas de registro que admite el traslado: soles y dólares del BCRP (2026-12-29).
  private readonly filasCuenta: FilaCuentaBancaria[] = CUENTAS_BANCARIAS.filter((c) => cuentasRegistroDe(c.numero).some((r) => cuentaPermitidaEnTraslado(r.idCorrelativo))).sort((a, b) => Number(b.numero === CUENTA_DEMOSTRACION) - Number(a.numero === CUENTA_DEMOSTRACION)).map((c) => ({
    numero: c.numero,
    denominacion: c.denominacion,
    moneda: c.moneda,
    entidad: entidadPorCodigo(c.entidadCodigo)?.denominacion ?? '--',
  }));
  readonly cuentasFiltradas = computed(() => filtrar(this.filasCuenta, this.busquedaCuenta()));

  // ── Cuentas de registro ───────────────────────────────────────────
  /** Selección al abrir el panel, para saber si al aceptar se agregó o se cambió algo. */
  private libretasTemporalesIniciales: string[] = [];
  /** Texto del snackbar cuando no es uno de los avisos de flujo. */
  readonly avisoMensaje = signal('');

  /** Snackbar al aceptar el panel: solo se agregaron cuentas, o hubo cambios (alguna se quitó). */
  private avisarLista(conCambios: boolean): void {
    this.avisoMensaje.set(conCambios ? 'Se agregaron los cambios a la lista.' : 'Se agregó a la lista correctamente.');
    this.aviso.set('custom');
    this.avisoAbierto.set(true);
  }

  /** Cuentas de registro de la cuenta elegida, con su saldo disponible de hoy. */
  readonly libretas = signal<LibretaSaldo[]>([]);
  readonly cargandoLibretas = signal(false);
  /**
   * Cuentas por ID con el saldo a mostrar y validar. En un documento Aprobado el saldo ya se movió: se muestra el de
   * antes de aplicarlo (si no, el débito se restaría dos veces y saldría un «Saldo insuficiente» falso).
   */
  /**
   * Estado del documento cuando se cargaron los saldos. Solo si ya estaba Aprobado traen el movimiento aplicado; si se
   * aprobó con la pantalla abierta, los saldos son de antes y no hay que descontarlo (2026-12-16: el destino salía
   * restado y el origen sumado). Al aprobar se vuelven a pedir.
   */
  private readonly estadoLibretas = signal<string | null>(null);
  private readonly recargarAlAprobar = effect(() => {
    const estado = this.estado();
    const cargado = this.estadoLibretas();
    if (estado === 'APROBADO' && cargado && cargado !== 'APROBADO') untracked(() => this.cargarLibretas(this.cuentaBancaria()));
  });
  private readonly libretaPorId = computed(() => {
    // Con registro, el saldo de cada cuenta justo antes del traslado, como en el detalle: sin los movimientos posteriores.
    const previos = this.saldosRegistro();
    if (previos && this.registroTraslado()) {
      return new Map(this.libretas().map((l) => [l.idCorrelativo, { ...l, saldoDisponible: previos.get(l.idCorrelativo) ?? l.saldoDisponible }]));
    }
    const movimientos = this.estado() === 'APROBADO' && this.estadoLibretas() === 'APROBADO' ? this.solicitud()?.detalleTraslado?.movimientos ?? [] : [];
    const libretas = movimientos.length ? conSaldoPrevio(this.libretas(), movimientos) : this.libretas();
    return new Map(libretas.map((l) => [l.idCorrelativo, l]));
  });

  // «Por cuenta de registro de destino» se marca al elegir el tipo de traslado (2026-12-26).
  readonly forma = signal<FormaSeleccion | ''>('');
  readonly textos = computed(() => TEXTOS[this.forma() || 'destino']);
  /** Cuentas elegidas primero (orígenes o destinos según la forma), en el orden en que se agregaron. */
  readonly principales = signal<string[]>([]);
  /** Pares origen → destino; el importe es lo que se escribe en la fila de la cuenta asignada. */
  readonly asignaciones = signal<AsignacionTraslado[]>([]);
  /** Sin la cuenta principal, la otra subsección se ve bloqueada. */
  readonly mensajeSecundariasBloqueadas = computed(() => {
    const [principal, otras] = this.forma() === 'destino' ? ['destino', 'origen'] : ['origen', 'destino'];
    return this.soloLectura() ? `No se agregaron cuentas de ${otras}.` : `Seleccione primero la cuenta de ${principal}.`;
  });


  /**
   * Fuente de financiamiento en el traslado (filtros del panel de origen y columnas FF/SUB FF y Concepto): apagada de
   * momento por pedido del usuario (2026-11-27). Con `true` vuelve todo como estaba.
   */
  readonly mostrarFuenteFinanciamiento = false;

  /** Origen: la cuenta de registro con su Concepto y su FF/SUB FF (por los que se filtra), y su saldo. */
  private readonly columnasOrigen: SelectionColumn<LibretaSaldo>[] = (<SelectionColumn<LibretaSaldo>[]>[
    { key: 'idCorrelativo', label: ABREVIATURAS.idCorrelativo.abreviatura, widthClass: 'w-[100px]', group: 'Cuenta de registro' },
    { key: 'numero', label: 'Número', widthClass: 'w-[300px]', group: 'Cuenta de registro' },
    { key: 'descripcion', label: 'Descripción', widthClass: 'w-[300px]', group: 'Cuenta de registro' },
    {
      key: 'fuenteFinanciamiento',
      label: ABREVIATURAS.fuenteFinanciamiento.abreviatura,
      headerTooltip: ABREVIATURAS.fuenteFinanciamiento.termino,
      widthClass: 'w-[110px]',
      group: 'Cuenta de registro',
      render: (l) => codigoFuente(l.idCorrelativo),
      tooltip: (l) => textoFuenteSubfuente(l.idCorrelativo),
    },
    { key: 'concepto', label: 'Concepto', widthClass: 'w-[220px]', group: 'Cuenta de registro', render: (l) => nombreConcepto(l.idCorrelativo) },
    // Primero la cuenta de registro y luego el beneficiario (2026-12-18).
    { key: 'codigoBeneficiario', label: 'Código', widthClass: 'w-[90px]', group: 'Beneficiario', render: (l) => beneficiarioRecaudacion(l.idCorrelativo)?.enteCodigo ?? codigoBeneficiario(l.idCorrelativo) },
    { key: 'entidad', label: 'Descripción', widthClass: 'w-[280px]', group: 'Beneficiario', render: (l) => descripcionBeneficiario(l.idCorrelativo) },
    // Saldo en la moneda de la cuenta; si no se obtiene, «no disponible» (nunca 0).
    { key: 'saldoDisponible', label: ABREVIATURAS.importeCuenta.abreviatura, widthClass: 'w-[170px]', cellClass: 'text-right', group: 'Saldo', render: (l) => (Number.isFinite(l.saldoDisponible) ? formatoImporte(l.saldoDisponible) : 'no disponible') },
  ]).filter((c) => this.mostrarFuenteFinanciamiento || (c.key !== 'fuenteFinanciamiento' && c.key !== 'concepto'));
  /** Destino: las mismas columnas que el origen, sin el Clasificador Institucional (solo se usa para filtrar). */
  private readonly columnasDestino: SelectionColumn<LibretaSaldo>[] = this.columnasOrigen.map((c) =>
    c.key === 'saldoDisponible' ? { ...c, stickyRight: true } : c,
  );

  /** Panel de cuentas de registro: para elegir las principales, o las asignadas a una principal. */
  readonly panelLibretas = signal<{ para: 'principal' } | { para: 'secundaria'; principal: string } | null>(null);
  readonly busquedaLibreta = signal('');
  readonly libretasTemporales = signal<string[]>([]);
  /**
   * El panel elige orígenes o destinos según la modalidad: con «origen» las principales son orígenes; con «destino»,
   * las secundarias. Los orígenes se filtran por fuente de financiamiento; los destinos, por clasificador y ubicación.
   */
  readonly panelEsOrigen = computed(() => {
    const panel = this.panelLibretas();
    return !!panel && (panel.para === 'principal') === (this.forma() !== 'destino');
  });
  /** Origen y destino usan las mismas columnas: Clasificador Institucional, cuenta de registro e Imp. M. Cuenta fija. */
  readonly columnasLibreta = this.columnasDestino;
  readonly filtrosLibreta = signal<FiltrosCuenta>(FILTROS_VACIOS);
  readonly filtrosEnEdicion = signal<FiltrosCuenta>(FILTROS_VACIOS);
  /** Entidades elegidas en el filtro (selección múltiple). */
  readonly entidadesElegidas = computed(() => valoresFiltro(this.filtrosEnEdicion().beneficiario));
  /** Opciones de cada filtro según las cuentas de la cuenta bancaria y lo ya elegido (concepto: solo el nombre). */
  readonly opcionesFiltros = computed(() => {
    const ids = this.idsElegibles();
    const f = this.filtrosEnEdicion();
    return {
      fuente: opcionesFiltro(ids, f, 'fuente'),
      subfuente: opcionesFiltro(ids, f, 'subfuente'),
      concepto: opcionesFiltro(ids, f, 'concepto').map((o) => ({ ...o, label: String(o.value).split(' - ').slice(1).join(' - ') })),
      grupo: opcionesFiltro(ids, f, 'grupo'),
      subgrupo: opcionesFiltro(ids, f, 'subgrupo'),
      area: opcionesFiltro(ids, f, 'area'),
      departamento: opcionesFiltro(ids, f, 'departamento'),
      provincia: opcionesFiltro(ids, f, 'provincia'),
      distrito: opcionesFiltro(ids, f, 'distrito'),
      // Entidad: solo las que tienen cuentas con los demás filtros elegidos (ninguna opción deja la tabla vacía).
      beneficiario: opcionesFiltro(ids.filter((id) => cumpleFiltros(id, { ...f, beneficiario: '', descripcionFuente: '', descripcionEntidad: '' })), f, 'beneficiario'),
    };
  });
  /** Cuentas que el panel puede ofrecer: las de la cuenta bancaria menos las que ya cumplen el otro papel. */
  private readonly idsElegibles = computed(() => {
    const bloqueadas = new Set(this.libretasBloqueadas());
    return this.libretas().map((l) => l.idCorrelativo).filter((id) => !bloqueadas.has(id));
  });
  /** Ids de todas las filtradas del panel (todas las páginas): para «Seleccionar las N cuentas de registro». */
  readonly idsLibretasFiltradas = computed(() => this.libretasFiltradas().map((l) => l.idCorrelativo));
  readonly libretasFiltradas = computed(() => {
    const f = this.filtrosLibreta();
    return filtrar(this.libretas(), this.busquedaLibreta()).filter((l) => cumpleFiltros(l.idCorrelativo, f, l.descripcion));
  });
  readonly paginaLibretas = signal(1);
  readonly filasLibretas = signal(FILAS_POR_PAGINA);
  readonly totalPaginasLibretas = computed(() => Math.max(1, Math.ceil(this.libretasFiltradas().length / this.filasLibretas())));
  /** Columna ordenada en la cabecera del panel de cuentas de registros. */
  readonly ordenLibretas = signal<OrdenTabla | null>(null);
  readonly libretasPagina = computed(() => {
    const desde = (Math.min(this.paginaLibretas(), this.totalPaginasLibretas()) - 1) * this.filasLibretas();
    // El orden de la cabecera se aplica a todas las filtradas, antes de paginar.
    return ordenarSegunColumnas(this.libretasFiltradas(), this.columnasLibreta, this.ordenLibretas()).slice(desde, desde + this.filasLibretas());
  });
  readonly tituloPanelLibretas = computed(() => (this.panelLibretas()?.para === 'principal' ? this.textos().panelPrincipales : this.textos().panelSecundarias));
  /**
   * Una cuenta es origen o destino, no las dos: en cada panel se bloquean las que ya cumplen el otro papel. En el de
   * origen se bloquean además las que no tienen saldo (2026-12-29).
   */
  readonly libretasBloqueadas = computed(() => {
    const panel = this.panelLibretas();
    if (!panel) return [];
    const otroPapel = panel.para === 'principal' ? this.asignaciones().map((a) => this.secundariaDe(a)) : this.principales();
    const sinFondos = this.panelEsOrigen() ? origenesSinSaldo(this.libretas(), this.asignaciones().map((a) => a.origen).concat(this.forma() === 'origen' ? this.principales() : [])) : [];
    return [...new Set([...otroPapel, ...sinFondos])];
  });
  /** Ninguna cuenta de registro de la cuenta bancaria tiene saldo: no hay origen posible y no se eligen cuentas. */
  readonly cuentaSinSaldo = computed(() =>
    !this.soloLectura() && !!this.cuentaElegida() && !this.cargandoLibretas() && this.libretas().length > 0 && this.libretas().every(sinSaldo));
  /** En el panel de origen no queda ninguna cuenta con saldo por elegir (p. ej. la única ya es destino). */
  readonly sinOrigenesPorElegir = computed(() => {
    if (!this.panelEsOrigen()) return false;
    const bloqueadas = new Set(this.libretasBloqueadas());
    return this.libretas().length > 0 && this.libretas().every((l) => bloqueadas.has(l.idCorrelativo));
  });

  /** Lo que se graba: pares con importe y su resumen por cuenta. */
  private readonly asignacionesConImporte = computed(() => this.asignaciones().filter((a) => a.importe > 0));
  readonly movimientos = computed(() => movimientosDe(this.asignacionesConImporte()));
  readonly totalDebitos = computed(() => sumar(this.movimientos(), 'Débito'));

  /**
   * Indicadores de la cuenta principal, como en Asignación (2026-12-17): con una sola cuenta principal, contar cuentas
   * no aporta. Por origen: saldo, lo que se traslada y lo que le queda. Por destino: saldo, lo que recibe y cómo queda.
   */
  /**
   * Cabecera de cada tarjeta (2026-12-18, reemplaza a los indicadores): saldo actual de la cuenta principal y saldo final
   * tras el traslado. Por origen se resta lo que entrega; por destino se suma lo que recibe.
   */
  saldosTarjeta(saldo: number, filas: { importe: number }[], total: number) {
    const moneda = SIMBOLO[this.cuentaElegida()?.moneda ?? 'PEN'] ?? '';
    // Procesamiento rechazado: el importe no se movió (2026-12-29).
    const signo = this.registroTraslado()?.procesamiento === 'Rechazado' ? 0 : this.forma() === 'destino' ? 1 : -1;
    const final = redondear(saldo + signo * total);
    const saldoNacional = this.nacional(saldo);
    const importeNacional = this.totalNacional(filas);
    const soles = (valor: number) => `S/ ${formatoImporte(valor)}`;
    return {
      actual: `${moneda} ${formatoImporte(saldo)}`,
      importe: importeConSigno(moneda, total, signo),
      final: `${moneda} ${formatoImporte(final)}`,
      negativo: final < 0,
      nacional: this.enDolares()
        ? { actual: soles(saldoNacional), importe: importeConSigno('S/', importeNacional, signo), final: soles(redondear(saldoNacional + signo * importeNacional)) }
        : null,
    };
  }

  /** Moneda nacional (2026-12-30): solo con cuenta en dólares y solo referencial; en soles sería el mismo monto. */
  readonly enDolares = computed(() => this.cuentaElegida()?.moneda === 'USD');
  private readonly cambio = computed(() => (this.enDolares() ? tipoCambioDeDocumento(this.fechaElaborado()) : 1));
  nacional(valor: number): number {
    return redondear(valor * this.cambio());
  }
  /** Suma de las filas ya convertidas, para que cuadre con lo que se ve. */
  totalNacional(filas: { importe: number }[]): number {
    return redondear(filas.reduce((t, f) => t + this.nacional(f.importe), 0));
  }

  /** Una tarjeta por cuenta principal, con sus cuentas asignadas. */
  readonly tarjetas = computed(() => {
    const libretas = this.libretaPorId();
    const asignaciones = this.asignaciones();
    return this.principales().map((id) => {
      const filas = asignaciones
        .filter((a) => this.principalDe(a) === id)
        .map((a) => ({ id: this.secundariaDe(a), libreta: libretas.get(this.secundariaDe(a)), importe: a.importe }));
      return { id, libreta: libretas.get(id), filas, total: redondear(filas.reduce((t, f) => t + f.importe, 0)) };
    });
  });

  readonly motivo = signal('');
  /** Errores de la verificación (los del sistema o los que devolvió el backend al aprobar). */
  readonly errores = signal<ErrorTraslado[]>([]);
  readonly panelErroresAbierto = signal(false);

  private readonly datosTraslado = computed((): TrasladoDatos => ({
    cuentaBancaria: this.cuentaBancaria(),
    movimientos: this.movimientos(),
    asignaciones: this.asignacionesConImporte(),
    tipoMovimiento: this.tipoMovimiento() || null,
    forma: this.forma() || undefined,
    periodo: this.periodo().trim() || undefined,
  }));

  // Grabar solo con cambios: la foto se toma al pulsar Editar; sin foto (documento nuevo) se asume que hay cambios.
  private readonly fotoEdicion = signal<string | null>(null);
  private readonly fotoActual = computed(() => crearSnapshotFormulario({ traslado: this.datosTraslado(), motivo: this.motivo().trim() }));
  private readonly hayCambios = computed(() => hayCambiosRespectoAlSnapshot(this.fotoEdicion(), this.fotoActual()));
  /** Foto del documento nuevo sin datos: si el formulario cambia, hay datos sin grabar. */
  private fotoNueva = '';
  /** Bloquea la navegación mientras se crea o edita y, al salir con datos sin grabar, pregunta «¿Cancelar documento?». */
  readonly salida = new SalidaProtegida(
    () => !this.soloLectura(),
    () => !this.soloLectura() && ((this.estado() === 'NUEVO' ? this.fotoActual() !== this.fotoNueva : this.hayCambios())),
  );

  /** Para grabar basta la cuenta y al menos un par con importe: las reglas se revisan al verificar. El motivo es
   *  opcional; si se escribe, con el mínimo de caracteres. */
  /**
   * Regla transversal (2026-12-17): Grabar guarda lo que haya desde que se elige el tipo de traslado (con cambios al
   * editar); Verificar, habilitado siempre en Elaborado u Observado, valida todo lo que falte o sea inconsistente.
   */
  private readonly datosMinimos = computed(() => !!this.tipoMovimiento() && !!this.cuentaElegida());
  readonly motivoNoGrabar = computed(() =>
    this.datosMinimos() ? null : this.tipoMovimiento() ? 'Seleccione la cuenta bancaria.' : 'Seleccione el tipo de traslado.');

  readonly verificarDeshabilitado = computed(() => this.cargando() || this.saving() || !this.puedeVerificar());

  readonly formValido = computed(() => !this.soloLectura() && this.datosMinimos() && this.hayCambios());

  // ── Historial y trazabilidad (del historial de estados) ───────────
  private readonly fuentesHistorial = computed<HistorialSource[]>(() =>
    (this.solicitud()?.historialEstados ?? []).map((h) => ({
      estadoBackend: h.estadoNuevo,
      fechaISO: h.createdAt,
      comentario: h.comentario,
      usuario: h.creador ? `${h.creador.nombres} ${h.creador.apellidoPaterno} ${h.creador.apellidoMaterno}`.trim() : '',
      rol: h.perfil?.cfgPerfil?.rol?.nombre ?? '',
    })),
  );
  readonly historial = computed(() => buildHistoryEntries(this.fuentesHistorial()));
  /** MFD V2 v1.9: el documento observado vuelve a Elaborado; el último paso del historial es OBSERVADO → ELABORADO. */
  readonly devueltoPorObservacion = computed(() => {
    const historial = this.solicitud()?.historialEstados ?? [];
    return this.estado() === 'ELABORADO' && historial[historial.length - 1]?.estadoAnterior === 'OBSERVADO';
  });
  /** En Elaborado devuelto por observación, se sigue mostrando el motivo de la observación al Creador. */
  readonly comentarioActual = computed(() =>
    buildCurrentComment(this.devueltoPorObservacion() ? 'OBSERVADO' : this.estado(), this.fuentesHistorial()));

  readonly trazabilidad = computed<ActionTrackerSummary[]>(() => {
    const historial = this.solicitud()?.historialEstados ?? [];
    // La última vez que pasó por cada estado (tras observar y subsanar, cuenta la verificación nueva).
    // Tras una observación el ciclo se reinicia (2026-12-18): Verificado, Validado, Aprobado y Rechazado solo cuentan si
    // ocurrieron después de la última observación; las firmas anteriores quedan en el historial.
    const corte = historial.map((h) => h.estadoNuevo).lastIndexOf('OBSERVADO');
    const ultimo = (estado: string) =>
      [...(estado === 'ELABORADO' ? historial : historial.slice(corte + 1))].reverse().find((h) => h.estadoNuevo === estado);
    const quien = (estado: string, label: string): ActionTrackerSummary => {
      const h = ultimo(estado);
      const nombre = h?.creador ? `${h.creador.nombres} ${h.creador.apellidoPaterno} ${h.creador.apellidoMaterno}`.trim() : '';
      return { label, actionBy: nombre.toUpperCase(), date: h ? formatFechaHora(h.createdAt) : '' };
    };
    // La trazabilidad muestra las firmas del flujo: observar no es una firma (queda en el historial), así que el último
    // paso es siempre la aprobación, vacía hasta que ocurra; solo un rechazo la reemplaza.
    const tercero = this.estado() === 'RECHAZADO' ? quien('RECHAZADO', 'Rechazado por') : quien('APROBADO', 'Aprobado por');
    return [quien('ELABORADO', 'Elaborado por'), quien('VERIFICADO', 'Verificado por'), tercero];
  });

  // ── Modales y avisos ──────────────────────────────────────────────
  readonly modalGrabar = signal(false);
  readonly modalVerificar = signal(false);
  readonly modalEliminar = signal(false);
  readonly modalAprobar = signal(false);
  readonly modalObservar = signal(false);
  readonly modalRechazar = signal(false);
  readonly comentario = signal('');
  readonly motivoRechazo = signal('');
  readonly motivosRechazo = [...MOTIVOS_RECHAZO];
  readonly avisoAbierto = signal(false);
  readonly aviso = signal<SnackbarVariant>('creation-elaborated');

  ngOnInit(): void {
    this.catalogosApi.listarTiposDocumento().subscribe((tipos) => (this.tiposDocumento = tipos));
    const id = this.route.snapshot.paramMap.get('id');
    if (id) this.cargar(id);

    if (!id) {
      // «Traslado» viene elegido (2026-12-28), con sus valores por defecto, que no cuentan como cambios por grabar.
      this.elegirTipoMovimiento('traslado');
      this.fotoNueva = this.fotoActual();
    }

    const estadoNavegacion = history.state as { fromSave?: boolean } | null;
    // Tras el primer grabado basta el aviso: sin «¿Desea continuar?» (definición del usuario 2026-12-17).
    if (estadoNavegacion?.fromSave) this.mostrarAviso('creation-elaborated');
  }

  // ── Cuenta bancaria ───────────────────────────────────────────────
  abrirPanelCuenta(): void {
    this.busquedaCuenta.set('');
    this.cuentaTemporal.set(this.cuentaBancaria() || null);
    this.panelCuentaAbierto.set(true);
  }

  aceptarCuenta(ids: string[]): void {
    this.panelCuentaAbierto.set(false);
    const numero = ids[0] ?? '';
    // Otra cuenta con cuentas de registro ya cargadas: primero se confirma, porque se pierden (2026-12-30).
    if (numero !== this.cuentaBancaria() && this.principales().length > 0) this.cambioPendiente.set({ tipo: 'cuenta', numero });
    else this.elegirCuenta(numero);
  }

  /** Otra cuenta bancaria (o ninguna): se cargan sus cuentas de registro y se descarta lo armado con la anterior. */
  elegirCuenta(numero: string): void {
    if (numero === this.cuentaBancaria()) return;
    this.cuentaBancaria.set(numero);
    this.limpiarTraslado();
    this.cargarLibretas(numero);
  }

  /** Cambiar la modalidad empieza de nuevo: los pares se arman distinto. Con cuentas cargadas, primero se confirma. */
  elegirForma(valor: string): void {
    if (valor === this.forma()) return;
    if (this.principales().length > 0) {
      this.cambioPendiente.set({ tipo: 'forma', forma: valor as FormaSeleccion });
      return;
    }
    this.forma.set(valor as FormaSeleccion);
    this.limpiarTraslado();
  }

  /** X de la cuenta bancaria: con cuentas cargadas, primero se confirma porque se pierden. */
  pedirQuitarCuenta(): void {
    if (this.principales().length > 0) this.cambioPendiente.set({ tipo: 'cuenta', numero: '' });
    else this.elegirCuenta('');
  }

  /** Cambio de tipo de traslado, de modalidad o de cuenta bancaria que espera confirmación (se pierde lo cargado). */
  readonly cambioPendiente = signal<{ tipo: 'movimiento'; movimiento: TipoMovimiento } | { tipo: 'forma'; forma: FormaSeleccion } | { tipo: 'cuenta'; numero: string } | null>(null);
  readonly tituloCambio = computed(() => {
    const cambio = this.cambioPendiente();
    if (cambio?.tipo === 'cuenta') return cambio.numero ? '¿Cambiar la cuenta bancaria?' : '¿Quitar la cuenta bancaria?';
    return cambio?.tipo === 'movimiento' ? '¿Cambiar el tipo de traslado?' : '¿Cambiar la modalidad?';
  });
  /** En la cuenta bancaria los botones dicen lo que hacen. */
  readonly botonesCambio = computed(() => {
    const cambio = this.cambioPendiente();
    if (cambio?.tipo !== 'cuenta') return { cancelar: 'Cancelar', confirmar: 'Aceptar' };
    return cambio.numero ? { cancelar: 'Mantener cuenta actual', confirmar: 'Cambiar cuenta' } : { cancelar: 'Mantener cuenta', confirmar: 'Quitar cuenta' };
  });
  /** Cambia al cancelar: vuelve a crear el grupo de radios para que quede marcada la opción anterior. */
  readonly claveRadioForma = signal(0);

  /** Qué se pierde, con las cantidades reales: cuentas principales, sus asignadas e importes. */
  readonly descripcionCambio = computed(() => {
    const principales = this.principales().length;
    const asignadas = this.asignaciones().length;
    const porOrigen = this.forma() !== 'destino';
    if (this.cambioPendiente()?.tipo === 'cuenta') {
      return descripcionPerderCuentas({
        ladoPrincipal: porOrigen ? 'origen' : 'destino',
        principales,
        lista: asignadas,
        cuentaActual: this.cuentaElegida()?.denominacion ?? '',
        seConserva: 'El tipo de traslado, el período y el motivo',
      });
    }
    const ladoP = porOrigen ? 'origen' : 'destino';
    const ladoA = porOrigen ? 'destino' : 'origen';
    const p = principales === 1 ? `la cuenta de ${ladoP}` : `las ${principales} cuentas de ${ladoP}`;
    const a = asignadas === 1 ? `su cuenta de ${ladoA}` : `sus ${asignadas} cuentas de ${ladoA}`;
    const detalle = asignadas > 0 ? `${p} y ${a}, con sus importes` : p;
    return `Se quitarán ${detalle}.
Esta acción no se puede deshacer.`;
  });

  cancelarCambio(): void {
    if (this.cambioPendiente()?.tipo === 'forma') this.claveRadioForma.update((n) => n + 1);
    if (this.cambioPendiente()?.tipo === 'movimiento') this.claveTipoMovimiento.update((n) => n + 1);
    this.cambioPendiente.set(null);
  }

  confirmarCambio(): void {
    const cambio = this.cambioPendiente();
    this.cambioPendiente.set(null);
    if (!cambio) return;
    if (cambio.tipo === 'cuenta') {
      this.elegirCuenta(cambio.numero);
      return;
    }
    if (cambio.tipo === 'movimiento') this.tipoMovimiento.set(cambio.movimiento);
    else this.forma.set(cambio.forma);
    this.limpiarTraslado();
  }

  // ── Cuentas de registro ───────────────────────────────────────────
  private reiniciarPanelLibretas(): void {
    this.busquedaLibreta.set('');
    this.ordenLibretas.set(null);
    this.filtrosLibreta.set(FILTROS_VACIOS);
    this.filtrosEnEdicion.set(FILTROS_VACIOS);
    this.paginaLibretas.set(1);
  }

  buscarLibreta(texto: string): void {
    this.busquedaLibreta.set(texto);
    this.paginaLibretas.set(1);
  }

  cambiarFilasLibretas(filas: number): void {
    this.filasLibretas.set(filas);
    this.paginaLibretas.set(1);
  }

  /** Un campo del panel «Filtros»: Fuente, Grupo, Departamento y Provincia limpian lo que depende de ellos. */
  editarFiltro(campo: keyof FiltrosCuenta, evento: string | number | string[]): void {
    // La Entidad es de selección múltiple: sus valores se guardan unidos.
    const valor = Array.isArray(evento) ? (campo === 'beneficiario' ? evento.join(SEPARADOR_FILTRO) : evento[0] ?? '') : String(evento ?? '');
    this.filtrosEnEdicion.update((f) => ({ ...f, [campo]: valor, ...Object.fromEntries((DEPENDIENTES[campo] ?? []).map((d) => [d, ''])) }));
    // Las entidades elegidas que se quedaron sin cuentas con el cambio (otro Grupo o Sub grupo) se quitan.
    const elegidas = valoresFiltro(this.filtrosEnEdicion().beneficiario);
    const vigentes = elegidas.filter((v) => this.opcionesFiltros().beneficiario.some((o) => o.value === v));
    if (vigentes.length !== elegidas.length) {
      this.filtrosEnEdicion.update((f) => ({ ...f, beneficiario: vigentes.join(SEPARADOR_FILTRO) }));
    }
  }

  /** Opciones del filtro rápido de Entidad: las que tienen cuentas con los filtros aplicados; nombre arriba y código debajo. */
  readonly opcionesEntidadRapida = computed((): FilterPillOption[] =>
    opcionesFiltro(this.idsElegibles(), this.filtrosLibreta(), 'beneficiario').map((o) => {
      const [codigo, ...nombre] = String(o.value).split(' - ');
      return { value: String(o.value), label: nombre.join(' - ') || String(o.value), descripcion: nombre.length ? codigo : undefined };
    }),
  );

  /** Filtro rápido: una sola entidad, se aplica al instante (también queda en el formulario del embudo). */
  elegirEntidadRapida(valor: string): void {
    this.filtrosLibreta.update((f) => ({ ...f, beneficiario: valor ?? '' }));
    this.filtrosEnEdicion.update((f) => ({ ...f, beneficiario: valor ?? '' }));
    this.paginaLibretas.set(1);
  }

  aplicarFiltrosLibreta(): void {
    this.filtrosLibreta.set(this.filtrosEnEdicion());
    this.paginaLibretas.set(1);
  }

  /** Etiquetas de los filtros aplicados, bajo el buscador del panel. */
  // La Entidad ya se ve en su filtro rápido: no se repite como etiqueta (2026-12-18).
  readonly etiquetasFiltrosLibreta = computed(() => etiquetasDeFiltros({ ...this.filtrosLibreta(), beneficiario: '' }));

  /** × de una etiqueta: quita ese filtro (y los que dependen de él) de lo aplicado y del formulario. */
  quitarFiltroLibreta(campo: string): void {
    const clave = campo as keyof FiltrosCuenta;
    this.filtrosLibreta.update((f) => quitarFiltro(f, clave));
    this.filtrosEnEdicion.set(this.filtrosLibreta());
    this.paginaLibretas.set(1);
  }

  /** «Limpiar todos» de las etiquetas: quita todos los filtros aplicados; el buscador sigue igual. */
  quitarTodosLosFiltrosLibreta(): void {
    this.filtrosLibreta.set(FILTROS_VACIOS);
    this.filtrosEnEdicion.set(FILTROS_VACIOS);
    this.paginaLibretas.set(1);
  }

  limpiarFiltrosLibreta(): void {
    this.filtrosEnEdicion.set(FILTROS_VACIOS);
  }

  abrirPanelPrincipales(): void {
    this.reiniciarPanelLibretas();
    this.libretasTemporales.set([...this.principales()]);
    this.libretasTemporalesIniciales = [...this.principales()];
    this.panelLibretas.set({ para: 'principal' });
  }

  abrirPanelSecundarias(principal: string): void {
    this.reiniciarPanelLibretas();
    this.libretasTemporales.set(this.asignaciones().filter((a) => this.principalDe(a) === principal).map((a) => this.secundariaDe(a)));
    this.libretasTemporalesIniciales = [...this.libretasTemporales()];
    this.panelLibretas.set({ para: 'secundaria', principal });
  }

  /** Aceptar el panel: agrega las nuevas, quita las desmarcadas (con sus pares) y conserva los importes escritos. */
  aceptarLibretas(ids: string[]): void {
    const panel = this.panelLibretas();
    this.panelLibretas.set(null);
    if (!panel) return;
    const antes = [...this.libretasTemporalesIniciales];
    const agregadas = ids.filter((id) => !antes.includes(id)).length;
    const quitadas = antes.filter((id) => !ids.includes(id)).length;
    if (agregadas || quitadas) this.avisarLista(quitadas > 0);
    if (panel.para === 'principal') {
      const nuevas = ids.filter((id) => !this.principales().includes(id));
      this.principales.update((p) => [...p.filter((id) => ids.includes(id)), ...nuevas]);
      this.asignaciones.update((a) => a.filter((x) => ids.includes(this.principalDe(x))));
      return;
    }
    const { principal } = panel;
    this.asignaciones.update((lista) => {
      const actuales = lista.filter((a) => this.principalDe(a) === principal);
      const conservadas = actuales.filter((a) => ids.includes(this.secundariaDe(a)));
      const nuevas = ids
        .filter((id) => !actuales.some((a) => this.secundariaDe(a) === id))
        .map((id) => this.par(principal, id, 0));
      return [...lista.filter((a) => this.principalDe(a) !== principal), ...conservadas, ...nuevas];
    });
  }

  /**
   * Quitar con confirmación (Figma 23997:111454, «¿Borrar item(s)?»): una cuenta de la tarjeta cuando ya tiene cuentas
   * asociadas, que se van con ella, y una fila cuando ya tiene importe. Sin nada que perder, se quita directo.
   */
  readonly quitarPendiente = signal<{ principal: string; secundaria?: string; seleccion?: boolean } | null>(null);

  /** Columnas de la tabla que se pueden ocultar (2026-12-30); en dólares, también los montos en moneda nacional. */
  readonly columnas = new ColumnasVisibles(() => [
    { key: 'saldo', label: ABREVIATURAS.saldoCuenta.termino },
    ...(this.enDolares()
      ? [
          { key: 'saldoNacional', label: 'Saldo en moneda nacional' },
          { key: 'importeNacional', label: `${this.textos().importeSecundariaTermino} en moneda nacional` },
        ]
      : []),
  ]);
  /** Búsqueda de la tabla de cada tarjeta, por ID, descripción o número (sin tildes ni mayúsculas). */
  private readonly busquedas = signal<Readonly<Record<string, string>>>({});
  busquedaDe(principal: string): string {
    return this.busquedas()[principal] ?? '';
  }
  buscarEn(principal: string, texto: string): void {
    this.busquedas.update((b) => ({ ...b, [principal]: texto }));
  }
  filasEncontradas<T extends { id: string; libreta?: LibretaSaldo }>(principal: string, filas: T[]): T[] {
    const normalizar = (x: string): string => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = normalizar(this.busquedaDe(principal).trim());
    return q ? filas.filter((f) => normalizar(`${f.id} ${f.libreta?.descripcion ?? ''} ${f.libreta?.numero ?? ''}`).includes(q)) : filas;
  }
  todasMarcadas(principal: string, filas: { id: string }[]): boolean {
    return filas.length > 0 && filas.every((f) => this.estaMarcada(principal, f.id));
  }

  // ── Quitar cuentas asociadas en bloque, por tarjeta: la casilla de la cabecera marca todas las de esa tarjeta ──
  private readonly marcadas = signal<ReadonlySet<string>>(new Set());
  private clave = (principal: string, secundaria: string): string => `${principal}|${secundaria}`;
  /** Marcadas de una tarjeta que siguen en ella. */
  marcadasDe(principal: string): string[] {
    return this.asignaciones()
      .filter((x) => this.principalDe(x) === principal && this.marcadas().has(this.clave(principal, this.secundariaDe(x))))
      .map((x) => this.secundariaDe(x));
  }
  estaMarcada(principal: string, secundaria: string): boolean {
    return this.marcadas().has(this.clave(principal, secundaria));
  }
  marcar(principal: string, secundaria: string, marcado: boolean): void {
    this.marcadas.update((s) => { const n = new Set(s); const k = this.clave(principal, secundaria); if (marcado) n.add(k); else n.delete(k); return n; });
  }
  marcarTodas(principal: string, secundarias: string[], marcado: boolean): void {
    this.marcadas.update((s) => { const n = new Set(s); secundarias.forEach((x) => (marcado ? n.add(this.clave(principal, x)) : n.delete(this.clave(principal, x)))); return n; });
  }
  readonly idFila = (f: { id: string }): string => f.id;
  limpiarMarcadas(principal: string): void {
    this.marcadas.update((s) => new Set([...s].filter((k) => !k.startsWith(`${principal}|`))));
  }
  /** Siempre con confirmación: es una acción masiva. */
  quitarMarcadas(principal: string): void {
    if (this.marcadasDe(principal).length) this.quitarPendiente.set({ principal, seleccion: true });
  }
  readonly descripcionQuitar = computed(() => {
    const q = this.quitarPendiente();
    if (q?.seleccion) {
      const n = this.marcadasDe(q.principal).length;
      return `Se quitarán ${n} ${n === 1 ? 'cuenta asociada' : 'cuentas asociadas'} de ${q.principal} con sus importes.`;
    }
    if (q && !q.secundaria) {
      const n = this.asignaciones().filter((x) => this.principalDe(x) === q.principal).length;
      return `Se quitará la cuenta ${q.principal} y con ella ${n} ${n === 1 ? 'cuenta asociada' : 'cuentas asociadas'} con sus importes.`;
    }
    return 'Perderá todos los datos ingresados en los ítem(s) seleccionados.';
  });

  quitarPrincipal(id: string): void {
    if (this.asignaciones().some((x) => this.principalDe(x) === id)) this.quitarPendiente.set({ principal: id });
    else this.principales.update((p) => p.filter((x) => x !== id));
  }

  quitarSecundaria(principal: string, secundaria: string): void {
    const conImporte = this.asignaciones().some((x) => this.principalDe(x) === principal && this.secundariaDe(x) === secundaria && x.importe > 0);
    if (conImporte) this.quitarPendiente.set({ principal, secundaria });
    else this.borrarSecundaria(principal, secundaria);
  }

  confirmarQuitar(): void {
    const q = this.quitarPendiente();
    this.quitarPendiente.set(null);
    if (!q) return;
    if (q.seleccion) {
      const quitar = new Set(this.marcadasDe(q.principal));
      this.asignaciones.update((a) => a.filter((x) => !(this.principalDe(x) === q.principal && quitar.has(this.secundariaDe(x)))));
      this.limpiarMarcadas(q.principal);
      return;
    }
    if (q.secundaria) {
      this.borrarSecundaria(q.principal, q.secundaria);
      return;
    }
    this.principales.update((p) => p.filter((x) => x !== q.principal));
    this.asignaciones.update((a) => a.filter((x) => this.principalDe(x) !== q.principal));
  }

  private borrarSecundaria(principal: string, secundaria: string): void {
    this.asignaciones.update((a) => a.filter((x) => !(this.principalDe(x) === principal && this.secundariaDe(x) === secundaria)));
  }

  cambiarImporte(principal: string, secundaria: string, valor: string | number | string[]): void {
    const importe = redondear(Number(String(valor).replace(/,/g, '')) || 0);
    this.asignaciones.update((a) => a.map((x) => (this.principalDe(x) === principal && this.secundariaDe(x) === secundaria ? { ...x, importe } : x)));
  }

  /**
   * «Supera el saldo»: lo que debita una cuenta de origen (sumando todos sus pares) pasa su saldo disponible. Sin el saldo
   * cargado (al abrir el documento llega después) no se evalúa: un saldo que aún no llegó no es un saldo 0.
   */
  excedeSaldo(idOrigen: string): boolean {
    const libreta = this.libretaPorId().get(idOrigen);
    if (this.cargandoLibretas() || !libreta) return false;
    const debito = this.movimientos().find((m) => m.naturaleza === 'Débito' && m.idCorrelativo === idOrigen)?.importe ?? 0;
    return debito > libreta.saldoDisponible;
  }

  /** Error del campo de importe: en «por origen» marca todas las filas de la tarjeta cuyo origen se excede; en
   *  «por destino», la fila cuya cuenta de origen (la asignada) no alcanza. El detalle va en `alertaSaldo`. */
  errorImporte(principal: string, secundaria: string): string {
    return this.excedeSaldo(this.origenDeFila(principal, secundaria)) ? 'Supera el saldo disponible.' : '';
  }

  /** Si algún importe de la tarjeta excede el saldo de su origen: pinta en rojo el monto de la cabecera. */
  tarjetaExcedida(principal: string, filas: readonly { id: string }[]): boolean {
    return filas.some((f) => this.excedeSaldo(this.origenDeFila(principal, f.id)));
  }

  /**
   * Detalle del error de una tarjeta (tooltip del ícono junto al importe): por origen, cuánto supera el importe a
   * trasladar al saldo; por destino, qué cuentas de origen de la tabla no alcanzan.
   */
  mensajeErrorTarjeta(principal: string, filas: readonly { id: string }[], total: number): string {
    if (this.forma() === 'destino') {
      const ids = filas.map((f) => f.id).filter((id) => this.excedeSaldo(id));
      return `Supera el saldo disponible de: ${ids.join(', ')}.`;
    }
    const saldo = this.libretaPorId().get(principal)?.saldoDisponible ?? 0;
    return `El importe a trasladar (${formatoImporte(total)}) supera el saldo disponible (${formatoImporte(saldo)}) en ${formatoImporte(redondear(total - saldo))}.`;
  }

  /** Cuentas de origen cuyo débito supera su saldo disponible, en el orden de las tarjetas. */
  readonly origenesExcedidos = computed(() => {
    const ids = new Set<string>();
    for (const t of this.tarjetas()) {
      for (const f of t.filas) {
        const origen = this.origenDeFila(t.id, f.id);
        if (this.excedeSaldo(origen)) ids.add(origen);
      }
    }
    return [...ids];
  });

  /** Texto de la alerta única de la sección, o vacío si todos los importes caben en el saldo de su origen. */
  /** Tarjetas con algún importe que supera el saldo de su origen: se marcan en rojo. */
  readonly tarjetasConError = computed(
    () => new Set(this.tarjetas().filter((t) => this.tarjetaExcedida(t.id, t.filas)).map((t) => t.id)),
    { equal: (a, b) => a.size === b.size && [...a].every((id) => b.has(id)) },
  );

  readonly alertaSaldo = computed(() => {
    const ids = this.origenesExcedidos();
    if (ids.length === 0) return '';
    const cuentas =
      ids.length === 1
        ? `de la cuenta de origen ${ids[0]}`
        : `de las cuentas de origen ${ids.slice(0, -1).join(', ')} y ${ids[ids.length - 1]}`;
    return `El importe a trasladar supera el saldo disponible ${cuentas}. Corrija los importes marcados.`;
  });

  /** El origen de una fila de la tarjeta: la principal en «por origen», la asignada en «por destino». */
  origenDeFila(principal: string, secundaria: string): string {
    return this.forma() === 'destino' ? secundaria : principal;
  }

  /** Tooltip del contador de la tarjeta: «2 cuentas de destino» (2026-12-18). */
  textoContador(n: number): string {
    return `${n} ${n === 1 ? 'cuenta' : 'cuentas'} de ${this.textos().singular}`;
  }

  cantidadAsignadas(n: number): string {
    return `${n} ${n === 1 ? this.textos().singular : this.textos().plural}`;
  }

  private principalDe(a: AsignacionTraslado): string {
    return this.forma() === 'destino' ? a.destino : a.origen;
  }

  private secundariaDe(a: AsignacionTraslado): string {
    return this.forma() === 'destino' ? a.origen : a.destino;
  }

  private par(principal: string, secundaria: string, importe: number): AsignacionTraslado {
    return this.forma() === 'destino' ? { origen: secundaria, destino: principal, importe } : { origen: principal, destino: secundaria, importe };
  }

  private limpiarTraslado(): void {
    this.principales.set([]);
    this.asignaciones.set([]);
  }

  /** Cancelar: con datos o cambios sin grabar, primero pregunta «¿Cancelar documento?». */
  regresar(): void {
    if (this.editando()) {
      void Promise.resolve(this.salida.confirmar()).then((descartar) => {
        if (!descartar) return;
        // Cancelar la edición vuelve a los datos grabados y libera el documento.
        this.editando.set(false);
        this.liberar();
        this.restaurarFormulario(this.solicitud());
      });
      return;
    }
    void this.router.navigate([PROCESS_ROUTE]);
  }

  /** Mensaje de concurrencia (RN-1039) cuando otro usuario tiene el documento en edición. */
  readonly avisoEnUso = signal('');

  /** Editar toma el documento (RN-1039): si otro usuario lo está editando, se avisa y no se entra a editar. */
  editar(): void {
    if (!this.solicitudId) return;
    this.avisoEnUso.set('');
    this.trasladosApi.bloquear(this.solicitudId).subscribe({
      next: () => {
        this.editando.set(true);
        this.avisoAbierto.set(false);
        this.fotoEdicion.set(this.fotoActual());
      },
      error: (e: HttpErrorResponse) => this.avisoEnUso.set(e.error?.message ?? 'El documento se encuentra en uso por otro usuario'),
    });
  }

  private liberar(): void {
    if (this.solicitudId) this.trasladosApi.desbloquear(this.solicitudId).subscribe();
  }

  // ── Grabar ────────────────────────────────────────────────────────
  onConfirmarGrabar(luegoVerificar = false): void {
    this.modalGrabar.set(false);
    const datos = this.datosTraslado();
    const guardarYElaborar = (id: string): Observable<unknown> =>
      this.trasladosApi.guardarDetalle(id, datos).pipe(
        switchMap(() => this.solicitudesApi.cambiarEstado(id, { estadoNuevo: 'ELABORADO' })),
      );

    this.saving.set(true);

    if (this.solicitudId) {
      const id = this.solicitudId;
      this.solicitudesApi.actualizar(id, { justificacion: this.motivo(), organoLinea: this.organo() })
        .pipe(switchMap(() => guardarYElaborar(id)))
        .subscribe({
          next: () => {
            this.editando.set(false);
            // Verificar desde edición: graba y luego verifica (con el panel de errores si algo falla).
            if (luegoVerificar) this.verificar();
            // «¿Desea continuar?» (RN-1043) solo al grabar por primera vez; al volver a grabar basta el aviso (2026-12-17).
            else { this.mostrarAviso('creation-elaborated'); this.cargar(id); }
          },
          error: () => this.cargar(id),
        });
      return;
    }

    const tipo = this.tiposDocumento.find((t) => t.codigo === CODIGO_DOCUMENTO);
    if (!tipo) { this.saving.set(false); return; }
    this.solicitudesFacade.crearSolicitud({
      tipoDocumentoId: tipo.id,
      tipoAccion: 'creacion',
      fechaRequerimiento: new Date().toISOString(),
      organoLinea: this.organo(),
      justificacion: this.motivo(),
      cuentas: [],
    }).pipe(
      switchMap((creada) => { this.solicitudId = creada.id; return guardarYElaborar(creada.id).pipe(map(() => creada.id)); }),
    ).subscribe({
      next: (id) => { this.saving.set(false); this.salida.permitirSalida(); void this.router.navigate([PROCESS_ROUTE, REQUEST_SEGMENT, id], { state: { fromSave: true } }); },
      error: () => {
        this.saving.set(false);
        if (this.solicitudId) { this.salida.permitirSalida(); void this.router.navigate([PROCESS_ROUTE, REQUEST_SEGMENT, this.solicitudId]); }
      },
    });
  }

  // ── Acciones de estado ────────────────────────────────────────────
  /** Verificar; en edición con cambios pendientes, primero los graba. */
  onConfirmarVerificar(): void {
    this.modalVerificar.set(false);
    if (this.editando() && this.hayCambios()) {
      this.onConfirmarGrabar(true);
      return;
    }
    this.editando.set(false);
    this.verificar();
  }

  /** El motivo es opcional; si se escribe, Verificar exige el mínimo de caracteres. */
  private errorMotivo(): ErrorTraslado[] {
    const texto = this.motivo().trim();
    return texto && !cumpleMinimoTextoLibre(texto)
      ? [{ campo: 'Motivo del traslado', valor: texto, motivo: `Escriba al menos ${MIN_CARACTERES_TEXTO_LIBRE} caracteres.`, regla: 'El texto libre tiene contenido real.' }]
      : [];
  }

  asTexto(v: string | number | string[]): string {
    return String(Array.isArray(v) ? v[0] ?? '' : v ?? '');
  }

  /** El sistema revisa todas las reglas de una vez; con errores, el documento sigue Elaborado y se abre el panel. */
  private verificar(): void {
    const errores = [...validarTraslado(this.datosTraslado(), this.libretas()), ...this.errorMotivo()];
    if (errores.length) {
      this.saving.set(false);
      if (this.solicitudId) this.cargar(this.solicitudId);
      this.mostrarErrores(errores);
      return;
    }
    this.accion((id) => this.solicitudesApi.cambiarEstado(id, { estadoNuevo: 'VERIFICADO' }), 'creation-verified');
  }

  onConfirmarEliminar(): void {
    this.modalEliminar.set(false);
    this.accion((id) => this.solicitudesApi.cambiarEstado(id, { estadoNuevo: 'ELIMINADO' }), 'creation-deleted');
  }

  abrirAprobar(): void { this.comentario.set(''); this.modalAprobar.set(true); }
  abrirObservar(): void { this.comentario.set(''); this.modalObservar.set(true); }
  abrirRechazar(): void { this.comentario.set(''); this.motivoRechazo.set(''); this.modalRechazar.set(true); }

  cerrarModalesAprobador(): void {
    this.modalAprobar.set(false);
    this.modalObservar.set(false);
    this.modalRechazar.set(false);
  }

  /** Aprobar: el sistema revalida el saldo, lo reserva y el documento queda Procesado. */
  onConfirmarAprobar(): void {
    this.modalAprobar.set(false);
    // Aviso simple: el resultado del Motor se notifica al Creador y se ve en la sección (2026-12-18).
    this.accion((id) => this.solicitudesFacade.aprobar(id), 'creation-approved');
  }

  onConfirmarObservar(): void {
    if (!this.comentario().trim()) return;
    this.modalObservar.set(false);
    this.accion((id) => this.solicitudesFacade.observar(id, this.comentario()), 'creation-observed');
  }

  onConfirmarRechazar(): void {
    if (!this.comentario().trim()) return;
    this.modalRechazar.set(false);
    this.accion((id) => this.solicitudesFacade.rechazar(id, this.comentario(), this.motivoRechazo() || undefined), 'creation-rejected');
  }

  /** Verificar, eliminar, aprobar, observar y rechazar: llamar, avisar y recargar. Con errores de reglas, el panel. */
  private accion(llamada: (id: string) => Observable<unknown>, aviso: SnackbarVariant): void {
    const id = this.solicitudId;
    if (!id) return;
    this.saving.set(true);
    llamada(id).subscribe({
      next: () => { this.mostrarAviso(aviso); this.cargar(id); },
      error: (e: HttpErrorResponse) => {
        const errores = (e?.error as { errores?: ErrorTraslado[] } | null)?.errores;
        if (errores?.length) this.mostrarErrores(errores);
        this.cargar(id);
      },
    });
  }

  private mostrarErrores(errores: ErrorTraslado[]): void {
    this.errores.set(errores);
    this.panelErroresAbierto.set(true);
  }

  private mostrarAviso(variante: SnackbarVariant): void {
    // El texto libre de un aviso anterior taparía el de esta acción.
    this.avisoMensaje.set('');
    this.aviso.set(variante);
    this.avisoAbierto.set(true);
  }

  private organo(): string {
    return (this.currentUser.user().unidad ?? this.currentUser.office ?? '').toUpperCase();
  }

  // ── Carga ─────────────────────────────────────────────────────────
  /**
   * Registro del traslado (se crea al aprobar): de él salen la fecha y el estado de procesamiento que el formulario
   * muestra al final de la sección (2026-12-16). Antes de aprobar no existe y la fila queda oculta.
   */
  readonly registroTraslado = signal<TrasladoRegistro | null>(null);
  /** Saldo de cada cuenta justo antes del traslado aprobado (2026-12-29); null mientras no hay registro. */
  private readonly saldosRegistro = signal<Map<string, number> | null>(null);
  private sondeoRegistro?: ReturnType<typeof setTimeout>;
  ngOnDestroy(): void {
    clearTimeout(this.sondeoRegistro);
  }
  private cargarRegistro(documentoId: string, estado: string, sondeo = false): void {
    clearTimeout(this.sondeoRegistro);
    if (!sondeo) { this.registroTraslado.set(null); this.saldosRegistro.set(null); }
    if (estado !== 'APROBADO' && estado !== 'RECHAZADO') return;
    this.trasladosApi.listarRegistros().subscribe({
      next: (rs) => {
        const r = rs.find((x) => x.documentoId === documentoId) ?? null;
        this.registroTraslado.set(r);
        if (r && !sondeo) {
          this.trasladosApi.saldosAntes(r.id).subscribe({
            next: (saldos) => { if (this.registroTraslado()?.id === r.id) this.saldosRegistro.set(new Map(saldos.map((x) => [x.idCorrelativo, x.saldoAntes]))); },
          });
        }
        // Mientras el Motor no responde (Pendiente o Registrado), se vuelve a consultar cada 2 s (2026-12-18).
        if (r && (r.procesamiento === 'Pendiente' || r.procesamiento === 'Registrado') && this.solicitudId === documentoId) {
          this.sondeoRegistro = setTimeout(() => this.cargarRegistro(documentoId, estado, true), 2000);
        }
      },
    });
  }
  /** Paso a Elaborado (ISO): fija la fecha del documento y su tipo de cambio. */
  readonly fechaElaborado = computed(() => this.solicitud()?.historialEstados?.find((h) => h.estadoNuevo === 'ELABORADO')?.createdAt ?? null);
  /** Fecha de traslado: cuándo el documento pasó por primera vez a Elaborado; antes de grabar, vacía (2026-12-28). */
  readonly fechaTraslado = computed(() => {
    const f = this.fechaElaborado();
    return f ? formatFechaHora(f).split(' ')[0] : '';
  });
  readonly ayudaSecuencia = 'La secuencia será asignada automáticamente por el sistema tras la aprobación del registro.';
  /** Fecha de procesamiento del Motor: vacía mientras está Pendiente o Registrado. */
  readonly fechaProcesamiento = computed(() => {
    const f = this.registroTraslado()?.solicitudProcesamiento?.fechaProcesamiento;
    return f ? formatFechaHora(f) : '—';
  });
  /** Motivo del Motor cuando rechaza el procesamiento. */
  readonly motivoRechazoProcesamiento = computed(() => {
    const r = this.registroTraslado();
    if (r?.procesamiento !== 'Rechazado') return '';
    const sp = r.solicitudProcesamiento;
    return [sp?.codigoError, sp?.descripcionError].filter(Boolean).join(' - ') || 'El Motor Automático no informó el motivo.';
  });
  tonoProcesamiento(estado: EstadoProcesamientoTraslado): StatusTagTone {
    return ({ Pendiente: 'warning', Registrado: 'default', Procesado: 'success', Rechazado: 'danger' } as const)[estado];
  }

  private cargar(id: string): void {
    this.cargando.set(true);
    this.solicitudesApi.obtenerDetalle(id).subscribe({
      next: (s) => {
        this.solicitudId = s.id;
        this.solicitud.set(s);
        this.editando.set(false);
        this.fotoEdicion.set(null);
        this.restaurarFormulario(s);
        this.cargando.set(false);
        this.saving.set(false);
        this.cargarRegistro(s.id, s.estado);
      },
      error: () => { this.cargando.set(false); this.saving.set(false); },
    });
  }

  private cargarLibretas(numero: string): void {
    if (!numero) { this.libretas.set([]); return; }
    this.cargandoLibretas.set(true);
    const estadoAlPedir = this.estado();
    this.trasladosApi.listarLibretas(numero).subscribe({
      // Solo las cuentas que admite el traslado: ID 1 a 81 en soles y las de dólares del BCRP.
      next: (libretas) => { this.libretas.set(libretas.filter((l) => cuentaPermitidaEnTraslado(l.idCorrelativo))); this.estadoLibretas.set(estadoAlPedir); this.cargandoLibretas.set(false); },
      error: () => this.cargandoLibretas.set(false),
    });
  }

  private restaurarFormulario(s: SolicitudResponse | null): void {
    const d = s?.detalleTraslado;
    const cuenta = d?.cuentaBancaria ?? '';
    if (cuenta !== this.cuentaBancaria() || !this.libretas().length) this.cargarLibretas(cuenta);
    this.cuentaBancaria.set(cuenta);
    const pares = asignacionesDe(d);
    // Sin forma grabada: «por destino» si hay un solo destino y varios orígenes; si no, «por origen».
    const destinos = new Set(pares.map((a) => a.destino));
    const forma: FormaSeleccion | '' = d?.forma ?? (!d ? '' : !pares.length ? 'destino' : destinos.size === 1 && pares.length > 1 ? 'destino' : 'origen');
    this.tipoMovimiento.set(d ? d.tipoMovimiento ?? 'traslado' : '');
    this.forma.set(forma);
    this.periodo.set(d?.periodo ?? '');
    this.asignaciones.set(pares);
    const principales = [...new Set(pares.map((a) => this.principalDe(a)))];
    this.principales.set(principales);
    this.motivo.set((s?.asuntoMotivo ?? '').replace(/^\[[^\]]*\]\s*/, ''));
  }
}

/** Filtra filas por cualquier texto de sus campos (sin distinguir mayúsculas). */
function filtrar<T extends object>(filas: T[], texto: string): T[] {
  const q = texto.trim().toLowerCase();
  if (!q) return filas;
  return filas.filter((f) => Object.values(f).some((v) => String(v).toLowerCase().includes(q)));
}

/**
 * Descripción del beneficiario en los paneles (su código, el del ente: «710»): la del ente, tal como viene en el poblado («SUNAT INGRESOS VARIOS»); las
 * cuentas generadas del demo no tienen ente y muestran la entidad.
 */
function descripcionBeneficiario(idCorrelativo: string): string {
  return beneficiarioRecaudacion(idCorrelativo)?.ente ?? nombreLegible(clasificacionDe(idCorrelativo).entidad);
}
