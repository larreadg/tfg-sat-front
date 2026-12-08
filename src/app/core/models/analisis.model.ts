import { EstadoAlerta } from './alerta.model';
import { Canal, EstadoEvaluacionIa } from './reporte.model';

/**
 * Modelos del panel de análisis. Reflejan los DTOs reales del backend
 * (`modules/analisis/analisis.types.ts`). Las fechas viajan como string ISO.
 */

export interface ConteoPorNivel {
  nivel: number;
  cantidad: number;
}

/** Estado ACTUAL del sistema: no se filtra por el período elegido. */
export interface Situacion {
  reportes24h: number;
  reportes7d: number;
  reportesPeriodo: number;
  sinAnalizar: number;
  alertasActivasPorNivel: ConteoPorNivel[];
  alertasActivasTotal: number;
  puntosCriticosActivos: number;
}

export interface DiaTendencia {
  fecha: string;
  nivel0: number;
  nivel1: number;
  nivel2: number;
  nivel3: number;
  sinNivel: number;
  total: number;
}

export interface PromedioFactor {
  factor: 'f1' | 'f2' | 'f3' | 'f4' | 'f5';
  etiqueta: string;
  promedio: number | null;
  disponibleEn: number;
}

export interface Factores {
  reportesConDesglose: number;
  promedios: PromedioFactor[];
  criticidadPromedio: number | null;
  /** RN-12: bonus por lugar vulnerable (escuela / puesto de salud). */
  conBonusVulnerabilidad: number;
  /** RN-11: malestar reportado en P-07, fuerza Nivel ≥ 1. */
  conPisoNivel1: number;
  sinAporteIa: number;
  distribucionNivel: ConteoPorNivel[];
  umbrales: { n1: number; n2: number; n3: number } | null;
}

export interface SaludIa {
  porEstado: { estado: EstadoEvaluacionIa; cantidad: number }[];
  total: number;
  conError: number;
  intentosPromedio: number | null;
  latenciaSegundos: number | null;
  riesgoScorePromedio: number | null;
}

export interface GestionAlertas {
  porEstado: { estado: EstadoAlerta; cantidad: number }[];
  sinAtender: number;
  minutosHastaRevision: number | null;
  minutosHastaCierre: number | null;
}

export interface PuntoCriticoTop {
  id: number;
  latitudCentro: number;
  longitudCentro: number;
  cantidadReportes: number;
  nivel: number;
  alertaId: number | null;
}

export interface AnalisisResumen {
  periodo: { desde: string; hasta: string };
  situacion: Situacion;
  tendencia: DiaTendencia[];
  factores: Factores;
  ia: SaludIa;
  gestion: GestionAlertas;
  canales: { canal: Canal; cantidad: number }[];
  topPuntosCriticos: PuntoCriticoTop[];
}

/** Período del resumen. Sin rango, el back toma los últimos 30 días. */
export interface AnalisisFiltros {
  desde?: string;
  hasta?: string;
}

// --- Vigilancia (Fase 4): pestañas Fuentes, Zonas, Malestar y Desempeño ---

/** Señales de la encuesta v2 que se comparan entre grupos. */
export type Senal = 'color' | 'particulas' | 'olor' | 'sabor' | 'servicio' | 'malestar';

export interface ConteoSenal {
  con: number;
  /** Reportes que respondieron la pregunta (denominador del porcentaje). */
  respondidas: number;
  porcentaje: number | null;
}

export interface GrupoPerfil {
  clave: string;
  etiqueta: string;
  reportes: number;
  criticidadPromedio: number | null;
  senales: Record<Senal, ConteoSenal>;
}

/** B4.1: perfil de señales por fuente del agua. */
export interface PerfilFuentes {
  periodo: { desde: string; hasta: string };
  totalReportes: number;
  porFuente: GrupoPerfil[];
  porCategoria: GrupoPerfil[];
}

export interface ZonaRecurrente {
  departamento: string | null;
  distrito: string;
  barrio: string | null;
  reportes: number;
  mesesConReportes: number;
  personas: number;
  alertas: number;
  ultimoReporte: string;
}

/** B4.2: zonas que vuelven a reportar. */
export interface Recurrencia {
  meses: number;
  desde: string;
  zonas: ZonaRecurrente[];
  reportesSinUbicacion: number;
}

export interface DiaMalestar {
  fecha: string;
  reportes: number;
  conMalestar: number;
}

export interface DistritoMalestar {
  departamento: string | null;
  distrito: string | null;
  reportes: number;
  conMalestar: number;
  porcentaje: number | null;
}

/** B4.3: vigilancia de malestar. */
export interface Malestar {
  periodo: { desde: string; hasta: string };
  totalReportes: number;
  respondieron: number;
  conMalestar: number;
  serie: DiaMalestar[];
  porDistrito: DistritoMalestar[];
}

/** Tiempos en minutos. */
export interface Tiempo {
  promedio: number | null;
  mediana: number | null;
  casos: number;
}

export interface SemanaDesempeno {
  semana: string;
  reportes: number;
  reportantes: number;
}

/** B4.4: desempeño del sistema. */
export interface Desempeno {
  periodo: { desde: string; hasta: string };
  cobertura: {
    reportes: number;
    conDistrito: number;
    porcentajeUbicado: number | null;
    distritos: number;
    barrios: number;
  };
  oportunidad: {
    reporteAAlerta: Tiempo;
    alertaARevision: Tiempo;
    alertaACierre: Tiempo;
  };
  ocurrencia: {
    alertas: number;
    porResultado: { resultado: string; cantidad: number }[];
    verificadas: number;
    confirmadas: number;
    tasaConfirmacion: number | null;
  };
  sostenibilidad: {
    reportantes: number;
    reportantesRepetidos: number;
    semanas: SemanaDesempeno[];
  };
}

/** B4.5: pico de reportes detectado en un distrito. */
export interface Pico {
  id: number;
  departamento: string | null;
  distrito: string;
  semana: string;
  reportesVentana: number;
  mediaBase: number;
  factorUmbral: number;
  minReportes: number;
  reporteCodigoPublico: string | null;
  fechaCreacion: string;
}
