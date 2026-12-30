import { HttpClient, HttpErrorResponse, HttpHeaders, provideHttpClient, withInterceptors } from '@angular/common/http';
import type { FavoritoConsulta } from '../core/api/favoritos-api.service';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Observable } from 'rxjs';

import type { LoginResponse } from '../core/api/auth-api.service';
import type { SolicitudResponse } from '../core/api/solicitudes-api.service';
import { validarTraslado, type ErrorTraslado, type LibretaSaldo, type TrasladoDatos, type TrasladoRegistro } from '../modules/tesoreria/traspasos-cuentas-registros/models/traslado.model';
import { movimientosAsignacion, type AsignacionDatos, type AsignacionRegistro } from '../modules/tesoreria/asignacion-financiera/models/asignacion.model';
import { cuentasRegistroDe, type SaldoInicialRegistro, type SaldosInicialesDatos } from '../modules/tesoreria/saldos-iniciales/models/saldo-inicial.model';
import { sumarDias, type AutorizacionRegistro, type AutorizacionVigente } from '../modules/tesoreria/autorizaciones/models/autorizacion.model';
import { mockBackendInterceptor } from './mock-backend.interceptor';
import { reiniciarDatosDemo } from './mock-db';
import { CONTRASENA_DEMO, USUARIOS_DEMO } from './usuarios-demo';
import { esDelConcepto } from '../modules/tesoreria/asignacion-financiera/utils/clasificacion-cuentas.util';

/**
 * El backend simulado sigue las reglas del flujo de una solicitud. Si una clase cambia una regla, este spec dice
 * cuál se rompió.
 */
describe('mockBackendInterceptor', () => {
  const API = '/api/v1';
  let http: HttpClient;
  let red: HttpTestingController;

  /** Cuenta en soles («MEF - DGTP - CUT»): la única con saldo inicial aprobado. */
  const CUT = '11040103570200000000';

  /** Resuelve la petición simulada (tiene una latencia de 250 ms) y devuelve la respuesta o el error. */
  function esperar<T>(peticion: Observable<T>): { valor?: T; error?: HttpErrorResponse } {
    const resultado: { valor?: T; error?: HttpErrorResponse } = {};
    peticion.subscribe({ next: (v) => (resultado.valor = v), error: (e: HttpErrorResponse) => (resultado.error = e) });
    tick(300);
    return resultado;
  }

  function entrar(dni: string): HttpHeaders {
    const email = USUARIOS_DEMO.find((u) => u.dni === dni)!.email;
    const { valor } = esperar(http.post<LoginResponse>(`${API}/auth/login`, { email, password: CONTRASENA_DEMO }));
    return new HttpHeaders({ Authorization: `Bearer ${valor!.accessToken}` });
  }

  function archivo(): FormData {
    const form = new FormData();
    form.append('archivo', new File(['%PDF'], 'constancia.pdf', { type: 'application/pdf' }));
    return form;
  }

  beforeEach(() => {
    reiniciarDatosDemo();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([mockBackendInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    red = TestBed.inject(HttpTestingController);
  });

  // Ninguna llamada a la API sale a la red: las responde el simulador.
  afterEach(() => red.verify());

  afterAll(() => reiniciarDatosDemo());

  it('rechaza una contraseña incorrecta con el mensaje que muestra el login', fakeAsync(() => {
    const { error } = esperar(http.post(`${API}/auth/login`, { email: 'dgtp-creador@mef.gob.pe', password: 'otra' }));

    expect(error?.status).toBe(401);
    expect(error?.error.message).toContain('Usuario o contraseña incorrectos');
  }));

  it('entrega el perfil y los datos de la persona que entra', fakeAsync(() => {
    const { valor } = esperar(http.post<LoginResponse>(`${API}/auth/login`, { email: 'DGTP-Creador@mef.gob.pe', password: CONTRASENA_DEMO }));
    expect(valor?.perfilActivo.unidadSigla).toBe('DGTP');
    expect(valor?.usuario).toEqual({ nombres: 'Victoria', apellidoPaterno: 'Mendoza', apellidoMaterno: 'Paredes', email: 'dgtp-creador@mef.gob.pe' });
  }));

  it('favoritos: son de cada usuario y consulta, con un solo predeterminado y sin descripciones repetidas', fakeAsync(() => {
    const headers = entrar('45872163');
    const nuevo = (descripcion: string, predeterminado: boolean) =>
      esperar(http.post<FavoritoConsulta>(`${API}/favoritos`, { reporte: 'consulta-a', descripcion, predeterminado, parametros: { desde: '2026-06-28' }, filtros: {} }, { headers }));

    const primero = nuevo('Diario', true).valor!;
    nuevo('Mensual', true);
    expect(nuevo('diario', false).error?.status).toBe(409);

    const lista = () => esperar(http.get<FavoritoConsulta[]>(`${API}/favoritos?reporte=consulta-a`, { headers })).valor!;
    expect(lista().map((f) => [f.descripcion, f.predeterminado])).toEqual([['Diario', false], ['Mensual', true]]);
    expect(esperar(http.get<FavoritoConsulta[]>(`${API}/favoritos?reporte=otra`, { headers })).valor).toEqual([]);

    esperar(http.patch(`${API}/favoritos/${primero.id}`, { predeterminado: true }, { headers }));
    expect(lista().find((f) => f.predeterminado)?.descripcion).toBe('Diario');

    esperar(http.delete(`${API}/favoritos/${primero.id}`, { headers }));
    expect(lista().map((f) => f.descripcion)).toEqual(['Mensual']);
  }));

  it('la bandeja no muestra solicitudes en NUEVO y pagina si se pide', fakeAsync(() => {
    const headers = entrar('45872163');
    esperar(http.post(`${API}/solicitudes`, { tipoAccion: 'creacion', organoLinea: 'DGTP', justificacion: 'Borrador' }, { headers }));

    const { valor } = esperar(http.get<{ data: SolicitudResponse[]; total: number }>(`${API}/solicitudes/bandeja-creador?tipos=RTCR&page=1&limit=5`, { headers }));

    expect(valor?.data.length).toBe(5);
    expect(valor?.total).toBe(23);
  }));

  describe('traslado entre cuentas de registros (RTCR)', () => {
    function crearTraslado(headers: HttpHeaders, datos: TrasladoDatos): string {
      const tipos = esperar(http.get<{ id: string; codigo: string }[]>(`${API}/tipos-documento`, { headers })).valor!;
      const tipo = tipos.find((t) => t.codigo === 'RTCR')!;
      const creada = esperar(http.post<SolicitudResponse>(`${API}/solicitudes`, { tipoDocumentoId: tipo.id, tipoAccion: 'creacion', organoLinea: 'DGTP', justificacion: 'Traslado de prueba' }, { headers }));
      const id = creada.valor!.id;
      // Tipo de traslado y período AAAA-MM: obligatorios desde el MFD v1.12.
      esperar(http.post(`${API}/solicitudes/${id}/traslado`, { tipoMovimiento: 'traslado', forma: 'origen', periodo: '2026-12', ...datos }, { headers }));
      return id;
    }

    it('solo la DGTP registra traslados y saldos iniciales: el creador de una entidad recibe 403', fakeAsync(() => {
      const lucia = entrar('43718520');
      const tipos = esperar(http.get<{ id: string; codigo: string }[]>(`${API}/tipos-documento`, { headers: lucia })).valor!;
      for (const codigo of ['RTCR', 'RSIN']) {
        const tipo = tipos.find((t) => t.codigo === codigo);
        if (!tipo) continue;
        const r = esperar(http.post<SolicitudResponse>(`${API}/solicitudes`, { tipoDocumentoId: tipo.id, tipoAccion: 'creacion' }, { headers: lucia }));
        expect(r.error?.status).withContext(codigo).toBe(403);
      }
    }));

    it('grabar guarda el borrador sin cuentas; Verificar exige las cuentas (regla transversal 2026-12-17)', fakeAsync(() => {
      const ana = entrar('45872163');
      const tipos = esperar(http.get<{ id: string; codigo: string }[]>(`${API}/tipos-documento`, { headers: ana })).valor!;
      const tipo = tipos.find((t) => t.codigo === 'RTCR')!;
      const id = esperar(http.post<SolicitudResponse>(`${API}/solicitudes`, { tipoDocumentoId: tipo.id, tipoAccion: 'creacion', organoLinea: 'DGTP' }, { headers: ana })).valor!.id;
      const grabado = esperar(http.post(`${API}/solicitudes/${id}/traslado`, { cuentaBancaria: CUT, forma: 'origen', movimientos: [], asignaciones: [] }, { headers: ana }));
      expect(grabado.error).toBeUndefined();
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
      const verificar = esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));
      expect(verificar.error?.status).toBe(400);
    }));

    it('tipo de traslado (RN-1045): por origen no admite varios orígenes (N a N tampoco existe)', fakeAsync(() => {
      const ana = entrar('45872163');
      const libretas = esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!;
      const [o1, o2, d1] = libretas.filter((l) => l.saldoDisponible > 100);
      const id = crearTraslado(ana, { cuentaBancaria: CUT, movimientos: [
        { idCorrelativo: o1.idCorrelativo, naturaleza: 'Débito', importe: 50 },
        { idCorrelativo: o2.idCorrelativo, naturaleza: 'Débito', importe: 50 },
        { idCorrelativo: d1.idCorrelativo, naturaleza: 'Crédito', importe: 100 },
      ] });
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
      const verificar = esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));
      expect((verificar.error?.error.errores as ErrorTraslado[]).map((e) => e.campo)).toContain('Modalidad');
    }));

    it('la cuenta en dólares tiene saldo de ejemplo y su traslado pasa la verificación', fakeAsync(() => {
      const ana = entrar('45872163');
      const cuenta = '12073303572000000003';
      const libretas = esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${cuenta}`, { headers: ana })).valor!;
      expect(libretas.map((l) => l.saldoDisponible)).toEqual([100000, 100000, 100000, 100000, 100000]);
      const movimientos = [
        { idCorrelativo: libretas[0].idCorrelativo, naturaleza: 'Débito' as const, importe: 2500 },
        { idCorrelativo: libretas[1].idCorrelativo, naturaleza: 'Crédito' as const, importe: 2500 },
      ];
      expect(validarTraslado({ cuentaBancaria: cuenta, forma: 'origen', tipoMovimiento: 'traslado', periodo: '2026-12', movimientos }, libretas)).toEqual([]);
    }));

    it('concurrencia (RN-1039): otro creador no edita un traslado en uso hasta que se libere', fakeAsync(() => {
      const ana = entrar('45872163');
      const libretas = esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!;
      const [o, d] = libretas.filter((l) => l.saldoDisponible > 100);
      const id = crearTraslado(ana, { cuentaBancaria: CUT, movimientos: [{ idCorrelativo: o.idCorrelativo, naturaleza: 'Débito', importe: 10 }, { idCorrelativo: d.idCorrelativo, naturaleza: 'Crédito', importe: 10 }] });
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
      expect(esperar(http.post(`${API}/traslados/${id}/bloqueo`, {}, { headers: ana })).error).toBeUndefined();
      const otro = entrar('46153928');
      const enUso = esperar(http.post(`${API}/traslados/${id}/bloqueo`, {}, { headers: otro }));
      expect(enUso.error?.status).toBe(409);
      expect(enUso.error?.error.message).toBe('El documento se encuentra en uso por otro usuario');
      esperar(http.delete(`${API}/traslados/${id}/bloqueo`, { headers: ana }));
      expect(esperar(http.post(`${API}/traslados/${id}/bloqueo`, {}, { headers: otro })).error).toBeUndefined();
    }));

    it('estado de procesamiento: las semillas traen Procesado y Rechazado (Inactivo, documento Rechazado)', fakeAsync(() => {
      const ana = entrar('45872163');
      const registros = esperar(http.get<TrasladoRegistro[]>(`${API}/traslados`, { headers: ana })).valor!;
      expect(new Set(registros.map((r) => r.procesamiento))).toEqual(new Set(['Procesado', 'Rechazado']));
      const rechazado = registros.find((r) => r.procesamiento === 'Rechazado')!;
      expect(rechazado.estado).toBe('Inactivo');
      const doc = esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${rechazado.documentoId}`, { headers: ana })).valor!;
      expect(doc.estado).toBe('RECHAZADO');
      expect(doc.historialEstados?.at(-1)?.comentario).toBe('Procesamiento no culminado');
    }));

    it('traslados de ejemplo procesados: 12 o más, con débitos iguales a créditos y sin saldos negativos', fakeAsync(() => {
      const ana = entrar('45872163');
      type Doc = { registro: TrasladoRegistro | null; saldosAntes: { idCorrelativo: string; saldoAntes: number }[] };
      const lista = esperar(http.get<Doc[]>(`${API}/traslados/documentos`, { headers: ana })).valor!.filter((d) => d.registro?.procesamiento === 'Procesado');
      expect(lista.length).toBeGreaterThanOrEqual(12);
      expect(lista.filter((d) => d.registro!.tipoMovimiento === 'devolucion').length).toBe(4);
      const ultimo = new Map<string, number>();
      for (const d of [...lista].sort((x, y) => x.registro!.fechaRegistro.localeCompare(y.registro!.fechaRegistro))) {
        let neto = 0;
        for (const m of d.registro!.movimientos) {
          const antes = d.saldosAntes.find((x) => x.idCorrelativo === m.idCorrelativo)!.saldoAntes;
          const firmado = m.naturaleza === 'Débito' ? -m.importe : m.importe;
          // El saldo anterior es el saldo final del movimiento previo de la misma cuenta.
          if (ultimo.has(m.idCorrelativo)) expect(antes).toBeCloseTo(ultimo.get(m.idCorrelativo)!, 2);
          ultimo.set(m.idCorrelativo, antes + firmado);
          expect(antes + firmado).toBeGreaterThanOrEqual(0);
          neto += firmado;
        }
        expect(neto).toBeCloseTo(0, 2);
      }
    }));

    it('saldos antes del traslado: el primero parte de los saldos iniciales y el siguiente arrastra lo que movió el anterior', fakeAsync(() => {
      const ana = entrar('45872163');
      const registros = esperar(http.get<TrasladoRegistro[]>(`${API}/traslados`, { headers: ana })).valor!;
      const [primero, segundo] = [...registros].sort((a, b) => a.fechaRegistro.localeCompare(b.fechaRegistro));
      const saldosPrimero = esperar(http.get<{ idCorrelativo: string; saldoAntes: number }[]>(`${API}/traslados/${primero.id}/saldos`, { headers: ana })).valor!;
      expect(saldosPrimero.map((s) => s.idCorrelativo).sort()).toEqual(primero.movimientos.map((m) => m.idCorrelativo).sort());
      const comun = segundo.movimientos.find((m) => primero.movimientos.some((p) => p.idCorrelativo === m.idCorrelativo));
      if (comun) {
        const mov = primero.movimientos.find((m) => m.idCorrelativo === comun.idCorrelativo)!;
        const antesPrimero = saldosPrimero.find((s) => s.idCorrelativo === comun.idCorrelativo)!.saldoAntes;
        const antesSegundo = esperar(http.get<{ idCorrelativo: string; saldoAntes: number }[]>(`${API}/traslados/${segundo.id}/saldos`, { headers: ana })).valor!
          .find((s) => s.idCorrelativo === comun.idCorrelativo)!.saldoAntes;
        expect(antesSegundo).toBeCloseTo(antesPrimero + (mov.naturaleza === 'Débito' ? -mov.importe : mov.importe), 2);
      }
      expect(esperar(http.get(`${API}/traslados/no-existe/saldos`, { headers: ana })).error?.status).toBe(404);
    }));

    it('recorre el flujo: número TR-DTCR correlativo, verificar, y aprobar deja el documento Aprobado con las libretas movidas', fakeAsync(() => {
      const ana = entrar('45872163');
      const antes = esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!;
      const [origen, destino] = antes;
      const id = crearTraslado(ana, { cuentaBancaria: CUT, movimientos: [{ idCorrelativo: origen.idCorrelativo, naturaleza: 'Débito', importe: 1000 }, { idCorrelativo: destino.idCorrelativo, naturaleza: 'Crédito', importe: 1000 }] });

      // Hay 6 traslados de ejemplo: el nuevo es el 7.
      const elaborada = esperar(http.patch<{ numero: string }>(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
      expect(elaborada.valor?.numero).toMatch(/^TR-DTCR-00024-\d{4}-MEF-DGTP$/);
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));

      const luis = entrar('70318246');
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'APROBADO' }, { headers: luis }));

      const detalle = esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${id}`, { headers: luis })).valor!;
      expect(detalle.estado).toBe('APROBADO');
      expect(detalle.historialEstados?.map((h) => h.estadoNuevo)).toEqual(['NUEVO', 'ELABORADO', 'VERIFICADO', 'APROBADO']);

      const despues = esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!;
      expect(despues[0].saldoDisponible).toBe(origen.saldoDisponible - 1000);
      expect(despues[1].saldoDisponible).toBe(destino.saldoDisponible + 1000);

      const registro = esperar(http.get<TrasladoRegistro[]>(`${API}/traslados`, { headers: ana })).valor!.find((r) => r.documentoId === id);
      expect(registro?.modalidad).toBe('1 a 1');
      expect(registro?.secuencia).toBe('000020');
      // La fecha de traslado es la de Elaborado, no la de aprobación (2026-12-28).
      expect(registro?.fechaTraslado).toBe(detalle.historialEstados?.find((h) => h.estadoNuevo === 'ELABORADO')?.createdAt);

      const avisos = esperar(http.get<{ titulo: string; documento: { id: string } }[]>(`${API}/notificaciones`, { headers: ana })).valor!;
      expect(avisos.some((n) => n.documento.id === id && n.titulo === 'Solicitud aprobada')).toBeTrue();
    }));

    it('observar deja el traslado en Observado con el motivo en el historial', fakeAsync(() => {
      const ana = entrar('45872163');
      const [origen, destino] = esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!;
      const id = crearTraslado(ana, { cuentaBancaria: CUT, movimientos: [{ idCorrelativo: origen.idCorrelativo, naturaleza: 'Débito', importe: 100 }, { idCorrelativo: destino.idCorrelativo, naturaleza: 'Crédito', importe: 100 }] });
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));

      const luis = entrar('70318246');
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'OBSERVADO', comentario: 'Precise el destino.' }, { headers: luis }));

      const detalle = esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${id}`, { headers: ana })).valor!;
      expect(detalle.estado).toBe('OBSERVADO');
      expect(detalle.historialEstados?.map((h) => h.estadoNuevo)).toEqual(['NUEVO', 'ELABORADO', 'VERIFICADO', 'OBSERVADO']);
      expect(detalle.historialEstados?.find((h) => h.estadoNuevo === 'OBSERVADO')?.comentario).toBe('Precise el destino.');

      // Desde Elaborado el Creador vuelve a verificar o elimina.
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));
      expect(esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${id}`, { headers: ana })).valor?.estado).toBe('VERIFICADO');
    }));

    it('verificar revisa todas las reglas: débito mayor al saldo y totales que no cuadran', fakeAsync(() => {
      const ana = entrar('45872163');
      const [origen, destino] = esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!;
      const id = crearTraslado(ana, { cuentaBancaria: CUT, movimientos: [{ idCorrelativo: origen.idCorrelativo, naturaleza: 'Débito', importe: origen.saldoDisponible + 1 }, { idCorrelativo: destino.idCorrelativo, naturaleza: 'Crédito', importe: 5 }] });
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));

      const verificar = esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));
      const reglas = (verificar.error?.error.errores as ErrorTraslado[]).map((e) => e.regla);
      expect(verificar.error?.status).toBe(400);
      expect(reglas).toContain('El débito de cada origen no supera su saldo contable.');
      expect(reglas).toContain('El total de débitos es igual al total de créditos.');
      expect(esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${id}`, { headers: ana })).valor?.estado).toBe('ELABORADO');
    }));
  });

  describe('asignación financiera (RAFI)', () => {
    function crearAsignacion(headers: HttpHeaders, datos: AsignacionDatos): string {
      const tipos = esperar(http.get<{ id: string; codigo: string }[]>(`${API}/tipos-documento`, { headers })).valor!;
      const tipo = tipos.find((t) => t.codigo === 'RAFI')!;
      const creada = esperar(http.post<SolicitudResponse>(`${API}/solicitudes`, { tipoDocumentoId: tipo.id, tipoAccion: 'creacion', organoLinea: 'DGTP', justificacion: 'Asignación de prueba' }, { headers }));
      const id = creada.valor!.id;
      esperar(http.post(`${API}/solicitudes/${id}/asignacion`, datos, { headers }));
      return id;
    }

    /** Una cuenta principal y, después, solo cuentas del concepto de `datos` (Canon Minero). */
    const paraAsignar = (l: LibretaSaldo[]): LibretaSaldo[] => [l[0], ...l.slice(1).filter((x) => esDelConcepto(x.idCorrelativo, '15'))];

    function datos(origen: string, destinos: [string, number][], extra: Partial<AsignacionDatos> = {}): AsignacionDatos {
      const asignaciones = destinos.map(([destino, importe]) => ({ origen, destino, importe }));
      return {
        cuentaBancaria: CUT,
        tipoDestino: 'AF',
        concepto: '15',
        periodicidad: { tipo: 'mensual', anio: 2026, mesAsignacion: 11 },
        movimientos: movimientosAsignacion(origen, asignaciones),
        clasificadoresIngreso: ['1.4.1.4.1.1'],
        asignaciones,
        ...extra,
      };
    }

    it('trae ocho documentos de ejemplo (dos de la PCM) y dos registros aprobados', fakeAsync(() => {
      const ana = entrar('45872163');
      const bandeja = esperar(http.get<{ total: number }>(`${API}/solicitudes/bandeja-creador?tipos=RAFI&page=1&limit=25`, { headers: ana })).valor!;
      expect(bandeja.total).toBe(8);
      const registros = esperar(http.get<AsignacionRegistro[]>(`${API}/asignaciones`, { headers: ana })).valor!;
      expect(registros.length).toBe(2);
    }));

    it('recorre el flujo: número AF-DAF, verificar y aprobar mueve las libretas y crea el registro', fakeAsync(() => {
      const ana = entrar('45872163');
      const antes = esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!;
      const [origen, d1, d2] = paraAsignar(antes);
      const id = crearAsignacion(ana, datos(origen.idCorrelativo, [[d1.idCorrelativo, 600], [d2.idCorrelativo, 400]]));

      const elaborada = esperar(http.patch<{ numero: string }>(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
      expect(elaborada.valor?.numero).toMatch(/^AF-DAF-00009-\d{4}-MEF-DGTP$/);
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));

      const luis = entrar('70318246');
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'APROBADO' }, { headers: luis }));
      expect(esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${id}`, { headers: luis })).valor?.estado).toBe('APROBADO');

      const despues = esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!;
      expect(despues.find((l) => l.idCorrelativo === origen.idCorrelativo)!.saldoDisponible).toBe(origen.saldoDisponible - 1000);
      expect(despues.find((l) => l.idCorrelativo === d1.idCorrelativo)!.saldoDisponible).toBe(d1.saldoDisponible + 600);
      expect(despues.find((l) => l.idCorrelativo === d2.idCorrelativo)!.saldoDisponible).toBe(d2.saldoDisponible + 400);

      const registro = esperar(http.get<AsignacionRegistro[]>(`${API}/asignaciones`, { headers: ana })).valor!.find((r) => r.documentoId === id);
      expect(registro?.total).toBe(1000);
      expect(registro?.secuencia).toBe('000003');
    }));

    it('verificar exige el período completo y que el importe no supere el saldo del origen', fakeAsync(() => {
      const ana = entrar('45872163');
      const [origen, destino] = paraAsignar(esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!);
      const id = crearAsignacion(ana, datos(origen.idCorrelativo, [[destino.idCorrelativo, origen.saldoDisponible + 1]], {
        periodicidad: { tipo: 'semestral', anio: 2026 },
      }));
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));

      const verificar = esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));
      const campos = (verificar.error?.error.errores as ErrorTraslado[]).map((e) => e.campo);
      expect(verificar.error?.status).toBe(400);
      expect(campos).toContain('Período');
      expect((verificar.error?.error.errores as ErrorTraslado[]).map((e) => e.regla)).toContain('El débito de cada origen no supera su saldo contable.');
    }));

    it('un borrador sin destinos conserva su cuenta de origen', fakeAsync(() => {
      const ana = entrar('45872163');
      const id = crearAsignacion(ana, { ...datos('', []), origen: '0000000010' });
      const s = esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${id}`, { headers: ana })).valor!;
      expect(s.detalleAsignacion?.origen).toBe('0000000010');
      expect(s.detalleAsignacion?.movimientos).toEqual([]);
    }));

    it('verificar rechaza una cuenta bancaria en dólares: de momento solo soles', fakeAsync(() => {
      const ana = entrar('45872163');
      const id = crearAsignacion(ana, datos('0000000010', [], { cuentaBancaria: '12073303572000000003' }));
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
      const verificar = esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));
      expect(verificar.error?.status).toBe(400);
      expect((verificar.error?.error.errores as ErrorTraslado[]).map((e) => e.motivo)).toContain('De momento solo se admiten cuentas bancarias en soles.');
    }));

    it('verificar rechaza los destinos que no son del concepto financiero', fakeAsync(() => {
      const ana = entrar('45872163');
      const [origen, destino] = paraAsignar(esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!);
      // FONCOR (5.15) con una cuenta de Canon (5.18).
      const id = crearAsignacion(ana, datos(origen.idCorrelativo, [[destino.idCorrelativo, 10]], { concepto: '25' }));
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
      const verificar = esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));
      expect(verificar.error?.status).toBe(400);
      expect((verificar.error?.error.errores as ErrorTraslado[]).map((e) => e.motivo)).toEqual(['No es del concepto financiero «013 - FONCOR».']);
    }));

    describe('UE MINCETUR con sus cuentas SUNAT (2026-12-30)', () => {
      const CASINOS = '0000000014';
      const TESORO = '0000000010';
      const PROPIA = '0000000087';
      const crear = (ue: HttpHeaders, origen: string, destino: string, extra: Partial<AsignacionDatos> = {}): string => {
        const id = crearAsignacion(ue, { ...datos(origen, [[destino, 100]], { concepto: '', ...extra }), origen });
        esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ue }));
        return id;
      };
      const pasar = (h: HttpHeaders, id: string, estadoNuevo: string, extra = {}) =>
        esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo, ...extra }, { headers: h }));
      const motivos = (r: { error?: { error: { errores: ErrorTraslado[] } } | null }): string[] => (r.error?.error.errores ?? []).map((e) => e.motivo);

      it('recorre el flujo sin concepto y descuenta la cuenta SUNAT', fakeAsync(() => {
        const ue = entrar('44926317');
        const saldo = (cuenta: string): number =>
          esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ue })).valor!.find((l) => l.idCorrelativo === cuenta)!.saldoDisponible;
        const antes = [saldo(CASINOS), saldo(PROPIA)];
        const id = crear(ue, CASINOS, PROPIA);
        expect(pasar(ue, id, 'VERIFICADO').error).toBeUndefined();
        const validador = entrar(USUARIOS_DEMO.find((u) => u.perfiles.some((p) => p.permisos?.includes('document.validate')) && u.perfiles.length === 1)!.dni);
        expect(pasar(validador, id, 'VALIDADO', { origenAsignacion: CASINOS }).error).toBeUndefined();
        expect(pasar(entrar('70318246'), id, 'APROBADO').error).toBeUndefined();
        expect([saldo(CASINOS), saldo(PROPIA)]).toEqual([antes[0] - 100, antes[1] + 100]);
      }));

      it('verificar rechaza un origen o un destino de otra entidad, y un concepto que no es el de la cuenta', fakeAsync(() => {
        const ue = entrar('44926317');
        expect(motivos(pasar(ue, crear(ue, TESORO, PROPIA), 'VERIFICADO'))).toEqual(['No es una cuenta de la recaudación SUNAT de su entidad.']);
        expect(motivos(pasar(ue, crear(ue, CASINOS, TESORO), 'VERIFICADO'))).toEqual(['No es una cuenta de su entidad con fuente de financiamiento.']);
        expect(motivos(pasar(ue, crear(ue, CASINOS, PROPIA, { concepto: '25' }), 'VERIFICADO'))).toEqual(['No es del concepto financiero «013 - FONCOR».']);
      }));

      it('la DGTP sigue necesitando el concepto', fakeAsync(() => {
        const ana = entrar('45872163');
        expect(motivos(pasar(ana, crear(ana, CASINOS, PROPIA), 'VERIFICADO'))).toEqual(['Seleccione el concepto financiero.']);
      }));
    });

    it('los documentos de ejemplo solo tienen destinos de su concepto', fakeAsync(() => {
      const ana = entrar('45872163');
      const docs = esperar(http.get<SolicitudResponse[]>(`${API}/solicitudes/bandeja-creador?tipos=RAFI`, { headers: ana })).valor!;
      expect(docs.length).toBe(8);
      for (const doc of docs) {
        const d = esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${doc.id}`, { headers: ana })).valor!.detalleAsignacion!;
        expect(d.asignaciones.every((a) => esDelConcepto(a.destino, d.concepto))).withContext(doc.id).toBeTrue();
      }
    }));

    it('verificar exige un concepto del catálogo', fakeAsync(() => {
      const ana = entrar('45872163');
      const [origen, destino] = paraAsignar(esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!);
      for (const concepto of [null, '999']) {
        const id = crearAsignacion(ana, datos(origen.idCorrelativo, [[destino.idCorrelativo, 10]], { concepto }));
        esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
        const verificar = esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));
        expect((verificar.error?.error.errores as ErrorTraslado[]).map((e) => e.campo)).toEqual(['Concepto financiero']);
      }
    }));

    it('la DGTP ve todos; la entidad solo los suyos (ni los de la DGTP); solo la entidad que lo creó lo trabaja y solo la DGTP aprueba', fakeAsync(() => {
      const ana = entrar('45872163');
      const lucia = entrar('43718520');
      const [origen, destino] = paraAsignar(esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: ana })).valor!);
      const deLaDgtp = crearAsignacion(ana, datos(origen.idCorrelativo, [[destino.idCorrelativo, 10]]));
      esperar(http.patch(`${API}/solicitudes/${deLaDgtp}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
      const deLaEntidad = crearAsignacion(lucia, datos(origen.idCorrelativo, [[destino.idCorrelativo, 10]]));
      esperar(http.patch(`${API}/solicitudes/${deLaEntidad}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: lucia }));

      // Ver: la DGTP ve los dos; la entidad solo el suyo y no puede abrir el de la DGTP (2026-12-17).
      const ids = (h: HttpHeaders) => esperar(http.get<SolicitudResponse[]>(`${API}/solicitudes/bandeja-creador?tipos=RAFI`, { headers: h })).valor!.map((x) => x.id);
      expect(ids(lucia)).toContain(deLaEntidad);
      expect(ids(lucia)).not.toContain(deLaDgtp);
      expect(ids(ana)).toEqual(jasmine.arrayContaining([deLaDgtp, deLaEntidad]));
      expect(esperar(http.get(`${API}/solicitudes/${deLaDgtp}`, { headers: lucia })).error?.status).toBe(403);

      // Editar: solo el propio.
      const ajeno = esperar(http.patch(`${API}/solicitudes/${deLaDgtp}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: lucia }));
      expect(ajeno.error?.status).toBe(403);
      expect(esperar(http.post(`${API}/solicitudes/${deLaEntidad}/asignacion`, datos(origen.idCorrelativo, [[destino.idCorrelativo, 5]]), { headers: ana })).error?.status).toBe(403);

      // El validador de la DGTP no evalúa los formatos de la DGTP: van directo del creador al aprobador.
      const renato = entrar('42617385');
      expect(esperar(http.patch(`${API}/solicitudes/${deLaDgtp}/estado`, { estadoNuevo: 'RECHAZADO', comentario: 'x' }, { headers: renato })).error?.status).toBe(403);
      // El visualizador de la entidad solo consulta.
      const diego = entrar('47205319');
      expect(esperar(http.patch(`${API}/solicitudes/${deLaEntidad}/estado`, { estadoNuevo: 'RECHAZADO', comentario: 'x' }, { headers: diego })).error).toBeDefined();
    }));

    it('el formato de una entidad lo valida el validador de la DGTP antes de que el aprobador lo apruebe (MSG-101)', fakeAsync(() => {
      const lucia = entrar('43718520');
      const diego = entrar('42617385');
      const luis = entrar('70318246');
      const [origen, destino] = paraAsignar(esperar(http.get<LibretaSaldo[]>(`${API}/traslados/libretas?cuenta=${CUT}`, { headers: lucia })).valor!);
      const id = crearAsignacion(lucia, datos(origen.idCorrelativo, [[destino.idCorrelativo, 10]]));
      const cambiar = (h: HttpHeaders, estadoNuevo: string, comentario?: string) =>
        esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo, comentario }, { headers: h }));
      const estado = () => esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${id}`, { headers: lucia })).valor!;
      const enBandeja = (h: HttpHeaders) =>
        esperar(http.get<SolicitudResponse[]>(`${API}/solicitudes/bandeja-aprobador?tipos=RAFI`, { headers: h })).valor!.some((x) => x.id === id);
      cambiar(lucia, 'ELABORADO');
      cambiar(lucia, 'VERIFICADO');

      // Verificado: la DGTP no lo ve ni lo aprueba; el validador sí lo ve.
      expect(enBandeja(luis)).toBeFalse();
      expect(enBandeja(diego)).toBeTrue();
      expect(cambiar(luis, 'APROBADO').error?.status).toBe(409);

      // Observar del validador: queda Observado y la entidad lo corrige y lo vuelve a verificar.
      cambiar(diego, 'OBSERVADO', 'Revise el importe.');
      expect(estado().estado).toBe('OBSERVADO');
      cambiar(lucia, 'VERIFICADO');

      // Validar exige la cuenta de origen, que completa el validador de la DGTP (2026-12-16).
      expect(cambiar(diego, 'VALIDADO').error?.status).toBe(400);
      // También confirma o corrige la periodicidad referencial de la entidad (2026-12-17).
      const periodicidad = { tipo: 'semestral', anio: 2026, semestre: 1 as const };
      const validar = esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VALIDADO', origenAsignacion: origen.idCorrelativo, periodicidad }, { headers: diego }));
      expect(validar.error).toBeUndefined();
      expect(estado().detalleAsignacion?.periodicidad).toEqual(jasmine.objectContaining({ tipo: 'semestral', semestre: 1 }));
      expect(estado().historialEstados?.some((h) => h.estadoNuevo === 'VALIDADO' && !!h.comentario?.includes('Período ajustado'))).toBeTrue();
      // Queda Validado con el origen grabado, deja su fila en el historial y avisa a la DGTP.
      expect(estado().estado).toBe('VALIDADO');
      expect(estado().detalleAsignacion?.movimientos.find((m) => m.naturaleza === 'Débito')?.idCorrelativo).toBe(origen.idCorrelativo);
      expect(estado().historialEstados?.some((h) => h.estadoNuevo === 'VALIDADO')).toBeTrue();
      const avisos = esperar(http.get<{ mensaje: string }[]>(`${API}/notificaciones`, { headers: luis })).valor!;
      expect(avisos.some((n) => n.mensaje.includes('ha sido validado y espera su aprobación'))).toBeTrue();
      const avisosValidador = esperar(http.get<{ mensaje: string }[]>(`${API}/notificaciones`, { headers: diego })).valor!;
      expect(avisosValidador.some((n) => n.mensaje.includes('ha sido validado'))).toBeFalse();
      expect(avisosValidador.some((n) => n.mensaje.includes('espera su validación'))).toBeTrue();

      // La DGTP aprueba el validado; el validador ya no actúa.
      expect(cambiar(diego, 'RECHAZADO', 'x').error?.status).toBe(409);
      expect(cambiar(luis, 'APROBADO').error).toBeUndefined();
      expect(estado().estado).toBe('APROBADO');
    }));
  });

  it('observar pide comentario y el creador puede eliminar la solicitud observada, también después de corregirla', fakeAsync(() => {
    const luis = entrar('70318246');
    const bandeja = esperar(http.get<SolicitudResponse[]>(`${API}/solicitudes/bandeja-aprobador?tipos=RTCR`, { headers: luis }));
    const verificada = bandeja.valor!.find((s) => s.estado === 'VERIFICADO')!;

    expect(esperar(http.patch(`${API}/solicitudes/${verificada.id}/estado`, { estadoNuevo: 'OBSERVADO' }, { headers: luis })).error?.status).toBe(400);
    esperar(http.patch(`${API}/solicitudes/${verificada.id}/estado`, { estadoNuevo: 'OBSERVADO', comentario: 'Falta la constancia.' }, { headers: luis }));

    const ana = entrar('45872163');
    esperar(http.patch(`${API}/solicitudes/${verificada.id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
    const eliminar = esperar(http.patch(`${API}/solicitudes/${verificada.id}/estado`, { estadoNuevo: 'ELIMINADO' }, { headers: ana }));

    expect(eliminar.error).toBeUndefined();
  }));

  describe('registro automático de saldos de apertura (RASA)', () => {
    it('lo crea el sistema: no se puede crear; ambos roles ven Registrado, Procesado y Rechazado y solo los Procesados tienen registros', fakeAsync(() => {
      const ana = entrar('45872163');
      const luis = entrar('70318246');
      const tipos = esperar(http.get<{ codigo: string }[]>(`${API}/tipos-documento`, { headers: ana })).valor!;
      const deAna = esperar(http.get<SolicitudResponse[]>(`${API}/solicitudes/bandeja-creador?tipos=RASA`, { headers: ana })).valor!;
      const deLuis = esperar(http.get<SolicitudResponse[]>(`${API}/solicitudes/bandeja-aprobador?tipos=RASA`, { headers: luis })).valor!;
      const registros = esperar(http.get<SaldoInicialRegistro[]>(`${API}/saldos-iniciales`, { headers: ana })).valor!;

      expect(tipos.some((t) => t.codigo === 'RASA')).toBeFalse();
      // CP18: también los Registrado; RN-2012: el Rechazado queda en consulta.
      expect(deAna.map((s) => s.estado).sort()).toEqual(['PROCESADO', 'RECHAZADO', 'REGISTRADO']);
      expect(deLuis.map((s) => s.estado).sort()).toEqual(['PROCESADO', 'RECHAZADO', 'REGISTRADO']);
      for (const s of deAna) {
        expect(s.numero).toMatch(/^SI-DRSI-\d{5}-\d{4}-MEF-DGTP$/);
        const suyos = registros.filter((r) => r.documentoId === s.id);
        // RN-2012: sin secuencia ni registro consolidado si no está Procesado.
        expect(suyos.length).toBe(s.estado === 'PROCESADO' ? s.detalleSaldosIniciales!.saldos.length : 0);
        expect(suyos.every((r) => r.automatico && r.movimiento === 'SIA001 - Saldo de Apertura' && /^\d{6}$/.test(r.secuencia ?? ''))).toBeTrue();
      }
    }));
  });

  describe('ajuste de saldo inicial (RSIN, tipo de operación 2)', () => {
    it('ajusta una sola cuenta ya registrada: el aprobado crea un registro ASC002 y el saldo original no cambia', fakeAsync(() => {
      const ana = entrar('45872163');
      const bandeja = esperar(http.get<SolicitudResponse[]>(`${API}/solicitudes/bandeja-creador?tipos=RSIN`, { headers: ana })).valor!;
      const registros = esperar(http.get<SaldoInicialRegistro[]>(`${API}/saldos-iniciales`, { headers: ana })).valor!;
      const ajustes = bandeja.filter((s) => s.detalleSaldosIniciales?.saldos.some((x) => x.ajuste));

      expect(ajustes.map((s) => s.estado).sort()).toEqual(['APROBADO', 'APROBADO', 'APROBADO']);
      for (const s of ajustes) {
        const [saldo, ...resto] = s.detalleSaldosIniciales!.saldos;
        expect(resto.length).toBe(0);
        const original = registros.find((r) => r.secuencia === saldo.ajuste!.secuenciaReferencia)!;
        expect(original.cuentaBancaria).toBe(saldo.cuentaBancaria);
        expect(original.ajuste).toBeUndefined();
        expect(original.movimiento).toBe('SI0001 - Saldo Inicial');
        expect(original.importeCuenta).toBe(saldo.ajuste!.saldoInicial);
        const suyo = registros.filter((r) => r.documentoId === s.id);
        expect(suyo.length).toBe(s.estado === 'APROBADO' ? 1 : 0);
        if (suyo[0]) expect(suyo[0].movimiento).toBe('ASC002 - Ajuste del Saldo Inicial');
      }
    }));
  });

  describe('documentos de autorización (RAUT)', () => {
    const ROSA = '46153928';

    function crearRaut(headers: HttpHeaders, tipoAccion: string): { id?: string; status?: number } {
      const tipos = esperar(http.get<{ id: string; codigo: string; accionesPermitidas: { tipoAccion: string }[] }[]>(`${API}/tipos-documento`, { headers })).valor!;
      const tipo = tipos.find((t) => t.codigo === 'RAUT')!;
      expect(tipo.accionesPermitidas.map((a) => a.tipoAccion)).toEqual(['creacion', 'modificacion']);
      const r = esperar(http.post<SolicitudResponse>(`${API}/solicitudes`, { tipoDocumentoId: tipo.id, tipoAccion }, { headers }));
      return { id: r.valor?.id, status: r.error?.status };
    }

    const estado = (headers: HttpHeaders, id: string, estadoNuevo: string) =>
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo }, { headers }));

    it('solo el creador autorizador crea documentos RAUT', fakeAsync(() => {
      expect(crearRaut(entrar('45872163'), 'creacion').status).toBe(403);
      expect(crearRaut(entrar(ROSA), 'creacion').id).toBeTruthy();
    }));

    it('la vigencia exige ambas fechas, hasta ≥ desde y como máximo 3 días', fakeAsync(() => {
      const rosa = entrar(ROSA);
      const id = crearRaut(rosa, 'creacion').id!;
      const base = { procedimiento: 'saldos-iniciales', responsable: 'RU41023', cuentaBancaria: '11040103570200000000', estado: 'Activo' };
      const guardar = (extra: object) => esperar(http.post(`${API}/solicitudes/${id}/autorizacion`, { ...base, ...extra }, { headers: rosa }));
      const hoy = new Date().toISOString().slice(0, 10);
      const dia = (n: number) => sumarDias(hoy, n);
      expect(guardar({ fechaDesde: dia(0), fechaHasta: null }).error?.status).toBe(400);
      expect(guardar({ fechaDesde: dia(9), fechaHasta: dia(0) }).error?.status).toBe(400);
      expect(guardar({ fechaDesde: dia(0), fechaHasta: dia(4) }).error?.status).toBe(400);
      // RN-3007: la fecha desde no puede ser anterior a la de registro.
      expect(guardar({ fechaDesde: dia(-1), fechaHasta: dia(1) }).error?.error.message).toContain('anterior a la fecha de registro');
      expect(guardar({ fechaDesde: dia(0), fechaHasta: dia(3) }).error).toBeUndefined();
    }));

    it('Autorizar (desde NUEVO o ELABORADO) aprueba en un paso: elaborado y aprobado por el creador, verificado por el sistema; vigencia NO deja el registro Inactivo', fakeAsync(() => {
      const rosa = entrar(ROSA);
      const registros = () => esperar(http.get<AutorizacionRegistro[]>(`${API}/autorizaciones`, { headers: rosa })).valor!;
      const antes = registros().length;

      const creacion = crearRaut(rosa, 'creacion').id!;
      const hoy = new Date().toISOString().slice(0, 10);
      const datos = { procedimiento: 'saldos-iniciales', responsable: 'RU41023', cuentaBancaria: '11040103570200000000', estado: 'Activo', fechaDesde: hoy, fechaHasta: sumarDias(hoy, 2) };
      expect(esperar(http.post(`${API}/solicitudes/${creacion}/autorizacion`, datos, { headers: rosa })).error).toBeUndefined();
      expect(estado(rosa, creacion, 'ELABORADO').error).toBeUndefined();
      // Otro creador no puede autorizarlo; el creador autorizador lo autoriza desde ELABORADO.
      expect(estado(entrar('45872163'), creacion, 'APROBADO').error?.status).toBe(403);
      expect(estado(rosa, creacion, 'APROBADO').error).toBeUndefined();
      const detalle = esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${creacion}`, { headers: rosa })).valor!;
      expect(detalle.historialEstados!.map((h) => `${h.estadoNuevo}:${h.creador?.nombres}`)).toEqual(['NUEVO:Santiago', 'ELABORADO:Santiago', 'VERIFICADO:SIAF RP', 'APROBADO:Santiago']);
      const nueva = registros().find((r) => r.documentoId === creacion)!;
      expect(registros().length).toBe(antes + 1);
      expect([nueva.estado, nueva.fechaDesde, nueva.fechaHasta]).toEqual(['Activo', hoy, sumarDias(hoy, 2)]);
      // RN-3008: la misma combinación no admite un periodo superpuesto.
      const otra = crearRaut(rosa, 'creacion').id!;
      expect(esperar(http.post(`${API}/solicitudes/${otra}/autorizacion`, datos, { headers: rosa })).error?.error.message).toContain('se superpone');

      const modificacion = crearRaut(rosa, 'modificacion').id!;
      const vigencia = { ...datos, registroId: nueva.id, tipoModificacion: 'vigencia' };
      const guardarMod = (extra: object) => esperar(http.post(`${API}/solicitudes/${modificacion}/autorizacion`, { ...vigencia, ...extra }, { headers: rosa }));
      // SÍ sin cambiar la fecha hasta no es una modificación.
      expect(guardarMod({}).error?.status).toBe(400);
      // La ampliación es de 2 días como máximo.
      expect(guardarMod({ fechaHasta: sumarDias(hoy, 5) }).error?.status).toBe(400);
      expect(guardarMod({ fechaHasta: sumarDias(hoy, 4) }).error).toBeUndefined();
      expect(guardarMod({ estado: 'Inactivo' }).error).toBeUndefined();
      // Autorizar directo desde NUEVO, sin grabar.
      expect(estado(rosa, modificacion, 'APROBADO').error).toBeUndefined();
      expect(esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${modificacion}`, { headers: rosa })).valor!.numero).toBeTruthy();

      const modificada = registros().find((r) => r.id === nueva.id)!;
      expect(registros().length).toBe(antes + 1);
      // NO: queda Inactivo y conserva sus fechas.
      expect([modificada.estado, modificada.fechaDesde, modificada.fechaHasta, modificada.documentoId]).toEqual(['Inactivo', hoy, sumarDias(hoy, 2), modificacion]);
      expect(modificada.documentos.map((d) => d.tipoAccion)).toEqual(['creacion', 'modificacion']);
    }));
    function crearRsinAjuste(ana: HttpHeaders): string {
      const tipos = esperar(http.get<{ id: string; codigo: string }[]>(`${API}/tipos-documento`, { headers: ana }));
      const tipo = tipos.valor!.find((t) => t.codigo === 'RSIN')!;
      return esperar(http.post<SolicitudResponse>(`${API}/solicitudes`, { tipoDocumentoId: tipo.id, tipoAccion: 'creacion' }, { headers: ana })).valor!.id;
    }

    it('ajuste: exige una autorización vigente, guarda el neto, uno en curso por cuenta y al aprobarse la autorización queda inactiva', fakeAsync(() => {
      const ana = entrar('45872163');
      const cuenta = '11040103570200000000';
      const [l1, l2] = cuentasRegistroDe(cuenta).map((c) => c.idCorrelativo);
      const ajuste = (id: string) => esperar(http.post(`${API}/solicitudes/${id}/saldos-iniciales`, {
        entidadFinanciera: '0001',
        saldos: [{
          id: 'aj-1', fechaOperacion: '2026-07-17', cuentaBancaria: cuenta, moneda: 'PEN', tipoCambio: 1, importeCuenta: 0, importeNacional: 0,
          libretas: [{ idCorrelativo: l1, importe: 3000, naturaleza: 'Crédito' }, { idCorrelativo: l2, importe: 1000, naturaleza: 'Débito' }],
          ajuste: { naturaleza: 'Crédito', secuenciaReferencia: '', saldoInicial: 0, libretasIniciales: [] },
        }],
      }, { headers: ana }));
      const sinAutorizacion = crearRsinAjuste(ana);
      expect(ajuste(sinAutorizacion).error?.error.message).toContain('autorización vigente');

      const rosa = entrar(ROSA);
      const raut = crearRaut(rosa, 'creacion').id!;
      const hoy = new Date().toISOString().slice(0, 10);
      esperar(http.post(`${API}/solicitudes/${raut}/autorizacion`, { procedimiento: 'saldos-iniciales', responsable: 'RU41023', cuentaBancaria: cuenta, estado: 'Activo', fechaDesde: hoy, fechaHasta: sumarDias(hoy, 2) }, { headers: rosa }));
      expect(estado(rosa, raut, 'APROBADO').error).toBeUndefined();
      const vigentes = () => esperar(http.get<AutorizacionVigente[]>(`${API}/autorizaciones/vigentes`, { headers: ana })).valor!;
      expect(vigentes().map((v) => v.cuentaBancaria)).toEqual([cuenta]);

      const id = crearRsinAjuste(ana);
      expect(ajuste(id).error).toBeUndefined();
      const saldo = esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${id}`, { headers: ana })).valor!.detalleSaldosIniciales!.saldos[0];
      expect([saldo.importeCuenta, saldo.ajuste?.naturaleza]).toEqual([2000, 'Crédito']);
      expect(saldo.ajuste?.saldoInicial).toBeGreaterThan(0);
      // En curso: la autorización sigue vigente (con su documento) y no se crea otro ajuste de la cuenta.
      expect(vigentes().map((v) => v.documentoEnCurso)).toEqual([id]);
      expect(ajuste(id).error).toBeUndefined();
      expect(ajuste(crearRsinAjuste(ana)).error?.error.message).toContain('en curso');
      // Aprobado el ajuste, la autorización termina.
      expect(estado(ana, id, 'ELABORADO').error).toBeUndefined();
      expect(estado(ana, id, 'VERIFICADO').error).toBeUndefined();
      expect(estado(entrar('70318246'), id, 'APROBADO').error).toBeUndefined();
      expect(vigentes()).toEqual([]);
    }));

  });

  describe('saldos iniciales (RSIN)', () => {
    const SALDOS: SaldosInicialesDatos = {
      entidadFinanciera: '0001',
      saldos: [{
        id: 'nuevo-1',
        // Cuenta en dólares, en un año sin saldo inicial aprobado (RN-1022: uno por cuenta y año fiscal).
        fechaOperacion: '2025-07-13',
        cuentaBancaria: '12073303572000000003',
        moneda: 'USD',
        tipoCambio: 1,
        // Totales inventados: el backend los recalcula desde las libretas.
        importeCuenta: 1,
        importeNacional: 1,
        libretas: [{ idCorrelativo: '0000090212', importe: 50000 }, { idCorrelativo: '0000090213', importe: 50000 }],
      }],
    };

    function crearRsin(ana: HttpHeaders): string {
      const tipos = esperar(http.get<{ id: string; codigo: string }[]>(`${API}/tipos-documento`, { headers: ana }));
      const tipo = tipos.valor!.find((t) => t.codigo === 'RSIN')!;
      return esperar(http.post<SolicitudResponse>(`${API}/solicitudes`, { tipoDocumentoId: tipo.id, tipoAccion: 'creacion' }, { headers: ana })).valor!.id;
    }

    it('recalcula los importes, se elabora sin sustento y numera con su propio código', fakeAsync(() => {
      const ana = entrar('45872163');
      const id = crearRsin(ana);
      esperar(http.post(`${API}/solicitudes/${id}/saldos-iniciales`, SALDOS, { headers: ana }));
      const elaborar = esperar(http.patch<{ numero: string }>(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));

      expect(elaborar.valor?.numero).toMatch(/^SI-DRSI-\d{5}-\d{4}-MEF-DGTP$/);
      const saldo = esperar(http.get<SolicitudResponse>(`${API}/solicitudes/${id}`, { headers: ana })).valor!.detalleSaldosIniciales!.saldos[0];
      expect(saldo.importeCuenta).toBe(100000);
      expect(saldo.tipoCambio).toBeGreaterThanOrEqual(3.39);
      expect(saldo.tipoCambio).toBeLessThanOrEqual(3.45);
      // RN-1031: suma de cada libreta convertida y redondeada.
      expect(saldo.importeNacional).toBe(Math.round(2 * Math.round(50000 * saldo.tipoCambio * 100)) / 100);
    }));

    it('RN-1022: no admite un segundo saldo inicial para una cuenta con saldo aprobado en el periodo', fakeAsync(() => {
      const ana = entrar('45872163');
      const id = crearRsin(ana);
      const conSaldo = { ...SALDOS, saldos: [{ ...SALDOS.saldos[0], fechaOperacion: '2026-07-13', cuentaBancaria: '11040103570200000000', moneda: 'PEN', libretas: [{ idCorrelativo: '0000004344', importe: 10 }] }] };
      const r = esperar(http.post(`${API}/solicitudes/${id}/saldos-iniciales`, conSaldo, { headers: ana }));
      expect(r.error?.error.message).toContain('ya tiene un saldo inicial aprobado');
    }));

    it('RN-1002 / RN-1042: un Observado no se verifica directo y sí se puede eliminar', fakeAsync(() => {
      const ana = entrar('45872163');
      const luis = entrar('70318246');
      const id = crearRsin(ana);
      esperar(http.post(`${API}/solicitudes/${id}/saldos-iniciales`, SALDOS, { headers: ana }));
      const cambiar = (h: HttpHeaders, estadoNuevo: string, comentario?: string) =>
        esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo, comentario }, { headers: h }));
      cambiar(ana, 'ELABORADO');
      expect(cambiar(ana, 'VERIFICADO').error).toBeUndefined();
      expect(cambiar(luis, 'OBSERVADO', 'Revise la fecha.').error).toBeUndefined();
      expect(cambiar(ana, 'VERIFICADO').error?.status).toBe(409);
      expect(cambiar(ana, 'ELIMINADO').error).toBeUndefined();
    }));

    it('rechaza una entidad financiera que no existe o una cuenta bancaria repetida', fakeAsync(() => {
      const ana = entrar('45872163');
      const id = crearRsin(ana);
      const otraEntidad = esperar(http.post(`${API}/solicitudes/${id}/saldos-iniciales`, { ...SALDOS, entidadFinanciera: '0018' }, { headers: ana }));
      const repetida = esperar(http.post(`${API}/solicitudes/${id}/saldos-iniciales`, { ...SALDOS, saldos: [SALDOS.saldos[0], { ...SALDOS.saldos[0], id: 'nuevo-2' }] }, { headers: ana }));

      // La demo tiene una sola entidad financiera (BCRP): otra no existe.
      expect(otraEntidad.error?.error.message).toContain('entidad financiera');
      expect(repetida.error?.error.message).toContain('no puede repetirse');
    }));

    it('al aprobar, cada saldo recibe su secuencia y pasa a los registros', fakeAsync(() => {
      const ana = entrar('45872163');
      const luis = entrar('70318246');
      // Sin semilla verificada: se verifica uno de la cuenta en dólares, en un año sin saldo inicial.
      const id = crearRsin(ana);
      esperar(http.post(`${API}/solicitudes/${id}/saldos-iniciales`, SALDOS, { headers: ana }));
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'ELABORADO' }, { headers: ana }));
      esperar(http.patch(`${API}/solicitudes/${id}/estado`, { estadoNuevo: 'VERIFICADO' }, { headers: ana }));
      const verificada = { id };
      const antes = esperar(http.get<SaldoInicialRegistro[]>(`${API}/saldos-iniciales`, { headers: luis })).valor!.length;

      esperar(http.patch(`${API}/solicitudes/${verificada.id}/estado`, { estadoNuevo: 'APROBADO' }, { headers: luis }));

      const registros = esperar(http.get<SaldoInicialRegistro[]>(`${API}/saldos-iniciales`, { headers: luis })).valor!;
      const nuevos = registros.filter((r) => r.documentoId === verificada.id);
      expect(registros.length).toBe(antes + nuevos.length);
      expect(nuevos.length).toBeGreaterThan(0);
      expect(nuevos.every((r) => /^\d{6}$/.test(r.secuencia ?? ''))).toBeTrue();
    }));
  });

  it('deja pasar lo que no es de la API (los assets)', () => {
    http.get('assets/datos.json').subscribe();

    red.expectOne('assets/datos.json').flush({});
  });
});
