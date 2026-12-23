import { Play, Pause, X, Plus, Timer } from 'lucide-react-native';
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
  // Se guarda la hora de fin en vez de contar ticks: con el celular bloqueado los ticks se frenan.
  // La pantalla monta un temporizador nuevo (prop key) cada vez que se completa una serie.
  const [finMs, setFinMs] = useState(() => Date.now() + tiempoInicialSegundos * 1000);
  const [segundosRestantes, setSegundosRestantes] = useState(tiempoInicialSegundos);
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    if (!activo || pausado) {
      return;
    }

    const timer = setInterval(() => {
      const restantes = Math.max(Math.ceil((finMs - Date.now()) / 1000), 0);
      setSegundosRestantes(restantes);
      if (restantes === 0) {
        clearInterval(timer);
        Vibration.vibrate([0, 200, 100, 200]);
      }
    }, 250);

    return () => clearInterval(timer);
  }, [activo, finMs, pausado]);

  if (!activo) {
    return null;
  }

  const minutos = Math.floor(segundosRestantes / 60);
  const segundos = segundosRestantes % 60;
  const tiempoFormateado = `${minutos.toString().padStart(2, '0')}:${segundos.toString().padStart(2, '0')}`;
  const terminado = segundosRestantes === 0;

  const agregarSegundos = (extra: number) => {
    const nuevos = Math.max(segundosRestantes + extra, 0);
    setSegundosRestantes(nuevos);
    setFinMs(Date.now() + nuevos * 1000);
  };

  const alternarPausa = () => {
    if (pausado) {
      setFinMs(Date.now() + segundosRestantes * 1000);
    }
    setPausado(!pausado);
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
              onPress={alternarPausa}>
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
