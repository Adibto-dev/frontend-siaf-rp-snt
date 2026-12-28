import { FECHA_SIN_ELABORAR, aplicarFormatoFecha, fechaEscritaAIso, fechaElaboracion, ddmmyyyyToIso, formatFechaCorta, formatFechaHora, isoToDdmmyyyy } from './fecha.util';

describe('fecha.util (compartido)', () => {
  describe('ddmmyyyyToIso', () => {
    it('convierte dd/mm/yyyy a yyyy-MM-dd', () => {
      expect(ddmmyyyyToIso('13/02/2026')).toBe('2026-02-13');
    });

    it('devuelve cadena vacía si el formato es inválido', () => {
      expect(ddmmyyyyToIso('2026-02-13')).toBe('');
      expect(ddmmyyyyToIso('')).toBe('');
    });
  });

  describe('isoToDdmmyyyy', () => {
    it('convierte yyyy-MM-dd a dd/mm/yyyy', () => {
      expect(isoToDdmmyyyy('2026-02-13')).toBe('13/02/2026');
    });

    it('acepta datetime ISO completo (toma solo la fecha)', () => {
      expect(isoToDdmmyyyy('2026-02-13T15:30:00.000Z')).toBe('13/02/2026');
    });

    it('devuelve cadena vacía si el formato es inválido', () => {
      expect(isoToDdmmyyyy('13/02/2026')).toBe('');
      expect(isoToDdmmyyyy('')).toBe('');
    });
  });

  it('las conversiones son inversas entre sí', () => {
    expect(isoToDdmmyyyy(ddmmyyyyToIso('31/12/2026'))).toBe('31/12/2026');
  });

  describe('formatFechaCorta', () => {
    it('formatea con día y mes de dos dígitos', () => {
      expect(formatFechaCorta('2026-02-03T05:00:00.000Z')).toMatch(/^\d{2}\/\d{2}\/2026$/);
    });

    it('devuelve "—" si viene vacío y el original si no es fecha', () => {
      expect(formatFechaCorta(null)).toBe('—');
      expect(formatFechaCorta('')).toBe('—');
      expect(formatFechaCorta('no-es-fecha')).toBe('no-es-fecha');
    });
  });

  describe('formatFechaHora', () => {
    it('usa el estándar dd/mm/aaaa hh:mm:ss: 24 horas y un espacio entre fecha y hora', () => {
      expect(formatFechaHora('2026-02-03T15:30:00')).toBe('03/02/2026 15:30:00');
      expect(formatFechaHora('2026-12-17T03:13:12')).toBe('17/12/2026 03:13:12');
    });

    it('devuelve "—" si viene vacío', () => {
      expect(formatFechaHora(undefined)).toBe('—');
    });
  });
});

describe('fechaElaboracion', () => {
  it('sin elaborar muestra el marcador y luego la primera elaboración', () => {
    expect(fechaElaboracion([{ estadoNuevo: 'NUEVO', createdAt: '2026-10-29T10:00:00' }])).toBe(FECHA_SIN_ELABORAR);
    expect(fechaElaboracion([
      { estadoNuevo: 'ELABORADO', createdAt: '2026-10-29T10:05:09' },
      { estadoNuevo: 'ELABORADO', createdAt: '2026-10-30T11:00:00' },
    ])).toBe('29/10/2026     10:05:09');
  });
});

describe('fecha escrita a mano', () => {
  it('pone las barras solas y descarta lo que no es dígito', () => {
    expect(['1', '15', '15/0', '15/03', '15032026', 'a15b'].map((t) => aplicarFormatoFecha(t)))
      .toEqual(['1', '15/', '15/0', '15/03/', '15/03/2026', '15/']);
  });

  it('acepta la barra escrita, el día de un dígito y una fecha ISO pegada', () => {
    expect(['1/', '15//', '15-03-2026', '2026-03-15'].map((t) => aplicarFormatoFecha(t)))
      .toEqual(['01/', '15/', '15/03/2026', '15/03/2026']);
  });

  it('al borrar no vuelve a poner la barra ni corre los dígitos', () => {
    expect(aplicarFormatoFecha('15', true)).toBe('15');
    expect(aplicarFormatoFecha('5/03/2026', true)).toBe('5/03/2026');
  });

  it('solo convierte fechas completas que existen', () => {
    expect(['15/03/2026', '1/2/2026', '29/02/2028', '31/02/2026', '15/13/2026', '15/03/20', ''].map(fechaEscritaAIso))
      .toEqual(['2026-03-15', '2026-02-01', '2028-02-29', '', '', '', '']);
  });
});
