import { clienteSupabase } from '@/src/shared/integrations/supabase/cliente-supabase';

export async function obtenerUsuarioAutenticadoId(): Promise<string> {
  // La sesion local alcanza (la base valida el token igual) y evita decir "no hay sesion" sin internet.
  const { data: dataSesion } = await clienteSupabase.auth.getSession();
  if (dataSesion.session?.user?.id) {
    return dataSesion.session.user.id;
  }

  const { data, error } = await clienteSupabase.auth.getUser();

  if (error || !data.user) {
    throw new Error('No hay una sesion activa para esta operacion.');
  }

  return data.user.id;
}
