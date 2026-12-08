import { Senal } from '../../core/models/analisis.model';

/** Duraciones legibles: "12 min", "2 h 24 min", "3 d 4 h". */
export function duracionDesdeMinutos(minutos: number | null): string {
  if (minutos == null) {
    return '—';
  }
  if (minutos < 60) {
    return `${Math.round(minutos)} min`;
  }
  const horas = Math.floor(minutos / 60);
  const resto = Math.round(minutos % 60);
  if (horas < 24) {
    return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
  }
  const dias = Math.floor(horas / 24);
  return `${dias} d ${horas % 24} h`;
}

/** "—" cuando el back no pudo calcular el porcentaje (denominador cero). */
export function textoPorcentaje(valor: number | null): string {
  return valor == null ? '—' : `${Math.round(valor)}%`;
}

/** `2026-08-20` -> `20/08`. La fecha ya viene cortada en hora local por el back. */
export function etiquetaDia(fecha: string): string {
  const [, mes, dia] = fecha.split('-');
  return `${dia}/${mes}`;
}

export const SENALES: { clave: Senal; etiqueta: string; ayuda: string }[] = [
  { clave: 'color', etiqueta: 'Color', ayuda: 'Color distinto al habitual' },
  { clave: 'particulas', etiqueta: 'Partículas', ayuda: 'Partículas o sedimento visibles' },
  { clave: 'olor', etiqueta: 'Olor', ayuda: 'Olor distinto al habitual' },
  { clave: 'sabor', etiqueta: 'Sabor', ayuda: 'Sabor distinto al habitual' },
  { clave: 'servicio', etiqueta: 'Servicio', ayuda: 'Cortes, baja presión u otro problema del servicio' },
  { clave: 'malestar', etiqueta: 'Malestar', ayuda: 'Alguien de la casa tuvo malestar después de tomar el agua' }
];
