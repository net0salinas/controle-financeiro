'use client';

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import AppShell from './AppShell';
import ConfigInicial from './ConfigInicial';
import LoginScreen from './LoginScreen';
import TrocarSenhaScreen from './TrocarSenhaScreen';
import { configurado, lerConfig, obterCliente } from '@/lib/supabase';
import { limparCacheDados, limparPrimeiroLogin, primeiroLogin } from '@/lib/repos';
import type { Conta } from '@/lib/tipos';

type Estado = 'iniciando' | 'config' | 'login' | 'logado';

function traduzir(mensagem: string): string {
  const texto = mensagem.toLowerCase();
  if (texto.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (texto.includes('email not confirmed')) return 'O e-mail ainda não foi confirmado.';
  if (texto.includes('already registered') || texto.includes('already been registered'))
    return 'Este e-mail já tem conta. Use a opção "Já tenho conta".';
  if (texto.includes('password should be')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (texto.includes('failed to fetch') || texto.includes('network')) return 'Sem conexão com a nuvem.';
  return mensagem;
}

export default function AppRoot() {
  const [estado, setEstado] = useState<Estado>('iniciando');
  const [conta, setConta] = useState<Conta | null>(null);
  const [aviso, setAviso] = useState('');
  const [versaoConfig, setVersaoConfig] = useState(0);
  const [precisaTrocarSenha, setPrecisaTrocarSenha] = useState(false);

  const aplicarSessao = useCallback(async (user: { id: string; email?: string | null }) => {
    let precisa = false;
    try {
      precisa = await primeiroLogin();
    } catch {
      precisa = false;
    }
    setConta({ id: user.id, email: user.email || '' });
    setPrecisaTrocarSenha(precisa);
    setEstado('logado');
  }, []);

  useEffect(() => {
    if (!configurado()) {
      setEstado('config');
      return;
    }
    let vivo = true;
    const cliente = obterCliente();
    cliente.auth
      .getSession()
      .then(({ data }) => {
        if (!vivo) return;
        if (data.session?.user) {
          void aplicarSessao(data.session.user);
        } else {
          setEstado('login');
        }
      })
      .catch(() => vivo && setEstado('login'));

    const { data } = cliente.auth.onAuthStateChange((_evento, sessao) => {
      if (!vivo) return;
      if (sessao?.user) {
        void aplicarSessao(sessao.user);
      } else {
        setConta(null);
        setPrecisaTrocarSenha(false);
        setEstado('login');
      }
    });
    return () => {
      vivo = false;
      data.subscription.unsubscribe();
    };
  }, [versaoConfig, aplicarSessao]);

  const entrar = useCallback(async (usuario: string, senha: string) => {
    try {
      const cliente = obterCliente();
      let email = usuario.trim();
      if (!email.includes('@')) {
        const { data, error } = await cliente.rpc('cf_login_para_email', { p_login: email });
        if (error) return 'Não foi possível validar o usuário. Confira a conexão.';
        if (!data) return 'Usuário ou senha incorretos.';
        email = String(data);
      }
      const { data, error } = await cliente.auth.signInWithPassword({ email, password: senha });
      if (error) return traduzir(error.message);
      if (data.user) {
        await aplicarSessao(data.user);
      }
      return null;
    } catch (falha) {
      return traduzir(falha instanceof Error ? falha.message : String(falha));
    }
  }, [aplicarSessao]);

  const criarConta = useCallback(async (email: string, senha: string) => {
    try {
      const { data, error } = await obterCliente().auth.signUp({ email, password: senha });
      if (error) return traduzir(error.message);
      if (data.user && data.session) {
        setConta({ id: data.user.id, email: data.user.email || '' });
        setPrecisaTrocarSenha(false);
        setAviso('Conta criada. Agora use o código de convite em Configurações → Casa.');
        setEstado('logado');
        return null;
      }
      return 'Conta criada. Confirme o e-mail e depois entre.';
    } catch (falha) {
      return traduzir(falha instanceof Error ? falha.message : String(falha));
    }
  }, []);

  const sair = useCallback(async () => {
    try {
      await obterCliente().auth.signOut();
    } finally {
      limparCacheDados();
      setConta(null);
      setPrecisaTrocarSenha(false);
      setAviso('Sessão encerrada.');
      setEstado('login');
    }
  }, []);

  const trocarSenha = useCallback(
    async (senhaAtual: string, novaSenha: string): Promise<string | null> => {
      const email = conta?.email;
      if (!email) return 'Sessão inválida. Saia e entre novamente.';
      try {
        const config = lerConfig();
        if (config) {
          // Cliente temporário com armazenamento próprio: o signOut dele não
          // pode apagar a sessão principal salva no aparelho.
          const memoria: Record<string, string> = {};
          const temporario = createClient(config.url, config.chave, {
            auth: {
              storage: {
                getItem: (chave: string) => memoria[chave] ?? null,
                setItem: (chave: string, valor: string) => {
                  memoria[chave] = valor;
                },
                removeItem: (chave: string) => {
                  delete memoria[chave];
                }
              } as never,
              storageKey: `valdas-temp-${Date.now()}`,
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false
            }
          });
          const { error: erroAtual } = await temporario.auth.signInWithPassword({
            email,
            password: senhaAtual
          });
          await temporario.auth.signOut({ scope: 'local' }).catch(() => undefined);
          if (erroAtual) return 'Senha provisória incorreta.';
        }
        const { error } = await obterCliente().auth.updateUser({ password: novaSenha });
        if (error) return traduzir(error.message);
        try {
          await limparPrimeiroLogin();
        } catch {
          // a troca de senha já foi concluída
        }
        setPrecisaTrocarSenha(false);
        return null;
      } catch {
        return 'Sem conexão com a nuvem.';
      }
    },
    [conta]
  );

  if (estado === 'iniciando') {
    return (
      <div className="tela-centrada">
        <div className="cartao-centrado curto">
          <span className="marca">CONTROLE FINANCEIRO</span>
          <p className="sub">Carregando...</p>
        </div>
      </div>
    );
  }

  if (estado === 'config') {
    return (
      <ConfigInicial
        onPronto={() => {
          setVersaoConfig((v) => v + 1);
          setEstado('login');
        }}
      />
    );
  }

  if (estado === 'login' || !conta) {
    return <LoginScreen onEntrar={entrar} onCriarConta={criarConta} aviso={aviso} />;
  }

  if (precisaTrocarSenha) {
    return <TrocarSenhaScreen email={conta.email} onTrocar={trocarSenha} onSair={sair} />;
  }

  return <AppShell conta={conta} onSair={sair} />;
}
