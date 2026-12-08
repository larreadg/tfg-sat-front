/**
 * Organismos destinatarios de una alerta derivada (ERSSAN, DIGESA, SENASA...).
 * Espejo de `modules/organismos/organismos.types.ts` del backend.
 */
export interface Organismo {
  id: number;
  nombre: string;
  sigla: string;
  descripcion: string | null;
  correoContacto: string | null;
  activo: boolean;
  cantidadUsuarios: number;
  cantidadAlertas: number;
  fechaCreacion: string;
  fechaActualizacion: string;
}

/** Versión corta que viaja dentro de una alerta o de un usuario. */
export interface OrganismoResumen {
  id: number;
  nombre: string;
  sigla: string;
}

export interface CrearOrganismoInput {
  nombre: string;
  sigla: string;
  descripcion?: string | null;
  correoContacto?: string | null;
  activo?: boolean;
}

export type ActualizarOrganismoInput = Partial<CrearOrganismoInput>;

/** Sugerencia de a quién derivar (`GET /admin/alertas/:id/derivacion-sugerida`). */
export interface DerivacionSugerida {
  sigla: string;
  /** `null` si la sigla sugerida no está cargada o está inactiva. */
  organismo: OrganismoResumen | null;
  motivo: string;
  reportesAnalizados: number;
}
