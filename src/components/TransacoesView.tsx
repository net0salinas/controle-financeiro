'use client';

import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import ModalData from './ModalData';
import SeletorMes from './SeletorMes';
import AutorizacaoModal from './AutorizacaoModal';
import { atualizarTransacao, excluirTransacao, novaTransacao } from '@/lib/repos';
import { abrirAnexo, copiarLinkDoAnexo, enviarAnexo } from '@/lib/anexos';
import { excluirComAutorizacao } from '@/lib/autorizacao';
import { copiarTexto } from '@/lib/clipboard';
import {
  IconeAnexo,
  IconeDesmarcar,
  IconeEditar,
  IconeExcluir,
  IconeLink,
  IconePagamento,
  IconePix
} from './icones';
import { dataParaISO, formatarData, hojeISO, isoParaData, mesAtual, moeda, paraNumero } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';
import type { FormaPagamento, Transacao } from '@/lib/tipos';

const FORMAS: { valor: FormaPagamento; rotulo: string }[] = [
  { valor: 'pix', rotulo: 'Pix' },
  { valor: 'debito', rotulo: 'Débito' },
  { valor: 'credito', rotulo: 'Crédito' },
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
  { valor: 'boleto', rotulo: 'Boleto' },
  { valor: 'folha', rotulo: 'Folha de pagamento' },
  { valor: 'va', rotulo: 'Vale alimentação' },
  { valor: 'vale', rotulo: 'Vale' }
];

const ROTULO_FORMA = Object.fromEntries(FORMAS.map((f) => [f.valor, f.rotulo])) as Record<FormaPagamento, string>;

const ORDENS = [
  { valor: 'data-desc', rotulo: 'Data (mais recente)' },
  { valor: 'data-asc', rotulo: 'Data (mais antiga)' },
  { valor: 'valor-desc', rotulo: 'Valor (maior primeiro)' },
  { valor: 'valor-asc', rotulo: 'Valor (menor primeiro)' },
  { valor: 'descricao-asc', rotulo: 'Descrição (A → Z)' }
];

const TAMANHO_MAXIMO_ANEXO = 15 * 1024 * 1024;

type Formulario = {
  data: string;
  descricao: string;
  valor: string;
  categoriaId: string;
  forma: FormaPagamento;
  cartaoId: string;
  status: 'pago' | 'pendente';
  parcelas: string;
  parcelaAtual: string;
  pessoa: string;
  assinatura: boolean;
  codigoPagamento: string;
  observacoes: string;
};

const vazio = (): Formulario => ({
  data: hojeISO(),
  descricao: '',
  valor: '',
  categoriaId: '',
  forma: 'pix',
  cartaoId: '',
  status: 'pago',
  parcelas: '1',
  parcelaAtual: '1',
  pessoa: '',
  assinatura: false,
  codigoPagamento: '',
  observacoes: ''
});

type PedidoExclusao = {
  descricao: string;
  tabela: string;
  registroId: string;
  executar: (cliente: SupabaseClient) => Promise<void>;
};

export default function TransacoesView({
  dados,
  souAdministrador
}: {
  dados: DadosApp;
  souAdministrador: boolean;
}) {
  const [mes, setMes] = useState(mesAtual());
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState('');
  const [cartaoFiltro, setCartaoFiltro] = useState('');
  const [pessoaFiltro, setPessoaFiltro] = useState('');
  const [ordem, setOrdem] = useState('data-desc');
  const [form, setForm] = useState<Formulario>(vazio());
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [removerAnexo, setRemoverAnexo] = useState(false);
  const [pagando, setPagando] = useState<Transacao | null>(null);
  const [pedido, setPedido] = useState<PedidoExclusao | null>(null);
  const [formaAntesCartao, setFormaAntesCartao] = useState<FormaPagamento | null>(null);

  const categoriaNome = (id: string | null) =>
    dados.categorias.find((c) => c.id === id)?.nome ?? 'Sem categoria';
  const categoriaCor = (id: string | null) =>
    dados.categorias.find((c) => c.id === id)?.cor ?? '#94a1b1';
  const cartaoNome = (id: string | null) => dados.cartoes.find((c) => c.id === id)?.nome ?? '—';
  const nomeDoMembro = (id: string | null | undefined) =>
    dados.casa?.membros.find((m) => m.usuarioId === id)?.nome ?? '';
  const mostrarAutor = (dados.casa?.membros.length ?? 0) > 1;
  const emEdicao = editandoId ? dados.transacoes.find((t) => t.id === editandoId) ?? null : null;

  const pessoas = useMemo(
    () =>
      [...new Set(dados.transacoes.map((t) => t.pessoa).filter((p): p is string => Boolean(p)))].sort(
        (a, b) => a.localeCompare(b)
      ),
    [dados.transacoes]
  );

  const anos = useMemo(() => {
    const conjunto = new Set(dados.transacoes.map((t) => t.data.slice(0, 4)));
    conjunto.add(String(new Date().getFullYear()));
    conjunto.add(mes.slice(0, 4));
    return [...conjunto].filter(Boolean).sort().reverse();
  }, [dados.transacoes, mes]);

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const filtrada = dados.transacoes.filter((t) => {
      if (mes && !t.data.startsWith(mes)) return false;
      if (status && t.status !== status) return false;
      if (cartaoFiltro && t.cartaoId !== cartaoFiltro) return false;
      if (pessoaFiltro && (t.pessoa ?? '') !== pessoaFiltro) return false;
      if (termo && !`${t.descricao} ${categoriaNome(t.categoriaId)}`.toLowerCase().includes(termo))
        return false;
      return true;
    });
    const ordenada = [...filtrada];
    if (ordem === 'data-asc') ordenada.sort((a, b) => a.data.localeCompare(b.data));
    else if (ordem === 'valor-desc') ordenada.sort((a, b) => b.valor - a.valor);
    else if (ordem === 'valor-asc') ordenada.sort((a, b) => a.valor - b.valor);
    else if (ordem === 'descricao-asc')
      ordenada.sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));
    else ordenada.sort((a, b) => b.data.localeCompare(a.data));
    return ordenada;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados.transacoes, dados.categorias, mes, busca, status, cartaoFiltro, pessoaFiltro, ordem]);

  const totalPago = lista.filter((t) => t.status === 'pago').reduce((s, t) => s + t.valor, 0);
  const totalPendente = lista.filter((t) => t.status === 'pendente').reduce((s, t) => s + t.valor, 0);

  function abrirNovo() {
    setForm(vazio());
    setEditandoId(null);
    setFormaAntesCartao(null);
    setArquivo(null);
    setRemoverAnexo(false);
    setAberto(true);
    setAviso('');
    setMensagem('');
  }

  function editar(t: Transacao) {
    setForm({
      data: t.data,
      descricao: t.descricao,
      valor: String(t.valor).replace('.', ','),
      categoriaId: t.categoriaId ?? '',
      forma: t.forma,
      cartaoId: t.cartaoId ?? '',
      status: t.status,
      parcelas: '1',
      parcelaAtual: '1',
      pessoa: t.pessoa ?? '',
      assinatura: t.assinatura,
      codigoPagamento: t.codigoPagamento ?? '',
      observacoes: t.observacoes ?? ''
    });
    setEditandoId(t.id);
    setFormaAntesCartao(null);
    setArquivo(null);
    setRemoverAnexo(false);
    setAberto(true);
    setAviso('');
    setMensagem('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const valor = paraNumero(form.valor);
    if (!form.descricao.trim()) return setAviso('Informe a descrição.');
    if (valor <= 0) return setAviso('Informe um valor maior que zero.');
    const totalParcelas = Math.min(Math.max(parseInt(form.parcelas, 10) || 1, 1), 48);
    const parcelaInicial = parseInt(form.parcelaAtual, 10) || 1;
    if (!editandoId && totalParcelas > 1 && (parcelaInicial < 1 || parcelaInicial > totalParcelas)) {
      return setAviso(`A parcela atual deve estar entre 1 e ${totalParcelas}.`);
    }
    if (arquivo && arquivo.size > TAMANHO_MAXIMO_ANEXO) {
      return setAviso('O anexo é grande demais (máximo 15 MB).');
    }

    setSalvando(true);
    setAviso('');
    setMensagem('');
    try {
      // Anexo: envia (ou guarda offline) antes de gravar o lançamento.
      let anexoCaminho = emEdicao?.anexoCaminho ?? null;
      let anexoNome = emEdicao?.anexoNome ?? null;
      let anexoOffline = false;
      if (removerAnexo && !arquivo) {
        anexoCaminho = null;
        anexoNome = null;
      }
      if (arquivo) {
        const casaId = dados.casa?.id;
        if (!casaId) throw new Error('Casa não encontrada. Recarregue o aplicativo.');
        const enviado = await enviarAnexo(casaId, arquivo, editandoId);
        anexoCaminho = enviado.caminho;
        anexoNome = enviado.nome;
        anexoOffline = enviado.offline;
      }

      const comum = {
        data: form.data,
        descricao: form.descricao.trim(),
        categoriaId: form.categoriaId || null,
        forma: form.forma,
        cartaoId: form.forma === 'credito' ? form.cartaoId || null : null,
        status: form.status,
        dataPagamento: form.status === 'pago' ? emEdicao?.dataPagamento ?? hojeISO() : null,
        pessoa: form.pessoa.trim() || null,
        assinatura: form.assinatura,
        codigoPagamento: form.codigoPagamento.trim() || null,
        observacoes: form.observacoes.trim() || null
      };

      if (editandoId) {
        await atualizarTransacao(editandoId, {
          ...comum,
          valor,
          anexoNome,
          anexoCaminho
        });
      } else {
        const parcelas = totalParcelas;
        if (parcelas === 1) {
          await novaTransacao({
            ...comum,
            valor,
            parcelaNumero: null,
            parcelaTotal: null,
            grupoParcela: null,
            contaFixaId: null,
            anexoNome,
            anexoCaminho
          });
        } else {
          const atual = Math.min(Math.max(parcelaInicial, 1), parcelas);
          const grupo = crypto.randomUUID();
          const inicio = isoParaData(form.data);
          for (let numero = atual; numero <= parcelas; numero += 1) {
            const indice = numero - atual;
            const data = new Date(inicio.getFullYear(), inicio.getMonth() + indice, inicio.getDate());
            await novaTransacao({
              ...comum,
              data: dataParaISO(data),
              valor,
              // Só a parcela atual herda a situacao escolhida (ex.: Pago hoje);
              // as futuras nascem "A pagar" para dar a baixa no dia do vencimento.
              status: numero === atual ? comum.status : 'pendente',
              dataPagamento: numero === atual ? comum.dataPagamento : null,
              parcelaNumero: numero,
              parcelaTotal: parcelas,
              grupoParcela: grupo,
              contaFixaId: null,
              anexoNome: numero === atual ? anexoNome : null,
              anexoCaminho: numero === atual ? anexoCaminho : null
            });
          }
        }
      }

      setAberto(false);
      setForm(vazio());
      setEditandoId(null);
      setArquivo(null);
      setRemoverAnexo(false);
      await dados.recarregar();
      setMensagem(
        `Lançamento salvo.${anexoOffline ? ' O anexo será enviado quando a conexão voltar.' : ''}`
      );
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function registrarPagamento(t: Transacao, data: string) {
    await atualizarTransacao(t.id, { status: 'pago', dataPagamento: data });
    setPagando(null);
    await dados.recarregar();
    setMensagem(`"${t.descricao}" marcado como pago em ${formatarData(data)}.`);
  }

  async function desmarcar(t: Transacao) {
    await atualizarTransacao(t.id, { status: 'pendente', dataPagamento: null });
    await dados.recarregar();
  }

  async function remover(t: Transacao) {
    if (souAdministrador) {
      if (!window.confirm(`Excluir "${t.descricao}"?`)) return;
      try {
        await excluirTransacao(t.id);
        await dados.recarregar();
      } catch (falha) {
        setMensagem(falha instanceof Error ? falha.message : String(falha));
      }
      return;
    }
    setPedido({
      descricao: `Excluir "${t.descricao}" · ${moeda(t.valor)} · ${formatarData(t.data)}`,
      tabela: 'transacoes',
      registroId: t.id,
      executar: async (cliente) => {
        const { error } = await cliente.from('transacoes').delete().eq('id', t.id);
        if (error) throw new Error(error.message);
      }
    });
  }

  async function autorizar(login: string, senha: string) {
    if (!pedido) return;
    await excluirComAutorizacao({ login, senha, ...pedido });
    setPedido(null);
    await dados.recarregar();
    setMensagem('Exclusão autorizada e registrada.');
  }

  async function copiarPix(t: Transacao) {
    if (!t.codigoPagamento) return;
    try {
      await copiarTexto(t.codigoPagamento);
      setMensagem('Código Pix copiado.');
    } catch {
      setMensagem('Não foi possível copiar o código.');
    }
  }

  async function abrirBoleto(t: Transacao) {
    if (!t.anexoCaminho) return;
    try {
      await abrirAnexo(t.anexoCaminho);
    } catch (falha) {
      setMensagem(falha instanceof Error ? falha.message : String(falha));
    }
  }

  async function compartilhar(t: Transacao) {
    if (!t.anexoCaminho) return;
    try {
      await copiarLinkDoAnexo(t.anexoCaminho);
      setMensagem('Link do anexo copiado (válido por 24 horas). Envie para quem vai pagar.');
    } catch (falha) {
      setMensagem(falha instanceof Error ? falha.message : String(falha));
    }
  }

  const totalParcelasForm = Math.min(Math.max(parseInt(form.parcelas, 10) || 1, 1), 48);
  const parcelaAtualForm = Math.min(Math.max(parseInt(form.parcelaAtual, 10) || 1, 1), totalParcelasForm);

  return (
    <section className="pagina">
      <div className="barra-acoes">
        <div className="filtro-linha">
          <SeletorMes mes={mes} anos={anos} onChange={setMes} />
          <label className="campo">
            <span>Buscar</span>
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Descrição ou categoria" />
          </label>
          <label className="campo curto">
            <span>Situação</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Todas</option>
              <option value="pago">Pagas</option>
              <option value="pendente">Pendentes</option>
            </select>
          </label>
          <label className="campo curto">
            <span>Cartão</span>
            <select value={cartaoFiltro} onChange={(e) => setCartaoFiltro(e.target.value)}>
              <option value="">Todos</option>
              {dados.cartoes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="campo curto">
            <span>Pessoa</span>
            <select value={pessoaFiltro} onChange={(e) => setPessoaFiltro(e.target.value)}>
              <option value="">Todas</option>
              {pessoas.map((nome) => (
                <option key={nome} value={nome}>
                  {nome}
                </option>
              ))}
            </select>
          </label>
          <label className="campo curto">
            <span>Ordenar por</span>
            <select value={ordem} onChange={(e) => setOrdem(e.target.value)}>
              {ORDENS.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button className="primario" onClick={abrirNovo}>
          ＋ Novo lançamento
        </button>
      </div>

      {mensagem && !aberto ? <p className="nota sucesso">{mensagem}</p> : null}

      {aberto ? (
        <form className="painel formulario" onSubmit={salvar}>
          <div className="painel-cabecalho">
            <h2>{editandoId ? 'Editar lançamento' : 'Novo lançamento'}</h2>
            <button type="button" className="texto" onClick={() => setAberto(false)}>
              Fechar
            </button>
          </div>

          <div className="grade-campos">
            <label className="campo">
              <span>Data</span>
              <input
                type="date"
                value={form.data}
                onChange={(e) => setForm({ ...form, data: e.target.value })}
                required
              />
            </label>
            <label className="campo largo">
              <span>Descrição</span>
              <input
                value={form.descricao}
                onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                placeholder="Ex.: Mercado, farmácia, parcela do notebook"
                required
              />
            </label>
            <label className="campo curto">
              <span>Valor (R$)</span>
              <input
                value={form.valor}
                onChange={(e) => setForm({ ...form, valor: e.target.value })}
                placeholder="0,00"
                inputMode="decimal"
                required
              />
            </label>
            <label className="campo">
              <span>Categoria</span>
              <select value={form.categoriaId} onChange={(e) => setForm({ ...form, categoriaId: e.target.value })}>
                <option value="">Sem categoria</option>
                {dados.categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              <span>Forma</span>
              <select
                value={form.forma}
                onChange={(e) => {
                  const nova = e.target.value as FormaPagamento;
                  setFormaAntesCartao(null);
                  setForm({ ...form, forma: nova, cartaoId: nova === 'credito' ? form.cartaoId : '' });
                }}
              >
                {FORMAS.map((f) => (
                  <option key={f.valor} value={f.valor}>
                    {f.rotulo}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo">
              <span>Cartão</span>
              <select
                value={form.cartaoId}
                onChange={(e) => {
                  const escolhido = e.target.value;
                  if (escolhido) {
                    if (form.forma !== 'credito') setFormaAntesCartao(form.forma);
                    setForm({ ...form, cartaoId: escolhido, forma: 'credito' });
                  } else {
                    const volta =
                      form.forma === 'credito' && formaAntesCartao ? formaAntesCartao : form.forma;
                    setFormaAntesCartao(null);
                    setForm({ ...form, cartaoId: '', forma: volta });
                  }
                }}
              >
                <option value="">Sem cartão</option>
                {dados.cartoes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="campo curto">
              <span>Pessoa</span>
              <input
                list="pessoas-conhecidas"
                value={form.pessoa}
                onChange={(e) => setForm({ ...form, pessoa: e.target.value })}
                placeholder="Opcional"
              />
              <datalist id="pessoas-conhecidas">
                {pessoas.map((nome) => (
                  <option key={nome} value={nome} />
                ))}
              </datalist>
            </label>
            <label className="campo caixa">
              <span>Assinatura</span>
              <input
                type="checkbox"
                checked={form.assinatura}
                onChange={(e) => setForm({ ...form, assinatura: e.target.checked })}
              />
              <small>Mensal</small>
            </label>
            <label className="campo curto">
              <span>Situação</span>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as 'pago' | 'pendente' })}
              >
                <option value="pago">Pago</option>
                <option value="pendente">A pagar</option>
              </select>
            </label>
            {!editandoId ? (
              <>
                <label className="campo curto">
                  <span>Parcelas</span>
                  <input
                    type="number"
                    min={1}
                    max={48}
                    value={form.parcelas}
                    onChange={(e) => setForm({ ...form, parcelas: e.target.value })}
                  />
                  {totalParcelasForm > 1 ? (
                    <small className="anexo-info">
                      Serão criadas {totalParcelasForm - parcelaAtualForm + 1} parcela(s) (
                      {parcelaAtualForm} a {totalParcelasForm})
                      {paraNumero(form.valor) > 0 ? ` de ${moeda(paraNumero(form.valor))} cada` : ''}.
                      O valor informado é o de cada parcela.
                    </small>
                  ) : null}
                </label>
                {totalParcelasForm > 1 ? (
                  <label className="campo curto">
                    <span>Está na parcela</span>
                    <input
                      type="number"
                      min={1}
                      max={totalParcelasForm}
                      value={form.parcelaAtual}
                      onChange={(e) => setForm({ ...form, parcelaAtual: e.target.value })}
                    />
                  </label>
                ) : null}
              </>
            ) : null}
            <label className="campo largo">
              <span>Código Pix / código de barras</span>
              <textarea
                rows={2}
                value={form.codigoPagamento}
                onChange={(e) => setForm({ ...form, codigoPagamento: e.target.value })}
                placeholder="Cole aqui a chave Pix ou a linha digitável do boleto (opcional)"
              />
            </label>
            <div className="campo largo">
              <span>Anexo (boleto ou comprovante)</span>
              <input
                type="file"
                accept="application/pdf,image/*"
                onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
              />
              {arquivo ? <small className="anexo-info">Selecionado: {arquivo.name}</small> : null}
              {!arquivo && emEdicao?.anexoNome ? (
                <small className="anexo-info">
                  Atual: {emEdicao.anexoNome}{' '}
                  <button type="button" className="texto" onClick={() => void abrirBoleto(emEdicao)}>
                    abrir
                  </button>
                  <label className="inline-check">
                    <input
                      type="checkbox"
                      checked={removerAnexo}
                      onChange={(e) => setRemoverAnexo(e.target.checked)}
                    />{' '}
                    remover
                  </label>
                </small>
              ) : null}
              {form.parcelas !== '1' && !editandoId ? (
                <small className="anexo-info">Em compras parceladas, o anexo fica na primeira parcela.</small>
              ) : null}
            </div>
            <label className="campo largo">
              <span>Observações</span>
              <input
                value={form.observacoes}
                onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                placeholder="Opcional"
              />
            </label>
          </div>

          {aviso ? <p className="erro">{aviso}</p> : null}

          <div className="acoes-form">
            <button className="primario" type="submit" disabled={salvando}>
              {salvando ? 'Salvando...' : editandoId ? 'Salvar alterações' : 'Salvar lançamento'}
            </button>
            <button type="button" className="secundario" onClick={() => setAberto(false)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : null}

      <div className="resumo-lista">
        <span>
          <b>{lista.length}</b> lançamento(s)
        </span>
        <span className="ok">Pagas: {moeda(totalPago)}</span>
        <span className="alerta">A pagar: {moeda(totalPendente)}</span>
      </div>

      <div className="painel tabela-caixa">
        {lista.length === 0 ? (
          <p className="vazio">Nenhum lançamento nesse filtro.</p>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Forma</th>
                <th className="num">Valor</th>
                <th>Situação</th>
                <th>Pix / anexo</th>
                <th className="acoes" />
              </tr>
            </thead>
            <tbody>
              {lista.map((t) => (
                <tr key={t.id}>
                  <td>{formatarData(t.data)}</td>
                  <td>
                    <b>{t.descricao}</b>
                    {t.parcelaTotal ? <small className="parcela">{t.parcelaNumero}/{t.parcelaTotal}</small> : null}
                    {t.pessoa ? <small className="pessoa">{t.pessoa}</small> : null}
                    {t.assinatura ? <small className="assinatura" title="Assinatura mensal">↻</small> : null}
                    {t.notaMercado ? <small className="selo-mercado">Mercado</small> : null}
                    {mostrarAutor && t.usuarioId && nomeDoMembro(t.usuarioId) !== (t.pessoa ?? '') ? (
                      <small className="autor" title="Quem registrou">
                        por {nomeDoMembro(t.usuarioId)}
                      </small>
                    ) : null}
                  </td>
                  <td>
                    <span className="ponto" style={{ background: categoriaCor(t.categoriaId) }} />
                    {categoriaNome(t.categoriaId)}
                  </td>
                  <td>
                    {ROTULO_FORMA[t.forma]}
                    {t.forma === 'credito' ? ` · ${cartaoNome(t.cartaoId)}` : ''}
                  </td>
                  <td className="num">{moeda(t.valor)}</td>
                  <td>
                    <span className={t.status === 'pago' ? 'etiqueta ok' : 'etiqueta alerta'}>
                      {t.status === 'pago' ? 'Pago' : 'A pagar'}
                    </span>
                    {t.status === 'pago' && t.dataPagamento ? (
                      <small className="pago-em">{formatarData(t.dataPagamento)}</small>
                    ) : null}
                  </td>
                  <td className="acoes pagamento">
                    <div className="acoes-col">
                      {t.codigoPagamento ? (
                        <button
                          type="button"
                          className="icone-btn anexo"
                          title="Copiar código Pix"
                          aria-label="Copiar código Pix"
                          onClick={() => void copiarPix(t)}
                        >
                          <IconePix />
                        </button>
                      ) : null}
                      {t.anexoCaminho ? (
                        <>
                          <button
                            type="button"
                            className="icone-btn anexo"
                            title={t.anexoNome ? `Abrir anexo (${t.anexoNome})` : 'Abrir anexo'}
                            aria-label="Abrir anexo"
                            onClick={() => void abrirBoleto(t)}
                          >
                            <IconeAnexo />
                          </button>
                          <button
                            type="button"
                            className="icone-btn anexo"
                            title="Copiar link válido por 24h"
                            aria-label="Copiar link do anexo"
                            onClick={() => void compartilhar(t)}
                          >
                            <IconeLink />
                          </button>
                        </>
                      ) : null}
                      {!t.codigoPagamento && !t.anexoCaminho ? <span className="muted">—</span> : null}
                    </div>
                  </td>
                  <td className="acoes">
                    <div className="acoes-col">
                      {t.status === 'pendente' ? (
                        <button
                          type="button"
                          className="icone-btn pagamento"
                          title="Registrar pagamento"
                          aria-label="Registrar pagamento"
                          onClick={() => setPagando(t)}
                        >
                          <IconePagamento />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="icone-btn"
                          title="Desmarcar pagamento"
                          aria-label="Desmarcar pagamento"
                          onClick={() => void desmarcar(t)}
                        >
                          <IconeDesmarcar />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icone-btn"
                        title="Editar"
                        aria-label="Editar lançamento"
                        onClick={() => editar(t)}
                      >
                        <IconeEditar />
                      </button>
                      <button
                        type="button"
                        className="icone-btn perigo"
                        title="Excluir"
                        aria-label="Excluir lançamento"
                        onClick={() => void remover(t)}
                      >
                        <IconeExcluir />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pagando ? (
        <ModalData
          titulo="Registrar pagamento"
          descricao={`${pagando.descricao} · ${moeda(pagando.valor)}`}
          rotulo="Data do pagamento"
          inicial={hojeISO()}
          textoConfirmar="Confirmar pagamento"
          onConfirmar={(data) => registrarPagamento(pagando, data)}
          onFechar={() => setPagando(null)}
        />
      ) : null}

      {pedido ? (
        <AutorizacaoModal
          descricao={pedido.descricao}
          onAutorizar={autorizar}
          onFechar={() => setPedido(null)}
        />
      ) : null}
    </section>
  );
}
