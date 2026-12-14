'use client';

import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { faturaDe, proximasFaturas } from '@/lib/calculos';
import { atualizarCartao, novoCartao } from '@/lib/repos';
import { formatarDataCurta, moeda, nomeMesCurto } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';
import type { Cartao } from '@/lib/tipos';

export default function CartoesView({ dados }: { dados: DadosApp }) {
  const [selecionado, setSelecionado] = useState<string>('');
  const [nome, setNome] = useState('');
  const [banco, setBanco] = useState('');
  const [limite, setLimite] = useState('');
  const [fechamento, setFechamento] = useState('15');
  const [vencimento, setVencimento] = useState('22');
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');

  const ativos = dados.cartoes.filter((c) => c.ativo);
  const cartao = dados.cartoes.find((c) => c.id === selecionado) ?? ativos[0] ?? null;

  const faturas = useMemo(
    () => (cartao ? proximasFaturas(dados.transacoes, cartao, 3) : []),
    [cartao, dados.transacoes]
  );
  const atual = faturas[0];

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (!nome.trim()) return setAviso('Informe o nome do cartão.');
    setSalvando(true);
    setAviso('');
    try {
      await novoCartao({
        nome: nome.trim(),
        banco: banco.trim() || null,
        limite: limite ? Number(limite.replace(',', '.')) : null,
        diaFechamento: Number(fechamento) || 15,
        diaVencimento: Number(vencimento) || 22,
        ativo: true
      });
      setNome('');
      setBanco('');
      setLimite('');
      await dados.recarregar();
      setAviso('Cartão cadastrado.');
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function alternarAtivo(c: Cartao) {
    await atualizarCartao(c.id, { ativo: !c.ativo });
    await dados.recarregar();
  }

  return (
    <section className="pagina">
      <div className="grade-cartoes">
        {dados.cartoes.map((c) => {
          const fatura = faturaDe(dados.transacoes, c);
          return (
            <button
              key={c.id}
              className={cartao?.id === c.id ? 'cartao-item ativo' : 'cartao-item'}
              onClick={() => setSelecionado(c.id)}
            >
              <div className="cartao-topo">
                <b>{c.nome}</b>
                <small>{c.banco || 'Banco não informado'}</small>
              </div>
              <strong>{moeda(fatura.total)}</strong>
              <small>
                Fecha {formatarDataCurta(fatura.ciclo.fim)} · vence{' '}
                {formatarDataCurta(fatura.ciclo.vencimento)}
              </small>
              {!c.ativo ? <span className="etiqueta">Inativo</span> : null}
            </button>
          );
        })}
      </div>

      <form className="painel formulario" onSubmit={salvar}>
        <div className="painel-cabecalho">
          <h2>Novo cartão</h2>
        </div>
        <div className="grade-campos">
          <label className="campo">
            <span>Nome</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nubank, Inter..." />
          </label>
          <label className="campo">
            <span>Banco</span>
            <input value={banco} onChange={(e) => setBanco(e.target.value)} placeholder="Opcional" />
          </label>
          <label className="campo curto">
            <span>Limite (R$)</span>
            <input value={limite} onChange={(e) => setLimite(e.target.value)} placeholder="0,00" inputMode="decimal" />
          </label>
          <label className="campo curto">
            <span>Dia de fechamento</span>
            <input type="number" min={1} max={28} value={fechamento} onChange={(e) => setFechamento(e.target.value)} />
          </label>
          <label className="campo curto">
            <span>Dia de vencimento</span>
            <input type="number" min={1} max={28} value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
          </label>
        </div>
        {aviso ? <p className={/cadastrado/.test(aviso) ? 'nota' : 'erro'}>{aviso}</p> : null}
        <div className="acoes-form">
          <button className="primario" type="submit" disabled={salvando}>
            {salvando ? 'Salvando...' : 'Cadastrar cartão'}
          </button>
        </div>
      </form>

      {cartao && atual ? (
        <div className="painel">
          <div className="painel-cabecalho">
            <div>
              <h2>Fatura atual · {cartao.nome}</h2>
              <p className="muted">
                Compras de {formatarDataCurta(atual.ciclo.inicio)} a {formatarDataCurta(atual.ciclo.fim)} · vence{' '}
                {formatarDataCurta(atual.ciclo.vencimento)}
              </p>
            </div>
            <div className="dir">
              <strong>{moeda(atual.total)}</strong>
              <small>{atual.aberto > 0 ? `${moeda(atual.aberto)} em aberto` : 'Fatura paga'}</small>
            </div>
          </div>

          {atual.itens.length === 0 ? (
            <p className="vazio">Nenhuma compra neste ciclo.</p>
          ) : (
            <table className="tabela">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Descrição</th>
                  <th className="num">Valor</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {atual.itens.map((t) => (
                  <tr key={t.id}>
                    <td>{formatarDataCurta(t.data)}</td>
                    <td>
                      {t.descricao}
                      {t.parcelaTotal ? <small className="parcela">{t.parcelaNumero}/{t.parcelaTotal}</small> : null}
                    </td>
                    <td className="num">{moeda(t.valor)}</td>
                    <td>
                      <span className={t.status === 'pago' ? 'etiqueta ok' : 'etiqueta alerta'}>
                        {t.status === 'pago' ? 'Pago' : 'A pagar'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="painel-cabecalho" style={{ marginTop: 18 }}>
            <h2>Próximas faturas</h2>
          </div>
          <div className="lista-faturas">
            {faturas.slice(1).map((f) => (
              <div className="fatura-resumo" key={f.ciclo.competencia}>
                <div>
                  <b>{nomeMesCurto(f.ciclo.competencia)}</b>
                  <small>Vence {formatarDataCurta(f.ciclo.vencimento)}</small>
                </div>
                <div className="dir">
                  <strong>{moeda(f.total)}</strong>
                  <small>{f.itens.length} compra(s)</small>
                </div>
              </div>
            ))}
          </div>

          {cartao.limite ? (
            <p className="muted" style={{ marginTop: 14 }}>
              Limite: {moeda(cartao.limite)} · em uso: {moeda(atual.aberto)} · disponível:{' '}
              {moeda(Math.max(0, cartao.limite - atual.aberto))}
            </p>
          ) : null}

          <div className="acoes-form">
            <button className="secundario" onClick={() => void alternarAtivo(cartao)}>
              {cartao.ativo ? 'Desativar cartão' : 'Reativar cartão'}
            </button>
          </div>
        </div>
      ) : (
        <p className="vazio">Cadastre um cartão para ver a fatura.</p>
      )}
    </section>
  );
}
