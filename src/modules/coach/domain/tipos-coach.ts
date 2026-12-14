import {
  type EntradaEjercicioGym,
  type SerieGym,
  type TipoRunning,
  type TipoSerieGym,
} from '@/src/modules/trainings/domain/tipos-entrenamiento';
import { type DiaSemana } from '@/src/shared/utils/dias-semana';

export type ModoAdaptacionDia = 'adaptado' | 'minimo_viable' | 'recuperacion_activa' | 'descanso';

export interface AjusteRutinaDiaria {
  id: string;
  fecha: string;
  modo: ModoAdaptacionDia;
  motivo?: string;
  resumen: string;
  gymDesactivado: boolean;
  gymNotas?: string;
  gymEjercicios?: EntradaEjercicioGym[];
  runningDesactivado: boolean;
  runningTipo?: TipoRunning;
  runningDistanciaKm?: number;
  runningDetalle?: string;
  createdAt: string;
}

export interface EntradaAjusteRutinaDiaria {
  fecha: string;
  modo: ModoAdaptacionDia;
  motivo?: string;
  resumen: string;
  gymDesactivado: boolean;
  gymNotas?: string;
  gymEjercicios?: EntradaEjercicioGym[];
  runningDesactivado: boolean;
  runningTipo?: TipoRunning;
  runningDistanciaKm?: number;
  runningDetalle?: string;
}

export interface SeriePropuestaCoach {
  tipo: TipoSerieGym;
  pesoKg: number;
  repeticiones: number;
  bajadasDrop?: {
    pesoKg: number;
    repeticiones: number;
  }[];
}

export interface EjercicioPropuestoCoach {
  nombre: string;
  series: number;
  repeticiones: number;
  pesoKg: number;
  notas?: string | null;
  seriesDetalle?: SeriePropuestaCoach[] | null;
}

export type TipoPropuestaCoach =
  | 'adaptar_hoy'
  | 'actualizar_plan_gym'
  | 'actualizar_plan_running'
  | 'registrar_comida'
  | 'registrar_sensacion';

export type EstadoPropuestaCoach = 'pendiente' | 'aplicada' | 'descartada';

export interface PropuestaAdaptacionHoy {
  modo: ModoAdaptacionDia;
  motivo?: string | null;
  gym_desactivado: boolean;
  gym_notas?: string | null;
  gym_ejercicios?: EjercicioPropuestoCoach[] | null;
  running_desactivado: boolean;
  running_tipo?: TipoRunning | null;
  running_distancia_km?: number | null;
  running_detalle?: string | null;
  sensacion_nivel?: number | null;
  sensacion_notas?: string | null;
}

export interface PropuestaPlanGym {
  dia_semana: number;
  notas?: string | null;
  ejercicios: EjercicioPropuestoCoach[];
}

export interface PropuestaPlanRunning {
  dia_semana: number;
  tipo: TipoRunning;
  distancia_objetivo_km?: number | null;
  detalle?: string | null;
}

export interface PropuestaComida {
  descripcion: string;
  calorias: number;
  carbohidratos: number;
  proteinas: number;
}

export interface PropuestaSensacion {
  nivel: number;
  notas: string;
}

export interface PropuestaCoach {
  tipo: TipoPropuestaCoach;
  titulo: string;
  resumen: string;
  estado: EstadoPropuestaCoach;
  adaptacionHoy?: PropuestaAdaptacionHoy;
  planGym?: PropuestaPlanGym;
  planRunning?: PropuestaPlanRunning;
  comida?: PropuestaComida;
  sensacion?: PropuestaSensacion;
}

export interface MensajeCoach {
  id: string;
  rol: 'user' | 'assistant';
  contenido: string;
  propuesta?: PropuestaCoach | null;
  sugerenciasRapidas?: string[];
  promptReintento?: string;
  createdAt: string;
}

export interface RespuestaCoachIA {
  respuesta: string;
  sugerenciasRapidas: string[];
  propuesta: PropuestaCoach | null;
}

export interface ResumenContextoCoach {
  fechaHoy: string;
  diaSemanaActual: DiaSemana;
  nombreDiaActual: string;
  tieneRutinaGymHoy: boolean;
  tieneRutinaRunningHoy: boolean;
  tieneAdaptacionHoy: boolean;
  resumenAdaptacionHoy?: string;
  caloriasHoy: number;
  proteinasHoy: number;
  carbohidratosHoy: number;
  diasRestantes21k?: number;
}

export function normalizarEjerciciosPropuestos(ejercicios: EjercicioPropuestoCoach[]): EntradaEjercicioGym[] {
  return ejercicios
    .filter((ej) => ej.nombre && ej.nombre.trim().length > 0)
    .map((ej, idxEj) => {
      const pesoBase = Math.max(0, Number(ej.pesoKg) || 0);
      const repsBase = Math.max(1, Math.round(Number(ej.repeticiones) || 10));
      const seriesBase = Math.max(1, Math.min(20, Math.round(Number(ej.series) || 3)));

      let seriesDetalle: SerieGym[];

      if (Array.isArray(ej.seriesDetalle) && ej.seriesDetalle.length > 0) {
        seriesDetalle = ej.seriesDetalle.map((s, idxS) => ({
          id: `coach-${Date.now()}-${idxEj}-${idxS}-${Math.random().toString(36).slice(2, 6)}`,
          numeroSerie: idxS + 1,
          tipo: s.tipo || 'normal',
          pesoKg: Math.max(0, Number(s.pesoKg) || 0),
          repeticiones: Math.max(1, Math.round(Number(s.repeticiones) || repsBase)),
          completada: false,
          bajadasDrop: Array.isArray(s.bajadasDrop)
            ? s.bajadasDrop.map((b, idxB) => ({
                id: `drop-${Date.now()}-${idxEj}-${idxS}-${idxB}-${Math.random().toString(36).slice(2, 6)}`,
                pesoKg: Math.max(0, Number(b.pesoKg) || 0),
                repeticiones: Math.max(1, Math.round(Number(b.repeticiones) || 6)),
              }))
            : undefined,
        }));
      } else {
        seriesDetalle = Array.from({ length: seriesBase }, (_, idxS) => ({
          id: `coach-${Date.now()}-${idxEj}-${idxS}-${Math.random().toString(36).slice(2, 6)}`,
          numeroSerie: idxS + 1,
          tipo: 'normal',
          pesoKg: pesoBase,
          repeticiones: repsBase,
          completada: false,
        }));
      }

      const pesos = seriesDetalle.map((s) => s.pesoKg).filter((p) => p > 0);
      const pesoMax = pesos.length > 0 ? Math.max(...pesos) : pesoBase;

      return {
        nombre: ej.nombre.trim(),
        series: seriesDetalle.length,
        repeticiones: seriesDetalle[0]?.repeticiones ?? repsBase,
        pesoKg: pesoMax,
        notas: ej.notas?.trim() || undefined,
        seriesDetalle,
      };
    });
}
