import { EstadoAlerta, ResultadoVerificacion, TipoSistemaAgua } from '../../core/models/alerta.model';
import { SeveridadTag } from './reporte-etiquetas';

/**
 * Etiquetas del ESTADO de gestión de una alerta. Describen el flujo de trabajo
 * del analista (NUEVA → EN_REVISION → …), nunca el estado del agua (RNF-14).
 */
export const ESTADO_ALERTA_LABEL: Record<EstadoAlerta, string> = {
  NUEVA: 'Nueva',
  EN_REVISION: 'En revisión',
  DERIVADA: 'Derivada',
  CERRADA: 'Cerrada',
  DESCARTADA: 'Descartada'
};

const ESTADO_ALERTA_SEVERIDAD: Record<EstadoAlerta, SeveridadTag> = {
  NUEVA: 'warn',
  EN_REVISION: 'info',
  DERIVADA: 'contrast',
  CERRADA: 'success',
  DESCARTADA: 'secondary'
};

/**
 * Icono del estado, para los encabezados de columna del tablero Kanban. Da una
 * pista del paso del flujo (bandeja → lupa → derivación → cierre) sin tener
 * que leer el título.
 */
const ESTADO_ALERTA_ICONO: Record<EstadoAlerta, string> = {
  NUEVA: 'pi pi-inbox',
  EN_REVISION: 'pi pi-search',
  DERIVADA: 'pi pi-send',
  CERRADA: 'pi pi-check-circle',
  DESCARTADA: 'pi pi-ban'
};

export function estadoAlertaLabel(estado: EstadoAlerta): string {
  return ESTADO_ALERTA_LABEL[estado] ?? estado;
}

export function estadoAlertaSeveridad(estado: EstadoAlerta): SeveridadTag {
  return ESTADO_ALERTA_SEVERIDAD[estado] ?? 'secondary';
}

export function estadoAlertaIcono(estado: EstadoAlerta): string {
  return ESTADO_ALERTA_ICONO[estado] ?? 'pi pi-circle';
}

/** Resultado de la verificación de una alerta cerrada o descartada. */
export const RESULTADO_VERIFICACION_LABEL: Record<ResultadoVerificacion, string> = {
  CONFIRMADO_INSPECCION: 'Confirmado por inspección',
  CONFIRMADO_LABORATORIO: 'Confirmado por laboratorio',
  NO_CONFIRMADO: 'No confirmado',
  REPORTE_NO_VALIDO: 'Reporte no válido',
  SIN_VERIFICAR: 'Sin verificar'
};

/** Qué quiere decir cada resultado, para el texto de ayuda del diálogo. */
export const RESULTADO_VERIFICACION_AYUDA: Record<ResultadoVerificacion, string> = {
  CONFIRMADO_INSPECCION: 'Una inspección en el lugar constató el problema.',
  CONFIRMADO_LABORATORIO: 'Un análisis de laboratorio constató el problema.',
  NO_CONFIRMADO: 'Se verificó y no se encontró el problema.',
  REPORTE_NO_VALIDO: 'El reporte no corresponde (prueba, error, duplicado o fuera de alcance).',
  SIN_VERIFICAR: 'Se cierra sin haber podido verificar.'
};

const RESULTADO_VERIFICACION_SEVERIDAD: Record<ResultadoVerificacion, SeveridadTag> = {
  CONFIRMADO_INSPECCION: 'danger',
  CONFIRMADO_LABORATORIO: 'danger',
  NO_CONFIRMADO: 'success',
  REPORTE_NO_VALIDO: 'secondary',
  SIN_VERIFICAR: 'warn'
};

export function resultadoVerificacionLabel(resultado: ResultadoVerificacion): string {
  return RESULTADO_VERIFICACION_LABEL[resultado] ?? resultado;
}

export function resultadoVerificacionSeveridad(resultado: ResultadoVerificacion): SeveridadTag {
  return RESULTADO_VERIFICACION_SEVERIDAD[resultado] ?? 'secondary';
}

/** Tipo de sistema de un punto crítico (mismo texto que `ETIQUETA_TIPO_SISTEMA` del back). */
export const TIPO_SISTEMA_LABEL: Record<TipoSistemaAgua, string> = {
  RED: 'Red de distribución',
  POZO: 'Pozo',
  SUPERFICIAL: 'Agua superficial',
  ENVASADA: 'Envasada',
  DESCONOCIDO: 'Fuente desconocida'
};
