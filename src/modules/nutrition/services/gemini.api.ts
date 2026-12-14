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
  ok?: boolean;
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
      return 'No pudimos conectar con el servicio de IA. Verifica tu conexion y que la Edge Function "ai-coach" este desplegada en Supabase.';
    }
    return error.message;
  }

  return 'No se pudo analizar la imagen con IA.';
}

export async function estimarCalorias(imageBase64: string, mimeType: string): Promise<CalorieEstimation> {
  const invocar = async () =>
    clienteSupabase.functions.invoke<RespuestaEdgeComida>('ai-coach', {
      body: {
        action: 'analyze_food',
        imageBase64,
        mimeType,
      },
    });

  let { data, error } = await invocar();

  if (
    error instanceof Error &&
    (error.message.toLowerCase().includes('failed to send a request') ||
      error.message.toLowerCase().includes('network request failed'))
  ) {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await clienteSupabase.auth.getSession().catch(() => {});
    const segundo = await invocar();
    data = segundo.data;
    error = segundo.error;
  }

  if (error || !data?.ok || !data.data) {
    const mensaje = await extraerMensajeErrorEdge(error, data);
    throw new Error(mensaje);
  }

  const resultado = data.data;
  return {
    comida: resultado.comida || 'Comida desconocida',
    calorias: typeof resultado.calorias === 'number' ? resultado.calorias : 0,
    carbohidratos: typeof resultado.carbohidratos === 'number' ? resultado.carbohidratos : 0,
    proteinas: typeof resultado.proteinas === 'number' ? resultado.proteinas : 0,
    ingredientes: Array.isArray(resultado.ingredientes) ? resultado.ingredientes : undefined,
    notaCoach: resultado.notaCoach,
  };
}
