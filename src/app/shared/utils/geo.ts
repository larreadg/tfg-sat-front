/** Utilidades geográficas del front. Espejo de `shared/utils/geo.ts` del back. */

export interface Coordenada {
  lat: number;
  lng: number;
}

const RADIO_TIERRA_METROS = 6371000;

const radianes = (grados: number): number => (grados * Math.PI) / 180;

/** Distancia en metros entre dos coordenadas (Haversine), igual que el back. */
export function distanciaMetros(a: Coordenada, b: Coordenada): number {
  const dLat = radianes(b.lat - a.lat);
  const dLng = radianes(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(radianes(a.lat)) * Math.cos(radianes(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RADIO_TIERRA_METROS * Math.asin(Math.sqrt(h));
}

/**
 * Si `punto` está a más de `radioMetros` de `centro`, lo trae sobre el borde del
 * círculo, en la misma dirección. Interpola en grados: a 500 m el error es de
 * centímetros. Se deja un margen del 1 % para que el back, que mide con la misma
 * fórmula, nunca lo vea "apenas afuera" por redondeo.
 */
export function recortarAlRadio(centro: Coordenada, punto: Coordenada, radioMetros: number): Coordenada {
  const distancia = distanciaMetros(centro, punto);
  if (distancia <= radioMetros) {
    return punto;
  }
  const factor = (radioMetros * 0.99) / distancia;
  return {
    lat: centro.lat + (punto.lat - centro.lat) * factor,
    lng: centro.lng + (punto.lng - centro.lng) * factor
  };
}
