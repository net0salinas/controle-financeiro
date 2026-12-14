'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

type Props = {
  onEntrar: (email: string, senha: string) => Promise<string | null>;
  aviso?: string;
};

export default function LoginScreen({ onEntrar, aviso }: Props) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setErro('');
    setEntrando(true);
    try {
      const falha = await onEntrar(email.trim(), senha);
      if (falha) setErro(falha);
    } finally {
      setEntrando(false);
    }
  }

  return (
    <div className="tela-centrada">
      <form className="cartao-centrado" onSubmit={enviar}>
        <img src="/icone-256.png" alt="Valdas — Controle Financeiro" className="logo-tela" />
        <span className="marca">VALDAS · CONTROLE FINANCEIRO</span>
        <h1>Entrar</h1>
        <p className="sub">Use o e-mail e a senha da sua conta.</p>

        {aviso ? <p className="nota">{aviso}</p> : null}

        <label className="campo">
          <span>E-mail</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@exemplo.com"
            autoComplete="username"
            required
          />
        </label>
        <label className="campo">
          <span>Senha</span>
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>

        {erro ? <p className="erro">{erro}</p> : null}

        <button className="primario" type="submit" disabled={entrando}>
          {entrando ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
