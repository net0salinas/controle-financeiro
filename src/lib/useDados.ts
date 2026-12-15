'use client';

import { useCallback, useEffect, useState } from 'react';
import { carregarDoCache, carregarTudo, sincronizar, tamanhoFila, type ConjuntoDados } from '@/lib/repos';
import { contarAnexosPendentes, enviarAnexosPendentes } from '@/lib/anexos';

const VAZIO: ConjuntoDados = {
  categorias: [],
  cartoes: [],
  transacoes: [],
  receitas: [],
  fixas: [],
  abastecimentos: [],
  reserva: { meta: 0, movimentos: [] },
  casa: null,
  autorizacoes: []
};

export function useDados(ativo: boolean) {
  const [dados, setDados] = useState<ConjuntoDados>(VAZIO);
  const [carregado, setCarregado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [pendentes, setPendentes] = useState(0);
  const [anexosPendentes, setAnexosPendentes] = useState(0);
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
        /could not find the table|does not exist|schema cache|function .* does not exist/i.test(mensagem)
          ? 'O banco está sem a estrutura do aplicativo. No Supabase, abra o SQL Editor e execute o arquivo supabase/schema.sql (projeto correto).'
          : mensagem
      );
    } finally {
      setPendentes(tamanhoFila());
      setAnexosPendentes(contarAnexosPendentes());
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
        await enviarAnexosPendentes();
        await recarregar();
      })();
    };
    const aoCair = () => setOnline(false);
    window.addEventListener('online', aoVoltar);
    window.addEventListener('offline', aoCair);

    const relogio = window.setInterval(() => {
      if (navigator.onLine && (tamanhoFila() > 0 || contarAnexosPendentes() > 0)) {
        void (async () => {
          await sincronizar();
          await enviarAnexosPendentes();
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

  return { ...dados, carregado, carregando, erro, pendentes, anexosPendentes, online, recarregar };
}

export type DadosApp = ConjuntoDados & {
  carregado: boolean;
  carregando: boolean;
  erro: string;
  pendentes: number;
  anexosPendentes: number;
  online: boolean;
  recarregar: () => Promise<void>;
};
