import { router } from 'expo-router';
import { CalendarClock, Dumbbell, Gauge, HeartHandshake, PersonStanding, RotateCcw, Sparkles, Target } from 'lucide-react-native';
import { type ReactNode, useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

import {
  eliminarAjusteRutinaDiaria,
  obtenerAjusteRutinaDiaria,
} from '@/src/modules/coach/data/ajustes-diarios.api';
import { type AjusteRutinaDiaria } from '@/src/modules/coach/domain/tipos-coach';
import { obtenerObjetivo21k } from '@/src/modules/goals/data/objetivos.api';
import { obtenerFraseMotivacionalContextual, type ContextoFrase } from '@/src/modules/motivation/data/frases.api';
import {
  obtenerRutinaGymSemanalPorDia,
  obtenerRutinaRunningSemanalPorDia,
  listarEntrenamientosDominioPorRango,
  listarHistorialEntrenamientos,
  listarRegistrosGymPorRango,
  listarRegistrosRunningPorRango,
  type RegistroEntrenamiento,
} from '@/src/modules/trainings/data/entrenamientos.api';
import { obtenerEtiquetaTipoRunning, type RutinaGymSemanal, type RutinaRunningSemanal } from '@/src/modules/trainings/domain/tipos-entrenamiento';
import {
  calcularRitmoPromedioSemana,
  calcularVolumenTotalGimnasio,
  formatearRitmo,
  obtenerFondoMasLargo,
} from '@/src/modules/trainings/domain/metricas-entrenamiento';
import { AvisoErrorCarga } from '@/src/shared/ui/aviso-error-carga';
import { ContenedorPantalla } from '@/src/shared/ui/contenedor-pantalla';
import { obtenerDiaSemanaActual, obtenerNombreDiaSemana } from '@/src/shared/utils/dias-semana';
import {
  calcularDiasHasta,
  obtenerFechaIsoActual,
  obtenerFechaIsoHaceDias,
  obtenerRangoSemanaIso,
} from '@/src/shared/utils/fechas';
import { coloresBase, espaciadoBase, radiosBase } from '@/src/shared/theme/tokens-ui';

interface ResumenDashboard {
  kmSemana: number;
  entrenamientosSemana: number;
  diasActivos: number;
  diasDescanso: number;
  ritmoPromedioSemana: string;
  ultimoEntrenamiento: RegistroEntrenamiento | null;
  fraseMotivacional: string;
  objetivoFecha?: string;
  diasRestantes?: number;
  kmAcumulados: number;
  fondoMaximo: number;
  volumenFuerza: number;
  rutinaGymHoy: RutinaGymSemanal | null;
  rutinaRunningHoy: RutinaRunningSemanal | null;
  ajusteHoy: AjusteRutinaDiaria | null;
}

const resumenInicial: ResumenDashboard = {
  kmSemana: 0,
  entrenamientosSemana: 0,
  diasActivos: 0,
  diasDescanso: 7,
  ritmoPromedioSemana: '-',
  ultimoEntrenamiento: null,
  fraseMotivacional: 'Cada entrenamiento suma para tu 21K.',
  kmAcumulados: 0,
  fondoMaximo: 0,
  volumenFuerza: 0,
  rutinaGymHoy: null,
  rutinaRunningHoy: null,
  ajusteHoy: null,
};

function resolverContextoFrase(parametros: {
  ultimoEntrenamiento: RegistroEntrenamiento | null;
  diasActivosSemana: number;
  entrenoHoy: boolean;
  fondoMaximo: number;
}): ContextoFrase {
  if (parametros.fondoMaximo >= 18 || parametros.diasActivosSemana >= 5) {
    return 'logro';
  }

  if (!parametros.entrenoHoy) {
    return 'descanso';
  }

  if (!parametros.ultimoEntrenamiento) {
    return 'general';
  }

  return parametros.ultimoEntrenamiento.tipo === 'running' ? 'running' : 'gym';
}

function describirUltimoEntrenamiento(registro: RegistroEntrenamiento | null): string {
  if (!registro) {
    return 'Todavia no registraste entrenamientos.';
  }

  const tipo = registro.tipo === 'running' ? 'Running' : 'Gym';
  return `${tipo} - ${registro.fechaSesion} - ${registro.descripcion}`;
}

function describirDiasRestantes(diasRestantes: number): string {
  if (diasRestantes < 0) {
    return 'Esta carrera ya paso. Carga tu proximo objetivo en Perfil.';
  }
  return diasRestantes === 0 ? 'Hoy es tu carrera!' : `${diasRestantes} dias restantes para tu carrera.`;
}

function formatearDistanciaRutina(distanciaKm?: number): string | null {
  if (typeof distanciaKm !== 'number') {
    return null;
  }

  const esEntera = Number.isInteger(distanciaKm);
  return `${esEntera ? distanciaKm.toFixed(0) : distanciaKm.toFixed(1)} km`;
}

function describirRutinaGymHoy(
  rutina: RutinaGymSemanal | null,
  ajusteHoy: AjusteRutinaDiaria | null
): string {
  if (ajusteHoy?.gymDesactivado) {
    return 'Descanso de gym hoy (adaptado por tu Coach).';
  }

  if (ajusteHoy?.gymEjercicios && ajusteHoy.gymEjercicios.length > 0) {
    const nombres = ajusteHoy.gymEjercicios
      .slice(0, 3)
      .map((e) => e.nombre)
      .join(', ');
    return `${ajusteHoy.gymEjercicios.length} ejercicios adaptados: ${nombres}`;
  }

  if (!rutina) {
    return 'No se entreno.';
  }

  const ejerciciosPrincipales = rutina.ejercicios
    .slice(0, 3)
    .map((ejercicio) => ejercicio.nombre)
    .join(', ');

  if (ejerciciosPrincipales.length === 0) {
    return `${rutina.ejercicios.length} ejercicios cargados.`;
  }

  return `${rutina.ejercicios.length} ejercicios: ${ejerciciosPrincipales}`;
}

function describirRutinaRunningHoy(
  rutina: RutinaRunningSemanal | null,
  ajusteHoy: AjusteRutinaDiaria | null
): string {
  if (ajusteHoy?.runningDesactivado) {
    return 'Hoy sin corrida (recuperación sugerida por tu Coach).';
  }

  if (ajusteHoy?.runningTipo) {
    const partes = [obtenerEtiquetaTipoRunning(ajusteHoy.runningTipo)];
    const distancia = formatearDistanciaRutina(ajusteHoy.runningDistanciaKm);
    if (distancia) {
      partes.push(distancia);
    }
    if (ajusteHoy.runningDetalle) {
      partes.push(ajusteHoy.runningDetalle);
    }
    return partes.join(' - ');
  }

  if (!rutina) {
    return 'No se entreno.';
  }

  const partes = [obtenerEtiquetaTipoRunning(rutina.tipo)];
  const distancia = formatearDistanciaRutina(rutina.distanciaObjetivoKm);

  if (distancia) {
    partes.push(distancia);
  }

  if (rutina.detalle) {
    partes.push(rutina.detalle);
  }

  return partes.join(' - ');
}

export function PantallaDashboard() {
  const { width } = useWindowDimensions();
  const esPantallaCompacta = width < 390;
  // El titulo y los botones no entran en una misma fila en un celular: el titulo se cortaba a mitad de palabra.
  const encabezadoApilado = width < 480;
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [resumen, setResumen] = useState<ResumenDashboard>(resumenInicial);
  const diaSemanaActual = obtenerDiaSemanaActual();
  const nombreDiaActual = obtenerNombreDiaSemana(diaSemanaActual);

  const cargarDashboard = useCallback(async () => {
    try {
      setCargando(true);

      const hoy = obtenerFechaIsoActual();
      const diaActual = obtenerDiaSemanaActual();
      const rangoSemana = obtenerRangoSemanaIso();
      const fechaHace84Dias = obtenerFechaIsoHaceDias(84);

      const [
        runningSemana,
        gymSemana,
        historial,
        objetivo,
        entrenamientosUltimas12Semanas,
        rutinaGymHoy,
        rutinaRunningHoy,
        ajusteHoy,
      ] = await Promise.all([
        listarRegistrosRunningPorRango(rangoSemana.inicio, rangoSemana.fin),
        listarRegistrosGymPorRango(rangoSemana.inicio, rangoSemana.fin),
        listarHistorialEntrenamientos(40),
        obtenerObjetivo21k(),
        listarEntrenamientosDominioPorRango(fechaHace84Dias, hoy),
        obtenerRutinaGymSemanalPorDia(diaActual),
        obtenerRutinaRunningSemanalPorDia(diaActual),
        obtenerAjusteRutinaDiaria(hoy).catch(() => null),
      ]);

      const kmSemana = runningSemana.reduce((acumulado, item) => acumulado + item.distanciaKm, 0);
      const entrenamientosSemana = runningSemana.length + gymSemana.length;
      const diasActivos = new Set([
        ...runningSemana.map((item) => item.fechaSesion),
        ...gymSemana.map((item) => item.fechaSesion),
      ]).size;

      const kmAcumulados = entrenamientosUltimas12Semanas
        .filter((item) => item.tipo === 'running')
        .reduce((acumulado, item) => acumulado + item.distanciaKm, 0);

      const ritmoPromedioSemana = formatearRitmo(calcularRitmoPromedioSemana(entrenamientosUltimas12Semanas));
      const fondoMaximo = obtenerFondoMasLargo(entrenamientosUltimas12Semanas);
      const volumenFuerza = calcularVolumenTotalGimnasio(entrenamientosUltimas12Semanas);
      const ultimoEntrenamiento = historial[0] ?? null;
      const entrenoHoy = runningSemana.some((item) => item.fechaSesion === hoy) || gymSemana.some((item) => item.fechaSesion === hoy);
      const contextoFrase = resolverContextoFrase({
        ultimoEntrenamiento,
        diasActivosSemana: diasActivos,
        entrenoHoy,
        fondoMaximo,
      });
      const fraseMotivacional =
        (await obtenerFraseMotivacionalContextual(contextoFrase))?.frase ?? resumenInicial.fraseMotivacional;

      setResumen({
        kmSemana,
        entrenamientosSemana,
        diasActivos,
        diasDescanso: Math.max(7 - diasActivos, 0),
        ritmoPromedioSemana,
        ultimoEntrenamiento,
        fraseMotivacional,
        objetivoFecha: objetivo?.fechaObjetivo,
        diasRestantes: objetivo ? calcularDiasHasta(objetivo.fechaObjetivo, hoy) ?? undefined : undefined,
        kmAcumulados,
        fondoMaximo,
        volumenFuerza,
        rutinaGymHoy,
        rutinaRunningHoy,
        ajusteHoy,
      });
      setErrorCarga(false);
    } catch (error) {
      console.warn('No se pudo cargar el inicio:', error);
      setErrorCarga(true);
    } finally {
      setCargando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void cargarDashboard();
    }, [cargarDashboard])
  );

  return (
    <ContenedorPantalla modo="oscuro" desplazable estiloContenido={estilos.contenido}>
      <View style={[estilos.encabezado, encabezadoApilado ? estilos.encabezadoCompacto : null]}>
        <View style={estilos.bloqueTitulos}>
          <Text style={[estilos.saludo, esPantallaCompacta ? estilos.saludoCompacto : null]}>Estadisticas semanales</Text>
          <Text style={[estilos.subtitulo, esPantallaCompacta ? estilos.subtituloCompacto : null]}>
            Seguimiento real de tu proceso 21K
          </Text>
        </View>
        <View style={estilos.accionesEncabezado}>
          <Pressable style={[estilos.botonPlan, esPantallaCompacta ? estilos.botonPlanCompacto : null]} onPress={() => router.push('/plan-semanal')}>
            <CalendarClock color={coloresBase.textoPrincipalOscuro} size={18} />
            <Text style={estilos.textoBotonPlan}>{esPantallaCompacta ? 'Plan' : 'Plan Semanal'}</Text>
          </Pressable>
          <Pressable style={[estilos.botonNuevo, esPantallaCompacta ? estilos.botonNuevoCompacto : null]} onPress={() => router.push('/(tabs)/agregar')}>
            <Text style={estilos.textoBotonNuevo}>{esPantallaCompacta ? '+ Crear' : '+ Nuevo'}</Text>
          </Pressable>
        </View>
      </View>

      {errorCarga ? <AvisoErrorCarga onReintentar={() => void cargarDashboard()} /> : null}

      <View style={estilos.tarjetaMeta}>
        <View style={estilos.filaMeta}>
          <Target color={coloresBase.fondoOscuro} size={22} />
          <Text style={estilos.tituloMeta}>Objetivo 21K</Text>
        </View>
        <Text style={[estilos.valorMeta, esPantallaCompacta ? estilos.valorMetaCompacto : null]}>
          {resumen.objetivoFecha ?? 'Sin fecha objetivo'}
        </Text>
        <Text style={estilos.detalleMeta}>
          {resumen.objetivoFecha
            ? describirDiasRestantes(resumen.diasRestantes ?? 0)
            : 'Configuralo en Perfil para activar el contador.'}
        </Text>
      </View>

      <View style={estilos.grillaMetricas}>
        <TarjetaMetrica icono={<PersonStanding color="#111" size={20} />} titulo="KM semana" valor={`${resumen.kmSemana.toFixed(1)} km`} />
        <TarjetaMetrica icono={<CalendarClock color="#111" size={20} />} titulo="Sesiones" valor={`${resumen.entrenamientosSemana}`} />
        <TarjetaMetrica icono={<Gauge color="#111" size={20} />} titulo="Ritmo promedio" valor={resumen.ritmoPromedioSemana} />
        <TarjetaMetrica icono={<Dumbbell color="#111" size={20} />} titulo="Volumen gym" valor={`${Math.round(resumen.volumenFuerza)} kg`} />
      </View>

      <View style={estilos.tarjetaSemana}>
        <Text style={[estilos.tituloTarjeta, esPantallaCompacta ? estilos.tituloTarjetaCompacto : null]}>
          Resumen semanal
        </Text>
        <Text style={estilos.textoTarjeta}>Dias activos: {resumen.diasActivos}</Text>
        <Text style={estilos.textoTarjeta}>Dias descanso: {resumen.diasDescanso}</Text>
        <Text style={estilos.textoTarjeta}>KM acumulados (12 semanas): {resumen.kmAcumulados.toFixed(1)}</Text>
        <Text style={estilos.textoTarjeta}>Fondo maximo: {resumen.fondoMaximo.toFixed(1)} km</Text>
      </View>

      <View style={estilos.tarjetaSemana}>
        <Text style={[estilos.tituloTarjeta, esPantallaCompacta ? estilos.tituloTarjetaCompacto : null]}>
          Rutina de hoy - {nombreDiaActual}
        </Text>

        {resumen.ajusteHoy ? (
          <View style={estilos.bannerAdaptacionHoy}>
            <View style={estilos.filaEncabezadoAdaptacion}>
              <View style={estilos.badgeAdaptacionHoy}>
                <Sparkles color={coloresBase.fondoOscuro} size={12} />
                <Text style={estilos.textoBadgeAdaptacion}>ADAPTADO SOLO PARA HOY</Text>
              </View>
              <Pressable
                style={estilos.botonRestaurarPlan}
                onPress={() => {
                  Alert.alert(
                    'Restaurar plan normal',
                    'Volverás a ver tu rutina fija habitual para hoy.',
                    [
                      { text: 'Cancelar', style: 'cancel' },
                      {
                        text: 'Restaurar',
                        onPress: async () => {
                          try {
                            await eliminarAjusteRutinaDiaria(obtenerFechaIsoActual());
                            await cargarDashboard();
                          } catch (error) {
                            const msg =
                              error instanceof Error ? error.message : 'No se pudo restaurar el plan.';
                            Alert.alert('Error', msg);
                          }
                        },
                      },
                    ]
                  );
                }}>
                <RotateCcw color={coloresBase.textoSecundarioOscuro} size={12} />
                <Text style={estilos.textoBotonRestaurar}>Restaurar</Text>
              </Pressable>
            </View>
            <Text style={estilos.textoResumenAdaptacion}>{resumen.ajusteHoy.resumen}</Text>
          </View>
        ) : null}

        <View style={estilos.bloqueRutinaHoy}>
          <Text style={estilos.etiquetaRutinaHoy}>GYM</Text>
          <Text style={estilos.textoTarjeta}>
            {describirRutinaGymHoy(resumen.rutinaGymHoy, resumen.ajusteHoy)}
          </Text>
          {resumen.ajusteHoy?.gymNotas ? (
            <Text style={estilos.textoRutinaSecundario}>{resumen.ajusteHoy.gymNotas}</Text>
          ) : resumen.rutinaGymHoy?.notas && !resumen.ajusteHoy?.gymDesactivado ? (
            <Text style={estilos.textoRutinaSecundario}>{resumen.rutinaGymHoy.notas}</Text>
          ) : null}
          <Pressable
            style={estilos.botonEditar}
            onPress={() =>
              router.push({
                pathname: '/sesion-gym',
                params: { diaSemana: diaSemanaActual.toString() },
              })
            }>
            <Text style={estilos.textoBotonEditar}>
              {resumen.ajusteHoy?.gymEjercicios?.length
                ? 'Entrenar adaptado'
                : resumen.rutinaGymHoy
                ? 'Editar gym'
                : 'Configurar gym'}
            </Text>
          </Pressable>
        </View>

        <View style={estilos.separadorInternoRutina} />

        <View style={estilos.bloqueRutinaHoy}>
          <Text style={estilos.etiquetaRutinaHoy}>RUNNING</Text>
          <Text style={estilos.textoTarjeta}>
            {describirRutinaRunningHoy(resumen.rutinaRunningHoy, resumen.ajusteHoy)}
          </Text>
          <Pressable
            style={estilos.botonEditar}
            onPress={() =>
              router.push({
                pathname: '/registro-running',
                params: { diaSemana: diaSemanaActual.toString() },
              })
            }>
            <Text style={estilos.textoBotonEditar}>
              {resumen.ajusteHoy?.runningTipo
                ? 'Registrar adaptado'
                : resumen.rutinaRunningHoy
                ? 'Editar running'
                : 'Configurar running'}
            </Text>
          </Pressable>
        </View>

        <Pressable
          style={estilos.botonDiaDificilHome}
          onPress={() =>
            router.push({
              pathname: '/coach-ia',
              params: { modo: 'dia_dificil' },
            })
          }>
          <HeartHandshake color={coloresBase.acentoNeon} size={16} />
          <Text style={estilos.textoDiaDificilHome}>
            {resumen.ajusteHoy ? 'Volver a ajustar hoy con Coach' : '¿Día difícil? Adaptar hoy con Coach'}
          </Text>
        </Pressable>
      </View>

      <View style={estilos.tarjetaUltimo}>
        <Text style={[estilos.tituloTarjeta, esPantallaCompacta ? estilos.tituloTarjetaCompacto : null]}>
          Ultimo entrenamiento
        </Text>
        <Text style={estilos.textoTarjeta}>{describirUltimoEntrenamiento(resumen.ultimoEntrenamiento)}</Text>
        {resumen.ultimoEntrenamiento ? (
          <Pressable style={estilos.botonEditar} onPress={() => {
            const ultimoEntrenamiento = resumen.ultimoEntrenamiento;
            if (!ultimoEntrenamiento) {
              return;
            }

            if (ultimoEntrenamiento.tipo === 'running') {
              router.push({ pathname: '/registro-running', params: { runningId: ultimoEntrenamiento.id } });
              return;
            }

            router.push({ pathname: '/sesion-gym', params: { gymId: ultimoEntrenamiento.id } });
          }}>
            <Text style={estilos.textoBotonEditar}>Editar ultimo</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={estilos.tarjetaFrase}>
        <View style={estilos.filaFrase}>
          <Sparkles color={coloresBase.acentoNeon} size={18} />
          <Text style={estilos.tituloFrase}>{cargando ? 'Cargando...' : 'Motivacion del dia'}</Text>
        </View>
        <Text style={estilos.textoFrase}>{resumen.fraseMotivacional}</Text>
      </View>
    </ContenedorPantalla>
  );
}

function TarjetaMetrica({ icono, titulo, valor }: { icono: ReactNode; titulo: string; valor: string }) {
  return (
    <View style={estilos.tarjetaMetrica}>
      <View style={estilos.iconoMetrica}>{icono}</View>
      <Text style={estilos.tituloMetrica}>{titulo}</Text>
      <Text style={estilos.valorMetrica}>{valor}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenido: {
    paddingBottom: 172,
  },
  encabezado: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: espaciadoBase.md,
  },
  encabezadoCompacto: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  bloqueTitulos: {
    flexShrink: 1,
    gap: 2,
  },
  saludo: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 28,
    fontWeight: '800',
  },
  saludoCompacto: {
    fontSize: 34 / 2,
    lineHeight: 24,
  },
  subtitulo: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 15,
    marginTop: 4,
  },
  subtituloCompacto: {
    fontSize: 13,
    marginTop: 2,
  },
  accionesEncabezado: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  botonPlan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radiosBase.pill,
    backgroundColor: '#1E2330',
    borderWidth: 1,
    borderColor: '#2D3448',
    paddingHorizontal: espaciadoBase.sm,
    paddingVertical: 10,
  },
  botonPlanCompacto: {
    paddingHorizontal: 8,
  },
  textoBotonPlan: {
    color: coloresBase.textoPrincipalOscuro,
    fontWeight: '700',
    fontSize: 13,
  },
  botonNuevo: {
    borderRadius: radiosBase.pill,
    backgroundColor: coloresBase.acentoNeon,
    paddingHorizontal: espaciadoBase.md,
    paddingVertical: 10,
  },
  botonNuevoCompacto: {
    paddingHorizontal: 12,
  },
  textoBotonNuevo: {
    color: coloresBase.fondoOscuro,
    fontWeight: '800',
    fontSize: 14,
  },
  tarjetaMeta: {
    borderRadius: 26,
    backgroundColor: coloresBase.acentoNeon,
    padding: espaciadoBase.lg,
    gap: 6,
  },
  filaMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tituloMeta: {
    color: coloresBase.fondoOscuro,
    fontSize: 16,
    fontWeight: '800',
  },
  valorMeta: {
    color: '#10141D',
    fontSize: 30,
    fontWeight: '900',
  },
  valorMetaCompacto: {
    fontSize: 26,
  },
  detalleMeta: {
    color: '#263000',
    fontSize: 15,
    fontWeight: '700',
  },
  grillaMetricas: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espaciadoBase.sm,
  },
  tarjetaMetrica: {
    width: '48%',
    borderRadius: radiosBase.lg,
    borderWidth: 1,
    borderColor: '#252A38',
    backgroundColor: '#171922',
    padding: espaciadoBase.md,
    gap: 6,
  },
  iconoMetrica: {
    width: 32,
    height: 32,
    borderRadius: radiosBase.sm,
    backgroundColor: coloresBase.acentoNeon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tituloMetrica: {
    color: '#9CA6BE',
    fontSize: 13,
    fontWeight: '700',
  },
  valorMetrica: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 18,
    fontWeight: '800',
  },
  tarjetaSemana: {
    borderRadius: radiosBase.lg,
    borderWidth: 1,
    borderColor: '#252A38',
    backgroundColor: '#171922',
    padding: espaciadoBase.lg,
    gap: 8,
  },
  tituloTarjeta: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 21,
    fontWeight: '800',
  },
  tituloTarjetaCompacto: {
    fontSize: 19,
  },
  textoTarjeta: {
    color: '#B2BAD0',
    fontSize: 15,
    lineHeight: 22,
  },
  bloqueRutinaHoy: {
    gap: 8,
  },
  etiquetaRutinaHoy: {
    color: coloresBase.acentoNeon,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  textoRutinaSecundario: {
    color: '#8F98AF',
    fontSize: 14,
    lineHeight: 21,
  },
  separadorInternoRutina: {
    height: 1,
    backgroundColor: '#252A38',
    marginVertical: 4,
  },
  tarjetaUltimo: {
    borderRadius: radiosBase.lg,
    borderWidth: 1,
    borderColor: '#252A38',
    backgroundColor: '#171922',
    padding: espaciadoBase.lg,
    gap: 10,
  },
  botonEditar: {
    alignSelf: 'flex-start',
    borderRadius: radiosBase.pill,
    borderWidth: 1,
    borderColor: '#2D3448',
    backgroundColor: '#232A36',
    paddingHorizontal: espaciadoBase.md,
    paddingVertical: 8,
  },
  textoBotonEditar: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 13,
    fontWeight: '700',
  },
  tarjetaFrase: {
    borderRadius: radiosBase.lg,
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.4)',
    backgroundColor: 'rgba(216,255,62,0.08)',
    padding: espaciadoBase.lg,
    gap: 10,
  },
  filaFrase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tituloFrase: {
    color: coloresBase.acentoNeon,
    fontSize: 15,
    fontWeight: '800',
  },
  textoFrase: {
    color: '#C8D09A',
    fontSize: 16,
    lineHeight: 24,
  },
  bannerAdaptacionHoy: {
    backgroundColor: 'rgba(216,255,62,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.38)',
    borderRadius: radiosBase.md,
    padding: espaciadoBase.sm,
    gap: 6,
  },
  filaEncabezadoAdaptacion: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeAdaptacionHoy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: coloresBase.acentoNeon,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radiosBase.pill,
  },
  textoBadgeAdaptacion: {
    color: coloresBase.fondoOscuro,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  botonRestaurarPlan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  textoBotonRestaurar: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 11,
    fontWeight: '700',
  },
  textoResumenAdaptacion: {
    color: '#DDE5FA',
    fontSize: 13,
    lineHeight: 19,
  },
  botonDiaDificilHome: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radiosBase.pill,
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.35)',
    backgroundColor: '#1E2332',
    paddingVertical: 11,
    paddingHorizontal: espaciadoBase.md,
  },
  textoDiaDificilHome: {
    color: coloresBase.acentoNeon,
    fontSize: 13,
    fontWeight: '800',
  },
});


