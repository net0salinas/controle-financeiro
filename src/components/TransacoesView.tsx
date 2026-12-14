'use client';

import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { atualizarTransacao, excluirTransacao, novaTransacao } from '@/lib/repos';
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

type Formulario = {
  data: string;
  descricao: string;
  valor: string;
  categoriaId: string;
  forma: FormaPagamento;
  cartaoId: string;
  status: 'pago' | 'pendente';
  parcelas: string;
  pessoa: string;
  assinatura: boolean;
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
  pessoa: '',
  assinatura: false,
  observacoes: ''
});

export default function TransacoesView({ dados }: { dados: DadosApp }) {
  const [mes, setMes] = useState(mesAtual());
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState('');
  const [cartaoFiltro, setCartaoFiltro] = useState('');
  const [pessoaFiltro, setPessoaFiltro] = useState('');
  const [form, setForm] = useState<Formulario>(vazio());
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');

  const categoriaNome = (id: string | null) =>
    dados.categorias.find((c) => c.id === id)?.nome ?? 'Sem categoria';
  const categoriaCor = (id: string | null) =>
    dados.categorias.find((c) => c.id === id)?.cor ?? '#94a1b1';
  const cartaoNome = (id: string | null) => dados.cartoes.find((c) => c.id === id)?.nome ?? '—';

  const pessoas = useMemo(
    () =>
      [...new Set(dados.transacoes.map((t) => t.pessoa).filter((p): p is string => Boolean(p)))].sort(
        (a, b) => a.localeCompare(b)
      ),
    [dados.transacoes]
  );

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return dados.transacoes.filter((t) => {
      if (mes && !t.data.startsWith(mes)) return false;
      if (status && t.status !== status) return false;
      if (cartaoFiltro && t.cartaoId !== cartaoFiltro) return false;
      if (pessoaFiltro && (t.pessoa ?? '') !== pessoaFiltro) return false;
      if (termo && !`${t.descricao} ${categoriaNome(t.categoriaId)}`.toLowerCase().includes(termo))
        return false;
      return true;
    });
  }, [dados.transacoes, dados.categorias, mes, busca, status, cartaoFiltro, pessoaFiltro]);

  const totalPago = lista.filter((t) => t.status === 'pago').reduce((s, t) => s + t.valor, 0);
  const totalPendente = lista.filter((t) => t.status === 'pendente').reduce((s, t) => s + t.valor, 0);

  function abrirNovo() {
    setForm(vazio());
    setEditandoId(null);
    setAberto(true);
    setAviso('');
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
      pessoa: t.pessoa ?? '',
      assinatura: t.assinatura,
      observacoes: t.observacoes ?? ''
    });
    setEditandoId(t.id);
    setAberto(true);
    setAviso('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const valor = paraNumero(form.valor);
    if (!form.descricao.trim()) return setAviso('Informe a descrição.');
    if (valor <= 0) return setAviso('Informe um valor maior que zero.');

    setSalvando(true);
    setAviso('');
    try {
      const comum = {
        data: form.data,
        descricao: form.descricao.trim(),
        categoriaId: form.categoriaId || null,
        forma: form.forma,
        cartaoId: form.forma === 'credito' ? form.cartaoId || null : null,
        status: form.status,
        pessoa: form.pessoa.trim() || null,
        assinatura: form.assinatura,
        observacoes: form.observacoes.trim() || null
      };

      if (editandoId) {
        await atualizarTransacao(editandoId, { ...comum, valor });
      } else {
        const parcelas = Math.min(Math.max(parseInt(form.parcelas, 10) || 1, 1), 48);
        if (parcelas === 1) {
          await novaTransacao({
            ...comum,
            valor,
            parcelaNumero: null,
            parcelaTotal: null,
            grupoParcela: null,
            contaFixaId: null
          });
        } else {
          const grupo = crypto.randomUUID();
          const base = Math.floor((valor / parcelas) * 100) / 100;
          const resto = Math.round((valor - base * parcelas) * 100) / 100;
          const inicio = isoParaData(form.data);
          for (let i = 0; i < parcelas; i += 1) {
            const data = new Date(inicio.getFullYear(), inicio.getMonth() + i, inicio.getDate());
            await novaTransacao({
              ...comum,
              data: dataParaISO(data),
              valor: i === 0 ? Math.round((base + resto) * 100) / 100 : base,
              parcelaNumero: i + 1,
              parcelaTotal: parcelas,
              grupoParcela: grupo,
              contaFixaId: null
            });
          }
        }
      }

      setAberto(false);
      setForm(vazio());
      setEditandoId(null);
      await dados.recarregar();
      setAviso('Lançamento salvo.');
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function alternarStatus(t: Transacao) {
    await atualizarTransacao(t.id, { status: t.status === 'pago' ? 'pendente' : 'pago' });
    await dados.recarregar();
  }

  async function remover(t: Transacao) {
    if (!window.confirm(`Excluir "${t.descricao}"?`)) return;
    await excluirTransacao(t.id);
    await dados.recarregar();
  }

  return (
    <section className="pagina">
      <div className="barra-acoes">
        <div className="filtro-linha">
          <label className="campo curto">
            <span>Mês</span>
            <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} />
          </label>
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
        </div>
        <button className="primario" onClick={abrirNovo}>
          ＋ Novo lançamento
        </button>
      </div>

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
                onChange={(e) => setForm({ ...form, forma: e.target.value as FormaPagamento })}
              >
                {FORMAS.map((f) => (
                  <option key={f.valor} value={f.valor}>
                    {f.rotulo}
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
            {form.forma === 'credito' ? (
              <label className="campo">
                <span>Cartão</span>
                <select value={form.cartaoId} onChange={(e) => setForm({ ...form, cartaoId: e.target.value })}>
                  <option value="">Selecione</option>
                  {dados.cartoes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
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
              <label className="campo curto">
                <span>Parcelas</span>
                <input
                  type="number"
                  min={1}
                  max={48}
                  value={form.parcelas}
                  onChange={(e) => setForm({ ...form, parcelas: e.target.value })}
                />
              </label>
            ) : null}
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
                    <button
                      className={t.status === 'pago' ? 'etiqueta ok' : 'etiqueta alerta'}
                      onClick={() => void alternarStatus(t)}
                      title="Alternar situação"
                    >
                      {t.status === 'pago' ? 'Pago' : 'A pagar'}
                    </button>
                  </td>
                  <td className="acoes">
                    <button className="texto" onClick={() => editar(t)}>
                      Editar
                    </button>
                    <button className="texto perigo" onClick={() => void remover(t)}>
                      Excluir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
