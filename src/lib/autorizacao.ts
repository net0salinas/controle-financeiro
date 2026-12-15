// Autorização de exclusão por um Administrador.
//
// Usa um cliente Supabase temporário (sem gravar sessão) para validar o login e
// a senha de um Administrador e executar a exclusão. A sessão de quem está
// usando o aplicativo não é alterada.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { lerConfig, obterCliente } from './supabase';

export type PedidoExclusao = {
  login: string;
  senha: string;
  tabela: string;
  registroId: string;
  descricao: string;
  executar: (cliente: SupabaseClient) => Promise<void>;
};

function traduzir(erro: unknown): string {
  const texto = String((erro as { message?: string })?.message || erro || '');
  if (/invalid login credentials/i.test(texto)) return 'Usuário ou senha incorretos.';
  if (/failed to fetch|networkerror|fetch failed/i.test(texto)) return 'Sem conexão com a nuvem.';
  if (/row-level security|permission denied/i.test(texto)) {
    return 'A conta informada não tem permissão para excluir.';
  }
  return texto || 'Não foi possível autorizar a exclusão.';
}

export async function excluirComAutorizacao(pedido: PedidoExclusao): Promise<void> {
  const config = lerConfig();
  if (!config) throw new Error('Nuvem não configurada.');

  const cliente = createClient(config.url, config.chave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });

  try {
    let email = pedido.login.trim();
    if (!email.includes('@')) {
      const { data, error } = await cliente.rpc('cf_login_para_email', { p_login: email });
      if (error) throw new Error('Não foi possível validar o usuário. Confira a conexão.');
      if (!data) throw new Error('Usuário não encontrado.');
      email = String(data);
    }

    const { data: sessao, error } = await cliente.auth.signInWithPassword({
      email,
      password: pedido.senha
    });
    if (error || !sessao.user) throw new Error('Usuário ou senha incorretos.');

    const { data: administrador, error: erroAdmin } = await cliente.rpc('cf_sou_administrador');
    if (erroAdmin) {
      throw new Error('Não foi possível verificar a permissão. Execute o schema.sql atualizado.');
    }
    if (!administrador) throw new Error('Esta conta não é Administrador.');

    try {
      await pedido.executar(cliente);
    } catch (erro) {
      throw new Error(traduzir(erro));
    }

    // Registra no histórico (com a sessão de quem pediu). Se o registro falhar,
    // a exclusão continua valendo.
    try {
      await obterCliente().from('autorizacoes').insert({
        autorizador_id: sessao.user.id,
        tabela: pedido.tabela,
        registro_id: pedido.registroId,
        descricao: pedido.descricao
      });
    } catch {
      // sem log, sem problema
    }
  } finally {
    await cliente.auth.signOut({ scope: 'local' }).catch(() => undefined);
  }
}
