'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

type Props = {
  titulo: string;
  descricao?: string;
  rotulo: string;
  inicial: string;
  textoConfirmar: string;
  onConfirmar: (data: string) => Promise<void>;
  onFechar: () => void;
};

// Janela simples para escolher uma data (registrar pagamento/recebimento).
export default function ModalData({
  titulo,
  descricao,
  rotulo,
  inicial,
  textoConfirmar,
  onConfirmar,
  onFechar
}: Props) {
  const [data, setData] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!data) return setErro('Informe a data.');
    setSalvando(true);
    setErro('');
    try {
      await onConfirmar(data);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={enviar}>
        <h2>{titulo}</h2>
        {descricao ? <p className="muted">{descricao}</p> : null}
        <label className="campo">
          <span>{rotulo}</span>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} autoFocus />
        </label>
        {erro ? <p className="erro">{erro}</p> : null}
        <div className="acoes-form">
          <button className="primario" type="submit" disabled={salvando}>
            {salvando ? 'Salvando...' : textoConfirmar}
          </button>
          <button className="secundario" type="button" onClick={onFechar}>
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}
