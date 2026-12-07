/**
 * Beneficiarios de la recaudación: una cuenta de registro por fila, tal como el poblado del usuario
 * «POBLADO BENEFICIARIOS DE LA RECAUDACION 24NOV 25.xlsx» (hoja «Cuentas SUNAT», 80 filas). Solo se corrigieron los
 * espacios sobrantes de los nombres. No editar a mano: el poblado es la fuente.
 *
 * - `id`: ID correlativo de la cuenta de registro (1 a 81; el 6 no existe en el poblado).
 * - `codigoEntidad`: nuevo código de entidad, a 4 dígitos: el código del beneficiario.
 * - `entidad`: descripción del beneficiario. `ente` / `enteCodigo`: ente beneficiario, la descripción de la cuenta.
 */
export interface BeneficiarioRecaudacion {
  id: number;
  codigoEntidad: string;
  entidad: string;
  enteCodigo: string;
  ente: string;
}

export const BENEFICIARIOS_RECAUDACION: BeneficiarioRecaudacion[] = [
  { id: 1, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "116", ente: "FONDO DE PROMOCION MUNICIPAL" },
  { id: 2, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "120", ente: "FONDO COMPENSACION MUNICIPAL" },
  { id: 3, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "140", ente: "MUNICIPALIDAD CASINOS TRAGAMO." },
  { id: 4, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "159", ente: "RODAJE D.L. N.8" },
  { id: 5, codigoEntidad: "0057", entidad: "SUPERINTENDENCIA NACIONAL DE ADUANAS Y DE ADMINISTRACION TRIBUTARIA", enteCodigo: "167", ente: "SUNAT-INGRESOS DOC.VALORADOS" },
  { id: 7, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "176", ente: "COMISION AD HOC - LEY 29625/FONAVI" },
  { id: 8, codigoEntidad: "0205", entidad: "SERVICIO NACIONAL DE CAPACITACIÓN PARA LA INDUSTRIA DE LA CONSTRUCCION", enteCodigo: "183", ente: "SENCICO" },
  { id: 9, codigoEntidad: "0342", entidad: "INSTITUTO PERUANO DE DEPORTE", enteCodigo: "193", ente: "INSTITUTO PERUANO DE DEPORTE" },
  { id: 10, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "264", ente: "TESORO PUBLICO" },
  { id: 11, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "265", ente: "TESORO PUBLICO - IES" },
  { id: 12, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "266", ente: "TESORO PUBLICO - PROM. TURISMO" },
  { id: 13, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "300", ente: "TRIBUNAL FISCAL" },
  { id: 14, codigoEntidad: "0035", entidad: "MINISTERIO DE COMERCIO EXTERIOR Y TURISMO", enteCodigo: "360", ente: "MINCETUR-CASINO Y TRAGAMONEDAS" },
  { id: 15, codigoEntidad: "0011", entidad: "MINISTERIO DE SALUD", enteCodigo: "361", ente: "MINISTERIO DE SALUD" },
  { id: 16, codigoEntidad: "0022", entidad: "MINISTERIO PÚBLICO", enteCodigo: "371", ente: "MINISTERIO PUBLICO" },
  { id: 17, codigoEntidad: "0007", entidad: "DIRECCION EJECUTIVA ANTIDROGAS - DIREJANDRO PNP", enteCodigo: "372", ente: "PNP - DIREJANDRO" },
  { id: 18, codigoEntidad: "0012", entidad: "COMISION NACIONAL PARA EL DESARROLLO Y VIDA SIN DROGAS", enteCodigo: "373", ente: "DEVIDA" },
  { id: 19, codigoEntidad: "0001", entidad: "COMISION NACIONAL DE BIENES INCAUTADOS-CONABI", enteCodigo: "374", ente: "CONABI" },
  { id: 20, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "400", ente: "TESORO PUBLICO - REGAL.MINERAS" },
  { id: 21, codigoEntidad: "0135", entidad: "SEGURO INTEGRAL DE SALUD", enteCodigo: "670", ente: "SEGURO INTEGRADO DE SALUD SIS" },
  { id: 22, codigoEntidad: "0057", entidad: "SUPERINTENDENCIA NACIONAL DE ADUANAS Y DE ADMINISTRACION TRIBUTARIA", enteCodigo: "700", ente: "ADUANAS" },
  { id: 23, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "702", ente: "RENTA DE ADUANA - LEY 28128" },
  { id: 24, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "703", ente: "FRASA / F.D.A." },
  { id: 25, codigoEntidad: "0057", entidad: "SUPERINTENDENCIA NACIONAL DE ADUANAS Y DE ADMINISTRACION TRIBUTARIA", enteCodigo: "710", ente: "SUNAT INGRESOS VARIOS" },
  { id: 26, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "712", ente: "LEY RENTA ADUANA ESP.CHIMBOTE" },
  { id: 27, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "713", ente: "CTA. ESP. PECO / D.S. 15-94-EF" },
  { id: 28, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "714", ente: "SOBRETASA ADVALOREN 5% AD-VALOREN" },
  { id: 29, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "716", ente: "DRAWBACK/DEV.EXC.D.S.104-95-EF" },
  { id: 30, codigoEntidad: "0183", entidad: "INDECOPI", enteCodigo: "717", ente: "INDECOPI" },
  { id: 31, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "721", ente: "CTA.ESP-LEY AMAZON/DS103-99-EF" },
  { id: 32, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "723", ente: "RTA.ADUANA ENCARGO TUMBES" },
  { id: 33, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "724", ente: "RTA.ADUANA ENCARGO PAITA" },
  { id: 34, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "725", ente: "RTA.ADUANA ENCARGO LA TINA" },
  { id: 35, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "726", ente: "RTA.ADUANA ENCARGO CHICLAYO" },
  { id: 36, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "727", ente: "RTA.ADUANA ENCARGO SALAVERRY" },
  { id: 37, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "728", ente: "RTA.ADUANA ENCARGO CHIMBOTE" },
  { id: 38, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "729", ente: "RTA.ADUANA ENCARGO POSTAL" },
  { id: 39, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "730", ente: "RTA.ADUANA ENCARGO PISCO" },
  { id: 40, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "731", ente: "RTA.ADUANA ENCARGO AREQUIPA" },
  { id: 41, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "732", ente: "RTA.ADUANA ENCARGO ILO" },
  { id: 42, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "733", ente: "RTA.ADUANA ENCARGO MOLLENDO" },
  { id: 43, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "734", ente: "RTA.ADUANA ENCARGO TACNA" },
  { id: 44, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "735", ente: "RTA.ADUANA ENCARGO PUNO" },
  { id: 45, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "736", ente: "RTA.ADUANA ENCARGO CUSCO" },
  { id: 46, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "738", ente: "RTA.ADUANA ENCARGO P.MALDONADO" },
  { id: 47, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "739", ente: "RTA.ADUANA ENCARGO IQUITOS" },
  { id: 48, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "740", ente: "RTA.ADUANA ENCARGO PUCALLPA" },
  { id: 49, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "741", ente: "RTA.ADUANA ENCARGO TARAPOTO" },
  { id: 50, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "742", ente: "RTA.ADUANA ENCARGO AG.TALARA" },
  { id: 51, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "743", ente: "PERCEPCION IGV ADUANA" },
  { id: 52, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "744", ente: "IPM TRIBUTOS ADUANEROS" },
  { id: 53, codigoEntidad: "0057", entidad: "SUPERINTENDENCIA NACIONAL DE ADUANAS Y DE ADMINISTRACION TRIBUTARIA", enteCodigo: "745", ente: "SUNAT TRIBUTOS ADUANEROS" },
  { id: 54, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "746", ente: "TESORO PUBLICO TRIB. ADUAN." },
  { id: 55, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "747", ente: "TRIBUNAL FISCAL TRIB. ADUAN." },
  { id: 56, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "749", ente: "RTA.ADUANA ENCARGO AG.DESAGUAD" },
  { id: 57, codigoEntidad: "0160", entidad: "SERVICIO NACIONAL DE SANIDAD AGRARIA", enteCodigo: "750", ente: "SENASA VUCE" },
  { id: 58, codigoEntidad: "0243", entidad: "AUTORIDAD NACIONAL DE SANIDAD E INOCUIDAD EN PESCA Y ACUICULTURA-SANIPES", enteCodigo: "751", ente: "ITP VUCE" },
  { id: 59, codigoEntidad: "0036", entidad: "MINISTERIO DE TRANSPORTES Y COMUNICACIONES", enteCodigo: "753", ente: "MTC ADM GENERAL VUCE" },
  { id: 60, codigoEntidad: "0011", entidad: "MINISTERIO DE SALUD", enteCodigo: "754", ente: "DIGESA (MINSA) VUCE" },
  { id: 61, codigoEntidad: "0011", entidad: "MINISTERIO DE SALUD", enteCodigo: "755", ente: "DIGEMID (MINSA) VUCE" },
  { id: 62, codigoEntidad: "0072", entidad: "SUPERINTENDENCIA NACIONAL DE CONTROL DE SERVICIOS -ARMAS, MUNICIONES", enteCodigo: "756", ente: "SUCAMEC VUCE" },
  { id: 63, codigoEntidad: "0016", entidad: "MINISTERIO DE ENERGIA Y MINAS", enteCodigo: "757", ente: "MINEM VUCE" },
  { id: 64, codigoEntidad: "0220", entidad: "INSTITUTO PERUANO DE ENERGIA NUCLEAR", enteCodigo: "758", ente: "IPEN VUCE" },
  { id: 65, codigoEntidad: "0165", entidad: "SERVICIO NACIONAL FORESTAL Y DE FAUNA SILVESTRE-SERFOR", enteCodigo: "759", ente: "MINAGRI VUCE" },
  { id: 66, codigoEntidad: "0003", entidad: "MINISTERIO DE CULTURA", enteCodigo: "760", ente: "MINCU VUCE" },
  { id: 67, codigoEntidad: "0026", entidad: "MARINA DE GUERRA DEL PERU", enteCodigo: "761", ente: "DIGEANA VUCE" },
  { id: 68, codigoEntidad: "0026", entidad: "MARINA DE GUERRA DEL PERU", enteCodigo: "762", ente: "DIGE VUCE" },
  { id: 69, codigoEntidad: "0008", entidad: "MINISTERIO DE RELACIONES EXTERIORES", enteCodigo: "763", ente: "RREE VUCE" },
  { id: 70, codigoEntidad: "0464", entidad: "DIRECCION REGIONAL DE SALUD DEL CALLAO-DIRESA CALLAO", enteCodigo: "764", ente: "DIRESA CALLAO VUCE" },
  { id: 71, codigoEntidad: "0026", entidad: "MARINA DE GUERRA DEL PERU", enteCodigo: "765", ente: "DICAPI VUCE" },
  { id: 72, codigoEntidad: "0073", entidad: "SUPERINTENDENCIA NACIONAL DE MIGRACIONES", enteCodigo: "766", ente: "MIGRACIONES VUCE" },
  { id: 73, codigoEntidad: "0214", entidad: "AUTORIDAD PORTUARIA NACIONAL", enteCodigo: "767", ente: "APN VUCE" },
  { id: 74, codigoEntidad: "0457", entidad: "DIRECCION REGIONAL SALUD PIURA", enteCodigo: "768", ente: "DIRESA PIURA VUCE" },
  { id: 75, codigoEntidad: "0443", entidad: "GOBIERNO REGIONAL DE AREQUIPA-SALUD AREQUIPA", enteCodigo: "769", ente: "DIRESA AREQUIPA VUCE" },
  { id: 76, codigoEntidad: "0035", entidad: "MINISTERIO DE COMERCIO EXTERIOR Y TURISMO", enteCodigo: "770", ente: "MINCETUR VUCE" },
  { id: 77, codigoEntidad: "0005", entidad: "MINISTERIO DEL AMBIENTE", enteCodigo: "771", ente: "VUCE-MINAM" },
  { id: 78, codigoEntidad: "0001", entidad: "ZONA FRANCA Y ZONA COMERCIAL DE TACNA", enteCodigo: "772", ente: "VUCE-ZOFRATACNA" },
  { id: 79, codigoEntidad: "0009", entidad: "M. DE ECONOMIA Y FINANZAS", enteCodigo: "773", ente: "CHANCAY" },
  { id: 80, codigoEntidad: "0057", entidad: "SUPERINTENDENCIA NACIONAL DE ADUANAS Y DE ADMINISTRACION TRIBUTARIA", enteCodigo: "999", ente: "SUNAT - EGRESOS POR COMISIONES" },
  { id: 81, codigoEntidad: "0038", entidad: "MINISTERIO DE LA PRODUCCION", enteCodigo: "752", ente: "PRODUCE VUCE" },
];
