'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import ImportarPlanilha from './ImportarPlanilha';
import {
  entrarNaCasa,
  limparCacheDados,
  novaCategoria,
  removerMembro,
  renovarConvite,
  sairDaCasa,
  sincronizar
} from '@/lib/repos';
import { contarAnexosPendentes, enviarAnexosPendentes } from '@/lib/anexos';
import { copiarTexto } from '@/lib/clipboard';
import { IconeExcluir } from './icones';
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
  const [codigoEntrar, setCodigoEntrar] = useState('');
  const [nomeEntrar, setNomeEntrar] = useState('');
  const [mensagemCasa, setMensagemCasa] = useState('');
  const config = typeof window === 'undefined' ? null : lerConfig();

  const casa = dados.casa;
  const souDono = Boolean(casa && casa.donoId === conta.id);
  const sozinho = (casa?.membros.length ?? 0) <= 1;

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
      const anexos = await enviarAnexosPendentes();
      const resultado = await sincronizar();
      await dados.recarregar();
      const partes = [
        resultado.restantes > 0
          ? `${resultado.enviados} enviada(s); ${resultado.restantes} ainda pendente(s). ${resultado.erro ?? ''}`
          : `${resultado.enviados} alteração(ões) sincronizada(s).`
      ];
      if (anexos.enviados > 0) partes.push(`${anexos.enviados} anexo(s) enviado(s).`);
      setMensagem(partes.join(' '));
    } finally {
      setSincronizandoAgora(false);
    }
  }

  async function copiarConvite() {
    if (!casa) return;
    try {
      await copiarTexto(casa.codigoConvite);
      setMensagemCasa('Código copiado. Envie para a pessoa que vai entrar na casa.');
    } catch {
      setMensagemCasa('Não foi possível copiar. Anote o código mostrado acima.');
    }
  }

  async function gerarNovoConvite() {
    if (!window.confirm('Gerar um novo código? O código anterior deixa de funcionar.')) return;
    setMensagemCasa('');
    try {
      await renovarConvite();
      await dados.recarregar();
      setMensagemCasa('Novo código gerado.');
    } catch (falha) {
      setMensagemCasa(falha instanceof Error ? falha.message : String(falha));
    }
  }

  async function entrar(evento: FormEvent) {
    evento.preventDefault();
    if (codigoEntrar.trim().length < 4) return setMensagemCasa('Informe o código de convite.');
    setMensagemCasa('');
    try {
      await entrarNaCasa(codigoEntrar.trim(), nomeEntrar.trim());
      limparCacheDados();
      setCodigoEntrar('');
      setNomeEntrar('');
      await dados.recarregar();
      setMensagemCasa('Pronto! Agora você vê os dados da casa.');
    } catch (falha) {
      setMensagemCasa(falha instanceof Error ? falha.message : String(falha));
    }
  }

  async function sair() {
    if (!window.confirm('Sair da casa? Você passa a usar uma casa nova e vazia.')) return;
    setMensagemCasa('');
    try {
      await sairDaCasa();
      limparCacheDados();
      await dados.recarregar();
      setMensagemCasa('Você saiu da casa e agora tem uma casa própria.');
    } catch (falha) {
      setMensagemCasa(falha instanceof Error ? falha.message : String(falha));
    }
  }

  async function removerPessoa(usuarioId: string) {
    if (!window.confirm('Remover esta pessoa da casa? Ela deixa de ver os dados.')) return;
    setMensagemCasa('');
    try {
      await removerMembro(usuarioId);
      await dados.recarregar();
      setMensagemCasa('Membro removido.');
    } catch (falha) {
      setMensagemCasa(falha instanceof Error ? falha.message : String(falha));
    }
  }

  function exportar() {
    const conteudo = JSON.stringify(
      {
        exportadoEm: new Date().toISOString(),
        casa: dados.casa,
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
    limparCacheDados();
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
            {dados.anexosPendentes > 0 ? (
              <span className="alerta">{dados.anexosPendentes} anexo(s) aguardando envio</span>
            ) : null}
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
            <h2>Casa</h2>
            <span className="muted">{casa ? `${casa.membros.length} pessoa(s)` : 'carregando'}</span>
          </div>

          {casa ? (
            <>
              <p className="valor-conta">{casa.nome}</p>

              <div className="bloco-convite">
                <div>
                  <span className="rotulo-mini">Código de convite</span>
                  <strong className="codigo-convite">{casa.codigoConvite}</strong>
                </div>
                <div className="acoes-convite">
                  <button className="secundario" onClick={() => void copiarConvite()}>
                    Copiar
                  </button>
                  {souDono ? (
                    <button className="texto" onClick={() => void gerarNovoConvite()}>
                      Novo código
                    </button>
                  ) : null}
                </div>
              </div>

              <ul className="lista-membros">
                {casa.membros.map((m) => (
                  <li key={m.usuarioId}>
                    <div>
                      <b>{m.nome}</b>
                      <small>{m.email}</small>
                    </div>
                    <div className="dir">
                      <span className={m.papel === 'dono' ? 'etiqueta ok' : 'etiqueta'}>
                        {m.papel === 'dono' ? 'Dono' : 'Membro'}
                      </span>
                      {souDono && m.usuarioId !== conta.id ? (
                        <button
                          type="button"
                          className="icone-btn perigo pequeno"
                          title="Remover da casa"
                          aria-label="Remover da casa"
                          onClick={() => void removerPessoa(m.usuarioId)}
                        >
                          <IconeExcluir tamanho={14} />
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>

              {!sozinho ? (
                <div className="acoes-form">
                  <button className="secundario" onClick={() => void sair()}>
                    Sair da casa
                  </button>
                </div>
              ) : (
                <form className="form-entrar-casa" onSubmit={entrar}>
                  <p className="muted">
                    Tem um código de convite? Entre na casa de outra pessoa para compartilhar os lançamentos e
                    anexos.
                  </p>
                  <div className="grade-campos">
                    <label className="campo curto">
                      <span>Código</span>
                      <input
                        value={codigoEntrar}
                        onChange={(e) => setCodigoEntrar(e.target.value.toUpperCase())}
                        placeholder="Ex.: 7F3A9C21"
                        autoComplete="off"
                      />
                    </label>
                    <label className="campo">
                      <span>Seu nome (opcional)</span>
                      <input
                        value={nomeEntrar}
                        onChange={(e) => setNomeEntrar(e.target.value)}
                        placeholder="Como aparece para a casa"
                      />
                    </label>
                    <div className="acoes-form" style={{ marginTop: 0 }}>
                      <button className="secundario" type="submit">
                        Entrar na casa
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {mensagemCasa ? <p className="nota">{mensagemCasa}</p> : null}
            </>
          ) : (
            <p className="muted">Não foi possível carregar a casa. Verifique a conexão e recarregue.</p>
          )}
        </article>
      </div>

      <div className="grade-2">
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

        <article className="painel">
          <div className="painel-cabecalho">
            <h2>Dados</h2>
          </div>
          <p className="muted">
            Os dados ficam na nuvem (Supabase) e uma cópia local é mantida para funcionar sem internet.{' '}
            {contarAnexosPendentes() > 0
              ? `${contarAnexosPendentes()} anexo(s) aguardando conexão.`
              : ''}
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
    </section>
  );
}
