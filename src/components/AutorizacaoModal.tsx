'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';

type Props = {
  descricao: string;
  onAutorizar: (login: string, senha: string) => Promise<void>;
  onFechar: () => void;
};

// Janela de autorização: um Administrador digita login e senha para liberar a
// exclusão pedida por outra pessoa.
export default function AutorizacaoModal({ descricao, onAutorizar, onFechar }: Props) {
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      await onAutorizar(login.trim(), senha);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="modal-fundo" onClick={onFechar}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={enviar}>
        <h2>Autorização necessária</h2>
        <p className="muted">{descricao}</p>
        <p className="nota">
          Peça a um <b>Administrador</b> para digitar o usuário e a senha dele.
        </p>

        <label className="campo">
          <span>Usuário do Administrador</span>
          <input
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            placeholder="Ex.: valdir.salinas"
            autoComplete="off"
            autoCapitalize="none"
            required
          />
        </label>
        <label className="campo">
          <span>Senha do Administrador</span>
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete="off"
            required
          />
        </label>

        {erro ? <p className="erro">{erro}</p> : null}

        <div className="acoes-form">
          <button className="primario" type="submit" disabled={enviando}>
            {enviando ? 'Autorizando...' : 'Autorizar e excluir'}
          </button>
          <button className="secundario" type="button" onClick={onFechar}>
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}
