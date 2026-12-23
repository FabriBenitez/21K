import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Dumbbell,
  Flame,
  HeartHandshake,
  RefreshCw,
  SendHorizontal,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  actualizarEstadoPropuestaMensaje,
  aplicarPropuestaCoach,
  cargarContextoCompletoCoach,
  enviarMensajeAlCoach,
  guardarMensajeCoach,
  limpiarHistorialCoach,
  listarMensajesCoach,
} from '@/src/modules/coach/data/coach.api';
import {
  type MensajeCoach,
  type PropuestaCoach,
  type ResumenContextoCoach,
} from '@/src/modules/coach/domain/tipos-coach';
import { TarjetaPropuestaCoach } from '@/src/modules/coach/ui/tarjeta-propuesta-coach';
import { coloresBase, espaciadoBase, radiosBase, sombrasNeon } from '@/src/shared/theme/tokens-ui';

const atajosIniciales = [
  {
    etiqueta: 'Tuve un día difícil',
    prompt: 'Hoy tuve un día difícil y estoy con poca energía. ¿Cómo podemos adaptar mi rutina de hoy sin romper mi plan semanal?',
    destacado: true,
  },
  {
    etiqueta: 'Reemplazar un alimento',
    prompt: 'Necesito reemplazar un alimento de mi comida de hoy por otro equivalente en calorías y proteínas. Te digo cuál no tengo:',
    destacado: false,
    soloPrefill: true,
  },
  {
    etiqueta: 'Ajustar mi rutina',
    prompt: 'Quiero ajustar mi rutina semanal o agregar un ejercicio/entrenamiento nuevo. ¿Qué me recomendás viendo mi semana?',
    destacado: false,
  },
  {
    etiqueta: 'Qué comer hoy',
    prompt: 'Viendo lo que ya comí hoy y el entrenamiento que me toca, ¿qué me conviene comer ahora?',
    destacado: false,
  },
];

const opcionesDiaDificil = [
  {
    etiqueta: 'Sin motivo, hoy no doy más',
    prompt: 'Tuve un día difícil sin un motivo en particular, simplemente estoy sin energía. Adaptame hoy para poder moverme sin presión o descansar bien.',
  },
  {
    etiqueta: 'Estrés / día pesado laboral',
    prompt: 'Tuve un día muy pesado de trabajo y estrés mental. Necesito adaptar el entrenamiento de hoy para despejarme sin quemarme.',
  },
  {
    etiqueta: 'Dormí mal o fatiga física',
    prompt: 'Dormí mal y siento el cuerpo pesado. ¿Cómo adaptamos el entrenamiento de hoy para cuidar la recuperación?',
  },
  {
    etiqueta: 'Tengo solo 20 minutos',
    prompt: 'Hoy se me complicó el día y tengo solo 20 minutos. Armame una versión express de mi rutina de hoy.',
  },
];

export function PantallaCoachIA() {
  const params = useLocalSearchParams<{
    modo?: string | string[];
    promptInicial?: string | string[];
  }>();
  const modoParam = Array.isArray(params.modo) ? params.modo[0] : params.modo;
  const promptInicialParam = Array.isArray(params.promptInicial)
    ? params.promptInicial[0]
    : params.promptInicial;

  const [cargandoInicial, setCargandoInicial] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [aplicandoId, setAplicandoId] = useState<string | null>(null);
  const [mensajes, setMensajes] = useState<MensajeCoach[]>([]);
  const [textoInput, setTextoInput] = useState('');
  const [contextoPayload, setContextoPayload] = useState<Record<string, unknown> | undefined>(undefined);
  const [resumenContexto, setResumenContexto] = useState<ResumenContextoCoach | null>(null);
  const [mostrarPanelDiaDificil, setMostrarPanelDiaDificil] = useState(modoParam === 'dia_dificil');

  const scrollRef = useRef<ScrollView>(null);
  const promptInicialProcesadoRef = useRef(false);

  const desplazarAlFinal = useCallback(() => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 80);
  }, []);

  const recargarContexto = useCallback(async () => {
    const { payloadContexto, resumenVisual } = await cargarContextoCompletoCoach();
    setContextoPayload(payloadContexto);
    setResumenContexto(resumenVisual);
    return payloadContexto;
  }, []);

  useEffect(() => {
    let montado = true;

    const inicializar = async () => {
      try {
        const [historial, contexto] = await Promise.all([
          listarMensajesCoach(50).catch(() => []),
          cargarContextoCompletoCoach(),
        ]);

        if (!montado) return;
        setMensajes(historial);
        setContextoPayload(contexto.payloadContexto);
        setResumenContexto(contexto.resumenVisual);
        desplazarAlFinal();
      } catch (error) {
        console.warn('No se pudo inicializar el Coach IA:', error);
      } finally {
        if (montado) {
          setCargandoInicial(false);
        }
      }
    };

    void inicializar();

    return () => {
      montado = false;
    };
  }, [desplazarAlFinal]);

  const enviar = useCallback(
    async (textoAEnviar?: string, esReintento = false) => {
      const contenido = (textoAEnviar ?? textoInput).trim();
      if (!contenido || enviando) {
        return;
      }

      setTextoInput('');
      setMostrarPanelDiaDificil(false);
      setEnviando(true);

      const idTemporalUsuario = `temp-user-${Date.now()}`;
      const mensajeUsuarioTemporal: MensajeCoach = {
        id: idTemporalUsuario,
        rol: 'user',
        contenido,
        createdAt: new Date().toISOString(),
      };

      // Al reintentar, la pregunta ya esta en el chat y guardada: no se agrega de nuevo.
      const indicePrevio = esReintento
        ? mensajes.findLastIndex((m) => m.rol === 'user' && m.contenido === contenido)
        : -1;
      const yaEstaEnChat = indicePrevio >= 0;
      const historialParaEnviar = mensajes.filter((_, indice) => indice !== indicePrevio);
      if (!yaEstaEnChat) {
        setMensajes((prev) => [...prev, mensajeUsuarioTemporal]);
      }
      desplazarAlFinal();

      try {
        const [mensajeGuardadoUsuario, contextoActualizado] = await Promise.all([
          yaEstaEnChat
            ? Promise.resolve(mensajeUsuarioTemporal)
            : guardarMensajeCoach({ rol: 'user', contenido }).catch(() => mensajeUsuarioTemporal),
          recargarContexto().catch(() => contextoPayload),
        ]);

        setMensajes((prev) =>
          prev.map((m) => (m.id === idTemporalUsuario ? mensajeGuardadoUsuario : m))
        );

        const respuestaIA = await enviarMensajeAlCoach(
          contenido,
          historialParaEnviar,
          contextoActualizado
        );

        const mensajeGuardadoCoach = await guardarMensajeCoach({
          rol: 'assistant',
          contenido: respuestaIA.respuesta,
          propuesta: respuestaIA.propuesta,
        }).catch(
          (): MensajeCoach => ({
            id: `local-ai-${Date.now()}`,
            rol: 'assistant',
            contenido: respuestaIA.respuesta,
            propuesta: respuestaIA.propuesta,
            createdAt: new Date().toISOString(),
          })
        );

        const mensajeFinalCoach: MensajeCoach = {
          ...mensajeGuardadoCoach,
          sugerenciasRapidas: respuestaIA.sugerenciasRapidas,
        };

        setMensajes((prev) => [...prev, mensajeFinalCoach]);
        desplazarAlFinal();
      } catch (error) {
        const mensajeError =
          error instanceof Error ? error.message : 'No pudimos conectar con tu Coach IA.';

        setMensajes((prev) => [
          ...prev,
          {
            id: `error-${Date.now()}`,
            rol: 'assistant',
            contenido: `⚠️ ${mensajeError}`,
            promptReintento: contenido,
            createdAt: new Date().toISOString(),
          },
        ]);
        desplazarAlFinal();
      } finally {
        setEnviando(false);
      }
    },
    [contextoPayload, desplazarAlFinal, enviando, mensajes, recargarContexto, textoInput]
  );

  useEffect(() => {
    if (!cargandoInicial && promptInicialParam && !promptInicialProcesadoRef.current) {
      promptInicialProcesadoRef.current = true;
      void enviar(promptInicialParam);
    }
  }, [cargandoInicial, enviar, promptInicialParam]);

  const manejarAplicarPropuesta = async (mensajeId: string, propuesta: PropuestaCoach) => {
    if (aplicandoId) return;

    try {
      setAplicandoId(mensajeId);
      const { mensajeConfirmacion, estadoFinal } = await aplicarPropuestaCoach(propuesta);
      const propuestaActualizada: PropuestaCoach = {
        ...propuesta,
        estado: estadoFinal,
      };

      setMensajes((prev) =>
        prev.map((m) => (m.id === mensajeId ? { ...m, propuesta: propuestaActualizada } : m))
      );

      // Persistir estado de la tarjeta en segundo plano sin bloquear la confirmación del cambio aplicado
      await actualizarEstadoPropuestaMensaje(mensajeId, propuestaActualizada).catch((err) => {
        console.warn('No se pudo actualizar estado de propuesta en historial:', err);
      });

      await recargarContexto().catch(() => {});
      Alert.alert('¡Cambio aplicado!', mensajeConfirmacion);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'No pudimos aplicar el cambio.';
      Alert.alert('Error', msg);
    } finally {
      setAplicandoId(null);
    }
  };

  const manejarDescartarPropuesta = async (mensajeId: string, propuesta: PropuestaCoach) => {
    const propuestaDescartada: PropuestaCoach = {
      ...propuesta,
      estado: 'descartada',
    };

    setMensajes((prev) =>
      prev.map((m) => (m.id === mensajeId ? { ...m, propuesta: propuestaDescartada } : m))
    );

    await actualizarEstadoPropuestaMensaje(mensajeId, propuestaDescartada).catch(() => {});
  };

  const confirmarLimpiarChat = () => {
    if (mensajes.length === 0) return;

    Alert.alert('Nueva conversación', 'Se limpiará el historial visible del chat con tu Coach.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Limpiar',
        style: 'destructive',
        onPress: async () => {
          try {
            await limpiarHistorialCoach();
            setMensajes([]);
          } catch (error) {
            const msg = error instanceof Error ? error.message : 'No se pudo limpiar el historial.';
            Alert.alert('Error', msg);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={estilos.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={estilos.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 4 : 0}>
        {/* Header */}
        <View style={estilos.header}>
          <Pressable style={estilos.botonHeader} onPress={() => router.back()}>
            <ArrowLeft color={coloresBase.textoPrincipalOscuro} size={22} strokeWidth={2.4} />
          </Pressable>

          <View style={estilos.headerCentro}>
            <View style={estilos.filaTituloHeader}>
              <Sparkles color={coloresBase.acentoNeon} size={17} />
              <Text style={estilos.tituloHeader}>Coach IA 21K</Text>
            </View>
            <Text style={estilos.subtituloHeader}>
              {resumenContexto
                ? `${resumenContexto.nombreDiaActual} · Conectado a tu plan real`
                : 'Nutrición, fuerza y running adaptados'}
            </Text>
          </View>

          <View style={estilos.accionesHeader}>
            <Pressable
              style={[estilos.botonHeader, mostrarPanelDiaDificil && estilos.botonHeaderActivo]}
              onPress={() => setMostrarPanelDiaDificil((prev) => !prev)}>
              <HeartHandshake
                color={mostrarPanelDiaDificil ? coloresBase.fondoOscuro : coloresBase.acentoNeon}
                size={19}
              />
            </Pressable>

            <Pressable style={estilos.botonHeader} onPress={confirmarLimpiarChat}>
              <Trash2 color={coloresBase.textoSecundarioOscuro} size={18} />
            </Pressable>
          </View>
        </View>

        {/* Tira compacta de contexto vivo */}
        {resumenContexto ? (
          <View style={estilos.tiraContexto}>
            <View style={estilos.pillContexto}>
              <Utensils color={coloresBase.acentoNeon} size={12} />
              <Text style={estilos.textoPillContexto}>
                {resumenContexto.caloriasHoy} kcal · {resumenContexto.proteinasHoy}g prot
              </Text>
            </View>

            <View
              style={[
                estilos.pillContexto,
                resumenContexto.tieneAdaptacionHoy && estilos.pillContextoAdaptado,
              ]}>
              {resumenContexto.tieneAdaptacionHoy ? (
                <Flame color={coloresBase.acentoNeon} size={12} />
              ) : (
                <Dumbbell color="#8E97B0" size={12} />
              )}
              <Text
                style={[
                  estilos.textoPillContexto,
                  resumenContexto.tieneAdaptacionHoy && estilos.textoPillContextoAdaptado,
                ]}>
                {resumenContexto.tieneAdaptacionHoy
                  ? 'Hoy adaptado'
                  : resumenContexto.tieneRutinaGymHoy || resumenContexto.tieneRutinaRunningHoy
                  ? 'Plan de hoy activo'
                  : 'Día libre'}
              </Text>
            </View>

            <Pressable
              style={estilos.botonRefrescarContexto}
              onPress={() => void recargarContexto()}>
              <RefreshCw color="#8E97B0" size={12} />
            </Pressable>
          </View>
        ) : null}

        {/* Panel rápido de "Día difícil" */}
        {mostrarPanelDiaDificil ? (
          <View style={estilos.panelDiaDificil}>
            <View style={estilos.filaTituloDiaDificil}>
              <HeartHandshake color={coloresBase.acentoNeon} size={16} />
              <Text style={estilos.tituloDiaDificil}>Modo Día Difícil (sin presión)</Text>
            </View>
            <Text style={estilos.textoDiaDificil}>
              Elegí una opción o contame lo que te pase (o nada, no hace falta justificarte). Adapto solo lo de hoy sin tocar tu plan semanal.
            </Text>
            <View style={estilos.grillaOpcionesDiaDificil}>
              {opcionesDiaDificil.map((opcion) => (
                <Pressable
                  key={opcion.etiqueta}
                  style={estilos.chipDiaDificil}
                  onPress={() => void enviar(opcion.prompt)}>
                  <Text style={estilos.textoChipDiaDificil}>{opcion.etiqueta}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {/* Área de mensajes */}
        <ScrollView
          ref={scrollRef}
          style={estilos.scrollChat}
          contentContainerStyle={estilos.contenidoChat}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={desplazarAlFinal}>
          {cargandoInicial ? (
            <View style={estilos.estadoCargando}>
              <ActivityIndicator color={coloresBase.acentoNeon} size="large" />
              <Text style={estilos.textoCargando}>Leyendo tu plan y comidas de hoy...</Text>
            </View>
          ) : mensajes.length === 0 ? (
            <View style={estilos.estadoBienvenida}>
              <View style={[estilos.iconoBienvenida, sombrasNeon.glowSuave]}>
                <Sparkles color={coloresBase.fondoOscuro} size={30} strokeWidth={2.5} />
              </View>
              <Text style={estilos.tituloBienvenida}>¿En qué te ayudo hoy?</Text>
              <Text style={estilos.descripcionBienvenida}>
                Conozco tu objetivo 21K, tus comidas de hoy y tu rutina. Preguntame por reemplazos de alimentos, ajustes de entrenamientos o avisame si hoy es un día difícil.
              </Text>

              <View style={estilos.listaAtajos}>
                {atajosIniciales.map((atajo) => (
                  <Pressable
                    key={atajo.etiqueta}
                    style={[
                      estilos.chipAtajo,
                      atajo.destacado && estilos.chipAtajoDestacado,
                    ]}
                    onPress={() => {
                      if (atajo.destacado) {
                        setMostrarPanelDiaDificil(true);
                        return;
                      }
                      if (atajo.soloPrefill) {
                        setTextoInput(atajo.prompt + ' ');
                        return;
                      }
                      void enviar(atajo.prompt);
                    }}>
                    <Text
                      style={[
                        estilos.textoChipAtajo,
                        atajo.destacado && estilos.textoChipAtajoDestacado,
                      ]}>
                      {atajo.etiqueta}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            mensajes.map((msg, idx) => {
              const esUsuario = msg.rol === 'user';
              const esUltimo = idx === mensajes.length - 1;

              return (
                <View
                  key={msg.id}
                  style={[
                    estilos.contenedorBurbuja,
                    esUsuario ? estilos.alineadoDerecha : estilos.alineadoIzquierda,
                  ]}>
                  {!esUsuario ? (
                    <View style={estilos.encabezadoCoachBurbuja}>
                      <Sparkles color={coloresBase.acentoNeon} size={12} />
                      <Text style={estilos.nombreCoachBurbuja}>Coach 21K</Text>
                    </View>
                  ) : null}

                  <View
                    style={[
                      estilos.burbuja,
                      esUsuario ? estilos.burbujaUsuario : estilos.burbujaCoach,
                    ]}>
                    <Text
                      style={[
                        estilos.textoBurbuja,
                        esUsuario ? estilos.textoBurbujaUsuario : estilos.textoBurbujaCoach,
                      ]}>
                      {msg.contenido}
                    </Text>

                    {!esUsuario && msg.propuesta ? (
                      <TarjetaPropuestaCoach
                        propuesta={msg.propuesta}
                        aplicando={aplicandoId === msg.id}
                        onAplicar={() => void manejarAplicarPropuesta(msg.id, msg.propuesta!)}
                        onDescartar={() => void manejarDescartarPropuesta(msg.id, msg.propuesta!)}
                      />
                    ) : null}

                    {!esUsuario && msg.promptReintento && !enviando ? (
                      <Pressable
                        style={estilos.botonReintentarMensaje}
                        onPress={() => {
                          const textoAReintentar = msg.promptReintento!;
                          setMensajes((prev) => prev.filter((item) => item.id !== msg.id));
                          void enviar(textoAReintentar, true);
                        }}>
                        <RefreshCw color={coloresBase.acentoNeon} size={13} />
                        <Text style={estilos.textoReintentarMensaje}>Reintentar</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {/* Sugerencias rápidas contextuales del último mensaje */}
                  {!esUsuario &&
                  esUltimo &&
                  !enviando &&
                  msg.sugerenciasRapidas &&
                  msg.sugerenciasRapidas.length > 0 ? (
                    <View style={estilos.filaSugerencias}>
                      {msg.sugerenciasRapidas.map((sug) => (
                        <Pressable
                          key={sug}
                          style={estilos.chipSugerencia}
                          onPress={() => void enviar(sug)}>
                          <Text style={estilos.textoChipSugerencia}>{sug}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}

          {enviando ? (
            <View style={[estilos.contenedorBurbuja, estilos.alineadoIzquierda]}>
              <View style={[estilos.burbuja, estilos.burbujaCoach, estilos.burbujaEscribiendo]}>
                <ActivityIndicator color={coloresBase.acentoNeon} size="small" />
                <Text style={estilos.textoEscribiendo}>Pensando con tu contexto 21K...</Text>
              </View>
            </View>
          ) : null}
        </ScrollView>

        {/* Barra de entrada */}
        <View style={estilos.barraInput}>
          <TextInput
            value={textoInput}
            onChangeText={setTextoInput}
            placeholder="Escribile a tu Coach (comida, rutina, día difícil...)"
            placeholderTextColor="#68718A"
            style={estilos.inputMensaje}
            multiline
            maxLength={800}
            editable={!enviando}
          />
          <Pressable
            style={[
              estilos.botonEnviar,
              (!textoInput.trim() || enviando) && estilos.botonEnviarDeshabilitado,
            ]}
            onPress={() => void enviar()}
            disabled={!textoInput.trim() || enviando}>
            <SendHorizontal color={coloresBase.fondoOscuro} size={20} strokeWidth={2.5} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: coloresBase.fondoOscuro,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: espaciadoBase.md,
    paddingVertical: espaciadoBase.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#1E2331',
    gap: espaciadoBase.xs,
  },
  botonHeader: {
    width: 40,
    height: 40,
    borderRadius: radiosBase.pill,
    backgroundColor: '#171A23',
    borderWidth: 1,
    borderColor: '#282E40',
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonHeaderActivo: {
    backgroundColor: coloresBase.acentoNeon,
    borderColor: coloresBase.acentoNeon,
  },
  headerCentro: {
    flex: 1,
    paddingHorizontal: 4,
  },
  filaTituloHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tituloHeader: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 17,
    fontWeight: '900',
  },
  subtituloHeader: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 11,
    marginTop: 1,
  },
  accionesHeader: {
    flexDirection: 'row',
    gap: 6,
  },
  tiraContexto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: espaciadoBase.md,
    paddingVertical: 8,
    backgroundColor: '#0E1016',
    borderBottomWidth: 1,
    borderBottomColor: '#1B202D',
  },
  pillContexto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#171B26',
    borderWidth: 1,
    borderColor: '#262D3F',
    borderRadius: radiosBase.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillContextoAdaptado: {
    backgroundColor: 'rgba(216,255,62,0.12)',
    borderColor: 'rgba(216,255,62,0.45)',
  },
  textoPillContexto: {
    color: '#C2CBE0',
    fontSize: 11,
    fontWeight: '700',
  },
  textoPillContextoAdaptado: {
    color: coloresBase.acentoNeon,
  },
  botonRefrescarContexto: {
    marginLeft: 'auto',
    padding: 6,
  },
  panelDiaDificil: {
    backgroundColor: '#141824',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(216,255,62,0.3)',
    paddingHorizontal: espaciadoBase.md,
    paddingVertical: espaciadoBase.sm,
    gap: 8,
  },
  filaTituloDiaDificil: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tituloDiaDificil: {
    color: coloresBase.acentoNeon,
    fontSize: 13,
    fontWeight: '900',
  },
  textoDiaDificil: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 12,
    lineHeight: 17,
  },
  grillaOpcionesDiaDificil: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chipDiaDificil: {
    backgroundColor: '#1E2436',
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.35)',
    borderRadius: radiosBase.pill,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  textoChipDiaDificil: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 12,
    fontWeight: '700',
  },
  scrollChat: {
    flex: 1,
  },
  contenidoChat: {
    padding: espaciadoBase.md,
    paddingBottom: 24,
    gap: espaciadoBase.md,
    flexGrow: 1,
  },
  estadoCargando: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaciadoBase.sm,
    paddingVertical: 60,
  },
  textoCargando: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 13,
  },
  estadoBienvenida: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: espaciadoBase.md,
    paddingVertical: espaciadoBase.xl,
    gap: espaciadoBase.sm,
  },
  iconoBienvenida: {
    width: 64,
    height: 64,
    borderRadius: radiosBase.pill,
    backgroundColor: coloresBase.acentoNeon,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  tituloBienvenida: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
  },
  descripcionBienvenida: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: espaciadoBase.sm,
  },
  listaAtajos: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  chipAtajo: {
    backgroundColor: '#171A24',
    borderWidth: 1,
    borderColor: '#2B3144',
    borderRadius: radiosBase.pill,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  chipAtajoDestacado: {
    backgroundColor: 'rgba(216,255,62,0.14)',
    borderColor: coloresBase.acentoNeon,
  },
  textoChipAtajo: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 13,
    fontWeight: '700',
  },
  textoChipAtajoDestacado: {
    color: coloresBase.acentoNeon,
    fontWeight: '800',
  },
  contenedorBurbuja: {
    maxWidth: '90%',
    gap: 4,
  },
  alineadoDerecha: {
    alignSelf: 'flex-end',
  },
  alineadoIzquierda: {
    alignSelf: 'flex-start',
    width: '100%',
    maxWidth: '94%',
  },
  encabezadoCoachBurbuja: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 4,
  },
  nombreCoachBurbuja: {
    color: coloresBase.acentoNeon,
    fontSize: 11,
    fontWeight: '800',
  },
  burbuja: {
    borderRadius: radiosBase.md,
    paddingHorizontal: espaciadoBase.md,
    paddingVertical: 12,
  },
  burbujaUsuario: {
    backgroundColor: coloresBase.acentoNeon,
    borderBottomRightRadius: 4,
  },
  burbujaCoach: {
    backgroundColor: '#171A24',
    borderWidth: 1,
    borderColor: '#272D3F',
    borderBottomLeftRadius: 4,
  },
  burbujaEscribiendo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    alignSelf: 'flex-start',
  },
  textoBurbuja: {
    fontSize: 14,
    lineHeight: 21,
  },
  textoBurbujaUsuario: {
    color: coloresBase.fondoOscuro,
    fontWeight: '700',
  },
  textoBurbujaCoach: {
    color: coloresBase.textoPrincipalOscuro,
  },
  textoEscribiendo: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 13,
  },
  filaSugerencias: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  chipSugerencia: {
    backgroundColor: '#1B202E',
    borderWidth: 1,
    borderColor: '#303952',
    borderRadius: radiosBase.pill,
    paddingVertical: 7,
    paddingHorizontal: 11,
  },
  textoChipSugerencia: {
    color: '#D7E0F7',
    fontSize: 12,
    fontWeight: '700',
  },
  barraInput: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: espaciadoBase.md,
    paddingVertical: espaciadoBase.sm,
    backgroundColor: '#0E1016',
    borderTopWidth: 1,
    borderTopColor: '#1E2331',
  },
  inputMensaje: {
    flex: 1,
    backgroundColor: '#171B26',
    borderWidth: 1,
    borderColor: '#2B3246',
    borderRadius: 22,
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 14,
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 11,
    maxHeight: 110,
  },
  botonEnviar: {
    width: 44,
    height: 44,
    borderRadius: radiosBase.pill,
    backgroundColor: coloresBase.acentoNeon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonEnviarDeshabilitado: {
    opacity: 0.4,
  },
  botonReintentarMensaje: {
    marginTop: 10,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(216,255,62,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.4)',
    borderRadius: radiosBase.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  textoReintentarMensaje: {
    color: coloresBase.acentoNeon,
    fontSize: 12,
    fontWeight: '800',
  },
});
