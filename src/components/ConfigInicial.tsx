'use client';

import { useState } from 'react';
import { salvarConfig } from '@/lib/supabase';

type Props = { onPronto: () => void };

export default function ConfigInicial({ onPronto }: Props) {
  const [url, setUrl] = useState('');
  const [chave, setChave] = useState('');
  const [erro, setErro] = useState('');

  function salvar() {
    const endereco = url.trim().replace(/\/+$/, '');
    if (!/^https:\/\/.+\.supabase\.co$/.test(endereco)) {
      setErro('Informe a URL do projeto, no formato https://seu-projeto.supabase.co.');
      return;
    }
    if (!chave.trim()) {
      setErro('Informe a chave pública (publishable/anon) do projeto.');
      return;
    }
    salvarConfig({ url: endereco, chave: chave.trim() });
    onPronto();
  }

  return (
    <div className="tela-centrada">
      <div className="cartao-centrado">
        <img src="/icone-256.png" alt="Valdas — Controle Financeiro" className="logo-tela" />
        <span className="marca">VALDAS · CONTROLE FINANCEIRO</span>
        <h1>Conectar à nuvem</h1>
        <p className="sub">
          Informe os dados do projeto Supabase. Eles ficam salvos apenas neste aparelho e podem ser
          trocados depois em Configurações.
        </p>

        <label className="campo">
          <span>URL do projeto</span>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://seu-projeto.supabase.co"
            autoComplete="off"
          />
        </label>
        <label className="campo">
          <span>Chave pública</span>
          <input
            value={chave}
            onChange={(e) => setChave(e.target.value)}
            placeholder="sb_publishable_..."
            autoComplete="off"
          />
        </label>

        {erro ? <p className="erro">{erro}</p> : null}

        <button className="primario" onClick={salvar}>
          Salvar e continuar
        </button>
        <p className="nota">O esquema do banco está em supabase/schema.sql (veja o README).</p>
      </div>
    </div>
  );
}
