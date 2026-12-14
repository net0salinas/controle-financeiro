'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

type Props = {
  titulo: string;
  descricao?: string;
  rotulo: string;
  inicial: string;
  textoConfirmar: string;
  formas?: { valor: string; rotulo: string }[];
  formaInicial?: string;
  onConfirmar: (data: string, forma?: string) => Promise<void>;
  onFechar: () => void;
};

// Janela simples para escolher data (e, quando preciso, a forma de pagamento).
export default function ModalData({
  titulo,
  descricao,
  rotulo,
  inicial,
  textoConfirmar,
  formas,
  formaInicial,
  onConfirmar,
  onFechar
}: Props) {
  const [data, setData] = useState(inicial);
  const [forma, setForma] = useState(formaInicial ?? formas?.[0]?.valor ?? '');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (!data) return setErro('Informe a data.');
    setSalvando(true);
    setErro('');
    try {
      await onConfirmar(data, formas ? forma : undefined);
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
        {formas ? (
          <label className="campo">
            <span>Forma de pagamento</span>
            <select value={forma} onChange={(e) => setForma(e.target.value)}>
              {formas.map((f) => (
                <option key={f.valor} value={f.valor}>
                  {f.rotulo}
                </option>
              ))}
            </select>
          </label>
        ) : null}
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
