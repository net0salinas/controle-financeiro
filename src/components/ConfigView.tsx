'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import ImportarPlanilha from './ImportarPlanilha';
import { novaCategoria, sincronizar } from '@/lib/repos';
import { lerConfig, limparConfig } from '@/lib/supabase';
import type { Conta } from '@/lib/tipos';
import type { DadosApp } from '@/lib/useDados';

type Props = { conta: Conta; dados: DadosApp; onSair: () => Promise<void> };

export default function ConfigView({ conta, dados, onSair }: Props) {
  const [mensagem, setMensagem] = useState('');
  const [sincronizandoAgora, setSincronizandoAgora] = useState(false);
  const [nomeCategoria, setNomeCategoria] = useState('');
  const [corCategoria, setCorCategoria] = useState('#2457c5');
  const [tipoCategoria, setTipoCategoria] = useState<'despesa' | 'receita'>('despesa');
  const config = typeof window === 'undefined' ? null : lerConfig();

  async function criarCategoria(evento: FormEvent) {
    evento.preventDefault();
    if (!nomeCategoria.trim()) return;
    await novaCategoria(nomeCategoria.trim(), corCategoria, tipoCategoria);
    setNomeCategoria('');
    await dados.recarregar();
  }

  async function sincronizarAgora() {
    setSincronizandoAgora(true);
    setMensagem('');
    try {
      const resultado = await sincronizar();
      await dados.recarregar();
      setMensagem(
        resultado.restantes > 0
          ? `${resultado.enviados} enviada(s); ${resultado.restantes} ainda pendente(s). ${resultado.erro ?? ''}`
          : `${resultado.enviados} alteração(ões) sincronizada(s).`
      );
    } finally {
      setSincronizandoAgora(false);
    }
  }

  function exportar() {
    const conteudo = JSON.stringify(
      {
        exportadoEm: new Date().toISOString(),
        categorias: dados.categorias,
        cartoes: dados.cartoes,
        transacoes: dados.transacoes,
        receitas: dados.receitas,
        contasFixas: dados.fixas
      },
      null,
      2
    );
    const blob = new Blob([conteudo], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `controle-financeiro-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setMensagem('Backup exportado.');
  }

  function trocarNuvem() {
    if (!window.confirm('Trocar a conexão com a nuvem? Você precisará entrar novamente.')) return;
    limparConfig();
    window.location.reload();
  }

  function limparCache() {
    if (!window.confirm('Limpar a cópia local dos dados deste aparelho? A nuvem não é afetada.')) return;
    for (const chave of Object.keys(window.localStorage)) {
      if (chave.startsWith('cf:cache:')) window.localStorage.removeItem(chave);
    }
    setMensagem('Cópia local limpa. Os dados serão buscados da nuvem ao recarregar.');
  }

  return (
    <section className="pagina">
      <div className="grade-2">
        <article className="painel">
          <div className="painel-cabecalho">
            <h2>Conta</h2>
          </div>
          <p className="muted">Você está conectado como:</p>
          <p className="valor-conta">{conta.email}</p>
          <div className="resumo-lista">
            <span className={dados.online ? 'ok' : 'alerta'}>
              {dados.online ? 'Conectado à nuvem' : 'Sem conexão'}
            </span>
            <span>{dados.pendentes} alteração(ões) pendente(s)</span>
          </div>
          <div className="acoes-form">
            <button className="secundario" onClick={() => void sincronizarAgora()} disabled={sincronizandoAgora}>
              {sincronizandoAgora ? 'Sincronizando...' : 'Sincronizar agora'}
            </button>
            <button className="secundario" onClick={() => void onSair()}>
              Sair da conta
            </button>
          </div>
          {mensagem ? <p className="nota">{mensagem}</p> : null}
        </article>

        <article className="painel">
          <div className="painel-cabecalho">
            <h2>Conexão com a nuvem</h2>
          </div>
          <p className="muted">Projeto configurado neste aparelho:</p>
          <p className="valor-conta">{config ? config.url : 'não configurado'}</p>
          <p className="muted">
            A chave pública fica salva apenas neste aparelho. No build publicado, ela vem das variáveis de
            ambiente.
          </p>
          <div className="acoes-form">
            <button className="secundario" onClick={trocarNuvem}>
              Trocar conexão
            </button>
          </div>
        </article>
      </div>

      <ImportarPlanilha dados={dados} />

      <article className="painel">
        <div className="painel-cabecalho">
          <h2>Categorias</h2>
          <span className="muted">{dados.categorias.length} cadastrada(s)</span>
        </div>
        <form onSubmit={criarCategoria} className="grade-campos">
          <label className="campo largo">
            <span>Nova categoria</span>
            <input
              value={nomeCategoria}
              onChange={(e) => setNomeCategoria(e.target.value)}
              placeholder="Ex.: Pets, Investimentos"
            />
          </label>
          <label className="campo curto">
            <span>Cor</span>
            <input type="color" value={corCategoria} onChange={(e) => setCorCategoria(e.target.value)} />
          </label>
          <label className="campo curto">
            <span>Tipo</span>
            <select
              value={tipoCategoria}
              onChange={(e) => setTipoCategoria(e.target.value as 'despesa' | 'receita')}
            >
              <option value="despesa">Despesa</option>
              <option value="receita">Receita</option>
            </select>
          </label>
          <div className="acoes-form" style={{ marginTop: 0 }}>
            <button className="secundario" type="submit">
              Adicionar
            </button>
          </div>
        </form>
        <div className="lista-categorias">
          {dados.categorias.map((c) => (
            <span className="categoria-chip" key={c.id}>
              <i style={{ background: c.cor }} />
              {c.nome}
            </span>
          ))}
        </div>
      </article>

      <article className="painel">
        <div className="painel-cabecalho">
          <h2>Dados</h2>
        </div>
        <p className="muted">
          Os dados ficam na nuvem (Supabase) e uma cópia local é mantida para funcionar sem internet.
        </p>
        <div className="acoes-form">
          <button className="secundario" onClick={exportar}>
            Exportar backup (JSON)
          </button>
          <button className="secundario" onClick={limparCache}>
            Limpar cópia local
          </button>
        </div>
      </article>
    </section>
  );
}
