'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

type Props = {
  onEntrar: (email: string, senha: string) => Promise<string | null>;
  onCriarConta: (email: string, senha: string) => Promise<string | null>;
  aviso?: string;
};

export default function LoginScreen({ onEntrar, onCriarConta, aviso }: Props) {
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar');
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [entrando, setEntrando] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setErro('');
    setEntrando(true);
    try {
      const falha =
        modo === 'entrar' ? await onEntrar(usuario.trim(), senha) : await onCriarConta(usuario.trim(), senha);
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
        <h1>{modo === 'entrar' ? 'Entrar' : 'Criar conta'}</h1>
        <p className="sub">
          {modo === 'entrar'
            ? 'Use seu usuário (ex.: valdir.salinas) ou o e-mail, com a senha da conta.'
            : 'Escolha um e-mail e uma senha. Depois, use o código de convite para entrar na casa da família.'}
        </p>

        {aviso ? <p className="nota">{aviso}</p> : null}

        <label className="campo">
          <span>{modo === 'entrar' ? 'Usuário ou e-mail' : 'E-mail'}</span>
          <input
            type={modo === 'entrar' ? 'text' : 'email'}
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            placeholder={modo === 'entrar' ? 'valdir.salinas' : 'voce@exemplo.com'}
            autoComplete="username"
            autoCapitalize="none"
            required
          />
        </label>
        <label className="campo">
          <span>Senha</span>
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
            minLength={6}
            required
          />
        </label>

        {erro ? <p className="erro">{erro}</p> : null}

        <button className="primario" type="submit" disabled={entrando}>
          {entrando ? 'Aguarde...' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>

        <button
          type="button"
          className="texto"
          onClick={() => {
            setModo(modo === 'entrar' ? 'criar' : 'entrar');
            setErro('');
          }}
        >
          {modo === 'entrar' ? 'Ainda não tenho conta — criar agora' : 'Já tenho conta — entrar'}
        </button>
      </form>
    </div>
  );
}
