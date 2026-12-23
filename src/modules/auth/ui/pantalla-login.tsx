import { Link, router } from 'expo-router';
import { Mail, Shield } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { rutasApp } from '@/src/shared/navigation/rutas-app';
import { useEstadoApp } from '@/src/shared/state/contexto-app';
import { BotonPrincipal } from '@/src/shared/ui/boton-principal';
import { CampoFormulario } from '@/src/shared/ui/campo-formulario';
import { ContenedorPantalla } from '@/src/shared/ui/contenedor-pantalla';
import { SeparadorSocial } from '@/src/shared/ui/separador-social';
import { coloresBase, espaciadoBase, radiosBase, sombrasNeon } from '@/src/shared/theme/tokens-ui';

export function PantallaLogin() {
  const [correoElectronico, setCorreoElectronico] = useState('');
  const [clave, setClave] = useState('');
  const [enviando, setEnviando] = useState(false);
  const { iniciarSesion, iniciarSesionGoogle } = useEstadoApp();

  const iniciarSesionCuenta = async () => {
    if (enviando) {
      return;
    }

    if (!correoElectronico.trim() || !clave.trim()) {
      Alert.alert('Campos incompletos', 'Ingresa correo y contrasena para continuar.');
      return;
    }

    setEnviando(true);
    const resultado = await iniciarSesion(correoElectronico, clave);
    setEnviando(false);

    if (!resultado.ok) {
      Alert.alert('No pudimos iniciar sesion', resultado.mensaje ?? 'Intentalo nuevamente.');
      return;
    }

    router.replace(rutasApp.tabs.raiz);
  };

  const continuarConGoogle = async () => {
    const resultado = await iniciarSesionGoogle();
    if (!resultado.ok) {
      Alert.alert('No pudimos entrar con Google', resultado.mensaje ?? 'Intentalo nuevamente.');
    }
  };

  return (
    <ContenedorPantalla modo="oscuro" desplazable estiloContenido={estilos.contenido}>
      <View style={estilos.iconoMarca}>
        <Image
          source={require('../../../../assets/images/logo-21k.png')}
          style={estilos.logoMarcaImagen}
          resizeMode="contain"
        />
      </View>

      <View style={estilos.encabezado}>
        <Text style={estilos.titulo}>
          Bienvenido <Text style={estilos.tituloAcento}>de nuevo.</Text>
        </Text>
        <Text style={estilos.subtitulo}>Inicia sesion para continuar tu camino al 21K.</Text>
      </View>

      <View style={estilos.formulario}>
        <CampoFormulario
          etiqueta="Correo electronico"
          placeholder="nombre@ejemplo.com"
          valor={correoElectronico}
          onChangeText={setCorreoElectronico}
          icono={Mail}
          teclado="email-address"
        />
        <CampoFormulario
          etiqueta="Contrasena"
          textoDerechaEtiqueta="OLVIDASTE?"
          onPressTextoDerechaEtiqueta={() => router.push(rutasApp.auth.recuperarClave)}
          placeholder="......"
          valor={clave}
          onChangeText={setClave}
          icono={Shield}
          esClave
        />
      </View>

      <BotonPrincipal
        titulo={enviando ? 'Ingresando...' : 'Iniciar sesion'}
        onPress={iniciarSesionCuenta}
        cargando={enviando}
        deshabilitado={enviando}
      />

      <SeparadorSocial texto="O CONTINUAR CON" />

      <View style={estilos.redes}>
        <Pressable style={estilos.botonRed} onPress={continuarConGoogle}>
          <Text style={estilos.textoRed}>Google</Text>
        </Pressable>
        <Pressable
          style={estilos.botonRed}
          onPress={() => Alert.alert('Proximamente', 'El ingreso con Apple todavia no esta disponible.')}>
          <Text style={estilos.textoRed}>Apple</Text>
        </Pressable>
      </View>

      <View style={estilos.pie}>
        <Text style={estilos.textoPie}>No tienes cuenta?</Text>
        <Link href={rutasApp.auth.registro} style={estilos.enlacePie}>
          Registrate
        </Link>
      </View>
    </ContenedorPantalla>
  );
}

const estilos = StyleSheet.create({
  contenido: {
    paddingTop: espaciadoBase.xxl,
    justifyContent: 'center',
    minHeight: '100%',
  },
  iconoMarca: {
    width: '100%',
    minHeight: 120,
    borderRadius: radiosBase.lg,
    backgroundColor: '#0B0D14',
    borderWidth: 1,
    borderColor: '#262B38',
    alignItems: 'center',
    justifyContent: 'center',
    ...sombrasNeon.glowSuave,
  },
  logoMarcaImagen: {
    width: '90%',
    height: 96,
  },
  encabezado: {
    gap: espaciadoBase.sm,
  },
  titulo: {
    fontSize: 58 / 2,
    color: coloresBase.textoPrincipalOscuro,
    fontWeight: '800',
    lineHeight: 38,
  },
  tituloAcento: {
    color: coloresBase.acentoNeon,
  },
  subtitulo: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 38 / 2,
    lineHeight: 31,
  },
  formulario: {
    gap: espaciadoBase.lg,
    marginTop: espaciadoBase.sm,
  },
  redes: {
    flexDirection: 'row',
    gap: espaciadoBase.md,
  },
  botonRed: {
    flex: 1,
    minHeight: 62,
    borderRadius: radiosBase.lg,
    backgroundColor: '#1A1E29',
    borderWidth: 1,
    borderColor: '#2B3040',
    justifyContent: 'center',
    alignItems: 'center',
  },
  textoRed: {
    color: coloresBase.textoPrincipalOscuro,
    fontSize: 18,
    fontWeight: '700',
  },
  pie: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: espaciadoBase.xs,
    marginTop: espaciadoBase.xs,
  },
  textoPie: {
    color: coloresBase.textoSecundarioOscuro,
    fontSize: 18,
  },
  enlacePie: {
    color: coloresBase.acentoNeon,
    fontSize: 18,
    fontWeight: '700',
  },
});
