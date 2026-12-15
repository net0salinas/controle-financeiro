'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

type Props = {
  email: string;
  onTrocar: (senhaAtual: string, novaSenha: string) => Promise<string | null>;
  onSair: () => Promise<void>;
};

export default function TrocarSenhaScreen({ email, onTrocar, onSair }: Props) {
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    setErro('');
    if (novaSenha.length < 6) {
      setErro('A nova senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    if (novaSenha !== confirmar) {
      setErro('A confirmação não confere com a nova senha.');
      return;
    }
    if (novaSenha === senhaAtual) {
      setErro('A nova senha precisa ser diferente da senha provisória.');
      return;
    }
    setSalvando(true);
    try {
      const falha = await onTrocar(senhaAtual, novaSenha);
      if (falha) setErro(falha);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="tela-centrada">
      <form className="cartao-centrado" onSubmit={salvar}>
        <img src="/icone-256.png" alt="Valdas — Controle Financeiro" className="logo-tela" />
        <span className="marca">VALDAS · PRIMEIRO ACESSO</span>
        <h1>Defina sua nova senha</h1>
        <p className="sub">
          Sua conta foi criada com uma senha provisória ({email}). Troque agora por uma senha só sua
          para continuar.
        </p>

        <label className="campo">
          <span>Senha provisória (atual)</span>
          <input
            type="password"
            value={senhaAtual}
            onChange={(e) => setSenhaAtual(e.target.value)}
            placeholder="Senha que você recebeu"
            autoComplete="current-password"
            required
          />
        </label>
        <label className="campo">
          <span>Nova senha</span>
          <input
            type="password"
            value={novaSenha}
            onChange={(e) => setNovaSenha(e.target.value)}
            placeholder="Mínimo 6 caracteres"
            autoComplete="new-password"
            minLength={6}
            required
          />
        </label>
        <label className="campo">
          <span>Confirmar nova senha</span>
          <input
            type="password"
            value={confirmar}
            onChange={(e) => setConfirmar(e.target.value)}
            placeholder="Repita a nova senha"
            autoComplete="new-password"
            minLength={6}
            required
          />
        </label>

        {erro ? <p className="erro">{erro}</p> : null}

        <button className="primario" type="submit" disabled={salvando}>
          {salvando ? 'Salvando...' : 'Salvar nova senha'}
        </button>
        <button type="button" className="texto" onClick={() => void onSair()}>
          Sair da conta
        </button>
      </form>
    </div>
  );
}
