'use client';

import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import ModalData from './ModalData';
import SeletorMes from './SeletorMes';
import AutorizacaoModal from './AutorizacaoModal';
import { IconeAnexo, IconeExcluir, IconePagamento } from './icones';
import { atualizarTransacao, excluirTransacao, novaTransacao } from '@/lib/repos';
import { abrirAnexo, enviarAnexo } from '@/lib/anexos';
import { excluirComAutorizacao } from '@/lib/autorizacao';
import { formatarData, hojeISO, mesAtual, mesDe, moeda, nomeMes, nomeMesCurto, paraNumero } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';
import type { FormaPagamento, Transacao } from '@/lib/tipos';

const FORMAS_PAGAMENTO: { valor: FormaPagamento; rotulo: string }[] = [
  { valor: 'pix', rotulo: 'Pix' },
  { valor: 'debito', rotulo: 'Débito' },
  { valor: 'dinheiro', rotulo: 'Dinheiro' }
];

const TAMANHO_MAXIMO_ANEXO = 15 * 1024 * 1024;

type Cobranca = { ids: string[]; titulo: string; detalhe: string };

type PedidoExclusao = {
  descricao: string;
  tabela: string;
  registroId: string;
  executar: (cliente: SupabaseClient) => Promise<void>;
};

export default function MercadoView({
  dados,
  souAdministrador
}: {
  dados: DadosApp;
  souAdministrador: boolean;
}) {
  const [mes, setMes] = useState(mesAtual());
  const [data, setData] = useState(hojeISO());
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [pagando, setPagando] = useState<Cobranca | null>(null);
  const [pedido, setPedido] = useState<PedidoExclusao | null>(null);

  const notas = useMemo(() => dados.transacoes.filter((t) => t.notaMercado), [dados.transacoes]);

  const anos = useMemo(() => {
    const conjunto = new Set(notas.map((t) => t.data.slice(0, 4)));
    conjunto.add(String(new Date().getFullYear()));
    conjunto.add(mes.slice(0, 4));
    return [...conjunto].filter(Boolean).sort().reverse();
  }, [notas, mes]);

  const categoriaPadrao = useMemo(() => {
    const achada = dados.categorias.find(
      (c) => c.nome.toLowerCase() === 'alimentação' || c.nome.toLowerCase() === 'alimentacao'
    );
    return achada?.id ?? '';
  }, [dados.categorias]);

  useEffect(() => {
    if (!categoriaId && categoriaPadrao) setCategoriaId(categoriaPadrao);
  }, [categoriaId, categoriaPadrao]);

  const doMes = useMemo(
    () => notas.filter((t) => mesDe(t.data) === mes).sort((a, b) => b.data.localeCompare(a.data)),
    [notas, mes]
  );
  const totalMes = doMes.reduce((soma, t) => soma + t.valor, 0);
  const pagoMes = doMes.filter((t) => t.status === 'pago').reduce((soma, t) => soma + t.valor, 0);
  const aPagarMes = doMes.filter((t) => t.status === 'pendente').reduce((soma, t) => soma + t.valor, 0);
  const maiorNota = [...doMes].sort((a, b) => b.valor - a.valor)[0];

  const anteriores = useMemo(() => {
    const mapa = new Map<string, Transacao[]>();
    for (const t of notas) {
      if (t.status !== 'pendente') continue;
      const chave = mesDe(t.data);
      if (chave >= mes) continue;
      const lista = mapa.get(chave) ?? [];
      lista.push(t);
      mapa.set(chave, lista);
    }
    return [...mapa.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([chave, lista]) => ({
        chave,
        lista,
        total: lista.reduce((soma, t) => soma + t.valor, 0)
      }));
  }, [notas, mes]);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const valorNumero = paraNumero(valor);
    if (!(valorNumero > 0)) return setAviso('Informe o valor da nota.');
    if (arquivo && arquivo.size > TAMANHO_MAXIMO_ANEXO) {
      return setAviso('O arquivo é grande demais (máximo 15 MB).');
    }

    setSalvando(true);
    setAviso('');
    setMensagem('');
    try {
      let anexoCaminho: string | null = null;
      let anexoNome: string | null = null;
      let offline = false;
      if (arquivo) {
        const casaId = dados.casa?.id;
        if (!casaId) throw new Error('Casa não encontrada. Recarregue o aplicativo.');
        const enviado = await enviarAnexo(casaId, arquivo, null);
        anexoCaminho = enviado.caminho;
        anexoNome = enviado.nome;
        offline = enviado.offline;
      }

      await novaTransacao({
        data,
        descricao: descricao.trim() || 'Mercado',
        categoriaId: categoriaId || null,
        valor: valorNumero,
        forma: 'pix',
        cartaoId: null,
        status: 'pendente',
        dataPagamento: null,
        parcelaNumero: null,
        parcelaTotal: null,
        grupoParcela: null,
        contaFixaId: null,
        pessoa: null,
        assinatura: false,
        notaMercado: true,
        codigoPagamento: null,
        anexoNome,
        anexoCaminho,
        observacoes: 'Nota do mercado'
      });

      setValor('');
      setDescricao('');
      setArquivo(null);
      setData(hojeISO());
      await dados.recarregar();
      setMensagem(
        `Nota adicionada.${offline ? ' O anexo será enviado quando a conexão voltar.' : ''}`
      );
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function pagar(dataPagamento: string, forma?: string) {
    if (!pagando) return;
    const alvo = pagando;
    for (const id of alvo.ids) {
      await atualizarTransacao(id, {
        status: 'pago',
        dataPagamento: dataPagamento,
        forma: (forma as FormaPagamento) || 'pix'
      });
    }
    setPagando(null);
    await dados.recarregar();
    setMensagem(
      alvo.ids.length === 1
        ? 'Nota paga.'
        : `${alvo.ids.length} notas pagas. Total ${moeda(alvo.ids.length ? totalDaCobranca(alvo.ids) : 0)}.`
    );
  }

  function totalDaCobranca(ids: string[]): number {
    return notas.filter((t) => ids.includes(t.id)).reduce((soma, t) => soma + t.valor, 0);
  }

  async function remover(t: Transacao) {
    if (souAdministrador) {
      if (!window.confirm(`Excluir a nota de ${moeda(t.valor)} (${formatarData(t.data)})?`)) return;
      try {
        await excluirTransacao(t.id);
        await dados.recarregar();
      } catch (falha) {
        setMensagem(falha instanceof Error ? falha.message : String(falha));
      }
      return;
    }
    setPedido({
      descricao: `Excluir a nota de ${moeda(t.valor)} (${formatarData(t.data)})`,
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

  async function verNota(t: Transacao) {
    if (!t.anexoCaminho) return;
    try {
      await abrirAnexo(t.anexoCaminho);
    } catch (falha) {
      setMensagem(falha instanceof Error ? falha.message : String(falha));
    }
  }

  function cobrarDoMes() {
    const pendentes = doMes.filter((t) => t.status === 'pendente');
    if (!pendentes.length) return;
    setPagando({
      ids: pendentes.map((t) => t.id),
      titulo: 'Pagar notas do mês',
      detalhe: `${pendentes.length} nota(s) de ${nomeMes(mes)} · ${moeda(aPagarMes)}`
    });
  }

  function cobrarMes(chave: string, lista: Transacao[], total: number) {
    setPagando({
      ids: lista.map((t) => t.id),
      titulo: 'Pagar notas anteriores',
      detalhe: `${lista.length} nota(s) de ${nomeMes(chave)} · ${moeda(total)}`
    });
  }

  function cobrarNota(t: Transacao) {
    setPagando({
      ids: [t.id],
      titulo: 'Registrar pagamento',
      detalhe: `Nota de ${formatarData(t.data)} · ${moeda(t.valor)}`
    });
  }

  return (
    <section className="pagina">
      <div className="barra-acoes">
        <div className="filtro-linha">
          <SeletorMes mes={mes} anos={anos} onChange={setMes} />
        </div>
        <div className="dir-acoes">
          <span className="muted">A pagar: {moeda(aPagarMes)}</span>
          <button className="primario" onClick={cobrarDoMes} disabled={aPagarMes <= 0}>
            Pagar notas de {nomeMes(mes)}
          </button>
        </div>
      </div>

      {mensagem ? <p className="nota sucesso">{mensagem}</p> : null}

      <div className="kpis">
        <article className="kpi">
          <small>Total das notas do mês</small>
          <strong>{moeda(totalMes)}</strong>
          <span>{doMes.length} nota(s) em {nomeMes(mes)}</span>
        </article>
        <article className="kpi positivo">
          <small>Já pago</small>
          <strong>{moeda(pagoMes)}</strong>
          <span>notas acertadas com o mercado</span>
        </article>
        <article className="kpi negativo">
          <small>A pagar no fim do mês</small>
          <strong>{moeda(aPagarMes)}</strong>
          <span>{doMes.filter((t) => t.status === 'pendente').length} nota(s) pendente(s)</span>
        </article>
        <article className="kpi">
          <small>Maior nota</small>
          <strong>{maiorNota ? moeda(maiorNota.valor) : '—'}</strong>
          <span>{maiorNota ? formatarData(maiorNota.data) : 'nenhuma nota'}</span>
        </article>
      </div>

      {anteriores.length ? (
        <div className="alerta-mercado">
          <div>
            <b>Notas de meses anteriores em aberto</b>
            <span>Some com a conta do mês para não esquecer.</span>
          </div>
          <ul>
            {anteriores.map((grupo) => (
              <li key={grupo.chave}>
                <span>
                  {nomeMesCurto(grupo.chave)} · {grupo.lista.length} nota(s)
                </span>
                <b>{moeda(grupo.total)}</b>
                <button
                  type="button"
                  className="texto"
                  onClick={() => cobrarMes(grupo.chave, grupo.lista, grupo.total)}
                >
                  pagar
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <form className="painel formulario" onSubmit={salvar}>
        <div className="painel-cabecalho">
          <h2>Nova nota do mercado</h2>
          <span className="muted">Cada compra vira uma nota pendente</span>
        </div>
        <div className="grade-campos">
          <label className="campo curto">
            <span>Data</span>
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
          </label>
          <label className="campo">
            <span>Descrição</span>
            <input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex.: Compra do dia 12"
            />
          </label>
          <label className="campo curto">
            <span>Valor (R$)</span>
            <input
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="0,00"
              inputMode="decimal"
              required
            />
          </label>
          <label className="campo">
            <span>Categoria</span>
            <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
              <option value="">Sem categoria</option>
              {dados.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <div className="campo largo">
            <span>Nota fiscal (foto ou PDF)</span>
            <input
              type="file"
              accept="application/pdf,image/*"
              onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
            />
            {arquivo ? <small className="anexo-info">Selecionado: {arquivo.name}</small> : null}
          </div>
        </div>
        {aviso ? <p className="erro">{aviso}</p> : null}
        <div className="acoes-form">
          <button className="primario" type="submit" disabled={salvando}>
            {salvando ? 'Salvando...' : 'Adicionar nota'}
          </button>
        </div>
      </form>

      <div className="painel tabela-caixa">
        {doMes.length === 0 ? (
          <p className="vazio">Nenhuma nota neste mês. Adicione a primeira acima.</p>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Nota</th>
                <th>Categoria</th>
                <th className="num">Valor</th>
                <th>Situação</th>
                <th className="acoes" />
              </tr>
            </thead>
            <tbody>
              {doMes.map((t) => (
                <tr key={t.id}>
                  <td>{formatarData(t.data)}</td>
                  <td>
                    <b>{t.descricao}</b>
                    {t.anexoCaminho ? (
                      <button
                        type="button"
                        className="icone-btn anexo pequeno"
                        title={`Ver nota fiscal${t.anexoNome ? ` (${t.anexoNome})` : ''}`}
                        aria-label="Ver nota fiscal"
                        onClick={() => void verNota(t)}
                      >
                        <IconeAnexo tamanho={14} />
                      </button>
                    ) : null}
                  </td>
                  <td>
                    {dados.categorias.find((c) => c.id === t.categoriaId)?.nome ?? 'Sem categoria'}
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
                  <td className="acoes">
                    <div className="acoes-col">
                      {t.status === 'pendente' ? (
                        <button
                          type="button"
                          className="icone-btn pagamento"
                          title="Registrar pagamento"
                          aria-label="Registrar pagamento"
                          onClick={() => cobrarNota(t)}
                        >
                          <IconePagamento />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="icone-btn perigo"
                        title="Excluir nota"
                        aria-label="Excluir nota"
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
          titulo={pagando.titulo}
          descricao={pagando.detalhe}
          rotulo="Data do pagamento"
          inicial={hojeISO()}
          textoConfirmar="Confirmar pagamento"
          formas={FORMAS_PAGAMENTO}
          formaInicial="pix"
          onConfirmar={pagar}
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
