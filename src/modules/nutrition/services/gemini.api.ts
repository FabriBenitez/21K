import { clienteSupabase } from '@/src/shared/integrations/supabase/cliente-supabase';

export interface CalorieEstimation {
  comida: string;
  calorias: number;
  carbohidratos: number;
  proteinas: number;
  ingredientes?: string[];
  notaCoach?: string;
}

interface RespuestaEdgeComida {
  data?: CalorieEstimation;
  error?: string;
}

async function extraerMensajeErrorEdge(error: unknown, data?: RespuestaEdgeComida | null): Promise<string> {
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
        // Ignorar si no es JSON valido
      }
    }
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to send a request')) {
      return 'No pudimos conectar con el servicio de IA. Verifica tu conexion y que la Edge Function "estimar-calorias" este desplegada en Supabase.';
    }
    return error.message;
  }

  return 'No se pudo analizar la imagen con IA.';
}

function normalizar(resultado: CalorieEstimation): CalorieEstimation {
  return {
    comida: resultado.comida || 'Comida desconocida',
    calorias: typeof resultado.calorias === 'number' ? resultado.calorias : 0,
    carbohidratos: typeof resultado.carbohidratos === 'number' ? resultado.carbohidratos : 0,
    proteinas: typeof resultado.proteinas === 'number' ? resultado.proteinas : 0,
    ingredientes: Array.isArray(resultado.ingredientes) ? resultado.ingredientes : undefined,
    notaCoach: resultado.notaCoach,
  };
}

function esErrorDeRed(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const mensaje = error.message.toLowerCase();
  return mensaje.includes('failed to send a request') || mensaje.includes('network request failed');
}

/** Llama a la Edge Function `estimar-calorias`, dedicada solo a fotos de comida. */
async function invocarEstimarCalorias(imageBase64: string, mimeType: string) {
  return clienteSupabase.functions.invoke<CalorieEstimation>('estimar-calorias', {
    body: { imagenBase64: imageBase64, mimeType },
  });
}

/**
 * Estima calorias y macros aproximados de una foto de comida.
 * La API key de Gemini vive solo en la Edge Function `estimar-calorias` (secret de Supabase).
 * Ante un corte de red se reintenta una vez.
 */
export async function estimarCalorias(imageBase64: string, mimeType: string): Promise<CalorieEstimation> {
  let { data, error } = await invocarEstimarCalorias(imageBase64, mimeType);

  if (esErrorDeRed(error)) {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await clienteSupabase.auth.getSession().catch(() => {});
    const segundo = await invocarEstimarCalorias(imageBase64, mimeType);
    data = segundo.data;
    error = segundo.error;
  }

  if (error || !data) {
    const mensaje = await extraerMensajeErrorEdge(error, data ? { data } : null);
    console.error('Error en estimar-calorias:', error);
    throw new Error(mensaje);
  }

  return normalizar(data);
}
