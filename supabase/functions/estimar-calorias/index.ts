// Edge Function: recibe una foto de comida y devuelve la estimacion de Gemini.
// La API key de Gemini vive solo aca, como secret de Supabase (GEMINI_API_KEY),
// asi no viaja dentro de la app.
// Supabase exige un JWT valido por defecto, asi que solo usuarios logueados pueden llamarla.

const MODELO_POR_DEFECTO = 'gemini-3.5-flash';
const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
const TAMANO_MAXIMO_BASE64 = 8 * 1024 * 1024; // ~6 MB de imagen

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const esquemaRespuesta = {
  type: 'object',
  properties: {
    comida: { type: 'string', description: 'Nombre descriptivo y simple de la comida, en español' },
    calorias: { type: 'integer', minimum: 0, description: 'Calorías totales estimadas (kcal)' },
    carbohidratos: { type: 'integer', minimum: 0, description: 'Carbohidratos estimados en gramos' },
    proteinas: { type: 'integer', minimum: 0, description: 'Proteínas estimadas en gramos' },
    ingredientes: {
      type: 'array',
      items: { type: 'string' },
      description: 'Ingredientes principales que se ven en la foto, en español (máximo 6)',
    },
  },
  required: ['comida', 'calorias', 'carbohidratos', 'proteinas'],
};

const prompt =
  'Analiza esta imagen de comida y estima de forma aproximada la porción que se ve: ' +
  'nombre de la comida, calorías totales, carbohidratos (g), proteínas (g) y los ingredientes principales que se ven. ' +
  'Si la imagen no muestra comida, devolvé "No es comida" como nombre y 0 en los valores.';

function responder(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function aEnteroNoNegativo(valor: unknown): number {
  const numero = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(numero) && numero > 0 ? Math.round(numero) : 0;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return responder({ error: 'Metodo no permitido' }, 405);
  }

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) {
    console.error('Falta el secret GEMINI_API_KEY');
    return responder({ error: 'El servicio de análisis no está configurado.' }, 500);
  }

  let imagenBase64: unknown;
  let mimeType: unknown;
  try {
    ({ imagenBase64, mimeType } = await req.json());
  } catch {
    return responder({ error: 'El cuerpo debe ser JSON.' }, 400);
  }

  if (typeof imagenBase64 !== 'string' || imagenBase64.length === 0) {
    return responder({ error: 'Falta la imagen.' }, 400);
  }
  if (imagenBase64.length > TAMANO_MAXIMO_BASE64) {
    return responder({ error: 'La imagen es demasiado grande.' }, 413);
  }
  if (typeof mimeType !== 'string' || !TIPOS_PERMITIDOS.includes(mimeType)) {
    return responder({ error: 'Formato de imagen no soportado.' }, 400);
  }

  const modelo = Deno.env.get('GEMINI_MODEL') ?? MODELO_POR_DEFECTO;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`;

  const respuestaGemini = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: imagenBase64 } }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema: esquemaRespuesta,
      },
    }),
  });

  if (!respuestaGemini.ok) {
    console.error('Error de Gemini:', respuestaGemini.status, await respuestaGemini.text());
    return responder({ error: 'No se pudo analizar la imagen. Probá de nuevo.' }, 502);
  }

  const datos = await respuestaGemini.json();
  const texto = datos?.candidates?.[0]?.content?.parts?.[0]?.text;

  try {
    const parseado = JSON.parse(texto);
    return responder({
      comida: typeof parseado.comida === 'string' && parseado.comida.trim() ? parseado.comida.trim() : 'Comida desconocida',
      calorias: aEnteroNoNegativo(parseado.calorias),
      carbohidratos: aEnteroNoNegativo(parseado.carbohidratos),
      proteinas: aEnteroNoNegativo(parseado.proteinas),
      ingredientes: Array.isArray(parseado.ingredientes)
        ? parseado.ingredientes.filter((i: unknown) => typeof i === 'string' && i.trim()).slice(0, 6)
        : [],
    });
  } catch {
    console.error('Respuesta de Gemini no es JSON valido:', texto);
    return responder({ error: 'La IA devolvió una respuesta inválida. Probá de nuevo.' }, 502);
  }
});
