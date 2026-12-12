import { router } from 'expo-router';
import {
  ArrowRight,
  CalendarCog,
  Check,
  Dumbbell,
  Flame,
  HeartHandshake,
  PersonStanding,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  type ModoAdaptacionDia,
  type PropuestaCoach,
} from '@/src/modules/coach/domain/tipos-coach';
import { obtenerEtiquetaTipoRunning } from '@/src/modules/trainings/domain/tipos-entrenamiento';
import { coloresBase, espaciadoBase, radiosBase } from '@/src/shared/theme/tokens-ui';
import { esDiaSemana, obtenerNombreDiaSemana } from '@/src/shared/utils/dias-semana';

interface PropiedadesTarjetaPropuestaCoach {
  propuesta: PropuestaCoach;
  aplicando: boolean;
  onAplicar: () => void;
  onDescartar: () => void;
}

const etiquetasModo: Record<ModoAdaptacionDia, string> = {
  adaptado: 'Rutina adaptada',
  minimo_viable: 'Modo mínimo viable',
  recuperacion_activa: 'Recuperación activa',
  descanso: 'Descanso inteligente',
};

function obtenerMetaEncabezado(propuesta: PropuestaCoach) {
  switch (propuesta.tipo) {
    case 'adaptar_hoy':
      return {
        etiqueta: 'SOLO PARA HOY · NO TOCA TU PLAN FIJO',
        acento: '#D8FF3E',
        Icono: HeartHandshake,
      };
    case 'actualizar_plan_gym': {
      const dia = propuesta.planGym?.dia_semana;
      const nombreDia =
        typeof dia === 'number' && esDiaSemana(dia) ? obtenerNombreDiaSemana(dia).toUpperCase() : 'SEMANAL';
      return {
        etiqueta: `PLAN SEMANAL GYM · ${nombreDia}`,
        acento: '#6EB5FF',
        Icono: Dumbbell,
      };
    }
    case 'actualizar_plan_running': {
      const dia = propuesta.planRunning?.dia_semana;
      const nombreDia =
        typeof dia === 'number' && esDiaSemana(dia) ? obtenerNombreDiaSemana(dia).toUpperCase() : 'SEMANAL';
      return {
        etiqueta: `PLAN SEMANAL RUNNING · ${nombreDia}`,
        acento: '#D8FF3E',
        Icono: PersonStanding,
      };
    }
    case 'registrar_comida':
      return {
        etiqueta: 'REGISTRAR EN TU DIARIO',
        acento: '#7CFFA6',
        Icono: Utensils,
      };
    case 'registrar_sensacion':
    default:
      return {
        etiqueta: 'REGISTRAR SENSACIÓN DE HOY',
        acento: '#FFA15E',
        Icono: CalendarCog,
      };
  }
}

export function TarjetaPropuestaCoach({
  propuesta,
  aplicando,
  onAplicar,
  onDescartar,
}: PropiedadesTarjetaPropuestaCoach) {
  const { etiqueta, acento, Icono } = obtenerMetaEncabezado(propuesta);
  const pendiente = propuesta.estado === 'pendiente';
  const aplicada = propuesta.estado === 'aplicada';

  const navegarTrasAplicar = () => {
    if (propuesta.tipo === 'adaptar_hoy') {
      const soloRunning =
        propuesta.adaptacionHoy?.gym_desactivado && !propuesta.adaptacionHoy?.running_desactivado;
      if (soloRunning) {
        router.push('/registro-running');
        return;
      }
      if (!propuesta.adaptacionHoy?.gym_desactivado) {
        router.push('/sesion-gym');
        return;
      }
      router.replace('/(tabs)');
      return;
    }

    if (propuesta.tipo === 'actualizar_plan_gym') {
      router.push({
        pathname: '/sesion-gym',
        params: {
          tabInicial: 'semanal',
          diaSemana: propuesta.planGym?.dia_semana?.toString(),
        },
      });
      return;
    }

    if (propuesta.tipo === 'actualizar_plan_running') {
      router.push({
        pathname: '/registro-running',
        params: {
          diaSemana: propuesta.planRunning?.dia_semana?.toString(),
        },
      });
      return;
    }

    router.replace('/(tabs)');
  };

  return (
    <View style={[estilos.tarjeta, aplicada && estilos.tarjetaAplicada]}>
      <View style={estilos.filaEtiqueta}>
        <Icono color={acento} size={14} strokeWidth={2.4} />
        <Text style={[estilos.textoEtiqueta, { color: acento }]}>{etiqueta}</Text>
      </View>

      <Text style={estilos.titulo}>{propuesta.titulo}</Text>
      {propuesta.resumen ? <Text style={estilos.resumen}>{propuesta.resumen}</Text> : null}

      {/* Detalle: Adaptar Hoy */}
      {propuesta.tipo === 'adaptar_hoy' && propuesta.adaptacionHoy ? (
        <View style={estilos.bloqueDetalle}>
          <View style={estilos.chipModo}>
            <Sparkles color={coloresBase.acentoNeon} size={12} />
            <Text style={estilos.textoChipModo}>
              {etiquetasModo[propuesta.adaptacionHoy.modo] ?? 'Adaptado para hoy'}
            </Text>
          </View>

          {/* Gym hoy */}
          {propuesta.adaptacionHoy.gym_desactivado ? (
            <Text style={estilos.lineaDetalle}>• Gym hoy: Descanso / pausa sin culpa</Text>
          ) : propuesta.adaptacionHoy.gym_ejercicios && propuesta.adaptacionHoy.gym_ejercicios.length > 0 ? (
            <View style={estilos.listaEjercicios}>
              <Text style={estilos.subtituloDetalle}>Gym adaptado hoy:</Text>
              {propuesta.adaptacionHoy.gym_ejercicios.map((ej, idx) => {
                const tieneDrop = Boolean(ej.seriesDetalle?.some((s) => s.tipo === 'drop_set'));
                return (
                  <View key={`${ej.nombre}-${idx}`} style={estilos.filaEjercicio}>
                    <Text style={estilos.lineaDetalle}>
                      • {ej.nombre}: {ej.series}×{ej.repeticiones}
                      {ej.pesoKg > 0 ? ` (${ej.pesoKg} kg)` : ''}
                    </Text>
                    {tieneDrop ? <Flame color="#FF8A3D" size={12} /> : null}
                  </View>
                );
              })}
            </View>
          ) : null}

          {/* Running hoy */}
          {propuesta.adaptacionHoy.running_desactivado ? (
            <Text style={estilos.lineaDetalle}>• Running hoy: Sin corrida</Text>
          ) : propuesta.adaptacionHoy.running_tipo ? (
            <Text style={estilos.lineaDetalle}>
              • Running hoy: {obtenerEtiquetaTipoRunning(propuesta.adaptacionHoy.running_tipo)}
              {typeof propuesta.adaptacionHoy.running_distancia_km === 'number'
                ? ` · ${propuesta.adaptacionHoy.running_distancia_km} km`
                : ''}
              {propuesta.adaptacionHoy.running_detalle ? ` — ${propuesta.adaptacionHoy.running_detalle}` : ''}
            </Text>
          ) : null}

          {typeof propuesta.adaptacionHoy.sensacion_nivel === 'number' ? (
            <Text style={estilos.lineaDetalleSuave}>
              Sensación a registrar: {propuesta.adaptacionHoy.sensacion_nivel}/5
              {propuesta.adaptacionHoy.sensacion_notas ? ` · ${propuesta.adaptacionHoy.sensacion_notas}` : ''}
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Detalle: Plan Semanal Gym */}
      {propuesta.tipo === 'actualizar_plan_gym' && propuesta.planGym ? (
        <View style={estilos.bloqueDetalle}>
          {propuesta.planGym.notas ? (
            <Text style={estilos.lineaDetalleSuave}>{propuesta.planGym.notas}</Text>
          ) : null}
          {propuesta.planGym.ejercicios.map((ej, idx) => {
            const tieneDrop = Boolean(ej.seriesDetalle?.some((s) => s.tipo === 'drop_set'));
            return (
              <View key={`${ej.nombre}-${idx}`} style={estilos.filaEjercicio}>
                <Text style={estilos.lineaDetalle}>
                  • {ej.nombre}: {ej.series}×{ej.repeticiones}
                  {ej.pesoKg > 0 ? ` (${ej.pesoKg} kg)` : ''}
                </Text>
                {tieneDrop ? <Flame color="#FF8A3D" size={12} /> : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {/* Detalle: Plan Semanal Running */}
      {propuesta.tipo === 'actualizar_plan_running' && propuesta.planRunning ? (
        <View style={estilos.bloqueDetalle}>
          <Text style={estilos.lineaDetalle}>
            • Modalidad: {obtenerEtiquetaTipoRunning(propuesta.planRunning.tipo)}
          </Text>
          {typeof propuesta.planRunning.distancia_objetivo_km === 'number' ? (
            <Text style={estilos.lineaDetalle}>
              • Distancia objetivo: {propuesta.planRunning.distancia_objetivo_km} km
            </Text>
          ) : null}
          {propuesta.planRunning.detalle ? (
            <Text style={estilos.lineaDetalle}>• Detalle: {propuesta.planRunning.detalle}</Text>
          ) : null}
        </View>
      ) : null}

      {/* Detalle: Registrar Comida */}
      {propuesta.tipo === 'registrar_comida' && propuesta.comida ? (
        <View style={estilos.filaMacros}>
          <View style={estilos.pillMacro}>
            <Text style={estilos.valorMacro}>{Math.round(propuesta.comida.calorias)}</Text>
            <Text style={estilos.labelMacro}>kcal</Text>
          </View>
          <View style={estilos.pillMacro}>
            <Text style={estilos.valorMacro}>{Math.round(propuesta.comida.carbohidratos)}g</Text>
            <Text style={estilos.labelMacro}>carbos</Text>
          </View>
          <View style={estilos.pillMacro}>
            <Text style={estilos.valorMacro}>{Math.round(propuesta.comida.proteinas)}g</Text>
            <Text style={estilos.labelMacro}>prot</Text>
          </View>
        </View>
      ) : null}

      {/* Detalle: Registrar Sensacion */}
      {propuesta.tipo === 'registrar_sensacion' && propuesta.sensacion ? (
        <View style={estilos.bloqueDetalle}>
          <Text style={estilos.lineaDetalle}>
            • Nivel: {propuesta.sensacion.nivel}/5 — {propuesta.sensacion.notas}
          </Text>
        </View>
      ) : null}

      {/* Acciones */}
      {pendiente ? (
        <View style={estilos.filaBotones}>
          <Pressable
            style={[estilos.botonAplicar, aplicando && estilos.botonDeshabilitado]}
            onPress={onAplicar}
            disabled={aplicando}>
            {aplicando ? (
              <ActivityIndicator color={coloresBase.fondoOscuro} size="small" />
            ) : (
              <Check color={coloresBase.fondoOscuro} size={16} strokeWidth={2.8} />
            )}
            <Text style={estilos.textoBotonAplicar}>
              {aplicando
                ? 'Aplicando...'
                : propuesta.tipo === 'adaptar_hoy'
                ? 'Aplicar para hoy'
                : 'Aplicar cambio'}
            </Text>
          </Pressable>

          <Pressable style={estilos.botonDescartar} onPress={onDescartar} disabled={aplicando}>
            <X color={coloresBase.textoSecundarioOscuro} size={16} />
            <Text style={estilos.textoBotonDescartar}>Descartar</Text>
          </Pressable>
        </View>
      ) : aplicada ? (
        <View style={estilos.filaEstadoFinal}>
          <View style={estilos.badgeAplicado}>
            <Check color={coloresBase.fondoOscuro} size={13} strokeWidth={3} />
            <Text style={estilos.textoBadgeAplicado}>Aplicado</Text>
          </View>

          {propuesta.tipo !== 'registrar_sensacion' && propuesta.tipo !== 'registrar_comida' ? (
            <Pressable style={estilos.botonIrA} onPress={navegarTrasAplicar}>
              <Text style={estilos.textoBotonIrA}>
                {propuesta.tipo === 'adaptar_hoy' ? 'Ver rutina de hoy' : 'Ver plan'}
              </Text>
              <ArrowRight color={coloresBase.acentoNeon} size={14} />
            </Pressable>
          ) : null}
        </View>
      ) : (
        <Text style={estilos.textoDescartado}>Propuesta descartada</Text>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    marginTop: espaciadoBase.sm,
    backgroundColor: '#11141C',
    borderRadius: radiosBase.md,
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.35)',
    padding: espaciadoBase.sm,
    gap: 6,
  },
  tarjetaAplicada: {
    borderColor: 'rgba(124,255,166,0.45)',
    backgroundColor: 'rgba(124,255,166,0.05)',
  },
  filaEtiqueta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  textoEtiqueta: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  titulo: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 15,
    fontWeight: '800',
  },
  resumen: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 13,
    lineHeight: 18,
  },
  bloqueDetalle: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#232837',
    gap: 5,
  },
  chipModo: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: 'rgba(216,255,62,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radiosBase.pill,
  },
  textoChipModo: {
    color: coloresBase.acentoNeon,
    fontSize: 11,
    fontWeight: '800',
  },
  listaEjercicios: {
    gap: 3,
  },
  subtituloDetalle: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  filaEjercicio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  lineaDetalle: {
    color: '#D4DBEE',
    fontSize: 12,
    lineHeight: 17,
    flexShrink: 1,
  },
  lineaDetalleSuave: {
    color: '#8E97B0',
    fontSize: 11,
    lineHeight: 16,
  },
  filaMacros: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  pillMacro: {
    flex: 1,
    backgroundColor: '#1B2030',
    borderRadius: radiosBase.sm,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2B3247',
  },
  valorMacro: {
    color: coloresBase.acentoNeon,
    fontSize: 15,
    fontWeight: '900',
  },
  labelMacro: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  filaBotones: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  botonAplicar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: coloresBase.acentoNeon,
    borderRadius: radiosBase.pill,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  botonDeshabilitado: {
    opacity: 0.65,
  },
  textoBotonAplicar: {
    color: coloresBase.fondoOscuro,
    fontSize: 13,
    fontWeight: '900',
  },
  botonDescartar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#1E2332',
    borderWidth: 1,
    borderColor: '#2F364A',
    borderRadius: radiosBase.pill,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  textoBotonDescartar: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 12,
    fontWeight: '700',
  },
  filaEstadoFinal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  badgeAplicado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#7CFFA6',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radiosBase.pill,
  },
  textoBadgeAplicado: {
    color: coloresBase.fondoOscuro,
    fontSize: 11,
    fontWeight: '900',
  },
  botonIrA: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  textoBotonIrA: {
    color: coloresBase.acentoNeon,
    fontSize: 12,
    fontWeight: '800',
  },
  textoDescartado: {
    marginTop: 6,
    color: '#6E768D',
    fontSize: 12,
    fontStyle: 'italic',
  },
});
