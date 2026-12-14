'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import SeletorMes from './SeletorMes';
import { nomeMes } from '@/lib/formato';

type Props = {
  mesInicial: string;
  anos: string[];
  totalTudo: number;
  contarMes: (mes: string) => number;
  onConfirmar: (mes: string | null) => Promise<void>;
  onFechar: () => void;
};

// Confirmação da limpeza: apagar tudo ou só um mês/ano.
export default function LimparModal({
  mesInicial,
  anos,
  totalTudo,
  contarMes,
  onConfirmar,
  onFechar
}: Props) {
  const [modo, setModo] = useState<'periodo' | 'tudo'>('periodo');
  const [mes, setMes] = useState(mesInicial);
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const quantidade = modo === 'tudo' ? totalTudo : contarMes(mes);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (confirmacao.trim().toUpperCase() !== 'APAGAR') {
      return setErro('Digite APAGAR para confirmar.');
    }
    if (quantidade <= 0) return setErro('Não há registros para apagar nessa opção.');
    setEnviando(true);
    setErro('');
    try {
      await onConfirmar(modo === 'tudo' ? null : mes);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal modal-largo" onClick={(e) => e.stopPropagation()} onSubmit={enviar}>
        <h2>Apagar lançamentos</h2>
        <p className="muted">
          Escolha o que apagar. Categorias, cartões, contas fixas e a reserva <b>não</b> são afetados.
        </p>

        <div className="abas">
          <button
            type="button"
            className={modo === 'periodo' ? 'aba ativa' : 'aba'}
            onClick={() => setModo('periodo')}
          >
            Um período
          </button>
          <button
            type="button"
            className={modo === 'tudo' ? 'aba ativa' : 'aba'}
            onClick={() => setModo('tudo')}
          >
            Tudo
          </button>
        </div>

        {modo === 'periodo' ? (
          <div className="grade-campos">
            <SeletorMes mes={mes} anos={anos} onChange={setMes} />
          </div>
        ) : null}

        <div className="resumo-limpeza">
          <strong>{quantidade}</strong>
          <span>
            registro(s) {modo === 'tudo' ? 'no total' : `em ${nomeMes(mes)}`}
            <small> lançamentos, entradas e notas do mercado</small>
          </span>
        </div>

        <label className="campo">
          <span>Digite APAGAR para confirmar</span>
          <input
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value.toUpperCase())}
            placeholder="APAGAR"
            autoComplete="off"
          />
        </label>

        {erro ? <p className="erro">{erro}</p> : null}

        <div className="acoes-form">
          <button className="primario perigo" type="submit" disabled={enviando || quantidade <= 0}>
            {enviando
              ? 'Apagando...'
              : modo === 'tudo'
                ? 'Apagar tudo'
                : `Apagar ${nomeMes(mes)}`}
          </button>
          <button className="secundario" type="button" onClick={onFechar}>
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}
