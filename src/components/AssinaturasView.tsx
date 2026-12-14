'use client';

import { useMemo } from 'react';
import { atualizarTransacao } from '@/lib/repos';
import { IconeExcluir } from './icones';
import { formatarData, mesDe, moeda } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';

export default function AssinaturasView({ dados }: { dados: DadosApp }) {
  const assinaturas = useMemo(() => {
    const mapa = new Map<
      string,
      { descricao: string; valor: number; data: string; pessoa: string | null; id: string }
    >();
    for (const t of dados.transacoes) {
      if (!t.assinatura) continue;
      const chave = t.descricao.toLowerCase().trim();
      const atual = mapa.get(chave);
      if (!atual || t.data > atual.data) {
        mapa.set(chave, {
          descricao: t.descricao,
          valor: t.valor,
          data: t.data,
          pessoa: t.pessoa,
          id: t.id
        });
      }
    }
    return [...mapa.values()].sort((a, b) => b.valor - a.valor);
  }, [dados.transacoes]);

  const total = assinaturas.reduce((soma, a) => soma + a.valor, 0);
  const maior = assinaturas[0];

  const candidatas = useMemo(() => {
    const mapa = new Map<
      string,
      { descricao: string; meses: Set<string>; ultimoId: string; ultimaData: string; valor: number }
    >();
    for (const t of dados.transacoes) {
      if (t.assinatura || t.parcelaTotal) continue;
      const chave = t.descricao.toLowerCase().trim();
      const atual =
        mapa.get(chave) ?? {
          descricao: t.descricao,
          meses: new Set<string>(),
          ultimoId: t.id,
          ultimaData: t.data,
          valor: t.valor
        };
      atual.meses.add(mesDe(t.data));
      if (t.data > atual.ultimaData) {
        atual.ultimoId = t.id;
        atual.ultimaData = t.data;
        atual.valor = t.valor;
        atual.descricao = t.descricao;
      }
      mapa.set(chave, atual);
    }
    return [...mapa.values()]
      .filter((item) => item.meses.size >= 2)
      .sort((a, b) => b.meses.size - a.meses.size)
      .slice(0, 10);
  }, [dados.transacoes]);

  async function marcar(id: string, ativo: boolean) {
    await atualizarTransacao(id, { assinatura: ativo });
    await dados.recarregar();
  }

  return (
    <section className="pagina">
      <div className="kpis">
        <article className="kpi">
          <small>Assinaturas ativas</small>
          <strong>{assinaturas.length}</strong>
          <span>cobranças mensais marcadas</span>
        </article>
        <article className="kpi negativo">
          <small>Total por mês</small>
          <strong>{moeda(total)}</strong>
          <span>{moeda(total * 12)} por ano</span>
        </article>
        <article className="kpi">
          <small>Maior assinatura</small>
          <strong>{maior ? moeda(maior.valor) : '—'}</strong>
          <span>{maior ? maior.descricao : 'nenhuma'}</span>
        </article>
        <article className="kpi">
          <small>Participação</small>
          <strong>{total > 0 && maior ? `${Math.round((maior.valor / total) * 100)}%` : '—'}</strong>
          <span>da maior sobre o total</span>
        </article>
      </div>

      <div className="painel tabela-caixa">
        <div className="painel-cabecalho">
          <h2>Assinaturas marcadas</h2>
          <span className="muted">Marque no lançamento (caixa &quot;Assinatura&quot;)</span>
        </div>
        {assinaturas.length === 0 ? (
          <p className="vazio">Nenhuma assinatura marcada ainda.</p>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Serviço</th>
                <th>Pessoa</th>
                <th>Última cobrança</th>
                <th className="num">Valor mensal</th>
                <th className="acoes" />
              </tr>
            </thead>
            <tbody>
              {assinaturas.map((a) => (
                <tr key={a.id}>
                  <td>
                    <b>{a.descricao}</b>
                  </td>
                  <td>{a.pessoa ?? '—'}</td>
                  <td>{formatarData(a.data)}</td>
                  <td className="num">{moeda(a.valor)}</td>
                  <td className="acoes">
                    <div className="acoes-col">
                      <button
                        type="button"
                        className="icone-btn perigo"
                        title="Remover assinatura"
                        aria-label="Remover assinatura"
                        onClick={() => void marcar(a.id, false)}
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

      <div className="painel">
        <div className="painel-cabecalho">
          <div>
            <h2>Possíveis assinaturas</h2>
            <p className="muted">Descrições que se repetem em meses diferentes e ainda não estão marcadas.</p>
          </div>
        </div>
        {candidatas.length === 0 ? (
          <p className="vazio">Nada por aqui.</p>
        ) : (
          <ul className="lista-candidatas">
            {candidatas.map((c) => (
              <li key={c.descricao}>
                <div>
                  <b>{c.descricao}</b>
                  <small>
                    {c.meses.size} mês(es) · última em {formatarData(c.ultimaData)}
                  </small>
                </div>
                <div className="dir">
                  <strong>{moeda(c.valor)}</strong>
                  <button className="texto" onClick={() => void marcar(c.ultimoId, true)}>
                    marcar assinatura
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
