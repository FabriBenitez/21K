import { Check, ChevronDown, ChevronUp, Flame, Plus, Sparkles, Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';

import { type TipoSerieGym } from '@/src/modules/trainings/domain/tipos-entrenamiento';
import { coloresBase, espaciadoBase, radiosBase, sombrasNeon } from '@/src/shared/theme/tokens-ui';

export interface BajadaDropEditable {
  id: string;
  pesoKg: string;
  repeticiones: string;
}

export interface SerieEditable {
  id: string;
  numeroSerie: number;
  tipo: TipoSerieGym;
  pesoKg: string;
  repeticiones: string;
  completada: boolean;
  bajadasDrop?: BajadaDropEditable[];
}

export interface EjercicioEditableCompleto {
  idLocal: string;
  nombre: string;
  notas: string;
  series: SerieEditable[];
}

interface PropiedadesTarjetaEjercicioGym {
  ejercicio: EjercicioEditableCompleto;
  indice: number;
  puedeEliminar: boolean;
  onActualizarNombre: (nombre: string) => void;
  onActualizarNotas: (notas: string) => void;
  onEliminarEjercicio: () => void;
  onActualizarSerie: (serieId: string, campo: keyof SerieEditable, valor: any) => void;
  onAgregarSerie: () => void;
  onEliminarSerie: (serieId: string) => void;
  onAgregarBajadaDrop: (serieId: string) => void;
  onActualizarBajadaDrop: (serieId: string, bajadaId: string, campo: 'pesoKg' | 'repeticiones', valor: string) => void;
  onEliminarBajadaDrop: (serieId: string, bajadaId: string) => void;
  onCompletarSerie: (serieId: string, completada: boolean) => void;
}

const sugerenciasEjercicios = [
  'Sentadilla con barra',
  'Peso muerto rumano',
  'Zancadas',
  'Prensa 45°',
  'Elevación de gemelos',
  'Hip thrust',
  'Plancha frontal',
  'Press de banca',
  'Dominadas',
];

export function TarjetaEjercicioGym({
  ejercicio,
  indice,
  puedeEliminar,
  onActualizarNombre,
  onActualizarNotas,
  onEliminarEjercicio,
  onActualizarSerie,
  onAgregarSerie,
  onEliminarSerie,
  onAgregarBajadaDrop,
  onActualizarBajadaDrop,
  onEliminarBajadaDrop,
  onCompletarSerie,
}: PropiedadesTarjetaEjercicioGym) {
  const [mostrarNotas, setMostrarNotas] = useState(Boolean(ejercicio.notas.trim()));
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false);
  const [serieActivaId, setSerieActivaId] = useState<string | null>(null);

  const toggleTipoSerie = (serie: SerieEditable) => {
    let siguienteTipo: TipoSerieGym = 'normal';
    if (serie.tipo === 'normal') {
      siguienteTipo = 'drop_set';
    } else if (serie.tipo === 'drop_set') {
      siguienteTipo = 'calentamiento';
    } else {
      siguienteTipo = 'normal';
    }

    onActualizarSerie(serie.id, 'tipo', siguienteTipo);

    // Si se activa drop set y no tiene bajadas, crear la primera bajada sugerida (-25% del peso)
    if (siguienteTipo === 'drop_set' && (!serie.bajadasDrop || serie.bajadasDrop.length === 0)) {
      onAgregarBajadaDrop(serie.id);
    }
  };

  const ajustarPesoSerie = (serie: SerieEditable, deltaKg: number) => {
    const pesoActual = Number.parseFloat((serie.pesoKg || '0').replace(',', '.')) || 0;
    const nuevoPeso = Math.max(0, Math.round((pesoActual + deltaKg) * 10) / 10);
    onActualizarSerie(serie.id, 'pesoKg', nuevoPeso > 0 ? nuevoPeso.toString() : '');
  };

  const alternarCheck = (serie: SerieEditable) => {
    const nuevoEstado = !serie.completada;
    Vibration.vibrate(25);
    onCompletarSerie(serie.id, nuevoEstado);
  };

  return (
    <View style={estilos.tarjeta}>
      {/* Cabecera del ejercicio */}
      <View style={estilos.cabecera}>
        <View style={estilos.filaTitulo}>
          <Text style={estilos.numeroEjercicio}>{`#${indice + 1}`}</Text>
          <TextInput
            value={ejercicio.nombre}
            onChangeText={(texto) => {
              onActualizarNombre(texto);
              setMostrarSugerencias(texto.length > 0 && texto.length < 5);
            }}
            onFocus={() => setMostrarSugerencias(true)}
            placeholder="Nombre del ejercicio (ej: Sentadilla)"
            placeholderTextColor="#5F667A"
            style={estilos.inputNombre}
          />
        </View>

        {puedeEliminar && (
          <Pressable style={estilos.botonEliminar} onPress={onEliminarEjercicio}>
            <Trash2 color="#FF6666" size={18} strokeWidth={2.2} />
          </Pressable>
        )}
      </View>

      {/* Sugerencias rápidas de ejercicios */}
      {mostrarSugerencias && (
        <View style={estilos.bloqueSugerencias}>
          <View style={estilos.filaSugerenciasTitulo}>
            <Sparkles color={coloresBase.acentoNeon} size={14} />
            <Text style={estilos.textoSugerenciasTitulo}>Sugerencias para 21K:</Text>
            <Pressable onPress={() => setMostrarSugerencias(false)} style={estilos.botonCerrarSugerencias}>
              <X color="#68718A" size={14} />
            </Pressable>
          </View>
          <View style={estilos.contenedorChips}>
            {sugerenciasEjercicios.map((nombreSug) => (
              <Pressable
                key={nombreSug}
                style={estilos.chipSugerencia}
                onPress={() => {
                  onActualizarNombre(nombreSug);
                  setMostrarSugerencias(false);
                }}>
                <Text style={estilos.textoChipSugerencia}>{nombreSug}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {/* Tabla de Series */}
      <View style={estilos.tablaSeries}>
        <View style={estilos.filaEncabezados}>
          <Text style={[estilos.textoEncabezado, { width: 34, textAlign: 'center' }]}>SET</Text>
          <Text style={[estilos.textoEncabezado, { width: 84 }]}>TIPO</Text>
          <Text style={[estilos.textoEncabezado, { flex: 1, textAlign: 'center' }]}>PESO KG</Text>
          <Text style={[estilos.textoEncabezado, { flex: 1, textAlign: 'center' }]}>REPS</Text>
          <Text style={[estilos.textoEncabezado, { width: 44, textAlign: 'center' }]}>✓</Text>
          <View style={{ width: 28 }} />
        </View>

        {ejercicio.series.map((serie, idxSerie) => {
          const esDrop = serie.tipo === 'drop_set';
          const esCalentamiento = serie.tipo === 'calentamiento';
          const estaActiva = serieActivaId === serie.id;

          return (
            <View key={serie.id} style={estilos.bloqueSerie}>
              <View
                style={[
                  estilos.filaSerie,
                  serie.completada && estilos.filaSerieCompletada,
                  esDrop && estilos.filaSerieDrop,
                ]}>
                {/* Número de Serie */}
                <View style={estilos.celdaNumero}>
                  <Text style={[estilos.textoNumeroSerie, serie.completada && estilos.textoCompletado]}>
                    {idxSerie + 1}
                  </Text>
                </View>

                {/* Tipo de Serie (Normal / Drop / Calentamiento) */}
                <Pressable
                  style={[
                    estilos.badgeTipo,
                    esDrop && estilos.badgeTipoDrop,
                    esCalentamiento && estilos.badgeTipoCalentamiento,
                  ]}
                  onPress={() => toggleTipoSerie(serie)}>
                  {esDrop && <Flame color="#FF8A3D" size={12} strokeWidth={2.6} />}
                  <Text
                    style={[
                      estilos.textoBadgeTipo,
                      esDrop && estilos.textoBadgeTipoDrop,
                      esCalentamiento && estilos.textoBadgeTipoCalentamiento,
                    ]}>
                    {esDrop ? 'Drop' : esCalentamiento ? 'Warm' : 'Normal'}
                  </Text>
                </Pressable>

                {/* Peso Kg */}
                <View style={estilos.celdaInput}>
                  <TextInput
                    value={serie.pesoKg}
                    onChangeText={(val) =>
                      onActualizarSerie(
                        serie.id,
                        'pesoKg',
                        val.replace(/[^0-9.,]/g, '').replace(',', '.')
                      )
                    }
                    onFocus={() => setSerieActivaId(serie.id)}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor="#5F667A"
                    style={[estilos.inputCelda, serie.completada && estilos.inputCeldaCompletada]}
                  />
                </View>

                {/* Reps */}
                <View style={estilos.celdaInput}>
                  <TextInput
                    value={serie.repeticiones}
                    onChangeText={(val) =>
                      onActualizarSerie(serie.id, 'repeticiones', val.replace(/[^0-9]/g, ''))
                    }
                    onFocus={() => setSerieActivaId(serie.id)}
                    keyboardType="number-pad"
                    placeholder="0"
                    placeholderTextColor="#5F667A"
                    style={[estilos.inputCelda, serie.completada && estilos.inputCeldaCompletada]}
                  />
                </View>

                {/* Check Button */}
                <Pressable
                  style={[estilos.botonCheck, serie.completada && estilos.botonCheckActivo]}
                  onPress={() => alternarCheck(serie)}>
                  <Check
                    color={serie.completada ? coloresBase.fondoOscuro : '#616982'}
                    size={16}
                    strokeWidth={2.8}
                  />
                </Pressable>

                {/* Eliminar Serie */}
                {ejercicio.series.length > 1 ? (
                  <Pressable style={estilos.botonQuitarSerie} onPress={() => onEliminarSerie(serie.id)}>
                    <Trash2 color="#5A6178" size={14} />
                  </Pressable>
                ) : (
                  <View style={{ width: 28 }} />
                )}
              </View>

              {/* Botones de ajuste rápido de peso si la serie está enfocada */}
              {estaActiva && !serie.completada && (
                <View style={estilos.filaSteppers}>
                  <Pressable style={estilos.botonStepper} onPress={() => ajustarPesoSerie(serie, -2.5)}>
                    <Text style={estilos.textoStepper}>-2.5 kg</Text>
                  </Pressable>
                  <Pressable style={estilos.botonStepper} onPress={() => ajustarPesoSerie(serie, 2.5)}>
                    <Text style={estilos.textoStepper}>+2.5 kg</Text>
                  </Pressable>
                  <Pressable style={estilos.botonStepper} onPress={() => ajustarPesoSerie(serie, 5)}>
                    <Text style={estilos.textoStepper}>+5 kg</Text>
                  </Pressable>
                </View>
              )}

              {/* VISTA DE DROP SET (Bajadas encadenadas) */}
              {esDrop && (
                <View style={estilos.contenedorBajadas}>
                  {(serie.bajadasDrop ?? []).map((bajada, idxBajada) => (
                    <View key={bajada.id} style={estilos.filaBajada}>
                      <View style={estilos.etiquetaBajada}>
                        <Text style={estilos.textoEtiquetaBajada}>{`↳ Drop ${idxBajada + 1}:`}</Text>
                      </View>

                      <View style={estilos.celdaInputBajada}>
                        <TextInput
                          value={bajada.pesoKg}
                          onChangeText={(val) =>
                            onActualizarBajadaDrop(
                              serie.id,
                              bajada.id,
                              'pesoKg',
                              val.replace(/[^0-9.,]/g, '').replace(',', '.')
                            )
                          }
                          keyboardType="decimal-pad"
                          placeholder="Kg"
                          placeholderTextColor="#5F667A"
                          style={estilos.inputBajada}
                        />
                      </View>

                      <Text style={estilos.textoPor}>×</Text>

                      <View style={estilos.celdaInputBajada}>
                        <TextInput
                          value={bajada.repeticiones}
                          onChangeText={(val) =>
                            onActualizarBajadaDrop(
                              serie.id,
                              bajada.id,
                              'repeticiones',
                              val.replace(/[^0-9]/g, '')
                            )
                          }
                          keyboardType="number-pad"
                          placeholder="Reps"
                          placeholderTextColor="#5F667A"
                          style={estilos.inputBajada}
                        />
                      </View>

                      <Pressable
                        style={estilos.botonQuitarBajada}
                        onPress={() => onEliminarBajadaDrop(serie.id, bajada.id)}>
                        <X color="#FF6666" size={14} />
                      </Pressable>
                    </View>
                  ))}

                  <Pressable
                    style={estilos.botonAgregarBajada}
                    onPress={() => onAgregarBajadaDrop(serie.id)}>
                    <Plus color="#FF8A3D" size={14} />
                    <Text style={estilos.textoAgregarBajada}>+ Otra bajada</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
      </View>

      {/* Botones inferiores de la tarjeta */}
      <View style={estilos.filaAccionesInferiores}>
        <Pressable style={estilos.botonAgregarSerie} onPress={onAgregarSerie}>
          <Plus color={coloresBase.acentoNeon} size={16} strokeWidth={2.4} />
          <Text style={estilos.textoAgregarSerie}>Agregar Serie</Text>
        </Pressable>

        <Pressable
          style={estilos.botonAlternarNotas}
          onPress={() => setMostrarNotas(!mostrarNotas)}>
          <Text style={estilos.textoAlternarNotas}>
            {mostrarNotas ? 'Ocultar notas' : '+ Notas'}
          </Text>
          {mostrarNotas ? (
            <ChevronUp color={coloresBase.textoSecundarioOscuro} size={14} />
          ) : (
            <ChevronDown color={coloresBase.textoSecundarioOscuro} size={14} />
          )}
        </Pressable>
      </View>

      {/* Campo de notas del ejercicio */}
      {mostrarNotas && (
        <TextInput
          value={ejercicio.notas}
          onChangeText={onActualizarNotas}
          placeholder="Notas de este ejercicio (ej: descanso 2 min, tempo 3-0-1)"
          placeholderTextColor="#5F667A"
          style={estilos.inputNotas}
          multiline
        />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    backgroundColor: '#161922',
    borderRadius: radiosBase.md,
    borderWidth: 1,
    borderColor: '#262B3A',
    padding: espaciadoBase.md,
    marginBottom: espaciadoBase.md,
  },
  cabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: espaciadoBase.sm,
  },
  filaTitulo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciadoBase.xs,
  },
  numeroEjercicio: {
    fontSize: 16,
    fontWeight: '900',
    color: coloresBase.acentoNeon,
  },
  inputNombre: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: coloresBase.textoPrincipalOscuro,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radiosBase.sm,
    backgroundColor: '#1E2230',
  },
  botonEliminar: {
    padding: 6,
    marginLeft: espaciadoBase.xs,
  },
  bloqueSugerencias: {
    backgroundColor: '#1C202C',
    borderRadius: radiosBase.sm,
    padding: espaciadoBase.sm,
    marginBottom: espaciadoBase.sm,
    borderWidth: 1,
    borderColor: '#2B3245',
  },
  filaSugerenciasTitulo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  textoSugerenciasTitulo: {
    fontSize: 11,
    fontWeight: '700',
    color: coloresBase.acentoNeon,
    flex: 1,
  },
  botonCerrarSugerencias: {
    padding: 2,
  },
  contenedorChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chipSugerencia: {
    backgroundColor: '#272E40',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radiosBase.pill,
  },
  textoChipSugerencia: {
    fontSize: 11,
    color: coloresBase.textoPrincipalOscuro,
  },
  tablaSeries: {
    marginVertical: espaciadoBase.xs,
  },
  filaEncabezados: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#252A38',
    marginBottom: 4,
  },
  textoEncabezado: {
    fontSize: 10,
    fontWeight: '800',
    color: '#656D84',
    letterSpacing: 0.5,
  },
  bloqueSerie: {
    marginBottom: 4,
  },
  filaSerie: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1E29',
    borderRadius: radiosBase.sm,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  filaSerieCompletada: {
    backgroundColor: 'rgba(216, 255, 62, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(216, 255, 62, 0.35)',
  },
  filaSerieDrop: {
    borderColor: 'rgba(255, 138, 61, 0.4)',
    borderWidth: 1,
  },
  celdaNumero: {
    width: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoNumeroSerie: {
    fontSize: 13,
    fontWeight: '800',
    color: '#8A93AA',
  },
  textoCompletado: {
    color: coloresBase.acentoNeon,
  },
  badgeTipo: {
    width: 84,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#272C3D',
    paddingVertical: 5,
    borderRadius: radiosBase.pill,
    gap: 3,
  },
  badgeTipoDrop: {
    backgroundColor: 'rgba(255, 138, 61, 0.2)',
    borderWidth: 1,
    borderColor: '#FF8A3D',
  },
  badgeTipoCalentamiento: {
    backgroundColor: 'rgba(110, 181, 255, 0.15)',
    borderWidth: 1,
    borderColor: '#6EB5FF',
  },
  textoBadgeTipo: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A5AFC8',
  },
  textoBadgeTipoDrop: {
    color: '#FFA15E',
  },
  textoBadgeTipoCalentamiento: {
    color: '#8DC4FF',
  },
  celdaInput: {
    flex: 1,
    marginHorizontal: 3,
  },
  inputCelda: {
    backgroundColor: '#232838',
    borderRadius: radiosBase.sm,
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    paddingVertical: 6,
    fontVariant: ['tabular-nums'],
  },
  inputCeldaCompletada: {
    backgroundColor: 'rgba(216, 255, 62, 0.15)',
    color: coloresBase.acentoNeon,
  },
  botonCheck: {
    width: 36,
    height: 36,
    borderRadius: radiosBase.pill,
    backgroundColor: '#262B3A',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
  botonCheckActivo: {
    backgroundColor: coloresBase.acentoNeon,
  },
  botonQuitarSerie: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filaSteppers: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
    marginBottom: 4,
  },
  botonStepper: {
    backgroundColor: '#282F42',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: radiosBase.pill,
    borderWidth: 1,
    borderColor: '#39425A',
  },
  textoStepper: {
    fontSize: 10,
    fontWeight: '700',
    color: coloresBase.acentoNeon,
  },
  contenedorBajadas: {
    backgroundColor: 'rgba(255, 138, 61, 0.05)',
    borderLeftWidth: 3,
    borderLeftColor: '#FF8A3D',
    borderRadius: radiosBase.sm,
    paddingLeft: 8,
    paddingVertical: 6,
    marginTop: 3,
  },
  filaBajada: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  etiquetaBajada: {
    width: 76,
  },
  textoEtiquetaBajada: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FF9955',
  },
  celdaInputBajada: {
    width: 65,
  },
  inputBajada: {
    backgroundColor: '#262124',
    borderWidth: 1,
    borderColor: '#4A3337',
    borderRadius: radiosBase.sm,
    color: '#FFA15E',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    paddingVertical: 4,
  },
  textoPor: {
    fontSize: 12,
    fontWeight: '800',
    color: '#8A93AA',
  },
  botonQuitarBajada: {
    padding: 4,
  },
  botonAgregarBajada: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 2,
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  textoAgregarBajada: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FF8A3D',
  },
  filaAccionesInferiores: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: espaciadoBase.sm,
    paddingTop: espaciadoBase.xs,
    borderTopWidth: 1,
    borderTopColor: '#252A38',
  },
  botonAgregarSerie: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#212736',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: radiosBase.pill,
    borderWidth: 1,
    borderColor: '#31394F',
  },
  textoAgregarSerie: {
    fontSize: 12,
    fontWeight: '700',
    color: coloresBase.acentoNeon,
  },
  botonAlternarNotas: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 6,
  },
  textoAlternarNotas: {
    fontSize: 12,
    color: coloresBase.textoSecundarioOscuro,
  },
  inputNotas: {
    backgroundColor: '#1E2230',
    borderRadius: radiosBase.sm,
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 12,
    padding: espaciadoBase.sm,
    marginTop: espaciadoBase.xs,
  },
});
