/**
 * Achica las fotos en el navegador antes de subirlas.
 *
 * El back las vuelve a comprimir al guardarlas (~300 kB en WebP), así que mandar
 * el original de la cámara (3-12 MB) solo gasta datos móviles y tiempo, y choca
 * con el tope por foto del back y con el del proxy. 2000 px de lado mayor es el
 * mismo techo que usa el back (`ANCHOS_MAXIMOS` en `upload.ts`): no se pierde
 * nada que el servidor fuera a conservar.
 *
 * Se re-codifica a JPEG y no a WebP porque Safari no genera WebP desde un canvas
 * (`toBlob` devuelve PNG, que pesa más que el original). Como efecto
 * secundario, el canvas descarta el EXIF: la ubicación GPS de la cámara no viaja.
 */

/** Tope por foto que acepta el back (`MAX_ARCHIVO_BYTES` en `reportes/upload.ts`). */
export const FOTO_MAX_ENVIO_BYTES = 5 * 1024 * 1024;

const LADO_MAXIMO = 2000;
const CALIDADES_JPEG = [0.85, 0.75, 0.6, 0.45];

type ImagenDecodificada = ImageBitmap | HTMLImageElement;

/**
 * Devuelve la foto lista para subir. Si no se pudo procesar (el navegador no
 * decodifica el formato, falta memoria…) devuelve el original: quien llama
 * decide si su tamaño todavía entra.
 */
export async function comprimirFoto(archivo: File): Promise<File> {
  let imagen: ImagenDecodificada;
  try {
    imagen = await decodificar(archivo);
  } catch {
    return archivo;
  }

  try {
    const { width, height } = imagen;
    const escala = Math.min(1, LADO_MAXIMO / Math.max(width, height));
    const ancho = Math.max(1, Math.round(width * escala));
    const alto = Math.max(1, Math.round(height * escala));

    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = alto;
    const contexto = lienzo.getContext('2d');
    if (!contexto) {
      return archivo;
    }
    // JPEG no tiene transparencia: sin fondo, un PNG transparente queda negro.
    contexto.fillStyle = '#ffffff';
    contexto.fillRect(0, 0, ancho, alto);
    contexto.drawImage(imagen, 0, 0, ancho, alto);

    for (const calidad of CALIDADES_JPEG) {
      const blob = await aBlob(lienzo, calidad);
      if (!blob || blob.size > FOTO_MAX_ENVIO_BYTES) {
        continue;
      }
      // Una foto chica que no hubo que achicar puede pesar más re-codificada.
      if (escala === 1 && blob.size >= archivo.size) {
        return archivo;
      }
      return new File([blob], nombreJpeg(archivo.name), { type: 'image/jpeg', lastModified: archivo.lastModified });
    }
    return archivo;
  } catch {
    return archivo;
  } finally {
    if (imagen instanceof ImageBitmap) {
      imagen.close();
    }
  }
}

/**
 * `createImageBitmap` con `from-image` respeta la orientación EXIF (una foto
 * vertical del celular no queda acostada). Si no está o falla, `<img>` también la
 * respeta en los navegadores actuales (`image-orientation: from-image`).
 */
async function decodificar(archivo: File): Promise<ImagenDecodificada> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    } catch {
      // Sigue con <img>.
    }
  }
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = new Image();
    imagen.src = url;
    await imagen.decode();
    return imagen;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function aBlob(lienzo: HTMLCanvasElement, calidad: number): Promise<Blob | null> {
  return new Promise((resolver) => lienzo.toBlob(resolver, 'image/jpeg', calidad));
}

function nombreJpeg(nombre: string): string {
  const base = nombre.replace(/\.[^.]+$/, '') || 'foto';
  return `${base}.jpg`;
}
