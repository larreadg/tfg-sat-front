export type TipoPregunta = 'ELECCION_UNICA' | 'ELECCION_MULTIPLE' | 'FOTO';

export interface OpcionPregunta {
  id: number;
  texto: string;
  /** Identidad estable de la opción (`NORMAL`, `NO_PROBE`...). */
  codigo: string | null;
  orden: number;
}

export interface Pregunta {
  id: number;
  texto: string;
  /**
   * Identidad estable de la pregunta (`AGUA_COLOR`...). La pantalla de reporte la
   * usa para ubicar el mensaje de seguridad antes de las preguntas sensoriales.
   */
  codigo: string | null;
  /** Aclaración corta que va debajo de la pregunta, o `null`. */
  ayuda: string | null;
  tipo: TipoPregunta;
  orden: number;
  opciones: OpcionPregunta[];
}

export interface Encuesta {
  id: number;
  /** Versión del cuestionario que se está respondiendo. */
  version: number;
  nombre: string;
  descripcion: string;
  /**
   * Fotos que exige esta versión. `fotosMin >= 1`: la foto no es opcional y el
   * backend rechaza el envío que no las traiga.
   */
  fotosMin: number;
  fotosMax: number;
  preguntas: Pregunta[];
}

export interface RespuestaEnvio {
  preguntaId: number;
  preguntaOpcionIds: number[];
}
