import { FunctionsHttpError } from '@supabase/supabase-js';

import { clienteSupabase } from '@/src/shared/integrations/supabase/cliente-supabase';

export interface CalorieEstimation {
  comida: string;
  calorias: number;
  carbohidratos: number;
  proteinas: number;
}

/**
 * Pide la estimacion a la Edge Function `estimar-calorias`, que es la unica que conoce
 * la API key de Gemini. El cliente de Supabase manda el token del usuario logueado.
 */
export async function estimarCalorias(imageBase64: string, mimeType: string): Promise<CalorieEstimation> {
  const { data, error } = await clienteSupabase.functions.invoke<CalorieEstimation>('estimar-calorias', {
    body: { imagenBase64: imageBase64, mimeType },
  });

  if (error) {
    let mensaje = 'No se pudo analizar la imagen. Probá de nuevo.';
    if (error instanceof FunctionsHttpError) {
      try {
        const cuerpo = await error.context.json();
        if (typeof cuerpo?.error === 'string') {
          mensaje = cuerpo.error;
        }
      } catch {
        // Se mantiene el mensaje generico.
      }
    }
    console.error('Error en estimar-calorias:', error);
    throw new Error(mensaje);
  }

  if (!data) {
    throw new Error('La respuesta del análisis llegó vacía.');
  }

  return data;
}
