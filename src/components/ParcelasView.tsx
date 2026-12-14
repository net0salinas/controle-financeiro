'use client';

import { useMemo } from 'react';
import { formatarData, formatarDataCurta, moeda } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';

type Grupo = {
  id: string;
  descricao: string;
  total: number;
  pago: number;
  restante: number;
  pagas: number;
  parcelas: number;
  inicio: string;
  fim: string;
  cartao: string | null;
};

export default function ParcelasView({ dados }: { dados: DadosApp }) {
  const grupos = useMemo(() => {
    const mapa = new Map<string, Grupo>();
    for (const t of dados.transacoes) {
      if (!t.grupoParcela) continue;
      const atual: Grupo =
        mapa.get(t.grupoParcela) ?? {
          id: t.grupoParcela,
          descricao: t.descricao,
          total: 0,
          pago: 0,
          restante: 0,
          pagas: 0,
          parcelas: 0,
          inicio: t.data,
          fim: t.data,
          cartao: t.cartaoId ? dados.cartoes.find((c) => c.id === t.cartaoId)?.nome ?? null : null
        };
      atual.total += t.valor;
      if (t.status === 'pago') {
        atual.pago += t.valor;
        atual.pagas += 1;
      }
      atual.parcelas = Math.max(atual.parcelas, t.parcelaTotal ?? 0);
      if (t.data < atual.inicio) atual.inicio = t.data;
      if (t.data > atual.fim) atual.fim = t.data;
      mapa.set(t.grupoParcela, atual);
    }
    const lista = [...mapa.values()].map((g) => ({ ...g, restante: g.total - g.pago }));
    return lista.sort((a, b) => b.restante - a.restante || a.fim.localeCompare(b.fim));
  }, [dados.transacoes, dados.cartoes]);

  const ativos = grupos.filter((g) => g.restante > 0);
  const totalRestante = ativos.reduce((soma, g) => soma + g.restante, 0);
  const compromissoMensal = ativos.reduce(
    (soma, g) => soma + (g.parcelas ? g.total / g.parcelas : 0),
    0
  );
  const proximoTermino = [...ativos].sort((a, b) => a.fim.localeCompare(b.fim))[0];

  return (
    <section className="pagina">
      <div className="kpis">
        <article className="kpi">
          <small>Parcelamentos ativos</small>
          <strong>{ativos.length}</strong>
          <span>{grupos.length} no histórico</span>
        </article>
        <article className="kpi negativo">
          <small>Total a pagar</small>
          <strong>{moeda(totalRestante)}</strong>
          <span>Somando todas as parcelas restantes</span>
        </article>
        <article className="kpi">
          <small>Compromisso mensal</small>
          <strong>{moeda(compromissoMensal)}</strong>
          <span>Média por mês enquanto durarem</span>
        </article>
        <article className="kpi">
          <small>Próximo término</small>
          <strong>{proximoTermino ? formatarDataCurta(proximoTermino.fim) : '—'}</strong>
          <span>{proximoTermino ? proximoTermino.descricao : 'nenhum ativo'}</span>
        </article>
      </div>

      <div className="painel tabela-caixa">
        {grupos.length === 0 ? (
          <p className="vazio">
            Nenhum parcelamento registrado. Ao lançar com &quot;Parcelas&quot; maior que 1, o grupo aparece aqui.
          </p>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Compra</th>
                <th>Cartão</th>
                <th>Parcelas</th>
                <th>Primeira</th>
                <th>Término</th>
                <th className="num">Total</th>
                <th className="num">Restante</th>
                <th>Progresso</th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => {
                const percentual = g.total > 0 ? Math.min(100, (g.pago / g.total) * 100) : 0;
                return (
                  <tr key={g.id} className={g.restante > 0 ? '' : 'inativa'}>
                    <td>
                      <b>{g.descricao}</b>
                    </td>
                    <td>{g.cartao ?? '—'}</td>
                    <td>
                      {g.pagas}/{g.parcelas || '?'}
                    </td>
                    <td>{formatarData(g.inicio)}</td>
                    <td>{formatarData(g.fim)}</td>
                    <td className="num">{moeda(g.total)}</td>
                    <td className={g.restante > 0 ? 'num alerta' : 'num ok'}>{moeda(g.restante)}</td>
                    <td>
                      <div className="mini-progresso" title={`${Math.round(percentual)}% pago`}>
                        <div style={{ width: `${percentual}%` }} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
