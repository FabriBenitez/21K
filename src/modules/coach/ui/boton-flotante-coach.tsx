import { router } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { Pressable, StyleSheet, Text } from 'react-native';

import { coloresBase, radiosBase, sombrasNeon } from '@/src/shared/theme/tokens-ui';

export function BotonFlotanteCoach() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Abrir Coach IA 21K"
      onPress={() => router.push('/coach-ia')}
      style={({ pressed }) => [
        estilos.boton,
        sombrasNeon.glowSuave,
        pressed && estilos.botonPresionado,
      ]}>
      <Sparkles color={coloresBase.fondoOscuro} size={18} strokeWidth={2.6} />
      <Text style={estilos.texto}>Coach</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  boton: {
    position: 'absolute',
    right: 18,
    bottom: 98,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: coloresBase.acentoNeon,
    borderRadius: radiosBase.pill,
    paddingVertical: 11,
    paddingHorizontal: 15,
    borderWidth: 1.5,
    borderColor: '#050608',
    zIndex: 50,
  },
  botonPresionado: {
    opacity: 0.85,
    transform: [{ scale: 0.96 }],
  },
  texto: {
    color: coloresBase.fondoOscuro,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
});
