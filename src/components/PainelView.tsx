'use client';

import { useMemo, useState } from 'react';
import {
  faturaDe,
  porCategoria,
  proximosVencimentos,
  resumoDoMes,
  rotuloDias
} from '@/lib/calculos';
import { formatarData, formatarDataCurta, hojeISO, mesAtual, moeda, nomeMes } from '@/lib/formato';
import SeletorMes from './SeletorMes';
import { IconeRecibo } from './icones';
import type { DadosApp } from '@/lib/useDados';

export default function PainelView({ dados }: { dados: DadosApp }) {
  const [mes, setMes] = useState(mesAtual());

  const resumo = useMemo(
    () => resumoDoMes(dados.receitas, dados.transacoes, mes),
    [dados.receitas, dados.transacoes, mes]
  );

  const categorias = useMemo(
    () => porCategoria(dados.transacoes, dados.categorias, mes),
    [dados.transacoes, dados.categorias, mes]
  );

  const faturas = useMemo(
    () =>
      dados.cartoes
        .filter((c) => c.ativo)
        .map((c) => faturaDe(dados.transacoes, c))
        .filter((f) => f.total > 0),
    [dados.cartoes, dados.transacoes]
  );

  const totalFaturas = faturas.reduce((soma, f) => soma + f.aberto, 0);

  const vencimentos = useMemo(
    () => proximosVencimentos(dados, dados.transacoes, 15).slice(0, 7),
    [dados]
  );

  const maior = categorias[0]?.valor || 1;

  const atrasados = useMemo(
    () => dados.transacoes.filter((t) => t.status === 'pendente' && t.data < hojeISO()),
    [dados.transacoes]
  );
  const totalAtrasado = atrasados.reduce((soma, t) => soma + t.valor, 0);

  const notasMercado = useMemo(
    () =>
      dados.transacoes.filter(
        (t) => t.notaMercado && t.status === 'pendente' && t.data.startsWith(mes)
      ),
    [dados.transacoes, mes]
  );
  const totalNotasMercado = notasMercado.reduce((soma, t) => soma + t.valor, 0);

  const anos = useMemo(() => {
    const conjunto = new Set(dados.transacoes.map((t) => t.data.slice(0, 4)));
    conjunto.add(String(new Date().getFullYear()));
    conjunto.add(mes.slice(0, 4));
    return [...conjunto].filter(Boolean).sort().reverse();
  }, [dados.transacoes, mes]);

  return (
    <section className="pagina">
      <div className="filtro-linha">
        <SeletorMes mes={mes} anos={anos} onChange={setMes} />
      </div>

      <div className="kpis">
        <article className="kpi">
          <small>Entradas</small>
          <strong>{moeda(resumo.entradas)}</strong>
          <span>{moeda(resumo.recebidas)} já recebido</span>
        </article>
        <article className="kpi">
          <small>Saídas</small>
          <strong>{moeda(resumo.saidas)}</strong>
          <span>{moeda(resumo.pendentes)} a pagar</span>
        </article>
        <article className={resumo.saldo >= 0 ? 'kpi positivo' : 'kpi negativo'}>
          <small>Saldo do mês</small>
          <strong>{moeda(resumo.saldo)}</strong>
          <span>Entradas menos saídas</span>
        </article>
        <article className="kpi">
          <small>Faturas em aberto</small>
          <strong>{moeda(totalFaturas)}</strong>
          <span>{faturas.length} cartão(ões) com fatura</span>
        </article>
      </div>

      {atrasados.length ? (
        <div className="alerta-atraso">
          <div>
            <b>{atrasados.length} lançamento(s) em atraso</b>
            <span>Total {moeda(totalAtrasado)}. Regularize para não gerar juros.</span>
          </div>
          <ul>
            {atrasados.slice(0, 4).map((t) => (
              <li key={t.id}>
                <span>{t.descricao}</span>
                <b>{moeda(t.valor)}</b>
                <small>{formatarData(t.data)}</small>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {notasMercado.length ? (
        <div className="alerta-mercado">
          <span className="alerta-mercado-icone">
            <IconeRecibo tamanho={22} />
          </span>
          <div>
            <b>{notasMercado.length} nota(s) do mercado a pagar</b>
            <span>Total {moeda(totalNotasMercado)} — acerte no fim do mês.</span>
          </div>
        </div>
      ) : null}

      <div className="grade-2">
        <article className="painel">
          <div className="painel-cabecalho">
            <h2>Próximos vencimentos</h2>
            <span className="muted">15 dias</span>
          </div>
          {vencimentos.length === 0 ? (
            <p className="vazio">Nada vencendo nos próximos dias.</p>
          ) : (
            <ul className="lista-vencimentos">
              {vencimentos.map((item) => (
                <li key={item.chave} className={item.dias < 0 ? 'atrasado' : item.dias <= 2 ? 'proximo' : ''}>
                  <div>
                    <b>{item.titulo}</b>
                    <small>
                      {item.detalhe} · {formatarDataCurta(item.data)}
                    </small>
                  </div>
                  <div className="dir">
                    <strong>{moeda(item.valor)}</strong>
                    <small>{rotuloDias(item.dias)}</small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="painel">
          <div className="painel-cabecalho">
            <h2>Gastos por categoria</h2>
            <span className="muted">{nomeMes(mes)}</span>
          </div>
          {categorias.length === 0 ? (
            <p className="vazio">Nenhum lançamento neste mês.</p>
          ) : (
            <div className="barras">
              {categorias.slice(0, 8).map((item) => (
                <div className="barra" key={item.nome}>
                  <span className="barra-nome" title={item.nome}>
                    {item.nome}
                  </span>
                  <div className="barra-trilho">
                    <div
                      className="barra-preenchida"
                      style={{ width: `${Math.max(4, (item.valor / maior) * 100)}%`, background: item.cor }}
                    />
                  </div>
                  <span className="barra-valor">{moeda(item.valor)}</span>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>

      <div className="painel">
        <div className="painel-cabecalho">
          <h2>Faturas deste ciclo</h2>
          <span className="muted">{faturas.length} cartão(ões)</span>
        </div>
        {faturas.length === 0 ? (
          <p className="vazio">Sem compras no cartão neste ciclo.</p>
        ) : (
          <div className="lista-faturas">
            {faturas.map((fatura) => (
              <div className="fatura-resumo" key={fatura.cartao.id}>
                <div>
                  <b>{fatura.cartao.nome}</b>
                  <small>
                    Fecha {formatarDataCurta(fatura.ciclo.fim)} · vence{' '}
                    {formatarDataCurta(fatura.ciclo.vencimento)}
                  </small>
                </div>
                <div className="dir">
                  <strong>{moeda(fatura.total)}</strong>
                  <small>{fatura.aberto > 0 ? `${moeda(fatura.aberto)} em aberto` : 'Paga'}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
