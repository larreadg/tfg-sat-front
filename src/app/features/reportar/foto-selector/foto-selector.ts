import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, model, signal, viewChildren } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { FOTO_MAX_ENVIO_BYTES, comprimirFoto } from './foto-compresion';

/**
 * Tope del archivo que elige la persona, ANTES de comprimir. Lo que se sube es la
 * versión achicada, que tiene que entrar en `FOTO_MAX_ENVIO_BYTES` (el tope del
 * back); acá solo se descartan archivos absurdos que podrían agotar la memoria
 * del celular al decodificarlos.
 */
const FOTO_MAX_ORIGINAL_BYTES = 30 * 1024 * 1024;
const FOTO_TIPOS_ACEPTADOS = ['image/jpeg', 'image/png', 'image/webp'];

interface FotoSlot {
  file: File | null;
  previewUrl: string | null;
  error: string | null;
  /** Comprimiendo la foto recién elegida: todavía no cuenta en `fotos`. */
  procesando: boolean;
}

function crearSlotVacio(): FotoSlot {
  return { file: null, previewUrl: null, error: null, procesando: false };
}

@Component({
  selector: 'app-foto-selector',
  imports: [NgTemplateOutlet, ButtonModule, MessageModule],
  templateUrl: './foto-selector.html',
  styleUrl: './foto-selector.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FotoSelector {
  readonly disabled = input(false);
  readonly fotos = model<File[]>([]);
  /** Cuantas fotos admite la version activa de la encuesta. */
  readonly maximo = input<number>(3);
  /** Cuantas exige. Es >= 1: la foto no es opcional. */
  readonly minimo = input<number>(1);
  /** `true` mientras alguna foto se está comprimiendo: el padre no debe avanzar. */
  readonly procesando = model(false);

  readonly slots = signal<FotoSlot[]>([]);

  /** Los recuadros que van despues del principal (el primero va aparte, mas grande). */
  readonly indicesSecundarios = computed(() => this.slots().slice(1).map((_, indice) => indice + 1));

  readonly faltantes = computed(() => Math.max(0, this.minimo() - this.fotos().length));

  private readonly fileInputs = viewChildren<ElementRef<HTMLInputElement>>('fileInput');
  private readonly destroyRef = inject(DestroyRef);
  /**
   * Turno de cada recuadro. La compresión es asíncrona: si mientras tanto la foto
   * se reemplaza, se quita o se reinicia el flujo, el turno cambia y el resultado
   * viejo se descarta en vez de pisar al nuevo.
   */
  private secuencias: number[] = [];
  private destruido = false;

  constructor() {
    // La cantidad de recuadros la manda la encuesta activa: al cambiar, se
    // conservan las fotos que entren y se liberan las previews que se caen.
    effect(() => {
      const cantidad = Math.max(1, this.maximo());
      const actuales = this.slots();
      if (actuales.length === cantidad) {
        return;
      }
      actuales.slice(cantidad).forEach((slot, desplazamiento) => {
        this.avanzarSecuencia(cantidad + desplazamiento);
        if (slot.previewUrl) {
          URL.revokeObjectURL(slot.previewUrl);
        }
      });
      this.slots.set(Array.from({ length: cantidad }, (_, indice) => actuales[indice] ?? crearSlotVacio()));
      this.sincronizarProcesando();
      if (actuales.length > cantidad) {
        this.emitFotos();
      }
    });

    // Si algo externo resetea `fotos` a un arreglo vacío (p.ej. al reiniciar el flujo del
    // reporte), hay que limpiar las previsualizaciones internas y liberar sus Object URL.
    effect(() => {
      if (this.fotos().length === 0 && this.slots().some((slot) => slot.file)) {
        this.limpiarSlots();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.destruido = true;
      this.limpiarSlots();
    });
  }

  /** Etiquetas accesibles por posicion; la primera es la principal. */
  etiquetaSeleccion(indice: number): string {
    return indice === 0 ? 'Seleccionar fotografía principal' : `Seleccionar fotografía ${indice + 1}`;
  }

  etiquetaQuitar(indice: number): string {
    return indice === 0 ? 'Quitar fotografía principal' : `Quitar fotografía ${indice + 1}`;
  }

  openFileSelector(index: number): void {
    if (this.disabled()) {
      return;
    }
    this.fileInputs()[index]?.nativeElement.click();
  }

  onBoxKeydown(event: KeyboardEvent, index: number): void {
    if (event.key !== ' ' && event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    this.openFileSelector(index);
  }

  onFileSelected(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) {
      return;
    }

    const error = this.validateFile(file);
    if (error) {
      this.actualizarSlot(index, (previa) => ({ ...previa, error }));
      return;
    }

    const secuencia = this.avanzarSecuencia(index);
    this.actualizarSlot(index, (previa) => ({ ...previa, error: null, procesando: true }));
    void this.prepararFoto(file, index, secuencia);
  }

  /** Comprime la foto y recién entonces la muestra y la publica en `fotos`. */
  private async prepararFoto(original: File, index: number, secuencia: number): Promise<void> {
    const file = await comprimirFoto(original);
    if (this.secuencias[index] !== secuencia) {
      return;
    }
    if (file.size > FOTO_MAX_ENVIO_BYTES) {
      this.actualizarSlot(index, (previa) => ({
        ...previa,
        procesando: false,
        error: `No pudimos achicar la foto por debajo de ${FOTO_MAX_ENVIO_BYTES / (1024 * 1024)} MB. Probá con otra.`
      }));
      return;
    }
    this.actualizarSlot(index, (previa) => {
      if (previa.previewUrl) {
        URL.revokeObjectURL(previa.previewUrl);
      }
      return { file, previewUrl: this.createPreview(file), error: null, procesando: false };
    });
    this.emitFotos();
  }

  removePhoto(index: number, event: Event): void {
    event.stopPropagation();
    if (this.disabled()) {
      return;
    }
    this.avanzarSecuencia(index);
    this.actualizarSlot(index, (previa) => {
      if (previa.previewUrl) {
        URL.revokeObjectURL(previa.previewUrl);
      }
      return crearSlotVacio();
    });
    this.emitFotos();
  }

  private validateFile(file: File): string | null {
    if (!FOTO_TIPOS_ACEPTADOS.includes(file.type)) {
      return 'Formato no permitido. Usá JPG, PNG o WEBP.';
    }
    if (file.size > FOTO_MAX_ORIGINAL_BYTES) {
      return `La foto pesa más de ${FOTO_MAX_ORIGINAL_BYTES / (1024 * 1024)} MB. Probá con otra.`;
    }
    return null;
  }

  private createPreview(file: File): string {
    return URL.createObjectURL(file);
  }

  private emitFotos(): void {
    const archivos = this.slots()
      .map((slot) => slot.file)
      .filter((file): file is File => file !== null);
    this.fotos.set(archivos);
  }

  /** Reemplaza un recuadro; si ya no existe (bajó el máximo), no hace nada. */
  private actualizarSlot(index: number, cambio: (previa: FotoSlot) => FotoSlot): void {
    this.slots.update((actuales) => {
      if (index >= actuales.length) {
        return actuales;
      }
      const nuevas = [...actuales];
      nuevas[index] = cambio(nuevas[index]);
      return nuevas;
    });
    this.sincronizarProcesando();
  }

  private avanzarSecuencia(index: number): number {
    this.secuencias[index] = (this.secuencias[index] ?? 0) + 1;
    return this.secuencias[index];
  }

  private sincronizarProcesando(): void {
    // Un componente destruido no puede emitir su `model`.
    if (this.destruido) {
      return;
    }
    this.procesando.set(this.slots().some((slot) => slot.procesando));
  }

  private limpiarSlots(): void {
    this.secuencias = this.secuencias.map((secuencia) => secuencia + 1);
    this.slots.update((actuales) => {
      actuales.forEach((slot) => {
        if (slot.previewUrl) {
          URL.revokeObjectURL(slot.previewUrl);
        }
      });
      return Array.from({ length: Math.max(1, this.maximo()) }, crearSlotVacio);
    });
    this.sincronizarProcesando();
  }
}
