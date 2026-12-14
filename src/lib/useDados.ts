'use client';

import { useCallback, useEffect, useState } from 'react';
import { carregarDoCache, carregarTudo, sincronizar, tamanhoFila, type ConjuntoDados } from '@/lib/repos';

const VAZIO: ConjuntoDados = {
  categorias: [],
  cartoes: [],
  transacoes: [],
  receitas: [],
  fixas: [],
  reserva: { meta: 0, movimentos: [] }
};

export function useDados(ativo: boolean) {
  const [dados, setDados] = useState<ConjuntoDados>(VAZIO);
  const [carregado, setCarregado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [pendentes, setPendentes] = useState(0);
  const [online, setOnline] = useState(true);

  const recarregar = useCallback(async () => {
    setCarregando(true);
    try {
      const novos = await carregarTudo();
      setDados(novos);
      setErro('');
    } catch (falha) {
      setDados(carregarDoCache());
      const mensagem = falha instanceof Error ? falha.message : String(falha);
      setErro(
        /could not find the table|does not exist|schema cache/i.test(mensagem)
          ? 'O banco está sem as tabelas do aplicativo. No Supabase, abra o SQL Editor e execute o arquivo supabase/schema.sql (projeto correto).'
          : mensagem
      );
    } finally {
      setPendentes(tamanhoFila());
      setCarregado(true);
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (!ativo) return;
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
    setDados(carregarDoCache());
    void recarregar();

    const aoVoltar = () => {
      setOnline(true);
      void (async () => {
        if (tamanhoFila() > 0) await sincronizar();
        await recarregar();
      })();
    };
    const aoCair = () => setOnline(false);
    window.addEventListener('online', aoVoltar);
    window.addEventListener('offline', aoCair);

    const relogio = window.setInterval(() => {
      if (navigator.onLine && tamanhoFila() > 0) {
        void (async () => {
          await sincronizar();
          await recarregar();
        })();
      }
    }, 60000);

    return () => {
      window.removeEventListener('online', aoVoltar);
      window.removeEventListener('offline', aoCair);
      window.clearInterval(relogio);
    };
  }, [ativo, recarregar]);

  return { ...dados, carregado, carregando, erro, pendentes, online, recarregar };
}

export type DadosApp = ConjuntoDados & {
  carregado: boolean;
  carregando: boolean;
  erro: string;
  pendentes: number;
  online: boolean;
  recarregar: () => Promise<void>;
};
