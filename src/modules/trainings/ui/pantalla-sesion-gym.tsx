import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  CalendarDays,
  Copy,
  Dumbbell,
  Flame,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';

import { obtenerAjusteRutinaDiaria } from '@/src/modules/coach/data/ajustes-diarios.api';
import { type AjusteRutinaDiaria } from '@/src/modules/coach/domain/tipos-coach';
import {
  crearPlantillaGym,
  duplicarRegistroGym,
  eliminarRegistroGym,
  eliminarRutinaGymSemanal,
  guardarRegistroGym,
  guardarRutinaGymSemanal,
  listarPlantillasGym,
  listarRutinasGymSemanales,
  obtenerRegistroGym,
  reiniciarSeriesCompletadas,
} from '@/src/modules/trainings/data/entrenamientos.api';
import {
  type EntradaEjercicioGym,
  type PlantillaGym,
  type RutinaGymSemanal,
} from '@/src/modules/trainings/domain/tipos-entrenamiento';
import {
  TarjetaEjercicioGym,
  type BajadaDropEditable,
  type EjercicioEditableCompleto,
  type SerieEditable,
} from '@/src/modules/trainings/ui/tarjeta-ejercicio-gym';
import { TemporizadorDescansoGym } from '@/src/modules/trainings/ui/temporizador-descanso-gym';
import { BotonPrincipal } from '@/src/shared/ui/boton-principal';
import { ContenedorPantalla } from '@/src/shared/ui/contenedor-pantalla';
import {
  diasSemanaOrdenados,
  esDiaSemana,
  obtenerDiaSemanaActual,
  obtenerNombreDiaSemana,
  type DiaSemana,
} from '@/src/shared/utils/dias-semana';
import { convertirFechaIsoEnUtc, convertirFechaEnIso, obtenerFechaIsoActual } from '@/src/shared/utils/fechas';
import { coloresBase, espaciadoBase, radiosBase } from '@/src/shared/theme/tokens-ui';

const plantillasBase: PlantillaGym[] = [
  {
    id: 'base-piernas-fuerza',
    nombre: 'Piernas Fuerza',
    descripcion: 'Base de fuerza para 21K',
    ejercicios: [
      { nombre: 'Sentadilla con barra', series: 4, repeticiones: 8, pesoKg: 60 },
      { nombre: 'Peso muerto rumano', series: 3, repeticiones: 8, pesoKg: 55 },
      { nombre: 'Zancadas', series: 3, repeticiones: 10, pesoKg: 20 },
    ],
  },
  {
    id: 'base-core-estabilidad',
    nombre: 'Core y Estabilidad',
    descripcion: 'Prevención para running',
    ejercicios: [
      { nombre: 'Plancha frontal', series: 3, repeticiones: 45, pesoKg: 1 },
      { nombre: 'Elevación de cadera / Hip thrust', series: 3, repeticiones: 12, pesoKg: 30 },
      { nombre: 'Sentadilla goblet', series: 3, repeticiones: 10, pesoKg: 18 },
    ],
  },
];

function crearIdLocal() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function crearSerieVacia(numero: number, pesoPrevio = '60', repsPrevias = '10'): SerieEditable {
  return {
    id: crearIdLocal(),
    numeroSerie: numero,
    tipo: 'normal',
    pesoKg: pesoPrevio,
    repeticiones: repsPrevias,
    completada: false,
  };
}

function crearEjercicioVacio(): EjercicioEditableCompleto {
  return {
    idLocal: crearIdLocal(),
    nombre: '',
    notas: '',
    series: [
      crearSerieVacia(1, '50', '12'),
      crearSerieVacia(2, '60', '10'),
      crearSerieVacia(3, '70', '8'),
    ],
  };
}

function mapearEntradaAEjercicioEditable(ejercicio: EntradaEjercicioGym): EjercicioEditableCompleto {
  const seriesDetalle =
    ejercicio.seriesDetalle && ejercicio.seriesDetalle.length > 0
      ? ejercicio.seriesDetalle.map((s, idx) => ({
          id: s.id || crearIdLocal(),
          numeroSerie: s.numeroSerie || idx + 1,
          tipo: s.tipo || 'normal',
          pesoKg: s.pesoKg ? s.pesoKg.toString() : '',
          repeticiones: s.repeticiones ? s.repeticiones.toString() : '',
          completada: s.completada || false,
          bajadasDrop: (s.bajadasDrop ?? []).map((b) => ({
            id: b.id || crearIdLocal(),
            pesoKg: b.pesoKg ? b.pesoKg.toString() : '',
            repeticiones: b.repeticiones ? b.repeticiones.toString() : '',
          })),
        }))
      : Array.from({ length: Math.max(ejercicio.series || 3, 1) }, (_, idx) => ({
          id: crearIdLocal(),
          numeroSerie: idx + 1,
          tipo: 'normal' as const,
          pesoKg: ejercicio.pesoKg ? ejercicio.pesoKg.toString() : '',
          repeticiones: ejercicio.repeticiones ? ejercicio.repeticiones.toString() : '',
          completada: false,
        }));

  return {
    idLocal: crearIdLocal(),
    nombre: ejercicio.nombre,
    notas: ejercicio.notas ?? '',
    series: seriesDetalle,
  };
}

function transformarParaGuardar(ejercicios: EjercicioEditableCompleto[]): EntradaEjercicioGym[] {
  return ejercicios
    .filter((ej) => ej.nombre.trim().length > 0)
    .map((ej) => {
      const seriesDetalle = ej.series.map((s, idx) => ({
        id: s.id,
        numeroSerie: idx + 1,
        tipo: s.tipo,
        pesoKg: Number.parseFloat((s.pesoKg || '0').replace(',', '.')) || 0,
        repeticiones: Number.parseInt(s.repeticiones || '0', 10) || 0,
        completada: s.completada,
        bajadasDrop: (s.bajadasDrop ?? []).map((b) => ({
          id: b.id,
          pesoKg: Number.parseFloat((b.pesoKg || '0').replace(',', '.')) || 0,
          repeticiones: Number.parseInt(b.repeticiones || '0', 10) || 0,
        })),
      }));

      const pesosValidos = seriesDetalle.map((s) => s.pesoKg).filter((p) => p > 0);
      const pesoMax = pesosValidos.length > 0 ? Math.max(...pesosValidos) : 0;
      const repsPrimerSerie = seriesDetalle[0]?.repeticiones || 10;

      return {
        nombre: ej.nombre.trim(),
        series: Math.max(seriesDetalle.length, 1),
        repeticiones: Math.max(repsPrimerSerie, 1),
        pesoKg: Math.max(pesoMax, 0),
        notas: ej.notas.trim() || undefined,
        seriesDetalle,
      };
    });
}

function obtenerFechaSesionDesdeIso(fechaIso: string): Date {
  const fecha = convertirFechaIsoEnUtc(fechaIso);
  if (fecha) {
    return new Date(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate());
  }

  const hoy = new Date();
  return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
}

function resolverDiaSemanaInicial(valor?: string): DiaSemana {
  const numero = Number.parseInt(valor ?? '', 10);
  return esDiaSemana(numero) ? numero : obtenerDiaSemanaActual();
}

function ordenarRutinasPorDia<T extends { diaSemana: DiaSemana }>(rutinas: T[]) {
  return [...rutinas].sort((a, b) => a.diaSemana - b.diaSemana);
}

export function PantallaSesionGym() {
  const parametros = useLocalSearchParams<{
    gymId?: string | string[];
    fecha?: string | string[];
    diaSemana?: string | string[];
    tabInicial?: string | string[];
  }>();

  const gymId = Array.isArray(parametros.gymId) ? parametros.gymId[0] : parametros.gymId;
  const fechaPrefijada = Array.isArray(parametros.fecha) ? parametros.fecha[0] : parametros.fecha;
  const diaSemanaPrefijado = Array.isArray(parametros.diaSemana) ? parametros.diaSemana[0] : parametros.diaSemana;
  const tabInicialParam = Array.isArray(parametros.tabInicial) ? parametros.tabInicial[0] : parametros.tabInicial;

  // Tabs de navegación interna para separar contextos
  const [tabActiva, setTabActiva] = useState<'entrenar' | 'semanal'>(
    tabInicialParam === 'semanal' ? 'semanal' : 'entrenar'
  );

  const [cargando, setCargando] = useState(Boolean(gymId));
  const [guardando, setGuardando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [duplicando, setDuplicando] = useState(false);
  const [guardandoPlantilla, setGuardandoPlantilla] = useState(false);
  const [mostrarCalendarioSesion, setMostrarCalendarioSesion] = useState(false);

  // Estado de Sesión en Vivo (Entrenar Hoy)
  const [fechaSesion, setFechaSesion] = useState(fechaPrefijada ?? obtenerFechaIsoActual());
  const [notas, setNotas] = useState('');
  const [ejercicios, setEjercicios] = useState<EjercicioEditableCompleto[]>([crearEjercicioVacio()]);
  const [temporizadorActivo, setTemporizadorActivo] = useState(false);
  const [numeroDescanso, setNumeroDescanso] = useState(0);
  const [ajusteDiarioActivo, setAjusteDiarioActivo] = useState<AjusteRutinaDiaria | null>(null);

  // Plantillas
  const [plantillasUsuario, setPlantillasUsuario] = useState<PlantillaGym[]>([]);
  const [nombrePlantilla, setNombrePlantilla] = useState('');
  const [mostrarGuardarPlantilla, setMostrarGuardarPlantilla] = useState(false);

  // Estado de Rutina Semanal (Planificar en casa)
  const [rutinasSemanales, setRutinasSemanales] = useState<RutinaGymSemanal[]>([]);
  const [diaSemanaSeleccionado, setDiaSemanaSeleccionado] = useState<DiaSemana>(() =>
    resolverDiaSemanaInicial(diaSemanaPrefijado)
  );
  const [notasRutinaSemanal, setNotasRutinaSemanal] = useState('');
  const [ejerciciosRutinaSemanal, setEjerciciosRutinaSemanal] = useState<EjercicioEditableCompleto[]>([
    crearEjercicioVacio(),
  ]);
  const [guardandoRutinaSemanal, setGuardandoRutinaSemanal] = useState(false);
  const [eliminandoRutinaSemanalActual, setEliminandoRutinaSemanalActual] = useState(false);

  const plantillasDisponibles = useMemo(() => [...plantillasBase, ...plantillasUsuario], [plantillasUsuario]);
  const rutinaSemanalActiva = useMemo(
    () => rutinasSemanales.find((rutina) => rutina.diaSemana === diaSemanaSeleccionado) ?? null,
    [diaSemanaSeleccionado, rutinasSemanales]
  );

  // Métricas en vivo del entrenamiento actual
  const metricasEnVivo = useMemo(() => {
    let volumenTotal = 0;
    let totalSeries = 0;
    let completadas = 0;
    let dropSetsCount = 0;

    for (const ej of ejercicios) {
      for (const s of ej.series) {
        totalSeries += 1;
        if (s.completada) {
          completadas += 1;
        }
        if (s.tipo === 'drop_set') {
          dropSetsCount += 1;
        }

        const peso = Number.parseFloat((s.pesoKg || '0').replace(',', '.')) || 0;
        const reps = Number.parseInt(s.repeticiones || '0', 10) || 0;
        volumenTotal += peso * reps;

        if (s.tipo === 'drop_set' && s.bajadasDrop) {
          for (const b of s.bajadasDrop) {
            const bPeso = Number.parseFloat((b.pesoKg || '0').replace(',', '.')) || 0;
            const bReps = Number.parseInt(b.repeticiones || '0', 10) || 0;
            volumenTotal += bPeso * bReps;
          }
        }
      }
    }

    return {
      volumenKg: Math.round(volumenTotal),
      totalSeries,
      completadas,
      dropSetsCount,
    };
  }, [ejercicios]);

  useEffect(() => {
    if (!gymId && fechaPrefijada) {
      setFechaSesion(fechaPrefijada);
    }
  }, [fechaPrefijada, gymId]);

  useEffect(() => {
    if (!diaSemanaPrefijado) {
      return;
    }
    const numero = Number.parseInt(diaSemanaPrefijado, 10);
    if (esDiaSemana(numero)) {
      setDiaSemanaSeleccionado(numero);
    }
  }, [diaSemanaPrefijado]);

  useEffect(() => {
    setNotasRutinaSemanal(rutinaSemanalActiva?.notas ?? '');
    setEjerciciosRutinaSemanal(
      rutinaSemanalActiva
        ? rutinaSemanalActiva.ejercicios.map(mapearEntradaAEjercicioEditable)
        : [crearEjercicioVacio()]
    );
  }, [rutinaSemanalActiva, diaSemanaSeleccionado]);

  useEffect(() => {
    let montado = true;

    const cargar = async () => {
      try {
        const fechaParaDia = fechaPrefijada ?? obtenerFechaIsoActual();
        const [sesion, plantillas, rutinas, ajusteDiario] = await Promise.all([
          gymId ? obtenerRegistroGym(gymId) : Promise.resolve(null),
          listarPlantillasGym(),
          listarRutinasGymSemanales(),
          gymId ? Promise.resolve(null) : obtenerAjusteRutinaDiaria(fechaParaDia).catch(() => null),
        ]);

        if (!montado) {
          return;
        }

        setPlantillasUsuario(plantillas);
        setRutinasSemanales(ordenarRutinasPorDia(rutinas));
        setAjusteDiarioActivo(ajusteDiario);

        if (gymId) {
          if (!sesion) {
            Alert.alert('No encontramos la rutina', 'Puede que ya no exista.', [
              { text: 'Volver', onPress: () => router.back() },
            ]);
            return;
          }

          setFechaSesion(sesion.fechaSesion);
          setNotas(sesion.notas ?? '');
          setEjercicios(sesion.ejercicios.map(mapearEntradaAEjercicioEditable));
        } else if (ajusteDiario && !ajusteDiario.gymDesactivado && ajusteDiario.gymEjercicios?.length) {
          // Precarga prioritaria de la adaptación puntual de hoy (sin tocar el plan semanal fijo)
          setEjercicios(reiniciarSeriesCompletadas(ajusteDiario.gymEjercicios).map(mapearEntradaAEjercicioEditable));
          if (ajusteDiario.gymNotas) {
            setNotas(ajusteDiario.gymNotas);
          }
        } else {
          // Precarga inteligente si hay rutina semanal asignada al día de hoy
          const diaSemanaParaPrecarga = obtenerDiaSemanaActual(obtenerFechaSesionDesdeIso(fechaParaDia));
          const rutinaDelDia = rutinas.find((r) => r.diaSemana === diaSemanaParaPrecarga);
          if (rutinaDelDia && rutinaDelDia.ejercicios.length > 0) {
            setEjercicios(reiniciarSeriesCompletadas(rutinaDelDia.ejercicios).map(mapearEntradaAEjercicioEditable));
          }
        }
      } catch (error) {
        if (!montado) {
          return;
        }
        const mensaje = error instanceof Error ? error.message : 'No pudimos cargar la rutina.';
        Alert.alert('Error', mensaje, [{ text: 'Volver', onPress: () => router.back() }]);
      } finally {
        if (montado) {
          setCargando(false);
        }
      }
    };

    void cargar();

    return () => {
      montado = false;
    };
  }, [fechaPrefijada, gymId]);

  const aplicarPlantilla = (plantilla: PlantillaGym) => {
    setEjercicios(reiniciarSeriesCompletadas(plantilla.ejercicios).map(mapearEntradaAEjercicioEditable));
    Alert.alert('Plantilla cargada', `Se cargó: ${plantilla.nombre}`);
  };

  const cargarPlanFijoDelDia = () => {
    const diaParaCargar = obtenerDiaSemanaActual(obtenerFechaSesionDesdeIso(fechaSesion));
    const rutinaFija = rutinasSemanales.find((r) => r.diaSemana === diaParaCargar);
    if (!rutinaFija || rutinaFija.ejercicios.length === 0) {
      Alert.alert('Sin plan fijo', 'No tenés una rutina fija guardada para este día de la semana.');
      return;
    }
    setEjercicios(reiniciarSeriesCompletadas(rutinaFija.ejercicios).map(mapearEntradaAEjercicioEditable));
    setNotas(rutinaFija.notas ?? '');
    setAjusteDiarioActivo(null);
  };

  const onCambiarFechaSesion = (evento: DateTimePickerEvent, fechaSeleccionada?: Date) => {
    if (Platform.OS === 'android') {
      setMostrarCalendarioSesion(false);
    }
    if (evento.type !== 'set' || !fechaSeleccionada) {
      return;
    }

    const fechaSinHora = new Date(
      fechaSeleccionada.getFullYear(),
      fechaSeleccionada.getMonth(),
      fechaSeleccionada.getDate()
    );
    setFechaSesion(convertirFechaEnIso(fechaSinHora));
  };

  // --- Handlers para modificar ejercicios en Sesión Activa ---
  const actualizarNombreEjercicio = (idLocal: string, nombre: string) => {
    setEjercicios((prev) => prev.map((e) => (e.idLocal === idLocal ? { ...e, nombre } : e)));
  };

  const actualizarNotasEjercicio = (idLocal: string, notasEj: string) => {
    setEjercicios((prev) => prev.map((e) => (e.idLocal === idLocal ? { ...e, notas: notasEj } : e)));
  };

  const eliminarEjercicio = (idLocal: string) => {
    setEjercicios((prev) => (prev.length <= 1 ? prev : prev.filter((e) => e.idLocal !== idLocal)));
  };

  const agregarNuevoEjercicio = () => {
    setEjercicios((prev) => [...prev, crearEjercicioVacio()]);
  };

  const actualizarSerie = (ejercicioId: string, serieId: string, campo: keyof SerieEditable, valor: any) => {
    setEjercicios((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId) return e;
        return {
          ...e,
          series: e.series.map((s) => (s.id === serieId ? { ...s, [campo]: valor } : s)),
        };
      })
    );
  };

  const agregarSerieAEjercicio = (ejercicioId: string) => {
    setEjercicios((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId) return e;
        const ultimaSerie = e.series[e.series.length - 1];
        const nuevaSerie = crearSerieVacia(
          e.series.length + 1,
          ultimaSerie?.pesoKg || '60',
          ultimaSerie?.repeticiones || '10'
        );
        return {
          ...e,
          series: [...e.series, nuevaSerie],
        };
      })
    );
  };

  const eliminarSerieDeEjercicio = (ejercicioId: string, serieId: string) => {
    setEjercicios((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId || e.series.length <= 1) return e;
        return {
          ...e,
          series: e.series.filter((s) => s.id !== serieId),
        };
      })
    );
  };

  const agregarBajadaDrop = (ejercicioId: string, serieId: string) => {
    setEjercicios((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId) return e;
        return {
          ...e,
          series: e.series.map((s) => {
            if (s.id !== serieId) return s;
            const pesoPadre = Number.parseFloat((s.pesoKg || '0').replace(',', '.')) || 0;
            const pesoSugerido = Math.max(0, Math.round(pesoPadre * 0.75 * 10) / 10);
            const bajadasActuales = s.bajadasDrop ?? [];
            const nuevaBajada: BajadaDropEditable = {
              id: crearIdLocal(),
              pesoKg: pesoSugerido > 0 ? pesoSugerido.toString() : '',
              repeticiones: s.repeticiones || '8',
            };
            return {
              ...s,
              tipo: 'drop_set',
              bajadasDrop: [...bajadasActuales, nuevaBajada],
            };
          }),
        };
      })
    );
  };

  const actualizarBajadaDrop = (
    ejercicioId: string,
    serieId: string,
    bajadaId: string,
    campo: 'pesoKg' | 'repeticiones',
    valor: string
  ) => {
    setEjercicios((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId) return e;
        return {
          ...e,
          series: e.series.map((s) => {
            if (s.id !== serieId || !s.bajadasDrop) return s;
            return {
              ...s,
              bajadasDrop: s.bajadasDrop.map((b) => (b.id === bajadaId ? { ...b, [campo]: valor } : b)),
            };
          }),
        };
      })
    );
  };

  const eliminarBajadaDrop = (ejercicioId: string, serieId: string, bajadaId: string) => {
    setEjercicios((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId) return e;
        return {
          ...e,
          series: e.series.map((s) => {
            if (s.id !== serieId || !s.bajadasDrop) return s;
            const bajadasRestantes = s.bajadasDrop.filter((b) => b.id !== bajadaId);
            return {
              ...s,
              tipo: bajadasRestantes.length === 0 ? 'normal' : s.tipo,
              bajadasDrop: bajadasRestantes,
            };
          }),
        };
      })
    );
  };

  const completarSerie = (ejercicioId: string, serieId: string, completada: boolean) => {
    actualizarSerie(ejercicioId, serieId, 'completada', completada);
    if (completada) {
      setTemporizadorActivo(true);
      setNumeroDescanso((actual) => actual + 1);
    }
  };

  // --- Handlers para modificar ejercicios en Plan Semanal ---
  const actualizarNombreSemanal = (idLocal: string, nombre: string) => {
    setEjerciciosRutinaSemanal((prev) => prev.map((e) => (e.idLocal === idLocal ? { ...e, nombre } : e)));
  };

  const actualizarNotasSemanal = (idLocal: string, notasEj: string) => {
    setEjerciciosRutinaSemanal((prev) => prev.map((e) => (e.idLocal === idLocal ? { ...e, notas: notasEj } : e)));
  };

  const eliminarEjercicioSemanal = (idLocal: string) => {
    setEjerciciosRutinaSemanal((prev) => (prev.length <= 1 ? prev : prev.filter((e) => e.idLocal !== idLocal)));
  };

  const agregarEjercicioSemanal = () => {
    setEjerciciosRutinaSemanal((prev) => [...prev, crearEjercicioVacio()]);
  };

  const actualizarSerieSemanal = (
    ejercicioId: string,
    serieId: string,
    campo: keyof SerieEditable,
    valor: any
  ) => {
    setEjerciciosRutinaSemanal((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId) return e;
        return {
          ...e,
          series: e.series.map((s) => (s.id === serieId ? { ...s, [campo]: valor } : s)),
        };
      })
    );
  };

  const agregarSerieSemanal = (ejercicioId: string) => {
    setEjerciciosRutinaSemanal((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId) return e;
        const ultimaSerie = e.series[e.series.length - 1];
        const nuevaSerie = crearSerieVacia(
          e.series.length + 1,
          ultimaSerie?.pesoKg || '60',
          ultimaSerie?.repeticiones || '10'
        );
        return {
          ...e,
          series: [...e.series, nuevaSerie],
        };
      })
    );
  };

  const eliminarSerieSemanal = (ejercicioId: string, serieId: string) => {
    setEjerciciosRutinaSemanal((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId || e.series.length <= 1) return e;
        return {
          ...e,
          series: e.series.filter((s) => s.id !== serieId),
        };
      })
    );
  };

  const agregarBajadaDropSemanal = (ejercicioId: string, serieId: string) => {
    setEjerciciosRutinaSemanal((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId) return e;
        return {
          ...e,
          series: e.series.map((s) => {
            if (s.id !== serieId) return s;
            const pesoPadre = Number.parseFloat((s.pesoKg || '0').replace(',', '.')) || 0;
            const pesoSugerido = Math.max(0, Math.round(pesoPadre * 0.75 * 10) / 10);
            const bajadasActuales = s.bajadasDrop ?? [];
            const nuevaBajada: BajadaDropEditable = {
              id: crearIdLocal(),
              pesoKg: pesoSugerido > 0 ? pesoSugerido.toString() : '',
              repeticiones: s.repeticiones || '8',
            };
            return {
              ...s,
              tipo: 'drop_set',
              bajadasDrop: [...bajadasActuales, nuevaBajada],
            };
          }),
        };
      })
    );
  };

  const actualizarBajadaDropSemanal = (
    ejercicioId: string,
    serieId: string,
    bajadaId: string,
    campo: 'pesoKg' | 'repeticiones',
    valor: string
  ) => {
    setEjerciciosRutinaSemanal((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId) return e;
        return {
          ...e,
          series: e.series.map((s) => {
            if (s.id !== serieId || !s.bajadasDrop) return s;
            return {
              ...s,
              bajadasDrop: s.bajadasDrop.map((b) => (b.id === bajadaId ? { ...b, [campo]: valor } : b)),
            };
          }),
        };
      })
    );
  };

  const eliminarBajadaDropSemanal = (ejercicioId: string, serieId: string, bajadaId: string) => {
    setEjerciciosRutinaSemanal((prev) =>
      prev.map((e) => {
        if (e.idLocal !== ejercicioId) return e;
        return {
          ...e,
          series: e.series.map((s) => {
            if (s.id !== serieId || !s.bajadasDrop) return s;
            const bajadasRestantes = s.bajadasDrop.filter((b) => b.id !== bajadaId);
            return {
              ...s,
              tipo: bajadasRestantes.length === 0 ? 'normal' : s.tipo,
              bajadasDrop: bajadasRestantes,
            };
          }),
        };
      })
    );
  };

  // --- Guardados y Acciones ---
  const guardarSesion = async () => {
    if (guardando || eliminando || duplicando) {
      return;
    }

    try {
      setGuardando(true);
      const ejerciciosLimpios = transformarParaGuardar(ejercicios);
      if (ejerciciosLimpios.length === 0) {
        Alert.alert('Atención', 'Debes ingresar el nombre de al menos un ejercicio.');
        return;
      }

      await guardarRegistroGym({
        id: gymId,
        fechaSesion,
        notas,
        ejercicios: ejerciciosLimpios,
      });

      Alert.alert(
        '¡Entrenamiento Guardado! 🔥',
        `Se registraron ${metricasEnVivo.completadas} series completadas (${metricasEnVivo.volumenKg} kg de volumen total).`,
        [{ text: 'Ver historial', onPress: () => router.replace('/(tabs)/entrenamientos') }]
      );
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'No se pudo guardar la rutina.';
      Alert.alert('Error', mensaje);
    } finally {
      setGuardando(false);
    }
  };

  const eliminarSesion = async () => {
    if (!gymId || guardando || eliminando || duplicando) {
      return;
    }

    Alert.alert('Eliminar rutina', 'Esta acción no se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            setEliminando(true);
            await eliminarRegistroGym(gymId);
            Alert.alert('Eliminada', 'La rutina fue eliminada.', [
              { text: 'Aceptar', onPress: () => router.replace('/(tabs)/entrenamientos') },
            ]);
          } catch (error) {
            const mensaje = error instanceof Error ? error.message : 'No se pudo eliminar la rutina.';
            Alert.alert('Error', mensaje);
          } finally {
            setEliminando(false);
          }
        },
      },
    ]);
  };

  const duplicarSesion = async () => {
    if (!gymId || guardando || eliminando || duplicando) {
      return;
    }

    try {
      setDuplicando(true);
      const nuevaSesion = await duplicarRegistroGym(gymId, obtenerFechaIsoActual());
      Alert.alert('Rutina duplicada', 'Se creó una copia para la fecha de hoy.', [
        {
          text: 'Editar copia',
          onPress: () => router.replace({ pathname: '/sesion-gym', params: { gymId: nuevaSesion.id } }),
        },
      ]);
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'No se pudo duplicar la rutina.';
      Alert.alert('Error', mensaje);
    } finally {
      setDuplicando(false);
    }
  };

  const guardarPlantilla = async () => {
    if (guardandoPlantilla) return;
    if (nombrePlantilla.trim().length < 3) {
      Alert.alert('Nombre inválido', 'La plantilla debe tener al menos 3 caracteres.');
      return;
    }

    try {
      setGuardandoPlantilla(true);
      const ejerciciosLimpios = transformarParaGuardar(ejercicios);
      await crearPlantillaGym(nombrePlantilla, ejerciciosLimpios, notas);
      const plantillas = await listarPlantillasGym();
      setPlantillasUsuario(plantillas);
      setNombrePlantilla('');
      setMostrarGuardarPlantilla(false);
      Alert.alert('Plantilla guardada', 'Ya puedes reutilizarla en futuras sesiones.');
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'No se pudo guardar la plantilla.';
      Alert.alert('Error', mensaje);
    } finally {
      setGuardandoPlantilla(false);
    }
  };

  const guardarRutinaSemanalActual = async () => {
    if (guardandoRutinaSemanal || eliminandoRutinaSemanalActual) return;

    try {
      setGuardandoRutinaSemanal(true);
      const rutinaGuardada = await guardarRutinaGymSemanal({
        id: rutinaSemanalActiva?.id,
        diaSemana: diaSemanaSeleccionado,
        notas: notasRutinaSemanal,
        ejercicios: transformarParaGuardar(ejerciciosRutinaSemanal),
      });

      setRutinasSemanales((actual) =>
        ordenarRutinasPorDia([
          ...actual.filter((rutina) => rutina.diaSemana !== rutinaGuardada.diaSemana),
          rutinaGuardada,
        ])
      );

      Alert.alert(
        'Rutina semanal guardada',
        `Quedó configurada para los días ${obtenerNombreDiaSemana(diaSemanaSeleccionado)}.`
      );
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'No se pudo guardar la rutina semanal.';
      Alert.alert('Error', mensaje);
    } finally {
      setGuardandoRutinaSemanal(false);
    }
  };

  const eliminarRutinaSemanalSeleccionada = async () => {
    if (!rutinaSemanalActiva || guardandoRutinaSemanal || eliminandoRutinaSemanalActual) return;

    Alert.alert('Eliminar rutina semanal', 'Ese día quedará sin plan asignado.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            setEliminandoRutinaSemanalActual(true);
            await eliminarRutinaGymSemanal(rutinaSemanalActiva.id);
            setRutinasSemanales((actual) => actual.filter((rutina) => rutina.id !== rutinaSemanalActiva.id));
            Alert.alert('Eliminada', 'Ese día ya no tiene rutina prefijada.');
          } catch (error) {
            const mensaje = error instanceof Error ? error.message : 'No se pudo eliminar la rutina semanal.';
            Alert.alert('Error', mensaje);
          } finally {
            setEliminandoRutinaSemanalActual(false);
          }
        },
      },
    ]);
  };

  return (
    <ContenedorPantalla modo="oscuro" desplazable estiloContenido={estilos.contenido}>
      {/* Encabezado Superior */}
      <View style={estilos.encabezadoSuperior}>
        <Pressable style={estilos.botonCircular} onPress={() => router.back()}>
          <ArrowLeft color={coloresBase.textoPrincipalOscuro} size={24} strokeWidth={2.4} />
        </Pressable>

        <Text style={estilos.tituloPantalla}>{gymId ? 'Editar rutina' : 'Sesión de Fuerza'}</Text>

        {gymId ? (
          <Pressable style={estilos.botonCircular} onPress={eliminarSesion} disabled={eliminando || guardando}>
            <Trash2 color="#FF6666" size={20} strokeWidth={2.4} />
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      {/* Switch de Navegación: Entrenar Hoy vs Rutina Semanal */}
      <View style={estilos.switchContenedor}>
        <Pressable
          style={[estilos.tabBoton, tabActiva === 'entrenar' && estilos.tabBotonActivo]}
          onPress={() => setTabActiva('entrenar')}>
          <Dumbbell
            color={tabActiva === 'entrenar' ? coloresBase.fondoOscuro : coloresBase.textoSecundarioOscuro}
            size={16}
            strokeWidth={2.6}
          />
          <Text style={[estilos.tabTexto, tabActiva === 'entrenar' && estilos.tabTextoActivo]}>
            Entrenar Hoy
          </Text>
        </Pressable>

        <Pressable
          style={[estilos.tabBoton, tabActiva === 'semanal' && estilos.tabBotonActivo]}
          onPress={() => setTabActiva('semanal')}>
          <CalendarDays
            color={tabActiva === 'semanal' ? coloresBase.fondoOscuro : coloresBase.textoSecundarioOscuro}
            size={16}
            strokeWidth={2.4}
          />
          <Text style={[estilos.tabTexto, tabActiva === 'semanal' && estilos.tabTextoActivo]}>
            Plan Semanal
          </Text>
        </Pressable>
      </View>

      {/* ============================================================== */}
      {/* PESTAÑA 1: ENTRENAR HOY (SESIÓN EN VIVO)                         */}
      {/* ============================================================== */}
      {tabActiva === 'entrenar' && (
        <View style={estilos.seccionEntrenar}>
          {/* Banner de adaptación puntual del Coach para hoy */}
          {ajusteDiarioActivo && !gymId ? (
            <View style={estilos.bannerAdaptacionCoach}>
              <View style={estilos.filaEncabezadoBannerCoach}>
                <View style={estilos.pillBannerCoach}>
                  <Sparkles color={coloresBase.fondoOscuro} size={12} />
                  <Text style={estilos.textoPillBannerCoach}>ADAPTADO SOLO PARA HOY</Text>
                </View>
                <Pressable style={estilos.botonUsarPlanFijo} onPress={cargarPlanFijoDelDia}>
                  <RotateCcw color={coloresBase.textoSecundarioOscuro} size={12} />
                  <Text style={estilos.textoBotonUsarPlanFijo}>Usar plan fijo</Text>
                </Pressable>
              </View>
              <Text style={estilos.textoBannerCoach}>
                {ajusteDiarioActivo.gymDesactivado
                  ? `Tu Coach sugirió descanso de gym hoy: ${ajusteDiarioActivo.resumen}`
                  : ajusteDiarioActivo.resumen}
              </Text>
            </View>
          ) : null}

          {/* Barra de Métricas en Vivo */}
          <View style={estilos.barraMetricas}>
            <View style={estilos.itemMetrica}>
              <Text style={estilos.valorMetrica}>{`${metricasEnVivo.completadas}/${metricasEnVivo.totalSeries}`}</Text>
              <Text style={estilos.etiquetaMetrica}>SERIES HECHAS</Text>
            </View>
            <View style={estilos.separadorMetrica} />
            <View style={estilos.itemMetrica}>
              <Text style={estilos.valorMetrica}>{`${metricasEnVivo.volumenKg.toLocaleString()} kg`}</Text>
              <Text style={estilos.etiquetaMetrica}>VOLUMEN TOTAL</Text>
            </View>
            {metricasEnVivo.dropSetsCount > 0 && (
              <>
                <View style={estilos.separadorMetrica} />
                <View style={estilos.itemMetrica}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <Flame color="#FF8A3D" size={14} />
                    <Text style={[estilos.valorMetrica, { color: '#FFA15E' }]}>
                      {metricasEnVivo.dropSetsCount}
                    </Text>
                  </View>
                  <Text style={estilos.etiquetaMetrica}>DROP SETS</Text>
                </View>
              </>
            )}
          </View>

          {/* Temporizador de descanso flotante si se activó */}
          <TemporizadorDescansoGym
            key={numeroDescanso}
            activo={temporizadorActivo}
            tiempoInicialSegundos={90}
            onCerrar={() => setTemporizadorActivo(false)}
          />

          {/* Selector de Fecha & Plantillas Rápidas */}
          <View style={estilos.bloqueFechaYPlantillas}>
            <Pressable style={estilos.cajaFechaHora} onPress={() => setMostrarCalendarioSesion(true)}>
              <CalendarDays color={coloresBase.acentoNeon} size={18} />
              <Text style={estilos.textoFechaRutina}>{fechaSesion}</Text>
            </Pressable>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.filaPlantillas}>
              {plantillasDisponibles.map((plantilla) => (
                <Pressable
                  key={plantilla.id}
                  style={estilos.chipPlantilla}
                  onPress={() => aplicarPlantilla(plantilla)}>
                  <Text style={estilos.textoChipPlantilla}>{plantilla.nombre}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {mostrarCalendarioSesion && (
            <View style={estilos.bloqueCalendario}>
              <DateTimePicker
                value={obtenerFechaSesionDesdeIso(fechaSesion)}
                mode="date"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={onCambiarFechaSesion}
              />
              {Platform.OS === 'ios' && (
                <Pressable style={estilos.botonCerrarCalendario} onPress={() => setMostrarCalendarioSesion(false)}>
                  <Text style={estilos.textoCerrarCalendario}>Listo</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Lista de Ejercicios Interactivos con Series y Drop Sets */}
          {ejercicios.map((ejercicio, indice) => (
            <TarjetaEjercicioGym
              key={ejercicio.idLocal}
              ejercicio={ejercicio}
              indice={indice}
              puedeEliminar={ejercicios.length > 1}
              onActualizarNombre={(nombre) => actualizarNombreEjercicio(ejercicio.idLocal, nombre)}
              onActualizarNotas={(notasEj) => actualizarNotasEjercicio(ejercicio.idLocal, notasEj)}
              onEliminarEjercicio={() => eliminarEjercicio(ejercicio.idLocal)}
              onActualizarSerie={(serieId, campo, valor) =>
                actualizarSerie(ejercicio.idLocal, serieId, campo, valor)
              }
              onAgregarSerie={() => agregarSerieAEjercicio(ejercicio.idLocal)}
              onEliminarSerie={(serieId) => eliminarSerieDeEjercicio(ejercicio.idLocal, serieId)}
              onAgregarBajadaDrop={(serieId) => agregarBajadaDrop(ejercicio.idLocal, serieId)}
              onActualizarBajadaDrop={(serieId, bajadaId, campo, valor) =>
                actualizarBajadaDrop(ejercicio.idLocal, serieId, bajadaId, campo, valor)
              }
              onEliminarBajadaDrop={(serieId, bajadaId) =>
                eliminarBajadaDrop(ejercicio.idLocal, serieId, bajadaId)
              }
              onCompletarSerie={(serieId, completada) =>
                completarSerie(ejercicio.idLocal, serieId, completada)
              }
            />
          ))}

          {/* Botón para agregar otro ejercicio */}
          <Pressable style={estilos.botonAgregarEjercicioPrincipal} onPress={agregarNuevoEjercicio}>
            <Plus color={coloresBase.acentoNeon} size={20} strokeWidth={2.4} />
            <Text style={estilos.textoAgregarEjercicioPrincipal}>Agregar otro ejercicio</Text>
          </Pressable>

          {/* Notas Generales del Entrenamiento */}
          <View style={estilos.bloqueCampo}>
            <Text style={estilos.etiquetaCampo}>NOTAS GENERALES DE LA SESIÓN</Text>
            <TextInput
              value={notas}
              onChangeText={setNotas}
              placeholder="Sensaciones, RPE general, descansos..."
              placeholderTextColor="#5F667A"
              style={estilos.inputNotasGenerales}
              multiline
            />
          </View>

          {/* Guardar como plantilla (acordeón opcional) */}
          <View style={estilos.bloqueGuardarPlantilla}>
            <Pressable
              style={estilos.botonAlternarGuardarPlantilla}
              onPress={() => setMostrarGuardarPlantilla(!mostrarGuardarPlantilla)}>
              <Text style={estilos.textoAlternarGuardarPlantilla}>
                {mostrarGuardarPlantilla ? 'Cancelar guardar plantilla' : '💾 Guardar esta sesión como plantilla'}
              </Text>
            </Pressable>

            {mostrarGuardarPlantilla && (
              <View style={estilos.filaGuardarPlantilla}>
                <TextInput
                  value={nombrePlantilla}
                  onChangeText={setNombrePlantilla}
                  placeholder="Nombre: Ej. Piernas Hipertrofia"
                  placeholderTextColor="#5F667A"
                  style={estilos.inputPlantilla}
                />
                <Pressable
                  style={estilos.botonConfirmarPlantilla}
                  onPress={guardarPlantilla}
                  disabled={guardandoPlantilla}>
                  <Save color={coloresBase.fondoOscuro} size={18} />
                  <Text style={estilos.textoBotonConfirmarPlantilla}>Guardar</Text>
                </Pressable>
              </View>
            )}
          </View>

          {gymId && (
            <Pressable style={estilos.botonDuplicar} onPress={duplicarSesion} disabled={duplicando || guardando}>
              <Copy color={coloresBase.textoPrincipalOscuro} size={18} />
              <Text style={estilos.textoDuplicar}>
                {duplicando ? 'Duplicando...' : 'Duplicar rutina para hoy'}
              </Text>
            </Pressable>
          )}

          {/* Botón Principal de Finalización */}
          <View style={estilos.contenedorBotonGuardar}>
            <BotonPrincipal
              titulo={
                guardando
                  ? 'Guardando...'
                  : gymId
                  ? 'Guardar cambios'
                  : 'Finalizar y Guardar Sesión'
              }
              onPress={guardarSesion}
              cargando={guardando}
              deshabilitado={guardando || eliminando || duplicando || cargando}
            />
          </View>
        </View>
      )}

      {/* ============================================================== */}
      {/* PESTAÑA 2: PLAN SEMANAL (PLANIFICAR EN CASA)                     */}
      {/* ============================================================== */}
      {tabActiva === 'semanal' && (
        <View style={estilos.seccionSemanal}>
          <Text style={estilos.tituloBloqueSemanal}>Configura tus días de fuerza</Text>
          <Text style={estilos.subtituloBloqueSemanal}>
            Elige un día y define los ejercicios que se precargarán cuando te toque entrenar.
          </Text>

          {/* Días de la semana */}
          <View style={estilos.filaDiasSemana}>
            {diasSemanaOrdenados.map((diaSemana) => {
              const diaTieneRutina = rutinasSemanales.some((rutina) => rutina.diaSemana === diaSemana);
              const estaActivo = diaSemana === diaSemanaSeleccionado;

              return (
                <Pressable
                  key={diaSemana}
                  style={[
                    estilos.chipDiaSemana,
                    estaActivo && estilos.chipDiaSemanaActivo,
                    diaTieneRutina && !estaActivo && estilos.chipDiaSemanaCargado,
                  ]}
                  onPress={() => setDiaSemanaSeleccionado(diaSemana)}>
                  <Text style={[estilos.textoChipDiaSemana, estaActivo && estilos.textoChipDiaSemanaActivo]}>
                    {obtenerNombreDiaSemana(diaSemana, { abreviado: true })}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={estilos.tarjetaEstadoDia}>
            <Text style={estilos.textoEstadoDia}>
              {rutinaSemanalActiva
                ? `📅 ${obtenerNombreDiaSemana(diaSemanaSeleccionado)} tiene asignados ${rutinaSemanalActiva.ejercicios.length} ejercicios.`
                : `📅 ${obtenerNombreDiaSemana(diaSemanaSeleccionado)} está libre sin rutina de gym.`}
            </Text>
          </View>

          <View style={estilos.bloqueCampo}>
            <Text style={estilos.etiquetaCampo}>OBJETIVO / ENFOQUE DEL DÍA</Text>
            <TextInput
              value={notasRutinaSemanal}
              onChangeText={setNotasRutinaSemanal}
              placeholder="Ej: Tren inferior + core, movilidad..."
              placeholderTextColor="#5F667A"
              style={estilos.inputNotasGenerales}
              multiline
            />
          </View>

          {/* Ejercicios del día semanal */}
          {ejerciciosRutinaSemanal.map((ejercicio, indice) => (
            <TarjetaEjercicioGym
              key={ejercicio.idLocal}
              ejercicio={ejercicio}
              indice={indice}
              puedeEliminar={ejerciciosRutinaSemanal.length > 1}
              onActualizarNombre={(nombre) => actualizarNombreSemanal(ejercicio.idLocal, nombre)}
              onActualizarNotas={(notasEj) => actualizarNotasSemanal(ejercicio.idLocal, notasEj)}
              onEliminarEjercicio={() => eliminarEjercicioSemanal(ejercicio.idLocal)}
              onActualizarSerie={(serieId, campo, valor) =>
                actualizarSerieSemanal(ejercicio.idLocal, serieId, campo, valor)
              }
              onAgregarSerie={() => agregarSerieSemanal(ejercicio.idLocal)}
              onEliminarSerie={(serieId) => eliminarSerieSemanal(ejercicio.idLocal, serieId)}
              onAgregarBajadaDrop={(serieId) => agregarBajadaDropSemanal(ejercicio.idLocal, serieId)}
              onActualizarBajadaDrop={(serieId, bajadaId, campo, valor) =>
                actualizarBajadaDropSemanal(ejercicio.idLocal, serieId, bajadaId, campo, valor)
              }
              onEliminarBajadaDrop={(serieId, bajadaId) =>
                eliminarBajadaDropSemanal(ejercicio.idLocal, serieId, bajadaId)
              }
              onCompletarSerie={() => {}}
            />
          ))}

          <Pressable style={estilos.botonAgregarEjercicioPrincipal} onPress={agregarEjercicioSemanal}>
            <Plus color={coloresBase.acentoNeon} size={20} strokeWidth={2.4} />
            <Text style={estilos.textoAgregarEjercicioPrincipal}>Agregar ejercicio a este día</Text>
          </Pressable>

          <View style={estilos.filaAccionesPlan}>
            <Pressable
              style={estilos.botonPlanPrincipal}
              onPress={guardarRutinaSemanalActual}
              disabled={guardandoRutinaSemanal || eliminandoRutinaSemanalActual}>
              <Save color={coloresBase.fondoOscuro} size={18} />
              <Text style={estilos.textoBotonPlanPrincipal}>
                {guardandoRutinaSemanal ? 'Guardando...' : `Guardar ${obtenerNombreDiaSemana(diaSemanaSeleccionado)}`}
              </Text>
            </Pressable>

            <Pressable
              style={[estilos.botonPlanSecundario, !rutinaSemanalActiva && estilos.botonDeshabilitado]}
              onPress={eliminarRutinaSemanalSeleccionada}
              disabled={!rutinaSemanalActiva || guardandoRutinaSemanal || eliminandoRutinaSemanalActual}>
              <Trash2 color={rutinaSemanalActiva ? '#FF8A8A' : '#5B6070'} size={18} />
              <Text style={[estilos.textoBotonPlanSecundario, !rutinaSemanalActiva && estilos.textoBotonDeshabilitado]}>
                Borrar día
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </ContenedorPantalla>
  );
}

const estilos = StyleSheet.create({
  contenido: {
    paddingBottom: 150,
  },
  encabezadoSuperior: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: espaciadoBase.md,
  },
  botonCircular: {
    width: 44,
    height: 44,
    borderRadius: radiosBase.pill,
    backgroundColor: '#161922',
    borderWidth: 1,
    borderColor: '#292E3F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tituloPantalla: {
    fontSize: 18,
    fontWeight: '900',
    color: coloresBase.textoPrincipalOscuro,
  },
  switchContenedor: {
    flexDirection: 'row',
    backgroundColor: '#161922',
    borderRadius: radiosBase.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: '#272C3D',
    marginBottom: espaciadoBase.md,
  },
  tabBoton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radiosBase.pill,
  },
  tabBotonActivo: {
    backgroundColor: coloresBase.acentoNeon,
  },
  tabTexto: {
    fontSize: 13,
    fontWeight: '800',
    color: coloresBase.textoSecundarioOscuro,
  },
  tabTextoActivo: {
    color: coloresBase.fondoOscuro,
  },
  seccionEntrenar: {
    gap: espaciadoBase.xs,
  },
  barraMetricas: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#161922',
    borderRadius: radiosBase.md,
    borderWidth: 1,
    borderColor: '#262B3A',
    paddingVertical: espaciadoBase.sm,
    marginBottom: espaciadoBase.sm,
  },
  itemMetrica: {
    alignItems: 'center',
  },
  valorMetrica: {
    fontSize: 16,
    fontWeight: '900',
    color: coloresBase.textoPrincipalOscuro,
  },
  etiquetaMetrica: {
    fontSize: 10,
    fontWeight: '800',
    color: '#656D84',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  separadorMetrica: {
    width: 1,
    height: 24,
    backgroundColor: '#272D3E',
  },
  bloqueFechaYPlantillas: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciadoBase.xs,
    marginBottom: espaciadoBase.sm,
  },
  cajaFechaHora: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#161922',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radiosBase.pill,
    borderWidth: 1,
    borderColor: '#2A3042',
  },
  textoFechaRutina: {
    fontSize: 13,
    fontWeight: '700',
    color: coloresBase.textoPrincipalOscuro,
  },
  filaPlantillas: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipPlantilla: {
    backgroundColor: '#1E2330',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radiosBase.pill,
    borderWidth: 1,
    borderColor: '#2E354A',
  },
  textoChipPlantilla: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B5BFD8',
  },
  bloqueCalendario: {
    backgroundColor: '#161922',
    borderRadius: radiosBase.md,
    padding: espaciadoBase.sm,
    marginBottom: espaciadoBase.sm,
  },
  botonCerrarCalendario: {
    alignSelf: 'flex-end',
    padding: espaciadoBase.xs,
  },
  textoCerrarCalendario: {
    color: coloresBase.acentoNeon,
    fontWeight: '800',
  },
  botonAgregarEjercicioPrincipal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#181C26',
    borderWidth: 1,
    borderColor: '#2E364A',
    borderStyle: 'dashed',
    borderRadius: radiosBase.md,
    paddingVertical: espaciadoBase.md,
    marginBottom: espaciadoBase.md,
  },
  textoAgregarEjercicioPrincipal: {
    fontSize: 14,
    fontWeight: '800',
    color: coloresBase.acentoNeon,
  },
  bloqueCampo: {
    marginBottom: espaciadoBase.md,
  },
  etiquetaCampo: {
    fontSize: 11,
    fontWeight: '800',
    color: '#656D84',
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  inputNotasGenerales: {
    backgroundColor: '#161922',
    borderRadius: radiosBase.sm,
    borderWidth: 1,
    borderColor: '#262B3A',
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 13,
    padding: espaciadoBase.sm,
    minHeight: 50,
  },
  bloqueGuardarPlantilla: {
    marginBottom: espaciadoBase.md,
  },
  botonAlternarGuardarPlantilla: {
    paddingVertical: 4,
  },
  textoAlternarGuardarPlantilla: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8A94AF',
  },
  filaGuardarPlantilla: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  inputPlantilla: {
    flex: 1,
    backgroundColor: '#161922',
    borderRadius: radiosBase.sm,
    borderWidth: 1,
    borderColor: '#2A3042',
    color: coloresBase.textoPrincipalOscuro,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
  },
  botonConfirmarPlantilla: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: coloresBase.acentoNeon,
    paddingHorizontal: 14,
    borderRadius: radiosBase.sm,
    justifyContent: 'center',
  },
  textoBotonConfirmarPlantilla: {
    fontSize: 12,
    fontWeight: '800',
    color: coloresBase.fondoOscuro,
  },
  botonDuplicar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#1A1E29',
    paddingVertical: 12,
    borderRadius: radiosBase.sm,
    marginBottom: espaciadoBase.md,
  },
  textoDuplicar: {
    fontSize: 13,
    fontWeight: '700',
    color: coloresBase.textoPrincipalOscuro,
  },
  contenedorBotonGuardar: {
    marginTop: espaciadoBase.xs,
  },
  seccionSemanal: {
    gap: espaciadoBase.xs,
  },
  tituloBloqueSemanal: {
    fontSize: 18,
    fontWeight: '900',
    color: coloresBase.textoPrincipalOscuro,
  },
  subtituloBloqueSemanal: {
    fontSize: 13,
    color: coloresBase.textoSecundarioOscuro,
    marginBottom: espaciadoBase.sm,
  },
  filaDiasSemana: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: espaciadoBase.sm,
  },
  chipDiaSemana: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#161922',
    marginHorizontal: 2,
    borderRadius: radiosBase.sm,
    borderWidth: 1,
    borderColor: '#262B3A',
  },
  chipDiaSemanaActivo: {
    backgroundColor: coloresBase.acentoNeon,
    borderColor: coloresBase.acentoNeon,
  },
  chipDiaSemanaCargado: {
    borderColor: '#414D6D',
  },
  textoChipDiaSemana: {
    fontSize: 12,
    fontWeight: '800',
    color: coloresBase.textoSecundarioOscuro,
  },
  textoChipDiaSemanaActivo: {
    color: coloresBase.fondoOscuro,
  },
  tarjetaEstadoDia: {
    backgroundColor: '#1A1F2B',
    borderRadius: radiosBase.sm,
    padding: espaciadoBase.sm,
    marginBottom: espaciadoBase.sm,
  },
  textoEstadoDia: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B6BFD8',
  },
  filaAccionesPlan: {
    flexDirection: 'row',
    gap: 8,
    marginTop: espaciadoBase.sm,
  },
  botonPlanPrincipal: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: coloresBase.acentoNeon,
    paddingVertical: 14,
    borderRadius: radiosBase.sm,
  },
  textoBotonPlanPrincipal: {
    fontSize: 13,
    fontWeight: '900',
    color: coloresBase.fondoOscuro,
  },
  botonPlanSecundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#261417',
    borderWidth: 1,
    borderColor: '#4A2327',
    paddingHorizontal: 16,
    borderRadius: radiosBase.sm,
  },
  textoBotonPlanSecundario: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FF8A8A',
  },
  botonDeshabilitado: {
    opacity: 0.4,
  },
  textoBotonDeshabilitado: {
    color: '#656D84',
  },
  bannerAdaptacionCoach: {
    backgroundColor: 'rgba(216,255,62,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.38)',
    borderRadius: radiosBase.md,
    padding: espaciadoBase.sm,
    gap: 6,
    marginBottom: espaciadoBase.sm,
  },
  filaEncabezadoBannerCoach: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pillBannerCoach: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: coloresBase.acentoNeon,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radiosBase.pill,
  },
  textoPillBannerCoach: {
    color: coloresBase.fondoOscuro,
    fontSize: 10,
    fontWeight: '900',
  },
  botonUsarPlanFijo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 6,
  },
  textoBotonUsarPlanFijo: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 11,
    fontWeight: '700',
  },
  textoBannerCoach: {
    color: '#DCE4F9',
    fontSize: 12,
    lineHeight: 18,
  },
});
