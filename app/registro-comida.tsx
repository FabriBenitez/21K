import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { Camera, Check, Sparkles, Utensils, X } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View, TextInput } from 'react-native';

import { addFoodLog } from '@/src/modules/nutrition/data/food.api';
import { estimarCalorias, type CalorieEstimation } from '@/src/modules/nutrition/services/gemini.api';
import { coloresBase, espaciadoBase, radiosBase, sombrasNeon } from '@/src/shared/theme/tokens-ui';
import { ContenedorPantalla } from '@/src/shared/ui/contenedor-pantalla';

const MAXIMO_POR_CAMPO = 20000;

function limpiarNumero(texto: string): string {
  return texto.replace(/[^0-9.,]/g, '');
}

/** Convierte lo que se escribe en el teclado: "450,5" es 451 y "1.200" es 1200. */
function convertirAEntero(texto: string): number {
  const limpio = texto.trim();
  if (/^\d{1,3}([.,]\d{3})+$/.test(limpio)) {
    return Number(limpio.replace(/[.,]/g, ''));
  }

  const numero = Number.parseFloat(limpio.replace(',', '.'));
  return Number.isFinite(numero) ? Math.round(numero) : 0;
}

export default function RutaRegistroComida() {
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [resultado, setResultado] = useState<CalorieEstimation | null>(null);

  const [cargaManual, setCargaManual] = useState(false);
  // Si se saca otra foto mientras se analiza la anterior, solo vale la respuesta de la ultima.
  const numeroAnalisisRef = useRef(0);

  // Estados editables por si la IA se equivoca
  const [descripcionManual, setDescripcionManual] = useState('');
  const [caloriasManual, setCaloriasManual] = useState('');
  const [carbohidratosManual, setCarbohidratosManual] = useState('');
  const [proteinasManual, setProteinasManual] = useState('');

  const tomarFoto = async () => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    
    if (permissionResult.granted === false) {
      Alert.alert('Permiso denegado', 'Necesitamos acceso a la cámara para tomar fotos de tu comida.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      const { uri, base64 } = result.assets[0];

      // La camara casi siempre devuelve JPEG; se usa el tipo que informa el picker si existe.
      let mimeType = result.assets[0].mimeType ?? 'image/jpeg';
      if (!result.assets[0].mimeType && uri.endsWith('.png')) mimeType = 'image/png';
      
      setImageUri(uri);
      setResultado(null);
      setCargaManual(false);
      analizarImagen(base64, mimeType);
    }
  };

  const abrirCargaManual = () => {
    setResultado(null);
    setDescripcionManual('');
    setCaloriasManual('');
    setCarbohidratosManual('');
    setProteinasManual('');
    setCargaManual(true);
  };

  const analizarImagen = async (base64: string, mimeType: string) => {
    const numeroAnalisis = ++numeroAnalisisRef.current;
    setIsAnalyzing(true);
    try {
      const res = await estimarCalorias(base64, mimeType);
      if (numeroAnalisis !== numeroAnalisisRef.current) return;

      if (res.comida.trim().toLowerCase().startsWith('no es comida')) {
        abrirCargaManual();
        Alert.alert('No vemos comida en la foto', 'Probá con otra foto o cargá los datos a mano.');
        return;
      }

      setResultado(res);
      setDescripcionManual(res.comida);
      setCaloriasManual(res.calorias.toString());
      setCarbohidratosManual(res.carbohidratos.toString());
      setProteinasManual(res.proteinas.toString());
    } catch (error: any) {
      if (numeroAnalisis !== numeroAnalisisRef.current) return;
      abrirCargaManual();
      Alert.alert(
        'No pudimos analizar la foto',
        `${error.message || 'La IA no respondió.'} Mientras tanto podés cargar los datos a mano.`
      );
    } finally {
      if (numeroAnalisis === numeroAnalisisRef.current) {
        setIsAnalyzing(false);
      }
    }
  };

  const guardarComida = async () => {
    const descLimpia = descripcionManual.trim();
    const calLimpia = caloriasManual.trim();

    if (!descLimpia || !calLimpia) {
      Alert.alert('Datos incompletos', 'Asegúrate de ingresar un nombre y calorías válidas.');
      return;
    }

    const caloriasParseadas = convertirAEntero(calLimpia);
    const carbsParseados = convertirAEntero(carbohidratosManual);
    const protParseadas = convertirAEntero(proteinasManual);

    if (Math.max(caloriasParseadas, carbsParseados, protParseadas) > MAXIMO_POR_CAMPO) {
      Alert.alert('Valor demasiado alto', 'Revisá las calorías y los macros: hay un número demasiado grande.');
      return;
    }

    if (caloriasParseadas <= 0) {
      Alert.alert('Formato inválido', 'Las calorías deben ser un número entero mayor a 0 (ej: 500).');
      return;
    }

    setIsSaving(true);
    try {
      await addFoodLog(descLimpia, caloriasParseadas, carbsParseados, protParseadas);
      Alert.alert('¡Guardado!', 'Tu comida ha sido registrada.', [
        { text: 'OK', onPress: () => router.back() }
      ]);
    } catch (error: any) {
      Alert.alert('Error al guardar', error.message || 'Hubo un problema guardando tu registro.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ContenedorPantalla modo="oscuro" desplazable estiloContenido={estilos.contenido}>
      <Pressable style={estilos.botonCerrar} onPress={() => router.back()}>
        <X color={coloresBase.textoPrincipalOscuro} size={28} strokeWidth={2.4} />
      </Pressable>

      <View style={estilos.encabezado}>
        <Text style={estilos.titulo}>
          Registrar <Text style={estilos.tituloAcento}>comida</Text>
        </Text>
        <Text style={estilos.subtitulo}>Toma una foto y calcularemos las calorías con IA</Text>
      </View>

      {!imageUri ? (
        <Pressable style={estilos.tarjetaCamara} onPress={tomarFoto}>
          <View style={estilos.circuloIconoCamara}>
            <Camera color={coloresBase.fondoOscuro} size={48} strokeWidth={2.4} />
          </View>
          <Text style={estilos.textoTomarFoto}>ABRIR CÁMARA</Text>
        </Pressable>
      ) : (
        <View style={estilos.contenedorImagen}>
          <Image source={{ uri: imageUri }} style={estilos.imagenPreview} />
          <Pressable style={estilos.botonReintentar} onPress={tomarFoto}>
            <Text style={estilos.textoReintentar}>Tomar otra foto</Text>
          </Pressable>
        </View>
      )}

      {!imageUri && !cargaManual ? (
        <Pressable style={estilos.botonCargaManual} onPress={abrirCargaManual}>
          <Text style={estilos.textoReintentar}>Cargar a mano, sin foto</Text>
        </Pressable>
      ) : null}

      {isAnalyzing && (
        <View style={estilos.contenedorAnalizando}>
          <ActivityIndicator color={coloresBase.acentoNeon} size="large" />
          <Text style={estilos.textoAnalizando}>Analizando plato con Coach IA...</Text>
        </View>
      )}

      {(resultado || cargaManual) && !isAnalyzing && (
        <View style={estilos.tarjetaResultado}>
          <View style={estilos.encabezadoResultado}>
            <Utensils color={coloresBase.acentoNeon} size={24} />
            <Text style={estilos.tituloResultado}>{resultado ? 'Resultado IA' : 'Cargar a mano'}</Text>
          </View>

          {resultado?.notaCoach ? (
            <View style={estilos.cajaNotaCoach}>
              <Sparkles color={coloresBase.acentoNeon} size={16} />
              <Text style={estilos.textoNotaCoach}>{resultado.notaCoach}</Text>
            </View>
          ) : null}

          {resultado?.ingredientes && resultado.ingredientes.length > 0 ? (
            <Text style={estilos.textoIngredientes}>
              Detectado: {resultado.ingredientes.join(', ')}
            </Text>
          ) : null}
          
          <Text style={estilos.labelInput}>{resultado ? 'Comida detectada' : 'Comida'}</Text>
          <TextInput
            style={estilos.input}
            value={descripcionManual}
            onChangeText={setDescripcionManual}
            placeholderTextColor={coloresBase.textoSecundarioOscuro}
          />
          
          <Text style={estilos.labelInput}>Calorías (kcal)</Text>
          <TextInput
            style={estilos.input}
            value={caloriasManual}
            onChangeText={(valor) => setCaloriasManual(limpiarNumero(valor))}
            keyboardType="numeric"
            placeholderTextColor={coloresBase.textoSecundarioOscuro}
          />

          <View style={estilos.filaMacros}>
            <View style={estilos.columnaMacro}>
              <Text style={estilos.labelInput}>Carbohidratos (g)</Text>
              <TextInput
                style={estilos.input}
                value={carbohidratosManual}
                onChangeText={(valor) => setCarbohidratosManual(limpiarNumero(valor))}
                keyboardType="numeric"
                placeholderTextColor={coloresBase.textoSecundarioOscuro}
              />
            </View>
            <View style={estilos.columnaMacro}>
              <Text style={estilos.labelInput}>Proteínas (g)</Text>
              <TextInput
                style={estilos.input}
                value={proteinasManual}
                onChangeText={(valor) => setProteinasManual(limpiarNumero(valor))}
                keyboardType="numeric"
                placeholderTextColor={coloresBase.textoSecundarioOscuro}
              />
            </View>
          </View>

          <Pressable 
            style={[estilos.botonGuardar, isSaving && estilos.botonGuardarDeshabilitado]} 
            onPress={guardarComida}
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator color={coloresBase.fondoOscuro} size="small" />
            ) : (
              <Check color={coloresBase.fondoOscuro} size={28} strokeWidth={3} />
            )}
            <Text style={estilos.textoBotonGuardar}>
              {isSaving ? 'GUARDANDO...' : 'GUARDAR EN MI DIARIO'}
            </Text>
          </Pressable>

          {resultado ? (
            <Pressable
              style={estilos.botonConsultarCoach}
              onPress={() =>
                router.push({
                  pathname: '/coach-ia',
                  params: {
                    promptInicial: `Analice esta comida: ${descripcionManual || resultado.comida} (${caloriasManual || resultado.calorias} kcal, ${carbohidratosManual || resultado.carbohidratos}g carbos, ${proteinasManual || resultado.proteinas}g proteina). Como la ves para mi entrenamiento de hoy o que podria reemplazar?`,
                  },
                })
              }>
              <Sparkles color={coloresBase.acentoNeon} size={16} />
              <Text style={estilos.textoConsultarCoach}>Preguntar reemplazos al Coach IA</Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </ContenedorPantalla>
  );
}

const estilos = StyleSheet.create({
  contenido: {
    paddingBottom: 140,
    minHeight: '100%',
  },
  botonCerrar: {
    width: 56,
    height: 56,
    borderRadius: radiosBase.pill,
    backgroundColor: '#171A22',
    borderWidth: 1,
    borderColor: '#2B3040',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  encabezado: {
    marginTop: espaciadoBase.lg,
    marginBottom: espaciadoBase.xl,
  },
  titulo: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 56 / 2,
    fontWeight: '800',
  },
  tituloAcento: {
    color: coloresBase.acentoNeon,
  },
  subtitulo: {
    marginTop: espaciadoBase.xs,
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 34 / 2,
  },
  tarjetaCamara: {
    borderRadius: 34,
    borderWidth: 1.6,
    borderColor: 'rgba(216,255,62,0.6)',
    backgroundColor: 'rgba(216,255,62,0.15)',
    minHeight: 280,
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaciadoBase.lg,
    padding: espaciadoBase.xl,
    ...sombrasNeon.glowSuave,
  },
  circuloIconoCamara: {
    width: 100,
    height: 100,
    borderRadius: radiosBase.pill,
    backgroundColor: coloresBase.acentoNeon,
    alignItems: 'center',
    justifyContent: 'center',
    ...sombrasNeon.glowFuerte,
  },
  textoTomarFoto: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1,
  },
  contenedorImagen: {
    alignItems: 'center',
    gap: espaciadoBase.md,
  },
  imagenPreview: {
    width: '100%',
    height: 300,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#2B3040',
  },
  botonCargaManual: {
    alignSelf: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
    marginTop: espaciadoBase.md,
    borderRadius: radiosBase.pill,
    backgroundColor: '#1E2330',
    borderWidth: 1,
    borderColor: '#2D3448',
  },
  botonReintentar: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: radiosBase.pill,
    backgroundColor: '#1E2330',
    borderWidth: 1,
    borderColor: '#2D3448',
  },
  textoReintentar: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 16,
    fontWeight: '600',
  },
  contenedorAnalizando: {
    marginTop: espaciadoBase.xl,
    alignItems: 'center',
    gap: espaciadoBase.md,
  },
  textoAnalizando: {
    color: coloresBase.acentoNeon,
    fontSize: 18,
    fontWeight: '700',
  },
  tarjetaResultado: {
    marginTop: espaciadoBase.xl,
    backgroundColor: '#171922',
    borderRadius: radiosBase.lg,
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.3)',
    padding: espaciadoBase.lg,
    gap: espaciadoBase.sm,
  },
  encabezadoResultado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: espaciadoBase.md,
  },
  tituloResultado: {
    color: coloresBase.acentoNeon,
    fontSize: 22,
    fontWeight: '800',
  },
  labelInput: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
  },
  input: {
    backgroundColor: '#1E2330',
    borderWidth: 1,
    borderColor: '#2D3448',
    borderRadius: radiosBase.md,
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 18,
    fontWeight: '700',
    padding: 16,
  },
  botonGuardar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: coloresBase.acentoNeon,
    borderRadius: radiosBase.pill,
    paddingVertical: 16,
    marginTop: espaciadoBase.lg,
    gap: 12,
    ...sombrasNeon.glowSuave,
  },
  filaMacros: {
    flexDirection: 'row',
    gap: espaciadoBase.md,
    marginTop: espaciadoBase.sm,
  },
  columnaMacro: {
    flex: 1,
  },
  botonGuardarDeshabilitado: {
    opacity: 0.7,
  },
  textoBotonGuardar: {
    color: coloresBase.fondoOscuro,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  cajaNotaCoach: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(216,255,62,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.28)',
    borderRadius: radiosBase.md,
    padding: espaciadoBase.sm,
    marginBottom: 4,
  },
  textoNotaCoach: {
    flex: 1,
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 13,
    lineHeight: 19,
  },
  textoIngredientes: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 4,
  },
  botonConsultarCoach: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: radiosBase.pill,
    backgroundColor: '#1E2330',
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.35)',
    marginTop: espaciadoBase.xs,
  },
  textoConsultarCoach: {
    color: coloresBase.acentoNeon,
    fontSize: 13,
    fontWeight: '700',
  },
});
