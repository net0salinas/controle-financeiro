'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import ImportarPlanilha from './ImportarPlanilha';
import LimparModal from './LimparModal';
import {
  alterarCargo,
  entrarNaCasa,
  limparCacheDados,
  limparImportados,
  limparLancamentos,
  listarHistorico,
  novaCategoria,
  removerMembro,
  renovarConvite,
  renomearLogin,
  sairDaCasa,
  sincronizar
} from '@/lib/repos';
import { criarUsuario } from '@/lib/usuarios';
import { contarAnexosPendentes, enviarAnexosPendentes } from '@/lib/anexos';
import { copiarTexto } from '@/lib/clipboard';
import { formatarData, mesAtual, mesDe } from '@/lib/formato';
import { IconeEditar, IconeExcluir } from './icones';
import { lerConfig, limparConfig } from '@/lib/supabase';
import type { Conta, HistoricoItem, Membro } from '@/lib/tipos';
import type { DadosApp } from '@/lib/useDados';

type Props = { conta: Conta; dados: DadosApp; onSair: () => Promise<void> };

const ROTULO_ACAO: Record<HistoricoItem['acao'], string> = {
  criar: 'criou',
  alterar: 'alterou',
  excluir: 'excluiu'
};

const ROTULO_TABELA: Record<string, string> = {
  transacoes: 'lançamento',
  receitas: 'entrada',
  cartoes: 'cartão',
  contas_fixas: 'conta fixa',
  reserva_movimentos: 'movimento da reserva',
  reserva_config: 'meta da reserva',
  categorias: 'categoria',
  combustivel: 'abastecimento'
};

function dataHoraHistorico(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return iso;
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

declare global {
  interface Window {
    valdasDesktop?: {
      versao: () => Promise<string>;
      buscarAtualizacao: () => Promise<boolean>;
    };
  }
}

export default function ConfigView({ conta, dados, onSair }: Props) {
  const [mensagem, setMensagem] = useState('');
  const [sincronizandoAgora, setSincronizandoAgora] = useState(false);
  const [versaoApp, setVersaoApp] = useState('');
  const [verificandoAtualizacao, setVerificandoAtualizacao] = useState(false);
  const [historico, setHistorico] = useState<HistoricoItem[] | null>(null);
  const [historicoErro, setHistoricoErro] = useState('');
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);
  const [nomeCategoria, setNomeCategoria] = useState('');
  const [corCategoria, setCorCategoria] = useState('#2457c5');
  const [tipoCategoria, setTipoCategoria] = useState<'despesa' | 'receita'>('despesa');
  const [codigoEntrar, setCodigoEntrar] = useState('');
  const [nomeEntrar, setNomeEntrar] = useState('');
  const [mensagemCasa, setMensagemCasa] = useState('');
  const [novoNome, setNovoNome] = useState('');
  const [novoLogin, setNovoLogin] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [novoEmail, setNovoEmail] = useState('');
  const [novoCargo, setNovoCargo] = useState<'administrador' | 'membro'>('membro');
  const [criando, setCriando] = useState(false);
  const [mensagemUsuario, setMensagemUsuario] = useState('');
  const [limpando, setLimpando] = useState(false);
  const [limpezaAberta, setLimpezaAberta] = useState(false);
  const config = typeof window === 'undefined' ? null : lerConfig();

  const casa = dados.casa;
  const souDono = Boolean(casa && casa.donoId === conta.id);
  const meuMembro = casa?.membros.find((m) => m.usuarioId === conta.id);
  const souAdministrador = meuMembro?.papel === 'dono' || meuMembro?.papel === 'administrador';
  const sozinho = (casa?.membros.length ?? 0) <= 1;
  const importados =
    dados.transacoes.filter((t) => t.importado).length +
    dados.receitas.filter((r) => r.importado).length;
  const totalRegistros = dados.transacoes.length + dados.receitas.length;
  const anosLancamentos = [
    ...new Set([
      ...dados.transacoes.map((t) => t.data.slice(0, 4)),
      ...dados.receitas.map((r) => (r.dataRecebida ?? r.dataPrevista).slice(0, 4)),
      String(new Date().getFullYear()),
      mesAtual().slice(0, 4)
    ])
  ]
    .filter(Boolean)
    .sort()
    .reverse();
  const contarMes = (chave: string) =>
    dados.transacoes.filter((t) => mesDe(t.data) === chave).length +
    dados.receitas.filter((r) => mesDe(r.dataRecebida ?? r.dataPrevista) === chave).length;
  const nomeDoMembro = (id: string) =>
    casa?.membros.find((m) => m.usuarioId === id)?.nome ?? 'alguém';

  useEffect(() => {
    const ponte = typeof window === 'undefined' ? undefined : window.valdasDesktop;
    if (!ponte) return;
    ponte
      .versao()
      .then((versao) => setVersaoApp(versao))
      .catch(() => undefined);
  }, []);

  async function buscarAtualizacao() {
    const ponte = typeof window === 'undefined' ? undefined : window.valdasDesktop;
    if (!ponte) {
      window.alert('Disponível apenas no aplicativo instalado para Windows.');
      return;
    }
    setVerificandoAtualizacao(true);
    try {
      await ponte.buscarAtualizacao();
    } catch (falha) {
      window.alert(
        `Não foi possível verificar atualizações: ${falha instanceof Error ? falha.message : String(falha)}`
      );
    } finally {
      setVerificandoAtualizacao(false);
    }
  }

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

  async function carregarHistorico() {
    setCarregandoHistorico(true);
    setHistoricoErro('');
    try {
      const lista = await listarHistorico(90, 200);
      setHistorico(lista);
    } catch (falha) {
      const texto = falha instanceof Error ? falha.message : String(falha);
      setHistoricoErro(
        /function|does not exist|schema cache/i.test(texto)
          ? 'Histórico ainda não disponível. Execute a atualização SQL no Supabase.'
          : /network|fetch/i.test(texto)
            ? 'Sem conexão com a nuvem.'
            : texto
      );
    } finally {
      setCarregandoHistorico(false);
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

  async function criarPessoa(evento: FormEvent) {
    evento.preventDefault();
    setMensagemUsuario('');
    setCriando(true);
    try {
      const resultado = await criarUsuario({
        nome: novoNome,
        login: novoLogin,
        senha: novaSenha,
        email: novoEmail,
        cargo: novoCargo
      });
      setNovoNome('');
      setNovoLogin('');
      setNovaSenha('');
      setNovoEmail('');
      setNovoCargo('membro');
      await dados.recarregar();
      setMensagemUsuario(
        `Pessoa criada. Login: ${resultado.login}.${
          novoEmail.trim() ? '' : ' Se a confirmação de e-mail estiver ativa no Supabase, confirme antes de entrar.'
        }`
      );
    } catch (falha) {
      setMensagemUsuario(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setCriando(false);
    }
  }

  async function mudarCargo(membro: Membro, cargo: 'administrador' | 'membro') {
    const rotulo = cargo === 'administrador' ? 'Administrador' : 'Usuário';
    if (!window.confirm(`Definir ${membro.nome} como ${rotulo}?`)) return;
    setMensagemCasa('');
    try {
      await alterarCargo(membro.usuarioId, cargo);
      await dados.recarregar();
      setMensagemCasa(`Cargo de ${membro.nome} atualizado para ${rotulo}.`);
    } catch (falha) {
      setMensagemCasa(falha instanceof Error ? falha.message : String(falha));
    }
  }

  async function mudarLogin(membro: Membro) {
    const novo = window.prompt(`Novo usuário de login para ${membro.nome}:`, membro.login);
    if (!novo || novo.trim() === membro.login) return;
    setMensagemCasa('');
    try {
      const aplicado = await renomearLogin(membro.usuarioId, novo);
      await dados.recarregar();
      setMensagemCasa(`Login de ${membro.nome} agora é ${aplicado}.`);
    } catch (falha) {
      setMensagemCasa(falha instanceof Error ? falha.message : String(falha));
    }
  }

  async function limparDadosImportados() {
    if (importados <= 0) return;
    if (
      !window.confirm(
        `Isto apaga ${importados} registro(s) que vieram da planilha (lançamentos e entradas). Categorias e cartões ficam. Continuar?`
      )
    ) {
      return;
    }
    setLimpando(true);
    setMensagem('');
    try {
      const resultado = await limparImportados();
      await dados.recarregar();
      setMensagem(
        `Limpeza concluída: ${resultado.transacoes} lançamento(s) e ${resultado.receitas} entrada(s) importados removidos.`
      );
    } catch (falha) {
      setMensagem(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setLimpando(false);
    }
  }

  async function apagarLancamentos(mes: string | null) {
    const resultado = await limparLancamentos(mes);
    await dados.recarregar();
    setLimpezaAberta(false);
    setMensagem(
      `Limpeza concluída: ${resultado.transacoes} lançamento(s) e ${resultado.receitas} entrada(s) removidos.`
    );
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
                {casa.membros.map((m) => {
                  const ehDono = m.papel === 'dono';
                  const podeMudar =
                    souAdministrador &&
                    !ehDono &&
                    m.usuarioId !== conta.id &&
                    (souDono || m.papel === 'membro');
                  return (
                    <li key={m.usuarioId}>
                      <div>
                        <b>{m.nome}</b>
                        <small>
                          {m.login || 'sem login'} · {m.email}
                        </small>
                      </div>
                      <div className="dir">
                        {podeMudar ? (
                          <select
                            className="cargo-select"
                            value={m.papel}
                            onChange={(e) => {
                              const novo = e.target.value as 'administrador' | 'membro';
                              e.target.value = m.papel;
                              void mudarCargo(m, novo);
                            }}
                            title="Cargo na casa"
                          >
                            <option value="membro">Usuário</option>
                            <option value="administrador">Administrador</option>
                          </select>
                        ) : (
                          <span className={ehDono || m.papel === 'administrador' ? 'etiqueta ok' : 'etiqueta'}>
                            {ehDono
                              ? 'Administrador (dono)'
                              : m.papel === 'administrador'
                                ? 'Administrador'
                                : 'Usuário'}
                          </span>
                        )}
                        {souAdministrador ? (
                          <button
                            type="button"
                            className="icone-btn pequeno"
                            title="Alterar usuário de login"
                            aria-label="Alterar usuário de login"
                            onClick={() => void mudarLogin(m)}
                          >
                            <IconeEditar tamanho={14} />
                          </button>
                        ) : null}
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
                  );
                })}
              </ul>

              {souAdministrador ? (
                <form className="form-entrar-casa" onSubmit={criarPessoa}>
                  <h3 className="subtitulo">Nova pessoa</h3>
                  <div className="grade-campos">
                    <label className="campo curto">
                      <span>Nome</span>
                      <input
                        value={novoNome}
                        onChange={(e) => setNovoNome(e.target.value)}
                        placeholder="Ex.: Beatriz"
                        required
                      />
                    </label>
                    <label className="campo curto">
                      <span>Usuário</span>
                      <input
                        value={novoLogin}
                        onChange={(e) => setNovoLogin(e.target.value.toLowerCase())}
                        placeholder="beatriz"
                        autoComplete="off"
                        required
                      />
                    </label>
                    <label className="campo curto">
                      <span>Senha inicial</span>
                      <input
                        type="password"
                        value={novaSenha}
                        onChange={(e) => setNovaSenha(e.target.value)}
                        placeholder="mínimo 6"
                        autoComplete="new-password"
                        minLength={6}
                        required
                      />
                    </label>
                    <label className="campo">
                      <span>E-mail (opcional)</span>
                      <input
                        type="email"
                        value={novoEmail}
                        onChange={(e) => setNovoEmail(e.target.value)}
                        placeholder="deixe vazio para criar um interno"
                        autoComplete="off"
                      />
                    </label>
                    <label className="campo curto">
                      <span>Cargo</span>
                      <select
                        value={novoCargo}
                        onChange={(e) => setNovoCargo(e.target.value as 'administrador' | 'membro')}
                      >
                        <option value="membro">Usuário</option>
                        <option value="administrador">Administrador</option>
                      </select>
                    </label>
                    <div className="acoes-form" style={{ marginTop: 0 }}>
                      <button className="secundario" type="submit" disabled={criando}>
                        {criando ? 'Criando...' : 'Criar pessoa'}
                      </button>
                    </div>
                  </div>
                  <p className="nota">
                    Sem e-mail, o app cria <b>usuario@valdas.app</b> (não envia mensagens). Se a confirmação
                    de e-mail estiver ativa no Supabase, a pessoa precisa confirmar antes de entrar.
                  </p>
                  {mensagemUsuario ? <p className="nota">{mensagemUsuario}</p> : null}
                </form>
              ) : null}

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
            {souAdministrador ? (
              <>
                <button
                  className="secundario perigo"
                  onClick={() => setLimpezaAberta(true)}
                  disabled={totalRegistros <= 0}
                  title="Apaga lançamentos e entradas de um período ou de tudo"
                >
                  Apagar lançamentos ({totalRegistros})
                </button>
                <button
                  className="secundario"
                  onClick={() => void limparDadosImportados()}
                  disabled={limpando || importados <= 0}
                  title="Apaga apenas os lançamentos e entradas que vieram da planilha"
                >
                  {limpando ? 'Limpando...' : `Limpar dados importados${importados ? ` (${importados})` : ''}`}
                </button>
              </>
            ) : null}
          </div>
        </article>
      </div>

      <article className="painel">
        <div className="painel-cabecalho">
          <h2>Atualizações do aplicativo</h2>
          {versaoApp ? <span className="muted">Versão {versaoApp}</span> : null}
        </div>
        <p className="muted">
          Verifica se há uma versão mais recente do Valdas para Windows publicada no GitHub. Se houver,
          você pode baixar e instalar na hora.
        </p>
        <div className="acoes-form">
          <button
            className="secundario"
            type="button"
            onClick={() => void buscarAtualizacao()}
            disabled={verificandoAtualizacao}
          >
            {verificandoAtualizacao ? 'Verificando...' : 'Buscar atualização'}
          </button>
        </div>
      </article>

      <article className="painel">
        <div className="painel-cabecalho">
          <h2>Histórico de operações</h2>
          <span className="muted">últimos 90 dias</span>
        </div>
        <p className="muted">
          Quem criou, alterou ou excluiu lançamentos, entradas, cartões, contas fixas e reserva.
        </p>
        <div className="acoes-form">
          <button
            className="secundario"
            type="button"
            onClick={() => void carregarHistorico()}
            disabled={carregandoHistorico}
          >
            {carregandoHistorico ? 'Carregando...' : historico ? 'Atualizar histórico' : 'Ver histórico'}
          </button>
        </div>
        {historicoErro ? <p className="nota">{historicoErro}</p> : null}
        {historico ? (
          historico.length === 0 ? (
            <p className="vazio">Nenhuma operação registrada ainda.</p>
          ) : (
            <div className="tabela-caixa" style={{ marginTop: 10 }}>
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Quando</th>
                    <th>Quem</th>
                    <th>Operação</th>
                    <th>O que</th>
                  </tr>
                </thead>
                <tbody>
                  {historico.map((item) => (
                    <tr key={item.id}>
                      <td>{dataHoraHistorico(item.criadoEm)}</td>
                      <td>{item.usuario}</td>
                      <td>
                        {ROTULO_ACAO[item.acao] ?? item.acao}{' '}
                        {ROTULO_TABELA[item.tabela] ?? item.tabela}
                      </td>
                      <td>{item.descricao}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </article>

      <article className="painel">
        <div className="painel-cabecalho">
          <h2>Autorizações de exclusão</h2>
          <span className="muted">{dados.autorizacoes.length} registro(s)</span>
        </div>
        <p className="muted">
          Exclusões feitas por Usuário com a senha de um Administrador ficam registradas aqui.
        </p>
        {dados.autorizacoes.length === 0 ? (
          <p className="vazio">Nenhuma autorização registrada.</p>
        ) : (
          <ul className="lista-autorizacoes">
            {dados.autorizacoes.map((a) => (
              <li key={a.id}>
                <div>
                  <b>{a.descricao || a.tabela}</b>
                  <small>
                    {a.criadoEm ? formatarData(a.criadoEm.slice(0, 10)) : '—'} ·{' '}
                    {nomeDoMembro(a.solicitanteId)} pediu · {nomeDoMembro(a.autorizadorId)} autorizou
                  </small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </article>

      {souAdministrador ? <ImportarPlanilha dados={dados} /> : null}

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

      {limpezaAberta ? (
        <LimparModal
          mesInicial={mesAtual()}
          anos={anosLancamentos}
          totalTudo={totalRegistros}
          contarMes={contarMes}
          onConfirmar={apagarLancamentos}
          onFechar={() => setLimpezaAberta(false)}
        />
      ) : null}
    </section>
  );
}
