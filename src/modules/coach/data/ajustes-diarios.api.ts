import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  type AjusteRutinaDiaria,
  type EntradaAjusteRutinaDiaria,
  type ModoAdaptacionDia,
} from '@/src/modules/coach/domain/tipos-coach';
import { type EntradaEjercicioGym, type TipoRunning } from '@/src/modules/trainings/domain/tipos-entrenamiento';
import { clienteSupabase } from '@/src/shared/integrations/supabase/cliente-supabase';
import { obtenerUsuarioAutenticadoId } from '@/src/shared/integrations/supabase/usuario-auth';
import { obtenerFechaIsoActual } from '@/src/shared/utils/fechas';

interface FilaAjusteRutinaDiaria {
  id: string;
  fecha: string;
  modo: ModoAdaptacionDia;
  motivo: string | null;
  resumen: string;
  gym_desactivado: boolean;
  gym_notas: string | null;
  gym_ejercicios: EntradaEjercicioGym[] | null;
  running_desactivado: boolean;
  running_tipo: TipoRunning | null;
  running_distancia_km: number | null;
  running_detalle: string | null;
  created_at: string;
}

const PREFIJO_STORAGE_AJUSTE = '21k:ajuste_diario:';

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

function mapearAjuste(fila: FilaAjusteRutinaDiaria): AjusteRutinaDiaria {
  return {
    id: fila.id,
    fecha: fila.fecha,
    modo: fila.modo,
    motivo: fila.motivo ?? undefined,
    resumen: fila.resumen,
    gymDesactivado: Boolean(fila.gym_desactivado),
    gymNotas: fila.gym_notas ?? undefined,
    gymEjercicios: Array.isArray(fila.gym_ejercicios) ? fila.gym_ejercicios : undefined,
    runningDesactivado: Boolean(fila.running_desactivado),
    runningTipo: fila.running_tipo ?? undefined,
    runningDistanciaKm:
      typeof fila.running_distancia_km === 'number' ? Number(fila.running_distancia_km) : undefined,
    runningDetalle: fila.running_detalle ?? undefined,
    createdAt: fila.created_at,
  };
}

async function leerAjusteLocal(fecha: string): Promise<AjusteRutinaDiaria | null> {
  try {
    const raw = await AsyncStorage.getItem(`${PREFIJO_STORAGE_AJUSTE}${fecha}`);
    return raw ? (JSON.parse(raw) as AjusteRutinaDiaria) : null;
  } catch {
    return null;
  }
}

async function guardarAjusteLocal(ajuste: AjusteRutinaDiaria): Promise<void> {
  try {
    await AsyncStorage.setItem(`${PREFIJO_STORAGE_AJUSTE}${ajuste.fecha}`, JSON.stringify(ajuste));
  } catch {
    // Ignorar error de storage local
  }
}

async function borrarAjusteLocal(fecha: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(`${PREFIJO_STORAGE_AJUSTE}${fecha}`);
  } catch {
    // Ignorar error de storage local
  }
}

export async function obtenerAjusteRutinaDiaria(
  fecha = obtenerFechaIsoActual()
): Promise<AjusteRutinaDiaria | null> {
  const { data, error } = await clienteSupabase
    .from('ajustes_rutina_diaria')
    .select(
      'id, fecha, modo, motivo, resumen, gym_desactivado, gym_notas, gym_ejercicios, running_desactivado, running_tipo, running_distancia_km, running_detalle, created_at'
    )
    .eq('fecha', fecha)
    .maybeSingle();

  if (error) {
    if (esErrorTablaNoDisponible(error)) {
      return leerAjusteLocal(fecha);
    }
    throw new Error(`No pudimos obtener la adaptacion diaria: ${error.message}`);
  }

  return data ? mapearAjuste(data as FilaAjusteRutinaDiaria) : null;
}

export async function guardarAjusteRutinaDiaria(
  entrada: EntradaAjusteRutinaDiaria
): Promise<AjusteRutinaDiaria> {
  const userId = await obtenerUsuarioAutenticadoId();

  const payload = {
    user_id: userId,
    fecha: entrada.fecha,
    modo: entrada.modo,
    motivo: entrada.motivo?.trim() || null,
    resumen: entrada.resumen.trim() || 'Rutina adaptada para hoy por tu Coach 21K.',
    gym_desactivado: entrada.gymDesactivado,
    gym_notas: entrada.gymNotas?.trim() || null,
    gym_ejercicios:
      entrada.gymEjercicios && entrada.gymEjercicios.length > 0 ? entrada.gymEjercicios : null,
    running_desactivado: entrada.runningDesactivado,
    running_tipo: entrada.runningTipo ?? null,
    running_distancia_km:
      typeof entrada.runningDistanciaKm === 'number' && entrada.runningDistanciaKm > 0
        ? entrada.runningDistanciaKm
        : null,
    running_detalle: entrada.runningDetalle?.trim() || null,
  };

  const { data, error } = await clienteSupabase
    .from('ajustes_rutina_diaria')
    .upsert(payload, { onConflict: 'user_id,fecha' })
    .select(
      'id, fecha, modo, motivo, resumen, gym_desactivado, gym_notas, gym_ejercicios, running_desactivado, running_tipo, running_distancia_km, running_detalle, created_at'
    )
    .single();

  if (error) {
    if (esErrorTablaNoDisponible(error)) {
      const ajusteLocal: AjusteRutinaDiaria = {
        id: `local-${entrada.fecha}`,
        fecha: entrada.fecha,
        modo: entrada.modo,
        motivo: entrada.motivo,
        resumen: payload.resumen,
        gymDesactivado: entrada.gymDesactivado,
        gymNotas: entrada.gymNotas,
        gymEjercicios: entrada.gymEjercicios,
        runningDesactivado: entrada.runningDesactivado,
        runningTipo: entrada.runningTipo,
        runningDistanciaKm: entrada.runningDistanciaKm,
        runningDetalle: entrada.runningDetalle,
        createdAt: new Date().toISOString(),
      };
      await guardarAjusteLocal(ajusteLocal);
      return ajusteLocal;
    }

    throw new Error(`No pudimos guardar la adaptacion de hoy: ${error.message}`);
  }

  return mapearAjuste(data as FilaAjusteRutinaDiaria);
}

export async function eliminarAjusteRutinaDiaria(fecha = obtenerFechaIsoActual()): Promise<void> {
  await borrarAjusteLocal(fecha);

  const { error } = await clienteSupabase
    .from('ajustes_rutina_diaria')
    .delete()
    .eq('fecha', fecha);

  if (error && !esErrorTablaNoDisponible(error)) {
    throw new Error(`No pudimos restaurar tu plan normal: ${error.message}`);
  }
}
