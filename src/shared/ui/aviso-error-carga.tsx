import { WifiOff } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { coloresBase, espaciadoBase, radiosBase } from '@/src/shared/theme/tokens-ui';

interface PropiedadesAvisoErrorCarga {
  onReintentar: () => void;
}

export function AvisoErrorCarga({ onReintentar }: PropiedadesAvisoErrorCarga) {
  return (
    <View style={estilos.contenedor}>
      <WifiOff color="#FF8A8A" size={20} />
      <Text style={estilos.texto}>
        No se pudieron actualizar tus datos. Revisa tu conexion: tus registros siguen guardados.
      </Text>
      <Pressable style={estilos.boton} onPress={onReintentar}>
        <Text style={estilos.textoBoton}>Reintentar</Text>
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciadoBase.sm,
    padding: espaciadoBase.md,
    borderRadius: radiosBase.md,
    borderWidth: 1,
    borderColor: '#5A2A30',
    backgroundColor: '#261214',
  },
  texto: {
    flex: 1,
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 13,
    lineHeight: 18,
  },
  boton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radiosBase.pill,
    backgroundColor: '#3A1C20',
  },
  textoBoton: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 13,
    fontWeight: '700',
  },
});
