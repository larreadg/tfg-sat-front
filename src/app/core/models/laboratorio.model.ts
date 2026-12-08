/**
 * Laboratorio y normativa (Fase 5). Espejo de `modules/laboratorio/laboratorio.types.ts`.
 * El catálogo es el Anexo III del Reglamento de Calidad del ERSSAN: fijo, solo lectura.
 */

export type SeccionAnexoCalidad = 'A' | 'B' | 'C';
export type TipoParametroCalidad = 'FISICO' | 'QUIMICO' | 'MICROBIOLOGICO';

export interface ParametroCalidad {
  id: number;
  codigo: string;
  nombre: string;
  seccion: SeccionAnexoCalidad;
  grupo: string;
  tipo: TipoParametroCalidad;
  unidad: string | null;
  limiteMin: number | null;
  limiteMax: number | null;
  /** Texto tal cual figura en el reglamento ("6,5 a 8,5", "Aceptable"). */
  limiteTexto: string;
  recomendadoTexto: string;
  frecuencia: string;
  observacion: string | null;
  /** Sin límite numérico: el resultado se carga como aceptable / no aceptable. */
  cualitativo: boolean;
  /** False en los criterios estadísticos anuales, que no se evalúan en una muestra. */
  admiteResultado: boolean;
}

export interface CatalogoParametros {
  norma: string;
  items: ParametroCalidad[];
}

export interface ResultadoParametro {
  parametroId: number;
  codigo: string;
  nombre: string;
  grupo: string;
  unidad: string | null;
  limiteTexto: string;
  valor: number | null;
  aceptable: boolean | null;
  /** Derivado en el back; null = no evaluable. */
  cumple: boolean | null;
}

export interface AutorLaboratorio {
  id: number;
  nombreCompleto: string;
}

export interface MuestraLaboratorio {
  id: number;
  alertaId: number;
  /** `YYYY-MM-DD`. */
  fechaMuestra: string;
  puntoMuestreo: string;
  laboratorio: string;
  observacion: string | null;
  resultados: ResultadoParametro[];
  fueraDeNorma: number;
  cargadaPor: AutorLaboratorio;
  fechaCreacion: string;
}

export interface ResumenLaboratorio {
  muestras: number;
  fueraDeNorma: number;
  parametrosFueraDeNorma: string[];
  /** B5.3: lo que el diálogo de cierre preselecciona. Decide el analista. */
  sugerenciaResultado: 'CONFIRMADO_LABORATORIO' | null;
}

export interface MuestrasAlerta {
  items: MuestraLaboratorio[];
  resumen: ResumenLaboratorio;
}

export interface CrearMuestraInput {
  fechaMuestra: string;
  puntoMuestreo: string;
  laboratorio: string;
  observacion?: string;
  resultados: { parametroId: number; valor?: number; aceptable?: boolean }[];
}

export const SECCION_ANEXO_LABEL: Record<SeccionAnexoCalidad, string> = {
  A: 'A. Aceptabilidad para el consumidor (calidad organoléptica)',
  B: 'B. Componentes que afectan a la salud',
  C: 'C. Componentes bacteriológicos básicos'
};
