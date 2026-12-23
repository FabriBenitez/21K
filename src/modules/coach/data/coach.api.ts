import AsyncStorage from '@react-native-async-storage/async-storage';

import { guardarSensacionDia, listarSensacionesPorRango } from '@/src/modules/calendar/data/sensaciones.api';
import {
  guardarAjusteRutinaDiaria,
  obtenerAjusteRutinaDiaria,
} from '@/src/modules/coach/data/ajustes-diarios.api';
import {
  normalizarEjerciciosPropuestos,
  type EstadoPropuestaCoach,
  type MensajeCoach,
  type PropuestaCoach,
  type RespuestaCoachIA,
  type ResumenContextoCoach,
} from '@/src/modules/coach/domain/tipos-coach';
import { obtenerObjetivo21k } from '@/src/modules/goals/data/objetivos.api';
import { addFoodLog, getFoodLogsByDateRange } from '@/src/modules/nutrition/data/food.api';
import {
  guardarRutinaGymSemanal,
  guardarRutinaRunningSemanal,
  listarHistorialEntrenamientos,
  listarRutinasGymSemanales,
  listarRutinasRunningSemanales,
} from '@/src/modules/trainings/data/entrenamientos.api';
import { clienteSupabase } from '@/src/shared/integrations/supabase/cliente-supabase';
import { obtenerUsuarioAutenticadoId } from '@/src/shared/integrations/supabase/usuario-auth';
import {
  esDiaSemana,
  obtenerDiaSemanaActual,
  obtenerNombreDiaSemana,
  type DiaSemana,
} from '@/src/shared/utils/dias-semana';
import {
  calcularDiasHasta,
  obtenerFechaIsoActual,
  obtenerFechaIsoHaceDias,
} from '@/src/shared/utils/fechas';

interface FilaMensajeCoach {
  id: string;
  rol: 'user' | 'assistant';
  contenido: string;
  propuesta: PropuestaCoach | null;
  created_at: string;
}

interface RespuestaEdgeChat {
  ok?: boolean;
  data?: RespuestaCoachIA;
  error?: string;
}

const CLAVE_STORAGE_CHAT = '21k:coach_mensajes_local';
const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function esUuidValido(valor: string): boolean {
  return REGEX_UUID.test(valor);
}

async function obtenerUserIdRapido(): Promise<string> {
  const { data } = await clienteSupabase.auth.getSession();
  if (data.session?.user?.id) {
    return data.session.user.id;
  }
  return obtenerUsuarioAutenticadoId();
}

function esErrorTablaNoDisponible(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = (error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

function mapearMensaje(fila: FilaMensajeCoach): MensajeCoach {
  return {
    id: fila.id,
    rol: fila.rol,
    contenido: fila.contenido,
    propuesta: fila.propuesta ?? null,
    createdAt: fila.created_at,
  };
}

async function leerMensajesLocales(): Promise<MensajeCoach[]> {
  try {
    const raw = await AsyncStorage.getItem(CLAVE_STORAGE_CHAT);
    return raw ? (JSON.parse(raw) as MensajeCoach[]) : [];
  } catch {
    return [];
  }
}

async function guardarMensajesLocales(mensajes: MensajeCoach[]): Promise<void> {
  try {
    await AsyncStorage.setItem(CLAVE_STORAGE_CHAT, JSON.stringify(mensajes.slice(-60)));
  } catch {
    // Ignorar fallo de storage local
  }
}

export async function listarMensajesCoach(limit = 50): Promise<MensajeCoach[]> {
  const { data, error } = await clienteSupabase
    .from('coach_mensajes')
    .select('id, rol, contenido, propuesta, created_at')
    // Los ultimos `limit` mensajes: en orden ascendente se traian los mas viejos.
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    if (esErrorTablaNoDisponible(error)) {
      return leerMensajesLocales();
    }
    throw new Error(`No pudimos cargar el historial del Coach: ${error.message}`);
  }

  return ((data ?? []) as FilaMensajeCoach[]).map(mapearMensaje).reverse();
}

export async function guardarMensajeCoach(entrada: {
  rol: 'user' | 'assistant';
  contenido: string;
  propuesta?: PropuestaCoach | null;
}): Promise<MensajeCoach> {
  const guardarComoLocal = async (): Promise<MensajeCoach> => {
    const local: MensajeCoach = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      rol: entrada.rol,
      contenido: entrada.contenido,
      propuesta: entrada.propuesta ?? null,
      createdAt: new Date().toISOString(),
    };
    const existentes = await leerMensajesLocales();
    await guardarMensajesLocales([...existentes, local]);
    return local;
  };

  try {
    const userId = await obtenerUserIdRapido();

    const { data, error } = await clienteSupabase
      .from('coach_mensajes')
      .insert({
        user_id: userId,
        rol: entrada.rol,
        contenido: entrada.contenido,
        propuesta: entrada.propuesta ?? null,
      })
      .select('id, rol, contenido, propuesta, created_at')
      .single();

    if (error) {
      if (esErrorTablaNoDisponible(error)) {
        return guardarComoLocal();
      }
      console.warn('No pudimos guardar el mensaje en Supabase, guardando local:', error.message);
      return guardarComoLocal();
    }

    return mapearMensaje(data as FilaMensajeCoach);
  } catch (error) {
    console.warn('Error guardando mensaje del Coach, usando almacenamiento local:', error);
    return guardarComoLocal();
  }
}

export async function actualizarEstadoPropuestaMensaje(
  mensajeId: string,
  propuestaActualizada: PropuestaCoach
): Promise<void> {
  if (!esUuidValido(mensajeId)) {
    if (mensajeId.startsWith('local-')) {
      const existentes = await leerMensajesLocales();
      const actualizados = existentes.map((m) =>
        m.id === mensajeId ? { ...m, propuesta: propuestaActualizada } : m
      );
      await guardarMensajesLocales(actualizados);
    }
    return;
  }

  const { error } = await clienteSupabase
    .from('coach_mensajes')
    .update({ propuesta: propuestaActualizada })
    .eq('id', mensajeId);

  if (error && !esErrorTablaNoDisponible(error)) {
    throw new Error(`No pudimos actualizar el estado de la propuesta: ${error.message}`);
  }
}

export async function limpiarHistorialCoach(): Promise<void> {
  await AsyncStorage.removeItem(CLAVE_STORAGE_CHAT).catch(() => {});

  const { error } = await clienteSupabase.from('coach_mensajes').delete().neq('id', '00000000-0000-0000-0000-000000000000');

  if (error && !esErrorTablaNoDisponible(error)) {
    throw new Error(`No pudimos limpiar el historial del chat: ${error.message}`);
  }
}

export async function cargarContextoCompletoCoach(): Promise<{
  payloadContexto: Record<string, unknown>;
  resumenVisual: ResumenContextoCoach;
}> {
  const hoy = obtenerFechaIsoActual();
  const diaActual = obtenerDiaSemanaActual();
  const nombreDiaActual = obtenerNombreDiaSemana(diaActual);
  const hace7Dias = obtenerFechaIsoHaceDias(7);

  const [
    objetivo,
    rutinasGym,
    rutinasRunning,
    ajusteHoy,
    comidasHoy,
    historialReciente,
    sensacionesRecientes,
  ] = await Promise.all([
    obtenerObjetivo21k().catch(() => null),
    listarRutinasGymSemanales().catch(() => []),
    listarRutinasRunningSemanales().catch(() => []),
    obtenerAjusteRutinaDiaria(hoy).catch(() => null),
    getFoodLogsByDateRange(hoy, hoy).catch(() => []),
    listarHistorialEntrenamientos(10).catch(() => []),
    listarSensacionesPorRango(hace7Dias, hoy).catch(() => []),
  ]);

  const rutinaGymHoy = rutinasGym.find((r) => r.diaSemana === diaActual) ?? null;
  const rutinaRunningHoy = rutinasRunning.find((r) => r.diaSemana === diaActual) ?? null;

  const caloriasHoy = comidasHoy.reduce((acc, item) => acc + (item.calorias_estimadas || 0), 0);
  const carbohidratosHoy = comidasHoy.reduce((acc, item) => acc + (item.carbohidratos_estimados || 0), 0);
  const proteinasHoy = comidasHoy.reduce((acc, item) => acc + (item.proteinas_estimadas || 0), 0);
  const diasRestantes21k = objetivo ? calcularDiasHasta(objetivo.fechaObjetivo, hoy) ?? undefined : undefined;

  const payloadContexto = {
    fechaHoy: hoy,
    diaSemanaActual: diaActual,
    nombreDiaActual,
    objetivo21k: objetivo
      ? {
          fechaObjetivo: objetivo.fechaObjetivo,
          diasRestantes: diasRestantes21k,
          distanciaObjetivoKm: objetivo.distanciaObjetivoKm,
          ritmoObjetivoSegKm: objetivo.ritmoObjetivoSegKm,
          notas: objetivo.notas,
        }
      : null,
    adaptacionActivaHoy: ajusteHoy,
    rutinaGymHoy,
    rutinaRunningHoy,
    planSemanalGym: rutinasGym.map((r) => ({
      diaSemana: r.diaSemana,
      nombreDia: obtenerNombreDiaSemana(r.diaSemana),
      notas: r.notas,
      ejercicios: r.ejercicios.map((e) => {
        const tieneDropSets = Boolean(e.seriesDetalle?.some((s) => s.tipo === 'drop_set'));
        const tienePesosVariables = Boolean(
          e.seriesDetalle &&
            e.seriesDetalle.length > 1 &&
            new Set(e.seriesDetalle.map((s) => `${s.pesoKg}x${s.repeticiones}:${s.tipo}`)).size > 1
        );
        return {
          nombre: e.nombre,
          series: e.series,
          repeticiones: e.repeticiones,
          pesoKg: e.pesoKg,
          notas: e.notas,
          tieneDropSets,
          seriesDetalle:
            tieneDropSets || tienePesosVariables
              ? e.seriesDetalle?.map((s) => ({
                  tipo: s.tipo,
                  pesoKg: s.pesoKg,
                  repeticiones: s.repeticiones,
                  bajadasDrop: s.bajadasDrop?.map((b) => ({
                    pesoKg: b.pesoKg,
                    repeticiones: b.repeticiones,
                  })),
                }))
              : undefined,
        };
      }),
    })),
    planSemanalRunning: rutinasRunning.map((r) => ({
      diaSemana: r.diaSemana,
      nombreDia: obtenerNombreDiaSemana(r.diaSemana),
      tipo: r.tipo,
      distanciaObjetivoKm: r.distanciaObjetivoKm,
      detalle: r.detalle,
    })),
    comidasHoy: {
      totales: {
        calorias: caloriasHoy,
        carbohidratosG: carbohidratosHoy,
        proteinasG: proteinasHoy,
      },
      registros: comidasHoy.map((c) => ({
        descripcion: c.descripcion,
        calorias: c.calorias_estimadas,
        carbohidratosG: c.carbohidratos_estimados,
        proteinasG: c.proteinas_estimadas,
      })),
    },
    ultimosEntrenamientos: historialReciente.slice(0, 8).map((h) => ({
      fecha: h.fechaSesion,
      tipo: h.tipo,
      descripcion: h.descripcion,
    })),
    sensacionesUltimos7Dias: sensacionesRecientes.map((s) => ({
      fecha: s.fecha,
      nivel1a5: s.sensacion,
      notas: s.notas,
    })),
  };

  return {
    payloadContexto,
    resumenVisual: {
      fechaHoy: hoy,
      diaSemanaActual: diaActual,
      nombreDiaActual,
      tieneRutinaGymHoy: Boolean(rutinaGymHoy),
      tieneRutinaRunningHoy: Boolean(rutinaRunningHoy),
      tieneAdaptacionHoy: Boolean(ajusteHoy),
      resumenAdaptacionHoy: ajusteHoy?.resumen,
      caloriasHoy,
      proteinasHoy,
      carbohidratosHoy,
      diasRestantes21k,
    },
  };
}

async function extraerMensajeErrorEdge(error: unknown, data?: RespuestaEdgeChat | null): Promise<string> {
  if (data?.error) {
    return data.error;
  }

  if (error && typeof error === 'object' && 'context' in error) {
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === 'function') {
      try {
        const body = (await context.json()) as { error?: string; message?: string };
        if (body?.error) return body.error;
        if (body?.message) return body.message;
      } catch {
        // Ignorar si no es JSON
      }
    }
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to send a request')) {
      return 'No pudimos conectar con el Coach IA por un corte momentáneo de red. Tocá "Reintentar" para volver a enviarlo.';
    }
    return error.message;
  }

  return 'Hubo un problema al consultar al Coach IA.';
}

function esErrorRedTransitorio(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('failed to send a request') ||
    msg.includes('network request failed') ||
    msg.includes('fetch failed') ||
    msg.includes('timeout')
  );
}

export async function enviarMensajeAlCoach(
  mensaje: string,
  historialPrevio: MensajeCoach[],
  contextoPrecalculado?: Record<string, unknown>
): Promise<RespuestaCoachIA> {
  const contexto = contextoPrecalculado ?? (await cargarContextoCompletoCoach()).payloadContexto;

  const historial = historialPrevio
    .filter((item) => !item.id.startsWith('error-'))
    .slice(-12)
    .map((item) => ({
      rol: item.rol,
      contenido: item.contenido,
    }));

  const invocar = async () =>
    clienteSupabase.functions.invoke<RespuestaEdgeChat>('ai-coach', {
      body: {
        action: 'chat',
        mensaje,
        historial,
        contexto,
      },
    });

  let { data, error } = await invocar();

  // Reintento automático ante corte momentáneo de red o reconexión móvil en Android
  if (error && esErrorRedTransitorio(error)) {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await clienteSupabase.auth.getSession().catch(() => {});
    const segundoIntento = await invocar();
    data = segundoIntento.data;
    error = segundoIntento.error;
  }

  if (error || !data?.ok || !data.data) {
    const mensajeError = await extraerMensajeErrorEdge(error, data);
    throw new Error(mensajeError);
  }

  return data.data;
}

export async function aplicarPropuestaCoach(propuesta: PropuestaCoach): Promise<{
  mensajeConfirmacion: string;
  estadoFinal: EstadoPropuestaCoach;
}> {
  const hoy = obtenerFechaIsoActual();

  if (propuesta.tipo === 'adaptar_hoy' && propuesta.adaptacionHoy) {
    const datos = propuesta.adaptacionHoy;
    const ejerciciosNormalizados = datos.gym_ejercicios
      ? normalizarEjerciciosPropuestos(datos.gym_ejercicios)
      : undefined;

    await guardarAjusteRutinaDiaria({
      fecha: hoy,
      modo: datos.modo || 'adaptado',
      motivo: datos.motivo ?? undefined,
      resumen: propuesta.resumen || propuesta.titulo,
      gymDesactivado: Boolean(datos.gym_desactivado),
      gymNotas: datos.gym_notas ?? undefined,
      gymEjercicios: ejerciciosNormalizados,
      runningDesactivado: Boolean(datos.running_desactivado),
      runningTipo: datos.running_tipo ?? undefined,
      runningDistanciaKm:
        typeof datos.running_distancia_km === 'number' && datos.running_distancia_km > 0
          ? datos.running_distancia_km
          : undefined,
      runningDetalle: datos.running_detalle ?? undefined,
    });

    if (typeof datos.sensacion_nivel === 'number' && datos.sensacion_nivel >= 1 && datos.sensacion_nivel <= 5) {
      await guardarSensacionDia({
        fecha: hoy,
        sensacion: Math.round(datos.sensacion_nivel),
        notas: datos.sensacion_notas ?? datos.motivo ?? undefined,
      }).catch(() => {});
    }

    return {
      mensajeConfirmacion: 'Listo: adapte tu rutina solo para hoy. Tu plan semanal fijo sigue intacto.',
      estadoFinal: 'aplicada',
    };
  }

  if (propuesta.tipo === 'actualizar_plan_gym' && propuesta.planGym) {
    const dia = propuesta.planGym.dia_semana;
    const diaValido: DiaSemana = esDiaSemana(dia) ? dia : obtenerDiaSemanaActual();
    const ejercicios = normalizarEjerciciosPropuestos(propuesta.planGym.ejercicios);

    if (ejercicios.length === 0) {
      throw new Error('La propuesta no incluye ejercicios validos para guardar.');
    }

    await guardarRutinaGymSemanal({
      diaSemana: diaValido,
      notas: propuesta.planGym.notas ?? undefined,
      ejercicios,
    });

    return {
      mensajeConfirmacion: `Actualice tu plan semanal de gym para los ${obtenerNombreDiaSemana(diaValido, { capitalizar: false })}.`,
      estadoFinal: 'aplicada',
    };
  }

  if (propuesta.tipo === 'actualizar_plan_running' && propuesta.planRunning) {
    const dia = propuesta.planRunning.dia_semana;
    const diaValido: DiaSemana = esDiaSemana(dia) ? dia : obtenerDiaSemanaActual();

    await guardarRutinaRunningSemanal({
      diaSemana: diaValido,
      tipo: propuesta.planRunning.tipo,
      distanciaObjetivoKm:
        typeof propuesta.planRunning.distancia_objetivo_km === 'number' &&
        propuesta.planRunning.distancia_objetivo_km > 0
          ? propuesta.planRunning.distancia_objetivo_km
          : undefined,
      detalle: propuesta.planRunning.detalle ?? undefined,
    });

    return {
      mensajeConfirmacion: `Actualice tu plan semanal de running para los ${obtenerNombreDiaSemana(diaValido, { capitalizar: false })}.`,
      estadoFinal: 'aplicada',
    };
  }

  if (propuesta.tipo === 'registrar_comida' && propuesta.comida) {
    const comida = propuesta.comida;
    await addFoodLog(
      comida.descripcion,
      Math.max(1, Math.round(comida.calorias)),
      Math.max(0, Math.round(comida.carbohidratos)),
      Math.max(0, Math.round(comida.proteinas))
    );

    return {
      mensajeConfirmacion: `Comida registrada en tu diario: ${comida.descripcion} (${Math.round(comida.calorias)} kcal).`,
      estadoFinal: 'aplicada',
    };
  }

  if (propuesta.tipo === 'registrar_sensacion' && propuesta.sensacion) {
    const nivel = Math.min(5, Math.max(1, Math.round(propuesta.sensacion.nivel)));
    await guardarSensacionDia({
      fecha: hoy,
      sensacion: nivel,
      notas: propuesta.sensacion.notas,
    });

    return {
      mensajeConfirmacion: `Registre tu sensacion de hoy (${nivel}/5).`,
      estadoFinal: 'aplicada',
    };
  }

  throw new Error('Esta propuesta no tiene datos suficientes para aplicarse.');
}
