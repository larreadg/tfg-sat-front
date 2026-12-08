import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { InputOtpModule } from 'primeng/inputotp';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { RadioButtonModule } from 'primeng/radiobutton';
import { StepperModule } from 'primeng/stepper';
import { TextareaModule } from 'primeng/textarea';
import { FotoSelector } from './foto-selector/foto-selector';
import { ReporteCiudadanoService } from '../../core/services/reporte-ciudadano.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { Encuesta, Pregunta, RespuestaEnvio } from '../../core/models/encuesta.model';
import { environment } from '../../../environments/environment';
import { Turnstile } from '../../shared/turnstile/turnstile';
import { LeafletMap } from '../../shared/leaflet-map/leaflet-map';
import { Coordenada, distanciaMetros, recortarAlRadio } from '../../shared/utils/geo';

const RESEND_COOLDOWN_SECONDS = 30;

/** Tope de la descripción libre (el mismo que valida el backend). */
export const DESCRIPCION_MAX = 1000;

/**
 * Cuánto puede moverse el pin respecto del GPS. Espejo de
 * `MAX_CORRECCION_PIN_METROS` del back, que es la barrera real.
 */
export const MAX_CORRECCION_PIN_METROS = 500;

/** Por debajo de esto, mover el pin es ruido del dedo, no una corrección. */
const CORRECCION_MINIMA_METROS = 5;

/**
 * Mensaje de seguridad del ERS §6.2, textual. Va antes de la primera pregunta
 * sensorial (P-04 en adelante): nunca se induce a probar, oler ni tocar el agua.
 */
export const MENSAJE_SEGURIDAD =
  'Este reporte es preventivo. No pruebe el agua, no la huela directamente, no la toque ni se exponga ' +
  'para completar el formulario. Responda únicamente según lo que pueda observar de manera segura. ' +
  'Si existe riesgo inmediato para personas o animales, comuníquese con la autoridad correspondiente.';

/** Alcance del reporte (RNF-14): una señal preliminar, no una medición. */
export const TEXTO_ALCANCE =
  'Tu reporte es una señal preliminar para que el equipo lo revise: no reemplaza un análisis de laboratorio.';

/**
 * Códigos de las preguntas sensoriales. El aviso de seguridad se ubica antes de la
 * PRIMERA de ellas que traiga la versión activa, por código y no por posición: así
 * sigue en su lugar aunque otra versión cambie el orden de las preguntas.
 */
const CODIGOS_SENSORIALES = new Set(['AGUA_COLOR', 'AGUA_PARTICULAS', 'AGUA_OLOR', 'AGUA_SABOR']);
const TELEFONO_PATTERN = /^09\d{8}$/;
const CODIGO_PAIS = '595';

type UbicacionEstado = 'solicitando' | 'concedida' | 'error';

/**
 * Tramos del envío del reporte, en orden. El spinner del botón solo no alcanza:
 * el envío encadena el desafío de Cloudflare, la subida de las fotos (lenta con
 * datos móviles) y el registro del lado del servidor, y cada tramo puede tardar
 * segundos. Mostrarlos evita que la persona crea que se colgó y vuelva a tocar.
 */
type FaseEnvio = 'verificando' | 'subiendo' | 'registrando';

const ORDEN_FASES: FaseEnvio[] = ['verificando', 'subiendo', 'registrando'];

interface FilaFase {
  clave: FaseEnvio;
  titulo: string;
  detalle: string;
  estado: 'hecha' | 'actual' | 'pendiente';
  /** Clases de PrimeIcons + color según el estado. */
  icono: string;
}

const ICONO_FASE: Record<FilaFase['estado'], string> = {
  hecha: 'pi pi-check-circle text-primary',
  actual: 'pi pi-spin pi-spinner text-primary',
  pendiente: 'pi pi-circle text-color-secondary'
};

interface FilaResumen {
  preguntaId: number;
  pregunta: string;
  respuesta: string;
}

interface Ubicacion {
  latitud: number;
  longitud: number;
}

@Component({
  selector: 'app-reportar',
  imports: [
    ReactiveFormsModule,
    FormsModule,
    ButtonModule,
    CardModule,
    CheckboxModule,
    FotoSelector,
    InputTextModule,
    InputOtpModule,
    MessageModule,
    ProgressBarModule,
    RadioButtonModule,
    StepperModule,
    TextareaModule,
    Turnstile,
    LeafletMap
  ],
  templateUrl: './reportar.html',
  styleUrl: './reportar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Reportar {
  readonly appName = environment.appName;

  private readonly fb = inject(FormBuilder);
  private readonly reporteCiudadanoService = inject(ReporteCiudadanoService);
  private readonly messageService = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ubicacionEstado = signal<UbicacionEstado>('solicitando');
  readonly ubicacionErrorMsg = signal<string | null>(null);
  /** Posición que dio el GPS del dispositivo. */
  private readonly ubicacion = signal<Ubicacion | null>(null);
  /** Posición elegida moviendo el pin; `null` = se usa la del GPS. */
  private readonly pinCorregido = signal<Ubicacion | null>(null);

  /** La que se envía como ubicación del reporte. */
  readonly ubicacionFinal = computed(() => this.pinCorregido() ?? this.ubicacion());
  readonly pinMapa = computed<Coordenada | null>(() => {
    const u = this.ubicacionFinal();
    return u ? { lat: u.latitud, lng: u.longitud } : null;
  });
  readonly limitePin = computed(() => {
    const gps = this.ubicacion();
    return gps ? { lat: gps.latitud, lng: gps.longitud, radioMetros: MAX_CORRECCION_PIN_METROS } : null;
  });
  /** Metros entre el GPS y el pin corregido (0 si no se movió). */
  readonly metrosCorregidos = computed(() => {
    const gps = this.ubicacion();
    const pin = this.pinCorregido();
    if (!gps || !pin) {
      return 0;
    }
    return Math.round(
      distanciaMetros({ lat: gps.latitud, lng: gps.longitud }, { lat: pin.latitud, lng: pin.longitud })
    );
  });
  readonly maxCorreccionPin = MAX_CORRECCION_PIN_METROS;

  readonly activeStep = signal(1);
  readonly identidadStage = this.reporteCiudadanoService.stage;
  readonly identidadVerificada = this.reporteCiudadanoService.identidadVerificada;
  readonly loading = this.reporteCiudadanoService.loading;
  private readonly progresoSubida = this.reporteCiudadanoService.progresoSubida;

  /** Tokens anti-bot: uno para validar el teléfono y otro para enviar el reporte. */
  readonly turnstileTelefono = signal<string | null>(null);
  readonly turnstileEnvio = signal<string | null>(null);
  /** `true` mientras corre el desafío de Cloudflare (antes de llamar a la API). */
  readonly verificando = signal(false);
  /** Igual que `verificando`, pero solo el del envío: es la primera fase del paso 3. */
  private readonly verificandoEnvio = signal(false);
  private readonly turnstileTelefonoRef = viewChild<Turnstile>('refTurnstileTelefono');
  private readonly turnstileEnvioRef = viewChild<Turnstile>('refTurnstileEnvio');
  readonly resendCooldown = signal(0);
  readonly resendLabel = computed(() =>
    this.resendCooldown() > 0 ? `Reenviar código (${this.resendCooldown()}s)` : 'Reenviar código'
  );

  readonly encuesta = signal<Encuesta | null>(null);
  readonly encuestaLoading = signal(false);
  readonly encuestaError = signal<string | null>(null);
  readonly intentoAvanzarEncuesta = signal(false);
  readonly fotos = signal<File[]>([]);
  /** Alguna foto recién elegida se está comprimiendo y todavía no está en `fotos`. */
  readonly procesandoFotos = signal(false);
  /** Descripción libre y opcional (`Reporte.descripcion`). */
  readonly descripcion = signal('');
  readonly descripcionMax = DESCRIPCION_MAX;
  readonly mensajeSeguridad = MENSAJE_SEGURIDAD;
  readonly textoAlcance = TEXTO_ALCANCE;

  /** Pregunta antes de la cual va el aviso de seguridad, o `null` si la versión no tiene sensoriales. */
  readonly preguntaConAviso = computed<number | null>(() => {
    const primera = this.encuesta()?.preguntas.find(
      (pregunta) => pregunta.codigo !== null && CODIGOS_SENSORIALES.has(pregunta.codigo)
    );
    return primera?.id ?? null;
  });

  /** Fotos exigidas por la versión activa (defaults hasta que carga la encuesta). */
  readonly fotosMin = computed(() => this.encuesta()?.fotosMin ?? 1);
  readonly fotosMax = computed(() => this.encuesta()?.fotosMax ?? 3);
  /** `true` cuando todavía faltan fotos para poder enviar. */
  readonly faltanFotos = computed(() => this.fotos().length < this.fotosMin());
  /** Código público que devolvió el envío (ej. AGD-0000012); `null` hasta enviar. */
  readonly codigoReporte = signal<string | null>(null);
  readonly reporteEnviado = computed(() => this.codigoReporte() !== null);
  readonly codigoCopiado = signal(false);
  /** Error del último intento de envío, en línea junto al botón (un toast se pierde en el celular). */
  readonly errorEnvio = signal<string | null>(null);

  /** Fase en curso del envío, o `null` si no se está enviando. */
  readonly faseEnvio = computed<FaseEnvio | null>(() => {
    if (this.verificandoEnvio()) {
      return 'verificando';
    }
    const progreso = this.progresoSubida();
    if (!this.loading() || progreso === null) {
      return null;
    }
    return progreso < 100 ? 'subiendo' : 'registrando';
  });
  readonly enviando = computed(() => this.faseEnvio() !== null);
  readonly porcentajeSubida = computed(() => this.progresoSubida() ?? 0);

  readonly fasesEnvio = computed<FilaFase[]>(() => {
    const actual = this.faseEnvio();
    const indiceActual = actual ? ORDEN_FASES.indexOf(actual) : -1;
    const cantidadFotos = this.fotos().length;
    const interaccion = this.turnstileEnvioRef()?.requiereInteraccion() ?? false;

    const titulos: Record<FaseEnvio, string> = {
      verificando: 'Verificación de seguridad',
      subiendo: cantidadFotos === 1 ? 'Subida de la foto' : `Subida de las ${cantidadFotos} fotos`,
      registrando: 'Registro del reporte'
    };
    const detalles: Record<FaseEnvio, string> = {
      verificando: interaccion
        ? 'Tocá la casilla de abajo para confirmar que sos una persona.'
        : 'Comprobamos que el reporte lo envía una persona.',
      subiendo:
        actual === 'subiendo'
          ? `${this.porcentajeSubida()} % subido. Con poca señal puede tardar un poco.`
          : 'Se suben junto con tus respuestas.',
      registrando: 'Guardamos tu reporte y lo ubicamos en el mapa.'
    };

    return ORDEN_FASES.map((clave, indice) => {
      const estado: FilaFase['estado'] =
        indice < indiceActual ? 'hecha' : indice === indiceActual ? 'actual' : 'pendiente';
      return { clave, titulo: titulos[clave], detalle: detalles[clave], estado, icono: ICONO_FASE[estado] };
    });
  });

  /** Lo que el ciudadano respondió, en texto, para revisarlo antes de enviar. */
  readonly resumenRespuestas = computed<FilaResumen[]>(() => {
    const datosEncuesta = this.encuesta();
    if (!datosEncuesta) {
      return [];
    }
    const unicas = this.respuestaUnicaSignal();
    const multiples = this.respuestasMultipleSignal();

    return datosEncuesta.preguntas
      .filter((pregunta) => pregunta.tipo !== 'FOTO')
      .map((pregunta) => {
        const elegidas =
          pregunta.tipo === 'ELECCION_UNICA' ? [unicas[pregunta.id]] : (multiples[pregunta.id] ?? []);
        const textos = pregunta.opciones
          .filter((opcion) => elegidas.includes(opcion.id))
          .map((opcion) => opcion.texto);
        return {
          preguntaId: pregunta.id,
          pregunta: pregunta.texto,
          respuesta: textos.length > 0 ? textos.join(', ') : 'Sin responder'
        };
      });
  });

  /** Previsualizaciones de las fotos para el resumen. Se liberan en el `effect` del constructor. */
  readonly miniaturas = computed(() => this.fotos().map((foto) => URL.createObjectURL(foto)));

  private readonly respuestaUnicaSignal = signal<Record<number, number | null>>({});
  private readonly respuestasMultipleSignal = signal<Record<number, number[]>>({});

  private resendIntervalId?: ReturnType<typeof setInterval>;
  private copiadoTimeoutId?: ReturnType<typeof setTimeout>;

  readonly telefonoForm = this.fb.nonNullable.group({
    telefono: ['', [Validators.required, Validators.pattern(TELEFONO_PATTERN)]],
  });

  readonly codigoForm = this.fb.nonNullable.group({
    codigo: ['', [Validators.required, Validators.pattern(/^\d{4}$/)]]
  });

  constructor() {
    this.solicitarUbicacion();
    this.loadEncuesta();
    this.destroyRef.onDestroy(() => {
      this.stopResendCountdown();
      clearTimeout(this.copiadoTimeoutId);
    });

    // Cada cambio de fotos crea Object URL nuevas: las anteriores se liberan acá
    // para no retener los archivos en memoria.
    effect((onCleanup) => {
      const urls = this.miniaturas();
      onCleanup(() => urls.forEach((url) => URL.revokeObjectURL(url)));
    });
  }

  // Cerrar o recargar la pestaña a mitad del envío deja a la persona sin saber si
  // el reporte llegó. Con esto el navegador pide confirmación.
  @HostListener('window:beforeunload', ['$event'])
  avisarSiEnviando(event: BeforeUnloadEvent): void {
    if (this.enviando()) {
      event.preventDefault();
    }
  }

  // Sin esto, soltar un archivo arrastrado en cualquier parte de la página (fuera de los
  // selectores de foto) hace que el navegador abra la imagen y reemplace la página.
  @HostListener('document:dragover', ['$event'])
  @HostListener('document:drop', ['$event'])
  prevenirDropFueraDeZona(event: DragEvent): void {
    event.preventDefault();
  }

  isFieldInvalid(form: FormGroup, controlName: string): boolean {
    const control = form.get(controlName);
    return !!control && control.invalid && (control.dirty || control.touched);
  }

  /** El acceso a la ubicación es obligatorio: sin ella no se puede avanzar al paso 1. */
  solicitarUbicacion(): void {
    if (!('geolocation' in navigator)) {
      this.ubicacionEstado.set('error');
      this.ubicacionErrorMsg.set('Tu navegador no admite geolocalización, por lo que no podés continuar.');
      return;
    }

    this.ubicacionEstado.set('solicitando');
    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        this.ubicacion.set({ latitud: posicion.coords.latitude, longitud: posicion.coords.longitude });
        this.pinCorregido.set(null);
        this.ubicacionEstado.set('concedida');
      },
      (error) => {
        this.ubicacionEstado.set('error');
        this.ubicacionErrorMsg.set(this.mensajeErrorUbicacion(error));
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  /**
   * El pin se puede llevar hasta `MAX_CORRECCION_PIN_METROS` del GPS: más lejos
   * se recorta al borde del círculo (y se avisa), en vez de rechazarlo al enviar.
   */
  moverPin(destino: Coordenada): void {
    const gps = this.ubicacion();
    if (!gps) {
      return;
    }
    const centro = { lat: gps.latitud, lng: gps.longitud };
    const aceptado = recortarAlRadio(centro, destino, MAX_CORRECCION_PIN_METROS);
    if (aceptado !== destino) {
      this.messageService.add({
        severity: 'info',
        summary: 'Ubicación ajustada',
        detail: `El punto puede estar hasta ${MAX_CORRECCION_PIN_METROS} m de donde estás.`
      });
    }
    this.pinCorregido.set(
      distanciaMetros(centro, aceptado) < CORRECCION_MINIMA_METROS
        ? null
        : { latitud: aceptado.lat, longitud: aceptado.lng }
    );
  }

  volverAlGps(): void {
    this.pinCorregido.set(null);
  }

  private mensajeErrorUbicacion(error: GeolocationPositionError): string {
    switch (error.code) {
      case error.PERMISSION_DENIED:
        return 'Necesitamos acceso a tu ubicación para continuar. Habilitalo en la configuración de tu navegador y volvé a intentar.';
      case error.POSITION_UNAVAILABLE:
        return 'No pudimos determinar tu ubicación. Intentá nuevamente.';
      case error.TIMEOUT:
        return 'La solicitud de ubicación demoró demasiado. Intentá nuevamente.';
      default:
        return 'No se pudo obtener tu ubicación.';
    }
  }

  loadEncuesta(): void {
    this.encuestaLoading.set(true);
    this.reporteCiudadanoService.getEncuesta().subscribe({
      next: (res) => {
        this.encuestaLoading.set(false);
        this.encuesta.set(res.data);
      },
      error: (error: HttpErrorResponse) => {
        this.encuestaLoading.set(false);
        const apiError = error.error as ApiResponse<null> | undefined;
        this.encuestaError.set(apiError?.message ?? 'No se pudo cargar la encuesta.');
      }
    });
  }

  async solicitarCodigo(): Promise<void> {
    if (this.telefonoForm.invalid) {
      this.telefonoForm.markAllAsTouched();
      return;
    }

    // El desafío anti-bot corre recién acá, al enviar.
    const token = await this.resolverAntiBot(this.turnstileTelefonoRef());
    if (!token) {
      return;
    }

    const { telefono } = this.telefonoForm.getRawValue();
    const telefonoInternacional = this.aTelefonoInternacional(telefono);

    this.reporteCiudadanoService.login(telefonoInternacional, token).subscribe({
      next: () => {
        this.telefonoForm.reset();
        this.startResendCountdown();
      },
      error: (error: HttpErrorResponse) => {
        this.showApiError(error, 'No se pudo enviar el código de verificación.');
        // El token ya se canjeo contra Cloudflare: hay que pedir uno nuevo.
        this.turnstileTelefonoRef()?.reset();
      }
    });
  }

  verificarCodigo(activateCallback: (value: number) => void): void {
    if (this.codigoForm.invalid) {
      this.codigoForm.markAllAsTouched();
      return;
    }

    const { codigo } = this.codigoForm.getRawValue();

    this.reporteCiudadanoService.verificarCodigo(codigo).subscribe({
      next: () => {
        this.stopResendCountdown();
        activateCallback(2);
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 401) {
          this.messageService.add({
            severity: 'error',
            summary: 'Verificación expirada',
            detail: 'Volvé a ingresar tu número de teléfono.'
          });
          this.volverATelefono();
          return;
        }
        this.showApiError(error, 'No se pudo verificar el código.');
        this.codigoForm.reset();
      }
    });
  }

  reenviarCodigo(): void {
    if (this.resendCooldown() > 0) {
      return;
    }

    this.reporteCiudadanoService.reenviarCodigo().subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: 'Código reenviado', detail: 'Revisá tu teléfono.' });
        this.startResendCountdown();
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 401) {
          this.messageService.add({
            severity: 'error',
            summary: 'Verificación expirada',
            detail: 'Volvé a ingresar tu número de teléfono.'
          });
          this.volverATelefono();
          return;
        }
        this.showApiError(error, 'No se pudo reenviar el código.');
      }
    });
  }

  volverATelefono(): void {
    this.stopResendCountdown();
    this.codigoForm.reset();
    this.reporteCiudadanoService.volverATelefono();
  }

  respuestaUnica(preguntaId: number): number | null {
    return this.respuestaUnicaSignal()[preguntaId] ?? null;
  }

  setRespuestaUnica(preguntaId: number, opcionId: number): void {
    this.respuestaUnicaSignal.update((actuales) => ({ ...actuales, [preguntaId]: opcionId }));
  }

  esOpcionMultipleSeleccionada(preguntaId: number, opcionId: number): boolean {
    return (this.respuestasMultipleSignal()[preguntaId] ?? []).includes(opcionId);
  }

  alternarOpcionMultiple(preguntaId: number, opcionId: number): void {
    this.respuestasMultipleSignal.update((actuales) => {
      const seleccionadas = actuales[preguntaId] ?? [];
      const nuevas = seleccionadas.includes(opcionId)
        ? seleccionadas.filter((id) => id !== opcionId)
        : [...seleccionadas, opcionId];
      return { ...actuales, [preguntaId]: nuevas };
    });
  }

  preguntaRespondida(pregunta: Pregunta): boolean {
    if (pregunta.tipo === 'ELECCION_UNICA') {
      return this.respuestaUnica(pregunta.id) != null;
    }
    if (pregunta.tipo === 'ELECCION_MULTIPLE') {
      return (this.respuestasMultipleSignal()[pregunta.id] ?? []).length > 0;
    }
    return true;
  }

  avanzarEncuesta(activateCallback: (value: number) => void): void {
    this.intentoAvanzarEncuesta.set(true);

    const datosEncuesta = this.encuesta();
    if (!datosEncuesta) {
      return;
    }

    const incompleta = datosEncuesta.preguntas.some(
      (pregunta) => pregunta.tipo !== 'FOTO' && !this.preguntaRespondida(pregunta)
    );
    if (incompleta) {
      return;
    }

    // Las fotos no son opcionales: la versión activa define cuántas hacen falta.
    if (this.faltanFotos() || this.procesandoFotos()) {
      return;
    }

    activateCallback(3);
  }

  async enviarReporte(activateCallback: (value: number) => void): Promise<void> {
    const datosEncuesta = this.encuesta();
    const ubicacion = this.ubicacionFinal();
    // El GPS original solo viaja si el pin se corrigió: el back lo usa para
    // validar que no se movió más de lo permitido y para medir las correcciones.
    const gps = this.pinCorregido() ? this.ubicacion() : null;
    if (!datosEncuesta || !ubicacion || this.enviando()) {
      return;
    }

    this.errorEnvio.set(null);

    const respuestas: RespuestaEnvio[] = datosEncuesta.preguntas
      .filter((pregunta) => pregunta.tipo !== 'FOTO')
      .map((pregunta) => ({
        preguntaId: pregunta.id,
        preguntaOpcionIds:
          pregunta.tipo === 'ELECCION_UNICA'
            ? this.opcionUnicaComoArray(pregunta.id)
            : (this.respuestasMultipleSignal()[pregunta.id] ?? [])
      }));

    // Segundo gate anti-bot: el envío también se verifica, no solo el teléfono.
    // Su error va en línea, junto al botón, igual que los de la API.
    const tokenAntiBot = await this.resolverAntiBot(this.turnstileEnvioRef(), this.verificandoEnvio, (mensaje) =>
      this.errorEnvio.set(mensaje)
    );
    if (!tokenAntiBot) {
      return;
    }

    this.reporteCiudadanoService
      .enviarReporte(respuestas, this.fotos(), ubicacion, tokenAntiBot, this.descripcion(), gps)
      .subscribe({
      next: (res) => this.codigoReporte.set(res.data?.codigoPublico ?? ''),
      error: (error: HttpErrorResponse) => {
        if (error.status === 409) {
          this.messageService.add({
            severity: 'error',
            summary: 'Enlace ya utilizado',
            detail: 'Volvé a verificar tu número para enviar un nuevo reporte.'
          });
          this.reiniciarFlujo(activateCallback);
          return;
        }
        this.errorEnvio.set(this.mensajeErrorEnvio(error));
        // El token ya se canjeo contra Cloudflare: hay que pedir uno nuevo.
        this.turnstileEnvioRef()?.reset();
      }
    });
  }

  async copiarCodigo(): Promise<void> {
    const codigo = this.codigoReporte();
    if (!codigo) {
      return;
    }
    try {
      await navigator.clipboard.writeText(codigo);
    } catch {
      // Sin permiso de portapapeles: el código sigue a la vista y se puede
      // seleccionar a mano, así que alcanza con no marcarlo como copiado.
      return;
    }
    this.codigoCopiado.set(true);
    clearTimeout(this.copiadoTimeoutId);
    this.copiadoTimeoutId = setTimeout(() => this.codigoCopiado.set(false), 2500);
  }

  /** Sin respuesta del servidor (status 0) el problema es la conexión, no el reporte. */
  private mensajeErrorEnvio(error: HttpErrorResponse): string {
    if (error.status === 0) {
      return 'No pudimos conectarnos. Revisá tu conexión y volvé a intentar: tus respuestas y fotos siguen acá.';
    }
    // El 413 lo corta el proxy antes de la API: el cuerpo es HTML, no un ApiResponse.
    if (error.status === 413) {
      return 'Las fotos pesan demasiado para enviarlas. Probá con menos fotos o con otras más livianas.';
    }
    const apiError = error.error as ApiResponse<null> | undefined;
    return apiError?.message ?? 'No se pudo enviar el reporte. Volvé a intentar.';
  }

  /**
   * Lanza el desafío de Cloudflare y devuelve el token, o `null` si falló (en
   * cuyo caso ya se avisó: por toast, o por `alFallar` si se pasa). El widget
   * aparece recién en este momento. `enCurso` queda en `true` mientras tanto.
   */
  private async resolverAntiBot(
    widget: Turnstile | undefined,
    enCurso = this.verificando,
    alFallar?: (mensaje: string) => void
  ): Promise<string | null> {
    if (!widget) {
      return null;
    }
    enCurso.set(true);
    try {
      return await widget.obtenerToken();
    } catch (error) {
      const mensaje = (error as Error).message;
      if (alFallar) {
        alFallar(mensaje);
      } else {
        this.messageService.add({ severity: 'error', summary: 'Verificación de seguridad', detail: mensaje });
      }
      return null;
    } finally {
      enCurso.set(false);
    }
  }

  reiniciarFlujo(activateCallback: (value: number) => void): void {
    this.reporteCiudadanoService.reiniciar();
    this.respuestaUnicaSignal.set({});
    this.respuestasMultipleSignal.set({});
    this.fotos.set([]);
    this.descripcion.set('');
    this.pinCorregido.set(null);
    this.intentoAvanzarEncuesta.set(false);
    this.turnstileTelefono.set(null);
    this.turnstileEnvio.set(null);
    this.codigoReporte.set(null);
    this.codigoCopiado.set(false);
    this.errorEnvio.set(null);
    this.telefonoForm.reset();
    this.codigoForm.reset();
    activateCallback(1);
  }

  private opcionUnicaComoArray(preguntaId: number): number[] {
    const seleccion = this.respuestaUnica(preguntaId);
    return seleccion == null ? [] : [seleccion];
  }

  /** El ciudadano ingresa el formato local (09XXXXXXXX); el backend espera el formato internacional sin el 0 inicial. */
  private aTelefonoInternacional(telefonoLocal: string): string {
    return `${CODIGO_PAIS}${telefonoLocal.slice(1)}`;
  }

  private startResendCountdown(): void {
    this.stopResendCountdown();
    this.resendCooldown.set(RESEND_COOLDOWN_SECONDS);
    this.resendIntervalId = setInterval(() => {
      const remaining = this.resendCooldown() - 1;
      if (remaining <= 0) {
        this.stopResendCountdown();
        return;
      }
      this.resendCooldown.set(remaining);
    }, 1000);
  }

  private stopResendCountdown(): void {
    if (this.resendIntervalId) {
      clearInterval(this.resendIntervalId);
      this.resendIntervalId = undefined;
    }
    this.resendCooldown.set(0);
  }

  private showApiError(error: HttpErrorResponse, fallback: string): void {
    const apiError = error.error as ApiResponse<null> | undefined;
    this.messageService.add({
      severity: 'error',
      summary: 'Error',
      detail: apiError?.message ?? fallback
    });
  }
}
