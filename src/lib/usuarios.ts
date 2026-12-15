// Criação de usuários pelo Administrador.
//
// A conta é criada no Supabase Auth por um cliente temporário (para não trocar
// a sessão de quem está criando) e depois vinculada à casa pelo RPC
// cf_adicionar_membro.
import { createClient } from '@supabase/supabase-js';
import { lerConfig } from './supabase';
import { adicionarMembro, alterarCargo, loginDisponivel, marcarSenhaProvisoria } from './repos';

export type NovoUsuario = {
  nome: string;
  login: string;
  senha: string;
  email: string;
  cargo: 'administrador' | 'membro';
};

function traduzir(texto: string): string {
  const t = texto.toLowerCase();
  if (t.includes('already registered') || t.includes('already been registered')) {
    return 'Este e-mail já tem conta.';
  }
  if (t.includes('signups not allowed') || t.includes('email signups are disabled')) {
    return 'O cadastro por e-mail está desativado no Supabase (Authentication → Providers → Email).';
  }
  if (t.includes('password should be')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (t.includes('invalid email') || (t.includes('email address') && t.includes('is invalid'))) {
    return 'E-mail inválido.';
  }
  if (t.includes('failed to fetch') || t.includes('network')) return 'Sem conexão com a nuvem.';
  return texto;
}

export function validarLogin(login: string): string {
  const limpo = login.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,20}$/.test(limpo)) {
    throw new Error('Usuário deve ter de 3 a 20 caracteres (letras, números, ponto, hífen ou _).');
  }
  return limpo;
}

export async function criarUsuario(dados: NovoUsuario): Promise<{ usuarioId: string; login: string }> {
  const config = lerConfig();
  if (!config) throw new Error('Nuvem não configurada.');

  const login = validarLogin(dados.login);
  if (dados.senha.length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
  if (!(await loginDisponivel(login))) throw new Error('Este usuário de login já está em uso.');

  const nome = dados.nome.trim() || login;
  const email = (dados.email.trim() || `${login}@valdas.app`).toLowerCase();

  const temporario = createClient(config.url, config.chave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });

  const { data, error } = await temporario.auth.signUp({
    email,
    password: dados.senha,
    options: { data: { nome, login } }
  });
  if (error) throw new Error(traduzir(error.message));
  if (!data.user) throw new Error('Não foi possível criar a conta.');

  await temporario.auth.signOut({ scope: 'local' }).catch(() => undefined);

  try {
    await adicionarMembro(data.user.id, nome);
    if (dados.cargo === 'administrador') {
      await alterarCargo(data.user.id, 'administrador');
    }
    try {
      await marcarSenhaProvisoria(data.user.id);
    } catch {
      // funciona depois de rodar a atualizacao SQL; antes dela a conta so nao exige a troca
    }
  } catch (falha) {
    const mensagem = falha instanceof Error ? falha.message : String(falha);
    throw new Error(
      `A conta foi criada, mas não entrou na casa: ${mensagem} Use o código de convite na tela de login dela.`
    );
  }

  return { usuarioId: data.user.id, login };
}
