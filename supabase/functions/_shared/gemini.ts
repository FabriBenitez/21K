// Llamada a Gemini compartida por las Edge Functions.
// - Reintenta ante errores temporales de Google (500, 503, 504 o corte de red) esperando 1 s y 3 s.
// - Si el modelo principal sigue saturado o se quedo sin cuota (429), prueba el modelo de respaldo.
// - Devuelve errores con mensajes claros para mostrar en la app (sin sugerir que la API key esta mal).

export const MODELO_PRINCIPAL_POR_DEFECTO = 'gemini-3.8-flash';
// Modelo estable mas liviano, con su propia cuota gratuita (ver ai.google.dev/gemini-api/docs/models).
export const MODELO_RESPALDO_POR_DEFECTO = 'gemini-3.5-flash-lite';

const ESPERAS_REINTENTO_MS = [1000, 3000];
const ESTADOS_TEMPORALES = new Set([500, 503, 504]);

export const MENSAJE_IA_SATURADA = 'La IA está saturada en este momento, probá de nuevo en un minuto.';
export const MENSAJE_LIMITE_DIARIO = 'Se alcanzó el límite diario de la IA, probá más tarde.';

export class ErrorGemini extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ErrorGemini';
    this.status = status;
  }
}

export function obtenerModelosGemini(modeloPorDefecto = MODELO_PRINCIPAL_POR_DEFECTO): string[] {
  const principal = Deno.env.get('GEMINI_MODEL')?.trim() || modeloPorDefecto;
  const respaldo = Deno.env.get('GEMINI_MODEL_FALLBACK')?.trim() || MODELO_RESPALDO_POR_DEFECTO;
  return principal === respaldo ? [principal] : [principal, respaldo];
}

function esperar(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Llama a generateContent y devuelve el JSON de la respuesta de Gemini.
 * Lanza ErrorGemini con status 503 (saturada), 429 (limite diario) o 502 (otro error).
 */
export async function generarContenidoGemini(
  apiKey: string,
  payload: Record<string, unknown>,
  modelos: string[] = obtenerModelosGemini()
): Promise<any> {
  let ultimoEstado = 503;

  for (const modelo of modelos) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`;

    for (let intento = 0; intento <= ESPERAS_REINTENTO_MS.length; intento++) {
      if (intento > 0) {
        await esperar(ESPERAS_REINTENTO_MS[intento - 1]);
      }

      let response: Response;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(payload),
        });
      } catch (err) {
        console.error(`Fallo de red llamando a Gemini (${modelo}, intento ${intento + 1}):`, err);
        ultimoEstado = 503;
        continue;
      }

      if (response.ok) {
        if (modelo !== modelos[0] || intento > 0) {
          console.log(`Gemini respondio con ${modelo} en el intento ${intento + 1}.`);
        }
        return await response.json();
      }

      const errorText = await response.text();
      console.error(`Error de Gemini API (${modelo}, intento ${intento + 1}):`, response.status, errorText);
      ultimoEstado = response.status;

      if (response.status === 429) {
        // Sin cuota para este modelo: reintentar no sirve, pasar al de respaldo.
        break;
      }
      if (!ESTADOS_TEMPORALES.has(response.status)) {
        throw new ErrorGemini('No se pudo consultar la IA. Probá de nuevo.', 502);
      }
    }
  }

  if (ultimoEstado === 429) {
    throw new ErrorGemini(MENSAJE_LIMITE_DIARIO, 429);
  }
  throw new ErrorGemini(MENSAJE_IA_SATURADA, 503);
}
