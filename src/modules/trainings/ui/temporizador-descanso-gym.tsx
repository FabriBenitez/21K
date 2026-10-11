import { Play, Pause, RotateCcw, X, Plus, Timer } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, Vibration } from 'react-native';

import { coloresBase, espaciadoBase, radiosBase, sombrasNeon } from '@/src/shared/theme/tokens-ui';

interface PropiedadesTemporizadorDescansoGym {
  tiempoInicialSegundos?: number;
  activo: boolean;
  onCerrar: () => void;
}

export function TemporizadorDescansoGym({
  tiempoInicialSegundos = 90,
  activo,
  onCerrar,
}: PropiedadesTemporizadorDescansoGym) {
  const [segundosRestantes, setSegundosRestantes] = useState(tiempoInicialSegundos);
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    if (activo) {
      setSegundosRestantes(tiempoInicialSegundos);
      setPausado(false);
    }
  }, [activo, tiempoInicialSegundos]);

  useEffect(() => {
    if (!activo || pausado) {
      return;
    }

    if (segundosRestantes <= 0) {
      Vibration.vibrate([0, 150, 100, 150]);
      return;
    }

    const timer = setInterval(() => {
      setSegundosRestantes((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          Vibration.vibrate([0, 200, 100, 200]);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [activo, pausado, segundosRestantes]);

  if (!activo) {
    return null;
  }

  const minutos = Math.floor(segundosRestantes / 60);
  const segundos = segundosRestantes % 60;
  const tiempoFormateado = `${minutos.toString().padStart(2, '0')}:${segundos.toString().padStart(2, '0')}`;
  const terminado = segundosRestantes === 0;

  const agregarSegundos = (extra: number) => {
    setSegundosRestantes((prev) => Math.max(prev + extra, 0));
  };

  return (
    <View style={[estilos.contenedor, terminado ? estilos.contenedorTerminado : sombrasNeon.glowSuave]}>
      <View style={estilos.filaPrincipal}>
        <View style={estilos.ladoIzquierdo}>
          <Timer color={terminado ? '#FF5555' : coloresBase.acentoNeon} size={20} strokeWidth={2.4} />
          <Text style={[estilos.textoTitulo, terminado && estilos.textoTerminado]}>
            {terminado ? '¡DESCANSO TERMINADO!' : 'DESCANSO'}
          </Text>
          <Text style={[estilos.textoReloj, terminado && estilos.textoRelojTerminado]}>
            {tiempoFormateado}
          </Text>
        </View>

        <View style={estilos.ladoDerecho}>
          <Pressable style={estilos.botonPill} onPress={() => agregarSegundos(30)}>
            <Plus color={coloresBase.textoPrincipalOscuro} size={14} />
            <Text style={estilos.textoBotonPill}>30s</Text>
          </Pressable>

          {!terminado && (
            <Pressable
              style={[estilos.botonCircular, pausado ? estilos.botonPausado : null]}
              onPress={() => setPausado(!pausado)}>
              {pausado ? (
                <Play color={coloresBase.fondoOscuro} size={14} fill={coloresBase.fondoOscuro} />
              ) : (
                <Pause color={coloresBase.fondoOscuro} size={14} fill={coloresBase.fondoOscuro} />
              )}
            </Pressable>
          )}

          <Pressable style={estilos.botonCerrar} onPress={onCerrar}>
            <X color={coloresBase.textoSecundarioOscuro} size={16} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: {
    backgroundColor: '#161922',
    borderWidth: 1,
    borderColor: '#2F3547',
    borderRadius: radiosBase.md,
    paddingVertical: espaciadoBase.sm,
    paddingHorizontal: espaciadoBase.md,
    marginBottom: espaciadoBase.md,
  },
  contenedorTerminado: {
    borderColor: '#FF4444',
    backgroundColor: '#261214',
  },
  filaPrincipal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ladoIzquierdo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciadoBase.xs,
  },
  textoTitulo: {
    fontSize: 12,
    fontWeight: '800',
    color: coloresBase.acentoNeon,
    letterSpacing: 0.8,
  },
  textoTerminado: {
    color: '#FF7777',
  },
  textoReloj: {
    fontSize: 18,
    fontWeight: '900',
    color: coloresBase.textoPrincipalOscuro,
    marginLeft: espaciadoBase.xs,
    fontVariant: ['tabular-nums'],
  },
  textoRelojTerminado: {
    color: '#FF6666',
  },
  ladoDerecho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciadoBase.xs,
  },
  botonPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#232736',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: radiosBase.pill,
    borderWidth: 1,
    borderColor: '#373E54',
  },
  textoBotonPill: {
    fontSize: 11,
    fontWeight: '700',
    color: coloresBase.textoPrincipalOscuro,
  },
  botonCircular: {
    width: 30,
    height: 30,
    borderRadius: radiosBase.pill,
    backgroundColor: coloresBase.acentoNeon,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonPausado: {
    backgroundColor: '#E5A93C',
  },
  botonCerrar: {
    padding: 6,
    marginLeft: 2,
  },
});
