import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

function getGeminiConfig() {
  const apiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
  if (!apiKey) {
    throw new Error(
      'Falta configurar el secreto GEMINI_API_KEY en Supabase Edge Functions (supabase secrets set GEMINI_API_KEY=...).'
    );
  }
  const model = Deno.env.get('GEMINI_MODEL')?.trim() || DEFAULT_GEMINI_MODEL;
  return { apiKey, model };
}

async function verificarUsuario(req: Request): Promise<string> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    throw new Error('Falta encabezado de autenticacion.');
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Configuracion interna de Supabase incompleta en la Edge Function.');
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: { Authorization: authHeader },
    },
  });

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data?.user) {
    throw new Error('Sesion invalida o expirada. Inicia sesion nuevamente.');
  }

  return data.user.id;
}

async function llamarGeminiJson(payload: Record<string, unknown>) {
  const { apiKey, model } = getGeminiConfig();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('Error de Gemini API:', response.status, errorText);
    throw new Error(`Error al consultar Gemini (${response.status}): verifica tu API Key o cuota.`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text || typeof text !== 'string') {
    console.error('Respuesta inesperada de Gemini:', JSON.stringify(data));
    throw new Error('La IA no devolvio contenido util. Intenta de nuevo.');
  }

  const cleaned = text.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    console.error('Fallo al parsear JSON de Gemini:', cleaned, err);
    throw new Error('La respuesta de la IA tuvo un formato inesperado. Intenta nuevamente.');
  }
}

const FOOD_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    comida: { type: 'STRING' },
    ingredientes: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    calorias: { type: 'INTEGER' },
    carbohidratos: { type: 'INTEGER' },
    proteinas: { type: 'INTEGER' },
    nota_coach: { type: 'STRING' },
  },
  required: ['comida', 'ingredientes', 'calorias', 'carbohidratos', 'proteinas', 'nota_coach'],
};

async function manejarAnalisisComida(body: { imageBase64?: string; mimeType?: string }) {
  const imageBase64 = body.imageBase64?.trim();
  const mimeType = body.mimeType?.trim() || 'image/jpeg';

  if (!imageBase64) {
    throw new Error('No se recibio la imagen para analizar.');
  }

  const prompt = `Sos un nutricionista deportivo especialista en corredores que entrenan media maraton (21K) y fuerza.
Analiza la foto del plato/comida siguiendo estos pasos:
1. Identifica cada ingrediente visible y estima su porcion aproximada (gramos o unidades caseras, considerando platos tipicos de Argentina/Latinoamerica e internacionales).
2. Suma calorias totales (kcal), carbohidratos (g) y proteinas (g) de forma realista sin subestimar aceites, salsas, panes ni aderezos visibles.
3. Escribe en "nota_coach" un consejo muy breve (1 sola frase) util para un corredor 21K (ej: si es buen pre-entreno, buen post-entreno proteico, o si conviene sumar algo de carbos/proteina).

Responde estrictamente en JSON segun el esquema definido.`;

  const result = await llamarGeminiJson({
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          {
            inline_data: {
              mime_type: mimeType,
              data: imageBase64,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      thinkingConfig: { thinkingLevel: 'LOW' },
      responseMimeType: 'application/json',
      responseSchema: FOOD_RESPONSE_SCHEMA,
    },
  });

  return {
    comida: typeof result.comida === 'string' && result.comida.trim() ? result.comida.trim() : 'Comida detectada',
    ingredientes: Array.isArray(result.ingredientes) ? result.ingredientes.slice(0, 10) : [],
    calorias: Number.isFinite(Number(result.calorias)) ? Math.max(0, Math.round(Number(result.calorias))) : 0,
    carbohidratos: Number.isFinite(Number(result.carbohidratos))
      ? Math.max(0, Math.round(Number(result.carbohidratos)))
      : 0,
    proteinas: Number.isFinite(Number(result.proteinas)) ? Math.max(0, Math.round(Number(result.proteinas))) : 0,
    notaCoach: typeof result.nota_coach === 'string' ? result.nota_coach.trim() : undefined,
  };
}

const EXERCISE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    nombre: { type: 'STRING' },
    series: { type: 'INTEGER' },
    repeticiones: { type: 'INTEGER' },
    pesoKg: { type: 'NUMBER' },
    notas: { type: 'STRING', nullable: true },
    seriesDetalle: {
      type: 'ARRAY',
      nullable: true,
      items: {
        type: 'OBJECT',
        properties: {
          tipo: {
            type: 'STRING',
            enum: ['normal', 'drop_set', 'calentamiento', 'fallo'],
          },
          pesoKg: { type: 'NUMBER' },
          repeticiones: { type: 'INTEGER' },
          bajadasDrop: {
            type: 'ARRAY',
            nullable: true,
            items: {
              type: 'OBJECT',
              properties: {
                pesoKg: { type: 'NUMBER' },
                repeticiones: { type: 'INTEGER' },
              },
              required: ['pesoKg', 'repeticiones'],
            },
          },
        },
        required: ['tipo', 'pesoKg', 'repeticiones'],
      },
    },
  },
  required: ['nombre', 'series', 'repeticiones', 'pesoKg'],
};

const COACH_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    respuesta: { type: 'STRING' },
    sugerencias_rapidas: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    propuesta: {
      type: 'OBJECT',
      properties: {
        tipo: {
          type: 'STRING',
          enum: [
            'ninguna',
            'adaptar_hoy',
            'actualizar_plan_gym',
            'actualizar_plan_running',
            'registrar_comida',
            'registrar_sensacion',
          ],
        },
        titulo: { type: 'STRING' },
        resumen: { type: 'STRING' },
        adaptacion_hoy: {
          type: 'OBJECT',
          nullable: true,
          description: 'Obligatorio cuando tipo es adaptar_hoy. Solo adapta el dia de hoy sin tocar el plan semanal fijo.',
          properties: {
            modo: {
              type: 'STRING',
              enum: ['adaptado', 'minimo_viable', 'recuperacion_activa', 'descanso'],
            },
            motivo: { type: 'STRING', nullable: true },
            gym_desactivado: {
              type: 'BOOLEAN',
              description: 'true si hoy se suspende el gimnasio, false si se entrena gimnasio hoy.',
            },
            gym_notas: { type: 'STRING', nullable: true },
            gym_ejercicios: {
              type: 'ARRAY',
              nullable: true,
              description: 'Lista completa de ejercicios adaptados para hoy. Obligatoria con al menos 1 ejercicio siempre que gym_desactivado sea false y se ajuste el gym.',
              items: EXERCISE_SCHEMA,
            },
            running_desactivado: {
              type: 'BOOLEAN',
              description: 'true si hoy no se corre, false si hoy hay sesion de running.',
            },
            running_tipo: {
              type: 'STRING',
              nullable: true,
              enum: ['rodaje_suave', 'series', 'fondo_largo', 'tempo', 'recuperacion'],
            },
            running_distancia_km: { type: 'NUMBER', nullable: true },
            running_detalle: { type: 'STRING', nullable: true },
            sensacion_nivel: { type: 'INTEGER', nullable: true },
            sensacion_notas: { type: 'STRING', nullable: true },
          },
          required: ['modo', 'gym_desactivado', 'running_desactivado'],
        },
        plan_gym: {
          type: 'OBJECT',
          nullable: true,
          properties: {
            dia_semana: { type: 'INTEGER' },
            notas: { type: 'STRING', nullable: true },
            ejercicios: {
              type: 'ARRAY',
              items: EXERCISE_SCHEMA,
            },
          },
          required: ['dia_semana', 'ejercicios'],
        },
        plan_running: {
          type: 'OBJECT',
          nullable: true,
          properties: {
            dia_semana: { type: 'INTEGER' },
            tipo: {
              type: 'STRING',
              enum: ['rodaje_suave', 'series', 'fondo_largo', 'tempo', 'recuperacion'],
            },
            distancia_objetivo_km: { type: 'NUMBER', nullable: true },
            detalle: { type: 'STRING', nullable: true },
          },
          required: ['dia_semana', 'tipo'],
        },
        comida: {
          type: 'OBJECT',
          nullable: true,
          properties: {
            descripcion: { type: 'STRING' },
            calorias: { type: 'INTEGER' },
            carbohidratos: { type: 'INTEGER' },
            proteinas: { type: 'INTEGER' },
          },
          required: ['descripcion', 'calorias', 'carbohidratos', 'proteinas'],
        },
        sensacion: {
          type: 'OBJECT',
          nullable: true,
          properties: {
            nivel: { type: 'INTEGER' },
            notas: { type: 'STRING' },
          },
          required: ['nivel', 'notas'],
        },
      },
      required: ['tipo', 'titulo', 'resumen'],
    },
  },
  required: ['respuesta', 'sugerencias_rapidas', 'propuesta'],
};

interface MensajeHistorial {
  rol: 'user' | 'assistant';
  contenido: string;
}

async function manejarChatCoach(body: {
  mensaje?: string;
  historial?: MensajeHistorial[];
  contexto?: Record<string, unknown>;
}) {
  const mensaje = body.mensaje?.trim();
  if (!mensaje) {
    throw new Error('Escribe un mensaje para el Coach.');
  }

  const historial = Array.isArray(body.historial) ? body.historial.slice(-12) : [];
  const contextoJson = JSON.stringify(body.contexto ?? {}, null, 2);

  const systemInstruction = `Sos el Coach IA de la app 21K: un entrenador personal de running (media maraton 21K), fuerza en gimnasio y nutricion deportiva practica.
Hablale al usuario en espanol cercano, calido y directo (tuteo/voseo natural de Argentina/Latinoamerica), sin sermones y facil de leer en el celular (parrafos cortos o vinetas claras).

TENES ACCESO AL CONTEXTO REAL DEL USUARIO HOY:
${contextoJson}

REGLAS CLAVE DE COACHING Y ACCIONES:
1. NUTRICION Y REEMPLAZOS DE ALIMENTOS:
   - Cuando pregunte por comidas, reemplazos de un alimento especifico o que comer segun su entreno, usa sus comidas ya registradas hoy (calorias, carbohidratos, proteinas) y su rutina de hoy/manana.
   - Da 2 a 3 reemplazos concretos y cotidianos con porciones claras (gramos y medidas caseras) y equivalencia aproximada de kcal/carbos/proteina.
   - Si el usuario te cuenta algo que YA comio y quiere anotarlo (o te pide cargarlo), usa propuesta.tipo = "registrar_comida". Si solo consulta o pide ideas, deja propuesta.tipo = "ninguna".

2. MODO "DIA DIFICIL" / BAJA ENERGIA / ESTRES / SIN JUSTIFICACION:
   - Si el usuario dice que tuvo un dia dificil, pesado, estresante, durmio mal, esta sin ganas o simplemente dice "tuve un dia dificil" SIN explicar por que: NUNCA lo interrogues ni le hagas sentir culpa.
   - Valida como se siente en 1 o 2 frases humanas y ofrecele de inmediato un plan realista para HOY que lo ayude a moverse sin presion (o recuperar si corresponde).
   - Mira su rutina real de hoy (rutinaGymHoy y rutinaRunningHoy) y genera una propuesta con propuesta.tipo = "adaptar_hoy" (ESTO SOLO MODIFICA HOY, NO ROMPE SU PLAN SEMANAL FIJO):
     * Para gym: propone una version "minimo_viable" o "adaptado" reduciendo volumen/series un 30-45% o bajando intensidad, o dejando 3 ejercicios clave / core + movilidad.
     * Para running: si tocaban series/pasadas/tempo o fondo largo, cambialo a "rodaje_suave" corto (ej: 15-25 min / 3-5 km) o "recuperacion", o desactivalo si prefiere solo gym suave.
     * Incluye sensacion_nivel (1 a 5, ej: 2) y sensacion_notas breve dentro de adaptacion_hoy.
   - En sugerencias_rapidas incluye 2 o 3 alternativas directas (ej: "Mejor solo 15 min de movilidad", "Prefiero descanso total hoy", "Hagamos solo el trote suave").

3. AJUSTAR ENTRENAMIENTOS Y PLAN SEMANAL:
   - Si pide ajustar SOLO lo de hoy (ej: "hoy tengo solo 30 min", "hoy me molesta el gemelo", "hoy quiero cambiar el entreno"): usa propuesta.tipo = "adaptar_hoy".
   - Si pide cambiar o agregar entrenamientos de forma FIJA en su semana (ej: "agregame gemelos los lunes", "armame una rutina de core para los miercoles", "cambiame el running del jueves a pasadas de 8 km", "agregame un drop set en la ultima serie de prensa"): usa "actualizar_plan_gym" o "actualizar_plan_running" con el dia_semana correcto (1=Lunes ... 7=Domingo).
   - IMPORTANTE al usar "actualizar_plan_gym": conserva los ejercicios existentes de ese dia del contexto y agrega/edita solo lo pedido, salvo que el usuario pida rehacer el dia entero. Si pide Drop Set, rellena seriesDetalle con tipo "drop_set" y sus bajadasDrop.
   - Cuando propongas ejercicios en gym_ejercicios o plan_gym.ejercicios, asegurate de que series >= 1, repeticiones >= 1 y pesoKg >= 0.

4. SALUD Y LESIONES:
   - Ante dolor agudo, pinchazo o posible lesion, prioriza descargar la zona afectada y recomienda evaluacion medica/kinesiologica si persiste.

5. FORMATO DE RESPUESTA:
   - Devuelve siempre JSON valido segun el esquema.
   - Si no hace falta modificar datos de la app, devuelve propuesta con tipo "ninguna", titulo "", resumen "".
   - sugerencias_rapidas debe tener 2 o 3 opciones cortas (max 38 caracteres cada una) relevantes al tema actual.`;

  const contents = [
    ...historial.map((item) => ({
      role: item.rol === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.contenido }],
    })),
    {
      role: 'user',
      parts: [{ text: mensaje }],
    },
  ];

  const result = await llamarGeminiJson({
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    contents,
    generationConfig: {
      temperature: 0.5,
      thinkingConfig: { thinkingLevel: 'LOW' },
      responseMimeType: 'application/json',
      responseSchema: COACH_RESPONSE_SCHEMA,
    },
  });

  const propuestaCruda = result.propuesta ?? { tipo: 'ninguna', titulo: '', resumen: '' };

  return {
    respuesta:
      typeof result.respuesta === 'string' && result.respuesta.trim()
        ? result.respuesta.trim()
        : 'Aca estoy para ayudarte con tu plan 21K. Contame que necesitas ajustar hoy.',
    sugerenciasRapidas: Array.isArray(result.sugerencias_rapidas)
      ? result.sugerencias_rapidas.filter((s: unknown) => typeof s === 'string' && s.trim().length > 0).slice(0, 3)
      : [],
    propuesta:
      propuestaCruda && propuestaCruda.tipo && propuestaCruda.tipo !== 'ninguna'
        ? {
            tipo: propuestaCruda.tipo,
            titulo: propuestaCruda.titulo || 'Propuesta de tu Coach',
            resumen: propuestaCruda.resumen || '',
            estado: 'pendiente',
            adaptacionHoy: propuestaCruda.adaptacion_hoy ?? undefined,
            planGym: propuestaCruda.plan_gym ?? undefined,
            planRunning: propuestaCruda.plan_running ?? undefined,
            comida: propuestaCruda.comida ?? undefined,
            sensacion: propuestaCruda.sensacion ?? undefined,
          }
        : null,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Metodo no permitido.' }, 405);
  }

  try {
    await verificarUsuario(req);
    const body = await req.json();
    const action = body?.action;

    if (action === 'analyze_food') {
      const data = await manejarAnalisisComida(body);
      return jsonResponse({ ok: true, data }, 200);
    }

    if (action === 'chat') {
      const data = await manejarChatCoach(body);
      return jsonResponse({ ok: true, data }, 200);
    }

    return jsonResponse({ error: 'Accion no soportada. Usa "analyze_food" o "chat".' }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error inesperado en el servicio de IA.';
    const status = message.includes('Sesion invalida') || message.includes('autenticacion') ? 401 : 500;
    console.error('Error en Edge Function ai-coach:', message);
    return jsonResponse({ ok: false, error: message }, status);
  }
});
