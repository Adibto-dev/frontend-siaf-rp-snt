import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { RadioComponent, type RadioOption } from '../../../../../shared/ui/radio/radio.component';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

import { CatalogosApiService, TipoDocumentoResponse } from '../../../../../core/api/catalogos-api.service';
import { SolicitudResponse, SolicitudesApiService } from '../../../../../core/api/solicitudes-api.service';
import { CurrentUserService } from '../../../../../core/auth/current-user.service';
import { PermissionService } from '../../../../../core/auth/permission.service';
import { ESTADO, MOTIVOS_RECHAZO } from '../../../../../core/models/documento.model';
import { ConSalidaProtegida, SalidaProtegida } from '../../../../../core/state/salida-protegida';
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
import { AlertComponent } from '../../../../../shared/ui/alert/alert.component';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { CollapsibleCardComponent } from '../../../../../shared/ui/collapsible-card/collapsible-card.component';
import { DocumentSummaryCardComponent } from '../../../../../shared/ui/document-summary-card/document-summary-card.component';
import { EmptySectionComponent } from '../../../../../shared/ui/empty-section/empty-section.component';
import { FlowStatus } from '../../../../../shared/ui/flow-status-tag/flow-status-tag.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { PopoverComponent } from '../../../../../shared/ui/popover/popover.component';
import { MessageBoxComponent } from '../../../../../shared/ui/message-box/message-box.component';
import { ModalComponent } from '../../../../../shared/ui/modal/modal.component';
import { SidePanelComponent } from '../../../../../shared/ui/side-panel/side-panel.component';
import { SnackbarVariant } from '../../../../../shared/ui/snackbar/snackbar.component';
import { SummaryCardComponent, type SummaryCardField } from '../../../../../shared/ui/summary-card/summary-card.component';
import { TextAreaControlComponent } from '../../../../../shared/ui/text-area-control/text-area-control.component';
import { TextFieldComponent, TextFieldOption } from '../../../../../shared/ui/text-field/text-field.component';
import { TooltipDirective } from '../../../../../shared/ui/tooltip/tooltip.directive';
import { ABREVIATURAS } from '../../../../../shared/utils/abreviaturas.util';
import { buildProcessBreadcrumbs } from '../../../../../shared/utils/breadcrumbs.util';
import { fechaElaboracion } from '../../../../../shared/utils/fecha.util';
import { crearSnapshotFormulario, hayCambiosRespectoAlSnapshot } from '../../../../../shared/utils/form-snapshot.util';
import { MIN_CARACTERES_TEXTO_LIBRE, cumpleMinimoTextoLibre } from '../../../../../shared/utils/texto-libre.util';
import { CUENTAS_BANCARIAS, CUENTA_DEMOSTRACION, conSaldoPrevio, cuentaPorNumero, entidadPorCodigo, formatoImporte, redondear } from '../../../saldos-iniciales/models/saldo-inicial.model';
import { TrasladosApiService } from '../../../traspasos-cuentas-registros/api/traslados-api.service';
import { AsignacionTraslado, ErrorTraslado, LibretaSaldo } from '../../../traspasos-cuentas-registros/models/traslado.model';
import { AsignacionesApiService } from '../../api/asignaciones-api.service';
import { AsignacionCargaMasivaComponent } from '../../components/asignacion-carga-masiva.component';
import { PROCESS_ID, PROCESS_ROUTE, REQUEST_SEGMENT } from '../../config/asignacion.rutas';
import {
  AsignacionDatos,
  CODIGO_DOCUMENTO,
  MESES,
  NOMBRE_DOCUMENTO,
  Periodicidad,
  TipoPeriodicidad,
  NOMBRE_PERIODICIDAD,
  ORDEN_PERIODICIDAD,
  SEMESTRES,
  pideMes,
  pideSemestre,
  movimientosAsignacion,
  validarAsignacion,
} from '../../models/asignacion.model';
import type { DestinoCargado } from '../../utils/asignacion-carga-masiva.util';
import { DEPENDIENTES, FILTROS_VACIOS, FiltrosCuenta, clasificacionDe, codigo, codigoFuente, nombreConcepto, partesRecurso, textoFuenteSubfuente, cumpleFiltros, opcionesFiltro, etiquetasDeFiltros, quitarFiltro, prefijoCuentaRegistro, SUBGRUPO_GOBIERNOS_LOCALES, FILTROS_MULTIPLES, SEPARADOR_FILTRO, valoresFiltro, codigoAnteriorDgtp } from '../../utils/clasificacion-cuentas.util';
import { CLASIFICADORES_INGRESO, ClasificadorIngreso, clasificadorIngresoPorCodigo } from '../../models/clasificador-ingresos.data';
import { FilterPillComponent, FilterPillOption } from '../../../../../shared/components/filter-pill/filter-pill.component';
import { FILAS_POR_PAGINA, PaginationComponent } from '../../../../../shared/components/pagination/pagination.component';
import { FormTableSearchComponent } from '../../../../../shared/components/form-table-search/form-table-search.component';
import { ENTIDAD_DGTP_ID, cuentaOculta, entidadDeCabecera, esUsuarioDgtp, soloConsulta } from '../../../../../shared/utils/entidad-cabecera.util';

const SIMBOLO: Record<string, string> = { PEN: 'S/', USD: 'US$' };
/** Año de trabajo del taller. */
const ANIO_ACTUAL = 2026;
const sinTildesDestino = (t: string): string => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

interface FilaCuentaBancaria {
  numero: string;
  denominacion: string;
  moneda: string;
  entidad: string;
}

/**
 * Solicitud de Asignación Financiera (RAFI), Figma 814:27120, 818:30461 y 819:33222.
 *
 * 1. Cuenta bancaria (panel de selección).
 * 2. Asignación financiera: periodicidad (Anual, Anual (adelanto), Semestral o Mensual), año y, según el tipo, mes
 *    (Mensual) o semestre (Semestral). Nada viene marcado y todo lo elige el usuario (también el Año en Mensual). Se
 *    habilitan al elegir la cuenta. Indicadores: saldo actual, total a asignar y saldo disponible.
 * 3. Una sola cuenta de origen (débito) y sus cuentas de destino (crédito) con el importe a asignar, a mano o por
 *    carga masiva desde Excel. Mismas reglas de saldo que el traslado.
 * 4. Motivo de la asignación (opcional).
 *
 * Flujo manual: Elaborado → Verificado → Aprobado o Rechazado; observar devuelve a Elaborado. Al aprobar, el saldo se mueve.
 */
/** Mes en curso (1-12), marcado al crear el documento. */

@Component({
  selector: 'siaf-asignacion-request',
  standalone: true,
  imports: [
    RadioComponent,
    NgTemplateOutlet,
    ActionTrackerComponent,
    FilterPillComponent,
    FormTableSearchComponent,
    PaginationComponent,
    AlertComponent,
    PopoverComponent,
    AsignacionCargaMasivaComponent,
    ButtonComponent,
    CollapsibleCardComponent,
    DetailHistoryTabsComponent,
    DocumentSummaryCardComponent,
    EmptySectionComponent,
    IconComponent,
    MessageBoxComponent,
    ModalComponent,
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
  ],
  templateUrl: './asignacion-request.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AsignacionRequestComponent implements OnInit, ConSalidaProtegida {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly currentUser = inject(CurrentUserService);
  private readonly permissions = inject(PermissionService);
  private readonly catalogosApi = inject(CatalogosApiService);
  private readonly solicitudesApi = inject(SolicitudesApiService);
  private readonly solicitudesFacade = inject(SolicitudesFacadeService);
  private readonly trasladosApi = inject(TrasladosApiService);
  private readonly asignacionesApi = inject(AsignacionesApiService);

  readonly heading = NOMBRE_DOCUMENTO;
  readonly breadcrumbs: BreadcrumbItem[] = buildProcessBreadcrumbs(PROCESS_ID, PROCESS_ROUTE, NOMBRE_DOCUMENTO);
  readonly minCaracteresTexto = MIN_CARACTERES_TEXTO_LIBRE;
  readonly abrev = ABREVIATURAS;
  readonly formatoImporte = formatoImporte;

  /** Movimiento interno de la asignación (catálogo fijo por ahora). */
  readonly movimientoInterno: SummaryCardField[] = [
    { label: 'Código', value: 'AF0001' },
    { label: 'Denominación', value: 'ASIGNACIÓN FINANCIERA' },
    { label: 'Naturaleza del movimiento', value: 'CRÉDITO / DÉBITO' },
    { label: 'Sigla', value: 'AF' },
  ];

  readonly opcionesPeriodicidad: TextFieldOption[] = ORDEN_PERIODICIDAD.map((t) => ({
    value: t,
    label: NOMBRE_PERIODICIDAD[t],
  }));
  /** Ayuda de «Periodicidad»: popover con cómo elegirla según el recurso (duda 40 abierta: sin ejemplos de recursos). */
  readonly ayudaPeriodicidadAbierta = signal(false);
  readonly opcionesSemestre: TextFieldOption[] = SEMESTRES.map((s, i) => ({ label: s, value: String(i + 1) }));
  readonly opcionesMes: TextFieldOption[] = MESES.map((m, i) => ({ label: m, value: String(i + 1) }));
  readonly opcionesAnio: TextFieldOption[] = [ANIO_ACTUAL - 1, ANIO_ACTUAL].map((a) => ({ label: String(a), value: String(a) }));

  private solicitudId: string | null = null;
  private tiposDocumento: TipoDocumentoResponse[] = [];

  // ── Estado del documento ──────────────────────────────────────────
  private readonly solicitud = signal<SolicitudResponse | null>(null);
  readonly estado = computed(() => (this.solicitud()?.estado ?? 'NUEVO').toUpperCase());
  readonly editando = signal(false);
  readonly cargando = signal(false);
  readonly saving = signal(false);

  readonly headerRole = computed<'creator' | 'approver'>(() => (this.permissions.currentRole() === 'approver' ? 'approver' : 'creator'));
  /** Validador de la DGTP: valida los formatos de las entidades y UE (permiso «document.validate»). */
  readonly esValidador = computed(() => this.permissions.can('document.validate'));
  /** Formato creado por una entidad: pasa por su validador antes de la DGTP. */
  readonly requiereValidacion = computed(() => {
    const creadora = this.solicitud()?.entidadCreadora?.id;
    return !!creadora && creadora !== ENTIDAD_DGTP_ID;
  });
  /**
   * El evaluador puede actuar sobre el documento: el validador, en los Verificados de su entidad; la DGTP, en los
   * Validados de una entidad o en los Verificados propios.
   */
  readonly puedeEvaluar = computed(() => {
    if (this.permissions.currentRole() !== 'approver') return false;
    if (this.esValidador()) {
      return this.estado() === 'VERIFICADO' && this.requiereValidacion();
    }
    return this.estado() === (this.requiereValidacion() ? 'VALIDADO' : 'VERIFICADO');
  });
  /** Solo consulta: visualizador, documento de otra entidad o aprobador que no puede evaluarlo. */
  readonly visualizador = computed(() =>
    // Quien evalúa (el validador o la DGTP con un formato Validado de una entidad) no es solo consulta, aunque el
    // formato sea de otra entidad.
    this.puedeEvaluar()
      ? false
      : this.esValidador()
        ? true
        : soloConsulta(this.permissions.currentRole(), this.currentUser.user(), this.solicitud()?.entidadCreadora?.id),
  );
  readonly elaborado = computed(() => this.estado() !== 'NUEVO');
  readonly soloLectura = computed(() => this.elaborado() && !this.editando());
  readonly puedeVerificar = computed(() => ['ELABORADO', 'OBSERVADO'].includes(this.estado()));
  readonly numeroDocumento = computed(() => this.solicitud()?.numero ?? '');

  readonly headerState = computed<SolicitudeHeaderState>(() => {
    if (this.editando()) return 'edit';
    // Evaluador: Aprobar (o Validar), Observar y Rechazar solo cuando le toca; si no, el documento es de consulta.
    if (this.headerRole() === 'approver' && ['VERIFICADO', 'VALIDADO'].includes(this.estado())) {
      return this.puedeEvaluar() ? 'verified' : 'elaborated';
    }
    switch (this.estado()) {
      case 'VALIDADO': return 'verified';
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
      APROBADO: ESTADO.APROBADO,
      OBSERVADO: ESTADO.OBSERVADO,
      RECHAZADO: ESTADO.RECHAZADO,
      VERIFICADO: ESTADO.VERIFICADO,
      VALIDADO: ESTADO.VALIDADO,
      ELIMINADO: ESTADO.ELIMINADO,
    };
    return etiquetas[this.estado()] ?? ESTADO.ELABORADO;
  });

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
      // Entidad y UE no ven el número completo: solo sus últimos dígitos.
      { label: 'Número de cuenta', value: this.esUsuarioEntidad() ? cuentaOculta(c.numero) : c.numero },
      { label: 'Denominación', value: c.denominacion },
      { label: 'Moneda', value: c.moneda },
      { label: 'Entidad', value: entidadPorCodigo(c.entidadCodigo)?.denominacion ?? '--' },
    ];
  });

  /**
   * Entidad y UE no eligen la cuenta bancaria: solo la moneda (2026-12-15). Cada moneda tiene una sola cuenta de la
   * DGTP. La tarjeta de la cuenta solo se ve con el documento aprobado, y con el número oculto.
   */
  readonly esUsuarioEntidad = computed(() => !esUsuarioDgtp(this.currentUser.user()));
  readonly opcionesMoneda: RadioOption[] = [
    { label: 'Soles', value: 'PEN' },
    { label: 'Dólares', value: 'USD' },
  ];
  /** Lo que marca el radio; al cancelar el cambio de moneda vuelve a la de la cuenta. */
  readonly monedaRadio = linkedSignal<string>(() => this.cuentaElegida()?.moneda ?? '');
  /**
   * Formato de entidad o UE (2026-12-15): solo cuentas de destino; el origen se agrega en otro flujo. Depende de quién
   * creó el documento (así el validador y el aprobador de la DGTP lo ven igual) y, al crearlo, del usuario.
   */
  readonly sinOrigen = computed(() => {
    // El Validador de la DGTP completa el origen; una vez completado, todos lo ven (2026-12-16).
    if (this.completaOrigen() || this.origenGuardado()) return false;
    const creadora = this.solicitud()?.entidadCreadora?.id;
    return creadora ? creadora !== ENTIDAD_DGTP_ID : this.esUsuarioEntidad();
  });
  /**
   * El Validador de la DGTP completa la cuenta de origen de un formato de entidad Verificado (2026-12-16). Solo edita el
   * origen: destinos, importes y periodicidad siguen en solo lectura. Se graba al validar.
   */
  readonly completaOrigen = computed(() => this.puedeEvaluar() && this.esValidador());
  /** El documento ya tiene su cuenta de origen grabada (lo completó el validador). */
  private readonly origenGuardado = computed(() =>
    !!this.solicitud()?.detalleAsignacion?.movimientos.some((m) => m.naturaleza === 'Débito'),
  );
  /** La sección de origen es de solo lectura salvo para el validador que la completa. */
  readonly origenSoloLectura = computed(() => this.soloLectura() && !this.completaOrigen());
  readonly verTarjetaCuenta = computed(() => !!this.cuentaElegida() && (!this.esUsuarioEntidad() || this.estado() === 'APROBADO'));
  private cuentaPendiente: string | null = null;

  elegirMoneda(moneda: string): void {
    this.monedaRadio.set(moneda);
    const numero = CUENTAS_BANCARIAS.find((c) => c.moneda === moneda)?.numero ?? '';
    if (numero === this.cuentaBancaria()) return;
    if (this.origen() || this.asignaciones().length) {
      // Con el origen o los destinos cargados se confirma, porque se pierde lo armado.
      this.cuentaPendiente = numero;
      this.quitarCuentaPendiente.set(true);
      return;
    }
    this.elegirCuenta(numero);
  }

  // ── Clasificador de ingresos (PROPUESTA) ─────────────────────────
  /** Varios clasificadores, sin importes (2026-12-15): al menos uno al verificar. Se ven en una tabla. */
  readonly clasificadoresIngreso = signal<string[]>([]);
  readonly clasificadoresElegidos = computed(() =>
    this.clasificadoresIngreso().map((c) => clasificadorIngresoPorCodigo(c)).filter((c): c is ClasificadorIngreso => !!c),
  );
  readonly panelClasificadorAbierto = signal(false);
  readonly busquedaClasificador = signal('');
  readonly clasificadoresTemporales = signal<string[]>([]);
  readonly columnasClasificador: SelectionColumn<ClasificadorIngreso>[] = [
    { key: 'codigo', label: 'Código', widthClass: 'w-[140px]' },
    { key: 'descripcion', label: 'Descripción' },
  ];
  /** Sin la Genérica en el panel (2026-12-10): se busca por código o descripción. */
  readonly clasificadoresFiltrados = computed(() => filtrar(CLASIFICADORES_INGRESO, this.busquedaClasificador()));
  abrirPanelClasificador(): void {
    this.busquedaClasificador.set('');
    this.clasificadoresTemporales.set(this.clasificadoresIngreso());
    this.panelClasificadorAbierto.set(true);
  }
  aceptarClasificador(ids: string[]): void {
    this.panelClasificadorAbierto.set(false);
    this.clasificadoresIngreso.set(ids);
  }
  quitarClasificador(codigo: string): void {
    this.clasificadoresIngreso.update((cs) => cs.filter((c) => c !== codigo));
  }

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
  /**
   * Primero la cuenta en soles («MEF - DGTP - CUT»), la que tiene todas las cuentas de registros de demostración; el resto
   * sigue el orden del catálogo. Se ordena aquí y no en `CUENTAS_BANCARIAS`, porque su posición arma los IDs.
   */
  private readonly filasCuenta: FilaCuentaBancaria[] = [...CUENTAS_BANCARIAS].sort((a, b) => Number(b.numero === CUENTA_DEMOSTRACION) - Number(a.numero === CUENTA_DEMOSTRACION)).map((c) => ({
    numero: c.numero,
    denominacion: c.denominacion,
    moneda: c.moneda,
    entidad: entidadPorCodigo(c.entidadCodigo)?.denominacion ?? '--',
  }));
  readonly cuentasFiltradas = computed(() => filtrar(this.filasCuenta, this.busquedaCuenta()));

  /** X de la cuenta bancaria: con el origen cargado, primero se confirma porque se pierde. */
  readonly quitarCuentaPendiente = signal(false);
  pedirQuitarCuenta(): void {
    if (this.origen() || this.asignaciones().length) this.quitarCuentaPendiente.set(true);
    else this.elegirCuenta('');
  }

  readonly descripcionQuitarCuenta = computed(() => {
    const n = this.asignaciones().length;
    if (this.sinOrigen()) {
      return `Se quitarán ${n === 1 ? 'la cuenta de destino, con su importe' : `las ${n} cuentas de destino, con sus importes`}.
Esta acción no se puede deshacer.`;
    }
    const destinos = n === 0 ? '' : n === 1 ? ' y su cuenta de destino, con su importe' : ` y sus ${n} cuentas de destino, con sus importes`;
    return `Se quitarán la cuenta de origen${destinos}.
Esta acción no se puede deshacer.`;
  });

  readonly tituloQuitarCuenta = computed(() => (this.esUsuarioEntidad() ? '¿Cambiar la moneda?' : '¿Quitar la cuenta bancaria?'));

  confirmarQuitarCuenta(): void {
    this.quitarCuentaPendiente.set(false);
    this.elegirCuenta(this.cuentaPendiente ?? '');
    this.cuentaPendiente = null;
  }

  cancelarQuitarCuenta(): void {
    this.quitarCuentaPendiente.set(false);
    this.cuentaPendiente = null;
    this.monedaRadio.set(this.cuentaElegida()?.moneda ?? '');
  }

  // ── Periodicidad ──────────────────────────────────────────────────
  /** Nada viene marcado: el usuario elige la periodicidad y sus campos (2026-12-10). */
  readonly tipoPeriodicidad = signal<TipoPeriodicidad | ''>('');
  /** La periodicidad se elige después de la cuenta bancaria (Figma 814:27120). */
  readonly periodicidadDeshabilitada = computed(() => this.soloLectura() || !this.cuentaElegida());
  readonly anio = signal<number | null>(null);
  /** Mensual: lo elige el usuario. */
  readonly mesAsignacion = signal<number | null>(null);
  /** Semestral: lo elige el usuario. */
  readonly semestre = signal<1 | 2 | null>(null);
  /** Mensual pide el mes; Semestral, el semestre; Anual y Anual (adelanto), solo el año. */
  readonly pideMes = computed(() => pideMes(this.tipoPeriodicidad()));
  readonly pideSemestre = computed(() => pideSemestre(this.tipoPeriodicidad()));
  /** La cuenta de origen se elige después de completar la Periodicidad (tipo, año y, si lo pide, mes o semestre). */
  readonly periodicidadCompleta = computed(() =>
    !!this.tipoPeriodicidad() && !!this.anio() && (!this.pideMes() || !!this.mesAsignacion()) && (!this.pideSemestre() || !!this.semestre()));
  readonly periodicidad = computed((): Periodicidad | null => {
    const tipo = this.tipoPeriodicidad();
    if (!tipo) return null;
    return {
      tipo,
      anio: this.anio() ?? 0,
      ...(pideMes(tipo) && this.mesAsignacion() ? { mesAsignacion: this.mesAsignacion()! } : {}),
      ...(pideSemestre(tipo) && this.semestre() ? { semestre: this.semestre()! } : {}),
    };
  });

  // ── Cuentas de registro ───────────────────────────────────────────
  readonly avisoMensaje = signal('');
  /** Nombre del archivo del aviso «se ha descargado» (en negrita). */
  readonly avisoArchivo = signal('');

  /** Carga masiva: la plantilla se descargó y el panel se cerró; el archivo se sube al volver a abrirlo. */
  avisarPlantilla(nombre: string): void {
    this.avisoMensaje.set('');
    this.avisoArchivo.set(nombre);
    this.aviso.set('file-downloaded');
    this.avisoAbierto.set(true);
  }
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
    const movimientos = this.estado() === 'APROBADO' && this.estadoLibretas() === 'APROBADO' ? this.solicitud()?.detalleAsignacion?.movimientos ?? [] : [];
    const libretas = movimientos.length ? conSaldoPrevio(this.libretas(), movimientos) : this.libretas();
    return new Map(libretas.map((l) => [l.idCorrelativo, l]));
  });

  /** La única cuenta de origen. */
  readonly origen = signal('');
  /** Destinos con su importe (el origen de cada par es siempre `origen`). */
  readonly asignaciones = signal<AsignacionTraslado[]>([]);
  readonly tarjetaAbierta = signal(true);

  /** Fuente de financiamiento (FF/SUB FF): fuente y subfuente concatenadas («5.18»); los nombres completos, en el tooltip. */
  private readonly columnasFuente: SelectionColumn<LibretaSaldo>[] = [
    {
      key: 'fuenteFinanciamiento',
      label: ABREVIATURAS.fuenteFinanciamiento.abreviatura,
      headerTooltip: ABREVIATURAS.fuenteFinanciamiento.termino,
      widthClass: 'w-[90px]',
      group: 'Cuenta de registro',
      render: (l) => codigoFuente(l.idCorrelativo),
      tooltip: (l) => textoFuenteSubfuente(l.idCorrelativo),
    },
    { key: 'concepto', label: 'Concepto', widthClass: 'w-[220px]', group: 'Cuenta de registro', render: (l) => nombreConcepto(l.idCorrelativo) },
  ];

  /** Cuenta de registro (ID, número y descripción) y, al final del grupo, su FF/SUB FF. */
  private readonly columnasCuentaRegistro: SelectionColumn<LibretaSaldo>[] = [
    { key: 'idCorrelativo', label: ABREVIATURAS.idCorrelativo.abreviatura, widthClass: 'w-[100px]', group: 'Cuenta de registro' },
    { key: 'numero', label: 'Número', widthClass: 'w-[300px]', group: 'Cuenta de registro' },
    { key: 'descripcion', label: 'Descripción', widthClass: 'w-[300px]', group: 'Cuenta de registro' },
    ...this.columnasFuente,
    { key: 'saldoDisponible', label: ABREVIATURAS.importeCuenta.abreviatura, widthClass: 'w-[170px]', cellClass: 'text-right', group: 'Saldo', render: (l) => formatoImporte(l.saldoDisponible) },
  ];

  /** Destino: la cuenta de registro (con su FF/SUB FF), el Clasificador Institucional del titular y, fijo a la derecha, el saldo. */
  readonly columnasLibretaDestino: SelectionColumn<LibretaSaldo>[] = [
    ...this.columnasCuentaRegistro.filter((c) => c.key !== 'saldoDisponible'),
    { key: 'grupo', label: 'Grupo', widthClass: 'w-[80px]', group: 'Clasificador institucional', render: (l) => codigo(clasificacionDe(l.idCorrelativo).grupo), tooltip: (l) => clasificacionDe(l.idCorrelativo).grupo },
    { key: 'subgrupo', label: 'Sub grupo', widthClass: 'w-[100px]', group: 'Clasificador institucional', render: (l) => codigo(clasificacionDe(l.idCorrelativo).subgrupo), tooltip: (l) => clasificacionDe(l.idCorrelativo).subgrupo },
    { key: 'entidad', label: 'Descripción', widthClass: 'w-[280px]', group: 'Clasificador institucional', render: (l) => clasificacionDe(l.idCorrelativo).entidad },
    ...this.columnasCuentaRegistro.filter((c) => c.key === 'saldoDisponible').map((c) => ({ ...c, stickyRight: true })),
  ];

  /** Origen: las columnas de destinos sin FF/SUB FF ni Concepto (las cuentas de origen no tienen fuente); se filtra por Grupo y Sub grupo. */
  readonly columnasLibreta: SelectionColumn<LibretaSaldo>[] = this.columnasLibretaDestino.filter((c) => c.key !== 'fuenteFinanciamiento' && c.key !== 'concepto');
  /** Clasificador Institucional de una cuenta, para la tabla de destinos. */
  readonly clasificacion = clasificacionDe;
  readonly codigo = codigo;
  readonly codigoFuente = codigoFuente;
  readonly textoFuenteSubfuente = textoFuenteSubfuente;
  readonly nombreConcepto = nombreConcepto;
  /** La ubicación geográfica solo se filtra en gobiernos locales. */

  readonly panelLibretas = signal<'origen' | 'destino' | null>(null);
  readonly busquedaLibreta = signal('');
  readonly libretasTemporales = signal<string[]>([]);
  private libretasTemporalesIniciales: string[] = [];
  /** Filtros aplicados (Figma 789:67652) y los que se editan en el panel antes de Aplicar. */
  readonly filtrosLibreta = signal<FiltrosCuenta>(FILTROS_VACIOS);
  readonly filtrosEnEdicion = signal<FiltrosCuenta>(FILTROS_VACIOS);
  /** Opciones de cada filtro según las cuentas del panel y lo ya elegido. */
  /**
   * Cuentas del panel: en destinos, todas menos la de origen. PROPUESTA (definición del usuario 03/12/2026): el destino
   * ya no se limita a la Fuente y Sub fuente del origen; se filtra con Fuente, Sub fuente y Concepto como el origen.
   */
  private readonly libretasPanel = computed(() =>
    this.panelLibretas() === 'destino'
      ? this.libretas().filter((l) => l.idCorrelativo !== this.origen())
      : // Origen: solo las cuentas sin Fuente de financiamiento (las de las entidades). Definición del usuario 03/12/2026.
        this.libretas().filter((l) => !clasificacionDe(l.idCorrelativo).fuente),
  );
  /**
   * Concepto en los destinos: solo si el origen no tiene concepto y hay destinos compatibles que sí lo tienen (deuda
   * técnica de la duda 66). Si no, todos los destinos comparten el recurso del origen, ya dicho en la nota del panel y en
   * la tarjeta del origen.
   */
  readonly mostrarConceptoDestino = computed(() => this.libretasPanel().some((l) => !!clasificacionDe(l.idCorrelativo).concepto));
  /** Columnas del panel de destinos: con FF/SUB FF y con Concepto cuando alguna cuenta lo tiene. */
  readonly columnasPanelDestino = computed(() =>
    // Entidad y UE (2026-12-16): sin el saldo; no lo ven en la tabla de destinos elegidos.
    this.columnasLibretaDestino.filter((c) => (c.key !== 'concepto' || this.mostrarConceptoDestino()) && !(this.sinOrigen() && c.key === 'saldoDisponible')),
  );
  readonly opcionesFiltros = computed(() => {
    const ids = this.libretasPanel().map((l) => l.idCorrelativo);
    const f = this.filtrosEnEdicion();
    return {
      fuente: opcionesFiltro(ids, f, 'fuente'),
      subfuente: opcionesFiltro(ids, f, 'subfuente'),
      // Concepto: solo el nombre en la lista (el valor sigue siendo «1 - Canon Minero»), en el orden del código.
      concepto: opcionesFiltro(ids, f, 'concepto').map((o) => ({ ...o, label: String(o.value).split(' - ').slice(1).join(' - ') })),
      grupo: opcionesFiltro(ids, f, 'grupo'),
      subgrupo: opcionesFiltro(ids, f, 'subgrupo'),
      area: opcionesFiltro(ids, f, 'area'),
      departamento: opcionesFiltro(ids, f, 'departamento'),
      provincia: opcionesFiltro(ids, f, 'provincia'),
      distrito: opcionesFiltro(ids, f, 'distrito'),
    };
  });
  // ── Filtros rápidos del panel de origen: Entidad y Unidad ejecutora (siaf-filter-pill) ──
  /** Entidad (pliego, 4 dígitos) y UE (3 dígitos): segmentos 2 y 3 del número de la cuenta de registro. */
  private segmento = (id: string, i: number): string => prefijoCuentaRegistro(id).split(' ')[i] ?? '';
  /** La ubicación geográfica del panel de destinos solo se filtra en gobiernos locales. */
  readonly subgrupoGobiernosLocales = SUBGRUPO_GOBIERNOS_LOCALES;
  readonly entidadRapida = signal('');
  readonly ueRapida = signal('');
  /**
   * Cuentas del panel que cumplen los filtros rápidos, menos el indicado: cada lista muestra solo los valores que tienen
   * cuentas con los otros filtros aplicados (con la UE elegida, Entidad y Cód. anterior se reducen a los de esa UE).
   * El buscador no acota las opciones.
   */
  private cuentasSegunRapidos(excluir: 'entidad' | 'ue' | 'codigo'): LibretaSaldo[] {
    const ent = excluir === 'entidad' ? '' : this.entidadRapida();
    const ue = excluir === 'ue' ? '' : this.ueRapida();
    const cod = excluir === 'codigo' ? '' : this.codigoAnteriorRapido();
    return this.libretasPanel().filter((l) =>
      (!ent || this.segmento(l.idCorrelativo, 1) === ent) &&
      (!ue || this.segmento(l.idCorrelativo, 2) === ue) &&
      (!cod || (cod === AsignacionRequestComponent.SIN_CODIGO ? !codigoAnteriorDgtp(l.idCorrelativo) : codigoAnteriorDgtp(l.idCorrelativo) === cod)));
  }
  readonly opcionesEntidadRapida = computed((): FilterPillOption[] => {
    const vistas = new Map<string, string>();
    for (const l of this.cuentasSegunRapidos('entidad')) {
      const cod = this.segmento(l.idCorrelativo, 1);
      if (cod && !vistas.has(cod)) vistas.set(cod, `${cod} - ${clasificacionDe(l.idCorrelativo).entidad}`);
    }
    return [...vistas].sort(([a], [b]) => a.localeCompare(b)).map(([value, label]) => ({ value, label }));
  });
  readonly opcionesUeRapida = computed((): FilterPillOption[] => {
    const ues = new Set(this.cuentasSegunRapidos('ue').map((l) => this.segmento(l.idCorrelativo, 2)).filter(Boolean));
    return [...ues].sort().map((u) => ({ value: u, label: `UE ${u}` }));
  });
  /** Cód. anterior (Sec. ejecutora): CLAS_ANT_DGTP de la entidad. Opcional: «Sin código» reúne a las que no lo tienen. */
  readonly codigoAnteriorRapido = signal('');
  static readonly SIN_CODIGO = '__sin_codigo__';
  readonly opcionesCodigoAnterior = computed((): FilterPillOption[] => {
    const cuentas = this.cuentasSegunRapidos('codigo');
    const codigos = [...new Set(cuentas.map((l) => codigoAnteriorDgtp(l.idCorrelativo)).filter(Boolean))].sort((a, b) => Number(a) - Number(b));
    const opciones = codigos.map((c) => ({ value: c, label: c }));
    return cuentas.some((l) => !codigoAnteriorDgtp(l.idCorrelativo))
      ? [...opciones, { value: AsignacionRequestComponent.SIN_CODIGO, label: 'Sin código' }]
      : opciones;
  });
  elegirCodigoAnteriorRapido(valor: string): void {
    this.codigoAnteriorRapido.set(valor);
    this.paginaLibretas.set(1);
  }

  elegirEntidadRapida(valor: string): void {
    this.entidadRapida.set(valor);
    // La UE depende de la entidad: si ya no está entre sus opciones, se limpia.
    if (this.ueRapida() && !this.opcionesUeRapida().some((o) => o.value === this.ueRapida())) this.ueRapida.set('');
    this.paginaLibretas.set(1);
  }
  elegirUeRapida(valor: string): void {
    this.ueRapida.set(valor);
    this.paginaLibretas.set(1);
  }

  /** Ids de todas las filtradas del panel (todas las páginas): para «Seleccionar las N cuentas de registro». */
  readonly idsLibretasFiltradas = computed(() => this.libretasFiltradas().map((l) => l.idCorrelativo));
  readonly libretasFiltradas = computed(() => {
    const f = this.filtrosLibreta();
    const origen = this.panelLibretas() === 'origen';
    const ent = origen ? this.entidadRapida() : '';
    const ue = origen ? this.ueRapida() : '';
    const cod = origen ? this.codigoAnteriorRapido() : '';
    const texto = this.busquedaLibreta().trim();
    // En origen, el buscador también encuentra la cuenta por el Cód. anterior (Sec. ejecutora) de su entidad.
    const porTexto = filtrar(this.libretasPanel(), texto);
    const porCodigo = origen && texto ? this.libretasPanel().filter((l) => codigoAnteriorDgtp(l.idCorrelativo) === texto && !porTexto.includes(l)) : [];
    return [...porTexto, ...porCodigo]
      .filter((l) => cumpleFiltros(l.idCorrelativo, f, l.descripcion))
      .filter((l) => (!ent || this.segmento(l.idCorrelativo, 1) === ent) && (!ue || this.segmento(l.idCorrelativo, 2) === ue))
      .filter((l) => !cod || (cod === AsignacionRequestComponent.SIN_CODIGO ? !codigoAnteriorDgtp(l.idCorrelativo) : codigoAnteriorDgtp(l.idCorrelativo) === cod));
  });
  readonly paginaLibretas = signal(1);
  readonly filasLibretas = signal(FILAS_POR_PAGINA);
  readonly totalPaginasLibretas = computed(() => Math.max(1, Math.ceil(this.libretasFiltradas().length / this.filasLibretas())));
  /** Columna ordenada en la cabecera del panel de cuentas de registros. */
  readonly ordenLibretas = signal<OrdenTabla | null>(null);
  readonly libretasPagina = computed(() => {
    const desde = (Math.min(this.paginaLibretas(), this.totalPaginasLibretas()) - 1) * this.filasLibretas();
    // El orden de la cabecera se aplica a todas las filtradas, antes de paginar.
    return ordenarSegunColumnas(this.libretasFiltradas(), (this.panelLibretas() === 'destino' ? this.columnasPanelDestino() : this.columnasLibreta), this.ordenLibretas()).slice(desde, desde + this.filasLibretas());
  });
  readonly tituloPanelLibretas = computed(() =>
    this.panelLibretas() === 'origen' ? 'Seleccionar cuenta de registro de origen' : 'Seleccionar cuentas de registros de destino',
  );
  /** Una cuenta es origen o destino, no las dos. */
  readonly libretasBloqueadas = computed(() =>
    this.panelLibretas() === 'origen' ? this.asignaciones().map((a) => a.destino) : this.origen() ? [this.origen()] : [],
  );
  readonly cargaMasivaAbierta = signal(false);

  private readonly asignacionesConImporte = computed(() => this.asignaciones().filter((a) => a.importe > 0));
  readonly movimientos = computed(() => movimientosAsignacion(this.origen(), this.asignacionesConImporte()));
  readonly totalAsignar = computed(() => redondear(this.asignaciones().reduce((t, a) => t + a.importe, 0)));

  readonly libretaOrigen = computed(() => this.libretaPorId().get(this.origen()));
  /** Fuente, sub fuente y concepto del origen: explican en el panel por qué solo se ven esos destinos. */
  readonly recursoOrigen = computed(() => partesRecurso(this.origen()));
  readonly filasDestino = computed(() => {
    const libretas = this.libretaPorId();
    return this.asignaciones().map((a) => ({ id: a.destino, libreta: libretas.get(a.destino), importe: a.importe }));
  });

  /** Búsqueda y paginación de la tabla de destinos (puede haber cientos por carga masiva). */
  readonly busquedaDestino = signal('');
  readonly paginaDestino = signal(1);
  readonly filasPorPaginaDestino = signal(FILAS_POR_PAGINA);
  /** Busca por ID, descripción, número o entidad (sin tildes ni mayúsculas). */
  readonly destinosFiltrados = computed(() => {
    const q = sinTildesDestino(this.busquedaDestino().trim());
    if (!q) return this.filasDestino();
    return this.filasDestino().filter((f) =>
      sinTildesDestino(`${f.id} ${f.libreta?.descripcion ?? ''} ${f.libreta?.numero ?? ''} ${clasificacionDe(f.id).entidad}`).includes(q));
  });
  readonly totalPaginasDestino = computed(() => Math.max(1, Math.ceil(this.destinosFiltrados().length / this.filasPorPaginaDestino())));
  readonly destinosPagina = computed(() => {
    const desde = (Math.min(this.paginaDestino(), this.totalPaginasDestino()) - 1) * this.filasPorPaginaDestino();
    return this.destinosFiltrados().slice(desde, desde + this.filasPorPaginaDestino());
  });
  buscarDestino(texto: string): void {
    this.busquedaDestino.set(texto);
    this.paginaDestino.set(1);
  }

  /** El total supera el saldo disponible del origen. */
  /**
   * El total supera el saldo del origen. Sin el saldo cargado (al abrir el documento llega después) no se evalúa: un saldo
   * que aún no llegó no es un saldo 0, y el aviso «Saldo insuficiente» aparecía y se iba.
   */
  readonly excedido = computed(() => {
    const libreta = this.libretaOrigen();
    return !!this.origen() && !this.cargandoLibretas() && !!libreta && this.totalAsignar() > libreta.saldoDisponible;
  });
  /** Tooltip del ícono junto al importe a asignar: cuánto supera al saldo disponible del origen. */
  readonly mensajeErrorOrigen = computed(() => {
    const saldo = this.libretaOrigen()?.saldoDisponible ?? 0;
    const total = this.totalAsignar();
    return `El importe a asignar (${formatoImporte(total)}) supera el saldo disponible (${formatoImporte(saldo)}) en ${formatoImporte(redondear(total - saldo))}.`;
  });
  /** Con el importe excedido, la tarjeta de origen se abre sola para ver los campos marcados. */
  private readonly abrirTarjetaConError = effect(() => {
    if (this.excedido()) this.tarjetaAbierta.set(true);
  });

  // Para el validador, el saldo insuficiente se avisa arriba (no puede corregir los importes).
  readonly alertaSaldo = computed(() =>
    this.excedido() && !this.completaOrigen() ? `El importe a asignar supera el saldo disponible de la cuenta de origen ${this.origen()}. Corrija los importes marcados.` : '',
  );

  /**
   * Indicadores del origen: saldo disponible, total a asignar y lo que le queda al origen tras la asignación
   * («Saldo disponible» = saldo actual − total a asignar; en rojo si es negativo, igual que el total que lo excede).
   */
  readonly indicadores = computed(() => {
    const moneda = SIMBOLO[this.cuentaElegida()?.moneda ?? 'PEN'] ?? '';
    const disponible = this.libretaOrigen()?.saldoDisponible ?? 0;
    // Sin origen (el validador aún no lo elige): los saldos en «—»; el total a asignar ya se conoce.
    const conOrigen = !!this.origen();
    return [
      { caption: 'Saldo actual', value: conOrigen ? `${moneda} ${formatoImporte(disponible)}` : '—', excedido: false },
      { caption: 'Total a asignar', value: `${moneda} ${formatoImporte(this.totalAsignar())}`, excedido: true },
      { caption: 'Saldo disponible', value: conOrigen ? `${moneda} ${formatoImporte(disponible - this.totalAsignar())}` : '—', excedido: true },
    ];
  });

  /** Caso 6: al confirmar, el sistema rechazó la validación (p. ej. el saldo del origen cambió entre medio). */
  readonly errorValidacion = signal('');
  /**
   * Inconsistencias que no dependen del validador (las corrige la entidad): clasificador, periodicidad, destinos que ya
   * no pertenecen a la cuenta bancaria. No deberían darse en un formato Verificado, pero pueden aparecer con datos
   * antiguos o si cambió un catálogo.
   */
  readonly inconsistenciasEntidad = computed(() =>
    this.completaOrigen() ? validarAsignacion(this.datosAsignacion(), this.libretas(), true) : [],
  );
  /** Por qué «Validar» está deshabilitado (vacío: habilitado). Observar y Rechazar siguen disponibles. */
  readonly motivoNoValidar = computed(() => {
    if (!this.completaOrigen()) return '';
    if (this.inconsistenciasEntidad().length) return 'El formato tiene inconsistencias de la entidad: obsérvelo.';
    if (!this.origen()) return 'Seleccione la cuenta de origen para validar.';
    if (this.excedido()) return 'El saldo de la cuenta de origen no cubre el Total a asignar.';
    return '';
  });
  /**
   * Aviso al validador, arriba de los datos del documento (2026-12-16): qué falta o qué impide validar. No usa el panel
   * de errores de verificación: la entidad ya verificó. Desaparece al validar.
   */
  /** Modal del validador: la cuenta de origen, sola y en negrita, y lo que pasa después. */
  readonly destacadoAprobar = computed(() =>
    this.esValidador() && this.origen() ? `${this.origen()} - ${this.libretaOrigen()?.descripcion ?? ''}` : '',
  );
  readonly notaAprobar = computed(() =>
    '',
  );
  readonly avisoOrigen = computed((): { tone: 'info' | 'error'; title: string; description: string; seccion?: string; intermedio?: string; destacado?: string; despues?: string } | null => {
    if (!this.completaOrigen()) return null;
    const moneda = SIMBOLO[this.cuentaElegida()?.moneda ?? 'PEN'] ?? '';
    const total = `${moneda} ${formatoImporte(this.totalAsignar())}`;
    const inconsistencias = this.inconsistenciasEntidad();
    if (inconsistencias.length) {
      return {
        tone: 'error',
        title: 'El formato tiene inconsistencias de la entidad',
        description: `${inconsistencias.map((e) => `${e.campo}: ${e.motivo}`).join(' · ')} Obsérvelo para que la entidad lo corrija.`,
      };
    }
    if (this.errorValidacion()) {
      return { tone: 'error', title: 'No se pudo validar el formato', description: `${this.errorValidacion()} Elija otra cuenta de origen u observe el formato.` };
    }
    if (!this.origen()) {
      return {
        tone: 'info',
        title: 'Falta la cuenta de origen',
        description: 'Seleccione la cuenta de origen de la DGTP en ',
        seccion: '«Cuentas de origen - Débito»',
        intermedio: '. Debe tener saldo suficiente para cubrir el Total a asignar (',
        destacado: total,
        despues: '). Al validar se graba la cuenta de origen.',
      };
    }
    if (this.excedido()) {
      const faltante = redondear(this.totalAsignar() - (this.libretaOrigen()?.saldoDisponible ?? 0));
      return {
        tone: 'error',
        title: 'Saldo insuficiente en la cuenta de origen',
        description: `El saldo de ${this.origen()} no cubre el Total a asignar (${total}): faltan ${moneda} ${formatoImporte(faltante)}. Elija otra cuenta de origen u observe el formato.`,
      };
    }
    return null;
  });

  readonly motivo = signal('');
  readonly errores = signal<ErrorTraslado[]>([]);
  readonly panelErroresAbierto = signal(false);

  private readonly datosAsignacion = computed((): AsignacionDatos => ({
    cuentaBancaria: this.cuentaBancaria(),
    periodicidad: this.periodicidad(),
    movimientos: this.movimientos(),
    asignaciones: this.asignacionesConImporte(),
    clasificadoresIngreso: this.clasificadoresIngreso().length ? this.clasificadoresIngreso() : undefined,
  }));

  private readonly fotoEdicion = signal<string | null>(null);
  private readonly fotoActual = computed(() => crearSnapshotFormulario({ asignacion: this.datosAsignacion(), motivo: this.motivo().trim() }));
  private readonly hayCambios = computed(() => hayCambiosRespectoAlSnapshot(this.fotoEdicion(), this.fotoActual()));
  private fotoNueva = '';
  readonly salida = new SalidaProtegida(
    () => !this.soloLectura(),
    () => !this.soloLectura() && (this.estado() === 'NUEVO' ? this.fotoActual() !== this.fotoNueva : this.hayCambios()),
  );

  /** Para grabar: cuenta, tipo de periodicidad y al menos un destino con importe. El resto, al verificar. */
  private readonly formularioCompleto = computed(
    () =>
      !!this.cuentaElegida() && !!this.tipoPeriodicidad() && this.movimientos().length > 0
      && (!this.motivo().trim() || cumpleMinimoTextoLibre(this.motivo())),
  );

  readonly verificarDeshabilitado = computed(() => {
    if (this.cargando() || this.saving()) return true;
    if (this.editando()) return !this.formularioCompleto();
    return !this.puedeVerificar();
  });

  readonly formValido = computed(() => !this.soloLectura() && this.formularioCompleto() && this.hayCambios());

  // ── Historial y trazabilidad ──────────────────────────────────────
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
  /** Observar devuelve a Elaborado (MFD v1.12); el último paso del historial es OBSERVADO → ELABORADO. */
  readonly devueltoPorObservacion = computed(() => {
    const historial = this.solicitud()?.historialEstados ?? [];
    return this.estado() === 'ELABORADO' && historial[historial.length - 1]?.estadoAnterior === 'OBSERVADO';
  });
  /** En Elaborado devuelto por observación, se sigue mostrando el motivo de la observación al Creador. */
  readonly comentarioActual = computed(() =>
    buildCurrentComment(this.devueltoPorObservacion() ? 'OBSERVADO' : this.estado(), this.fuentesHistorial()));

  /**
   * Formato de entidad: quién de la DGTP asignó la cuenta de origen (fila «Validado» del historial). Se muestra como (i)
   * junto al título «Cuentas de origen - Débito» (2026-12-16).
   */
  readonly origenAsignadoPor = computed(() => {
    if (!this.requiereValidacion() || !this.origenGuardado()) return null;
    const h = [...(this.solicitud()?.historialEstados ?? [])].reverse().find((x) => x.estadoNuevo === 'VALIDADO');
    if (!h) return null;
    const nombre = h.creador ? `${h.creador.nombres} ${h.creador.apellidoPaterno}`.trim() : 'Validador DGTP';
    return { nombre, fecha: new Date(h.createdAt).toLocaleString('es-PE') };
  });
  readonly ayudaOrigenAbierta = signal(false);

  readonly trazabilidad = computed<ActionTrackerSummary[]>(() => {
    const historial = this.solicitud()?.historialEstados ?? [];
    const ultimo = (estado: string) => [...historial].reverse().find((h) => h.estadoNuevo === estado);
    const quien = (estado: string, label: string): ActionTrackerSummary => {
      const h = ultimo(estado);
      const nombre = h?.creador ? `${h.creador.nombres} ${h.creador.apellidoPaterno} ${h.creador.apellidoMaterno}`.trim() : '';
      return { label, actionBy: nombre.toUpperCase(), date: h ? new Date(h.createdAt).toLocaleString('es-PE') : '' };
    };
    // La trazabilidad muestra las firmas del flujo: observar no es una firma (queda en el historial), así que el último
    // paso es siempre la aprobación, vacía hasta que ocurra; solo un rechazo la reemplaza.
    const tercero = this.estado() === 'RECHAZADO' ? quien('RECHAZADO', 'Rechazado por') : quien('APROBADO', 'Aprobado por');
    // Formato de una entidad: la firma del validador va entre la verificación y la evaluación de la DGTP.
    const validado = this.requiereValidacion() ? [quien('VALIDADO', 'Validado por')] : [];
    return [quien('ELABORADO', 'Elaborado por'), quien('VERIFICADO', 'Verificado por'), ...validado, tercero];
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
    else this.fotoNueva = this.fotoActual();

    const estadoNavegacion = history.state as { fromSave?: boolean } | null;
    if (estadoNavegacion?.fromSave) this.mostrarAviso('creation-elaborated');
  }

  // ── Cuenta bancaria ──────────────────────────────────────
  abrirPanelCuenta(): void {
    this.busquedaCuenta.set('');
    this.cuentaTemporal.set(this.cuentaBancaria() || null);
    this.panelCuentaAbierto.set(true);
  }

  aceptarCuenta(ids: string[]): void {
    this.panelCuentaAbierto.set(false);
    this.elegirCuenta(ids[0] ?? '');
  }

  /** Otra cuenta bancaria: se cargan sus cuentas de registro y se descartan origen y destinos. */
  elegirCuenta(numero: string): void {
    if (numero === this.cuentaBancaria()) return;
    this.cuentaBancaria.set(numero);
    this.origen.set('');
    this.asignaciones.set([]);
    this.cargarLibretas(numero);
  }

  // ── Periodicidad ──────────────────────────────────────────────────
  elegirPeriodicidad(evento: string | number | string[]): void {
    const valor = String(Array.isArray(evento) ? evento[0] ?? '' : evento);
    if (valor === this.tipoPeriodicidad()) return;
    // El mes y el semestre elegidos se conservan aunque se oculten: solo se graban si el tipo los pide.
    this.tipoPeriodicidad.set(valor as TipoPeriodicidad);
  }

  numero(valor: string | number | string[]): number | null {
    const n = Number(Array.isArray(valor) ? valor[0] : valor);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  texto(n: number | null): string {
    return n ? String(n) : '';
  }

  // ── Origen y destinos ─────────────────────────────────────────────
  /** Cada panel de cuentas empieza sin búsqueda, sin filtros y en la página 1. */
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
  /** Distritos elegidos en el panel de destinos (selección múltiple). */
  readonly distritosElegidos = computed(() => valoresFiltro(this.filtrosEnEdicion().distrito));

  editarFiltro(campo: keyof FiltrosCuenta, evento: string | number | string[]): void {
    // Distrito es de selección múltiple: sus valores se guardan unidos.
    const valor = Array.isArray(evento) ? (FILTROS_MULTIPLES.includes(campo) ? evento.join(SEPARADOR_FILTRO) : evento[0] ?? '') : String(evento ?? '');
    this.filtrosEnEdicion.update((f) => ({
      ...f,
      [campo]: valor,
      ...Object.fromEntries((DEPENDIENTES[campo] ?? []).map((d) => [d, ''])),
    }));
  }

  aplicarFiltrosLibreta(): void {
    this.filtrosLibreta.set(this.filtrosEnEdicion());
    this.paginaLibretas.set(1);
  }

  /** Etiquetas de los filtros aplicados, bajo el buscador del panel. */
  readonly etiquetasFiltrosLibreta = computed(() => etiquetasDeFiltros(this.filtrosLibreta()));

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

  /** Limpiar del panel de filtros: vacía todos los campos; se aplican con «Aplicar». */
  limpiarFiltrosLibreta(): void {
    this.filtrosEnEdicion.set(FILTROS_VACIOS);
  }

  abrirPanelOrigen(): void {
    this.reiniciarPanelLibretas();
    this.entidadRapida.set('');
    this.ueRapida.set('');
    this.codigoAnteriorRapido.set('');
    this.libretasTemporales.set(this.origen() ? [this.origen()] : []);
    this.panelLibretas.set('origen');
  }

  abrirPanelDestinos(): void {
    this.reiniciarPanelLibretas();
    this.libretasTemporales.set(this.asignaciones().map((a) => a.destino));
    this.libretasTemporalesIniciales = [...this.libretasTemporales()];
    this.panelLibretas.set('destino');
  }

  aceptarLibretas(ids: string[]): void {
    const panel = this.panelLibretas();
    this.panelLibretas.set(null);
    if (panel === 'origen') {
      const nuevo = ids[0] ?? '';
      if (nuevo === this.origen()) return;
      this.origen.set(nuevo);
      this.errorValidacion.set('');
      this.asignaciones.update((a) => a.map((x) => ({ ...x, origen: nuevo })));
      this.tarjetaAbierta.set(true);
      return;
    }
    const antes = this.libretasTemporalesIniciales;
    const agregadas = ids.filter((id) => !antes.includes(id)).length;
    const quitadas = antes.filter((id) => !ids.includes(id)).length;
    if (agregadas || quitadas) this.avisarLista(quitadas > 0);
    this.asignaciones.update((lista) => [
      ...lista.filter((a) => ids.includes(a.destino)),
      ...ids.filter((id) => !lista.some((a) => a.destino === id)).map((id) => ({ origen: this.origen(), destino: id, importe: 0 })),
    ]);
  }

  /** Carga masiva: los destinos del Excel reemplazan a los actuales. */
  cargarDestinos(destinos: DestinoCargado[]): void {
    this.cargaMasivaAbierta.set(false);
    this.asignaciones.set(destinos.map((d) => ({ origen: this.origen(), destino: d.destino, importe: d.importe })));
    this.tarjetaAbierta.set(true);
    this.avisoMensaje.set(`Se cargaron ${destinos.length} ${destinos.length === 1 ? 'cuenta de destino' : 'cuentas de destino'}.`);
    this.aviso.set('custom');
    this.avisoAbierto.set(true);
  }

  /**
   * Quitar con confirmación (Figma 23997:111454, «¿Borrar item(s)?»): el origen cuando ya hay destinos, que se van con
   * él, y un destino cuando ya tiene importe. Sin nada que perder, se quita directo.
   */
  readonly quitarPendiente = signal<{ tipo: 'origen' } | { tipo: 'destino'; id: string } | { tipo: 'seleccion' } | null>(null);

  // ── Quitar destinos en bloque: casillas por fila; la de la cabecera marca todas las filtradas (todas las páginas) ──
  private readonly marcadosDestino = signal<ReadonlySet<string>>(new Set());
  /** Marcadas que siguen en la tabla (una quitada de a una sale sola de la selección). */
  readonly destinosMarcados = computed(() => this.filasDestino().map((f) => f.id).filter((id) => this.marcadosDestino().has(id)));
  // Patrón Gmail: la casilla de la cabecera marca la página; un aviso ofrece marcar todas las filtradas (todas las páginas).
  readonly paginaMarcada = computed(() => {
    const pagina = this.destinosPagina();
    return pagina.length > 0 && pagina.every((f) => this.marcadosDestino().has(f.id));
  });
  readonly algunaDePaginaMarcada = computed(() => this.destinosPagina().some((f) => this.marcadosDestino().has(f.id)));
  readonly todasFiltradasMarcadas = computed(() => {
    const filtradas = this.destinosFiltrados();
    return filtradas.length > 0 && filtradas.every((f) => this.marcadosDestino().has(f.id));
  });
  /** Aviso «Seleccionar las N»: la página entera está marcada y hay más filtradas en otras páginas. */
  readonly ofrecerSeleccionarTodas = computed(() =>
    this.paginaMarcada() && this.destinosFiltrados().length > this.destinosPagina().length);
  destinoMarcado(id: string): boolean {
    return this.marcadosDestino().has(id);
  }
  marcarDestino(id: string, marcado: boolean): void {
    this.marcadosDestino.update((s) => { const n = new Set(s); if (marcado) n.add(id); else n.delete(id); return n; });
  }
  /** Casilla de la cabecera: marca o desmarca solo las filas de la página visible. */
  marcarPaginaDestinos(marcado: boolean): void {
    const ids = this.destinosPagina().map((f) => f.id);
    this.marcadosDestino.update((s) => { const n = new Set(s); ids.forEach((id) => (marcado ? n.add(id) : n.delete(id))); return n; });
  }
  /** Desde el aviso: marca todas las filtradas por el buscador, en todas las páginas. */
  marcarTodosLosDestinosFiltrados(): void {
    const ids = this.destinosFiltrados().map((f) => f.id);
    this.marcadosDestino.update((s) => new Set([...s, ...ids]));
  }
  limpiarMarcadosDestino(): void {
    this.marcadosDestino.set(new Set());
  }
  /** Siempre con confirmación: es una acción masiva. */
  quitarDestinosMarcados(): void {
    if (this.destinosMarcados().length) this.quitarPendiente.set({ tipo: 'seleccion' });
  }
  readonly descripcionQuitar = computed(() => {
    const q = this.quitarPendiente();
    if (q?.tipo === 'origen') {
      return `Se quitará la cuenta de origen y con ella ${this.cantidadDestinos(this.asignaciones().length)} con sus importes.`;
    }
    if (q?.tipo === 'seleccion') {
      return `Se quitarán ${this.cantidadDestinos(this.destinosMarcados().length)} con sus importes.`;
    }
    return 'Perderá todos los datos ingresados en los ítem(s) seleccionados.';
  });

  quitarOrigen(): void {
    // El validador solo quita el origen que completó: los destinos son de la entidad.
    if (this.completaOrigen()) { this.origen.set(''); return; }
    if (this.asignaciones().length) this.quitarPendiente.set({ tipo: 'origen' });
    else this.origen.set('');
  }

  quitarDestino(destino: string): void {
    const conImporte = this.asignaciones().some((x) => x.destino === destino && x.importe > 0);
    if (conImporte) this.quitarPendiente.set({ tipo: 'destino', id: destino });
    else this.asignaciones.update((a) => a.filter((x) => x.destino !== destino));
  }

  confirmarQuitar(): void {
    const q = this.quitarPendiente();
    this.quitarPendiente.set(null);
    if (q?.tipo === 'origen') {
      this.origen.set('');
      this.asignaciones.set([]);
    } else if (q?.tipo === 'destino') {
      this.asignaciones.update((a) => a.filter((x) => x.destino !== q.id));
    } else if (q?.tipo === 'seleccion') {
      const quitar = new Set(this.destinosMarcados());
      this.asignaciones.update((a) => a.filter((x) => !quitar.has(x.destino)));
      this.limpiarMarcadosDestino();
    }
  }

  cambiarImporte(destino: string, valor: string | number | string[]): void {
    const importe = redondear(Number(String(valor).replace(/,/g, '')) || 0);
    this.asignaciones.update((a) => a.map((x) => (x.destino === destino ? { ...x, importe } : x)));
  }

  cantidadDestinos(n: number): string {
    return `${n} ${n === 1 ? 'destino' : 'destinos'}`;
  }

  private avisarLista(conCambios: boolean): void {
    this.avisoMensaje.set(conCambios ? 'Se agregaron los cambios a la lista.' : 'Se agregó a la lista correctamente.');
    this.aviso.set('custom');
    this.avisoAbierto.set(true);
  }

  // ── Navegación ────────────────────────────────────────────────────
  regresar(): void {
    if (this.editando()) {
      void Promise.resolve(this.salida.confirmar()).then((descartar) => {
        if (!descartar) return;
        this.editando.set(false);
        this.restaurarFormulario(this.solicitud());
      });
      return;
    }
    void this.router.navigate([PROCESS_ROUTE]);
  }

  editar(): void {
    this.editando.set(true);
    this.avisoAbierto.set(false);
    this.fotoEdicion.set(this.fotoActual());
  }

  // ── Grabar ────────────────────────────────────────────────────────
  onConfirmarGrabar(luegoVerificar = false): void {
    this.modalGrabar.set(false);
    const datos = this.datosAsignacion();
    const guardarYElaborar = (id: string): Observable<unknown> =>
      this.asignacionesApi.guardarDetalle(id, datos).pipe(switchMap(() => this.solicitudesApi.cambiarEstado(id, { estadoNuevo: 'ELABORADO' })));

    this.saving.set(true);

    if (this.solicitudId) {
      const id = this.solicitudId;
      this.solicitudesApi.actualizar(id, { justificacion: this.motivo(), organoLinea: this.organo() })
        .pipe(switchMap(() => guardarYElaborar(id)))
        .subscribe({
          next: () => {
            this.editando.set(false);
            if (luegoVerificar) this.verificar();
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
  onConfirmarVerificar(): void {
    this.modalVerificar.set(false);
    if (this.editando() && this.hayCambios()) { this.onConfirmarGrabar(true); return; }
    this.editando.set(false);
    this.verificar();
  }

  private verificar(): void {
    const errores = validarAsignacion(this.datosAsignacion(), this.libretas(), this.sinOrigen());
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

  abrirAprobar(): void {
    // Validar exige la cuenta de origen y que su saldo alcance (2026-12-16); el sistema lo revisa otra vez al grabar.
    if (this.motivoNoValidar()) return;
    this.comentario.set('');
    this.modalAprobar.set(true);
  }
  abrirObservar(): void { this.comentario.set(''); this.modalObservar.set(true); }
  abrirRechazar(): void { this.comentario.set(''); this.motivoRechazo.set(''); this.modalRechazar.set(true); }

  cerrarModalesAprobador(): void {
    this.modalAprobar.set(false);
    this.modalObservar.set(false);
    this.modalRechazar.set(false);
  }

  /**
   * Textos del botón y del modal: el Validador de la entidad «Valida» y el Autorizador DGTP «Autoriza» (actividad 09,
   * RN-2010). Solo el botón dice «Autorizar»; el modal, el aviso, la trazabilidad y las notificaciones hablan de
   * «aprobar», el estado en que queda (2026-12-15). Traslado sigue con «Aprobar».
   */
  readonly etiquetaAprobar = computed(() => (this.esValidador() ? 'Validar' : 'Autorizar'));
  readonly tituloAprobar = computed(() => (this.esValidador() ? '¿Validar solicitud?' : '¿Autorizar asignación?'));
  readonly descripcionAprobar = computed(() =>
    this.esValidador()
      ? 'Se validará la solicitud con la cuenta de origen seleccionada:'
      : 'La solicitud será aprobada.',
  );

  /**
   * Autorizar: el sistema revalida el saldo y mueve el importe; el documento queda Aprobado. El validador de la entidad,
   * en cambio, valida: el formato queda Validado y pasa a la DGTP (MSG-101).
   */
  onConfirmarAprobar(): void {
    this.modalAprobar.set(false);
    if (this.esValidador()) {
      const numero = this.numeroDocumento();
      const origenAsignacion = this.origen();
      const id = this.solicitudId;
      if (!id) return;
      this.saving.set(true);
      this.errorValidacion.set('');
      this.solicitudesApi.cambiarEstado(id, { estadoNuevo: 'VALIDADO', origenAsignacion }).subscribe({
        next: () => {
          this.mostrarAviso('custom');
          this.avisoMensaje.set(`El formato de Asignación Financiera N° ${numero} ha sido validado y remitido correctamente a la DGTP.`);
          this.cargar(id);
        },
        // Caso 6: el sistema lo rechaza (p. ej. el saldo cambió). Se avisa arriba y se conserva el origen elegido.
        error: (e: HttpErrorResponse) => {
          this.saving.set(false);
          const errores = (e?.error as { errores?: ErrorTraslado[] } | null)?.errores ?? [];
          this.errorValidacion.set(errores.map((x) => x.motivo).join(' ') || (e?.error as { message?: string } | null)?.message || 'Inténtelo de nuevo.');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        },
      });
      return;
    }
    const numero = this.numeroDocumento();
    this.accion((id) => this.solicitudesFacade.aprobar(id), 'custom', () =>
      this.avisoMensaje.set(`La Asignación Financiera N° ${numero} ha sido aprobada.`),
    );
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

  private accion(llamada: (id: string) => Observable<unknown>, aviso: SnackbarVariant, despues?: () => void): void {
    const id = this.solicitudId;
    if (!id) return;
    this.saving.set(true);
    llamada(id).subscribe({
      next: () => { this.mostrarAviso(aviso); despues?.(); this.cargar(id); },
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
      },
      error: () => { this.cargando.set(false); this.saving.set(false); },
    });
  }

  private cargarLibretas(numero: string): void {
    if (!numero) { this.libretas.set([]); return; }
    this.cargandoLibretas.set(true);
    const estadoAlPedir = this.estado();
    this.trasladosApi.listarLibretas(numero).subscribe({
      // Todas las cuentas, también las de las entidades (recaudación). Como no tienen fuente ni subfuente, con una de
      // ellas como origen los destinos son las demás cuentas de entidades (RN-2017: misma fuente y subfuente).
      next: (libretas) => { this.libretas.set(libretas); this.estadoLibretas.set(estadoAlPedir); this.cargandoLibretas.set(false); },
      error: () => this.cargandoLibretas.set(false),
    });
  }

  private restaurarFormulario(s: SolicitudResponse | null): void {
    const d = s?.detalleAsignacion;
    const cuenta = d?.cuentaBancaria ?? '';
    if (cuenta !== this.cuentaBancaria() || !this.libretas().length) this.cargarLibretas(cuenta);
    this.cuentaBancaria.set(cuenta);
    const p = d?.periodicidad;
    this.tipoPeriodicidad.set(p?.tipo ?? '');
    this.anio.set(p?.anio || null);
    // Documento nuevo: el mes actual; uno grabado conserva el suyo.
    this.mesAsignacion.set(p?.mesAsignacion ?? null);
    this.semestre.set(p?.semestre ?? null);
    const pares = d?.asignaciones ?? [];
    this.origen.set(pares[0]?.origen ?? d?.movimientos.find((m) => m.naturaleza === 'Débito')?.idCorrelativo ?? '');
    this.asignaciones.set(pares.map((a) => ({ ...a })));
    this.clasificadoresIngreso.set(d?.clasificadoresIngreso ?? []);
    this.tarjetaAbierta.set(true);
    this.motivo.set((s?.asuntoMotivo ?? '').replace(/^\[[^\]]*\]\s*/, ''));
  }
}

function filtrar<T extends object>(filas: T[], texto: string): T[] {
  const q = texto.trim().toLowerCase();
  if (!q) return filas;
  return filas.filter((f) => Object.values(f).some((v) => String(v).toLowerCase().includes(q)));
}
