'use client';

import { useMemo, useState } from 'react';
import SeletorMes from './SeletorMes';
import { porCategoria, resumoDoMes } from '@/lib/calculos';
import { mesAtual, mesDe, moeda, nomeMes, nomeMesCurto, somarMeses } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';

export default function RelatoriosView({ dados }: { dados: DadosApp }) {
  const [mes, setMes] = useState(mesAtual());

  const categorias = useMemo(
    () => porCategoria(dados.transacoes, dados.categorias, mes),
    [dados.transacoes, dados.categorias, mes]
  );
  const maiorCategoria = categorias[0]?.valor || 1;

  const ano = mes.slice(0, 4);
  const meses = useMemo(() => {
    const lista = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
    return lista.map((chave) => ({
      chave,
      resumo: resumoDoMes(dados.receitas, dados.transacoes, chave)
    }));
  }, [ano, dados.receitas, dados.transacoes]);

  const maiorSaida = Math.max(...meses.map((m) => m.resumo.saidas), 1);
  const totalAno = meses.reduce((soma, m) => soma + m.resumo.saidas, 0);
  const resumo = resumoDoMes(dados.receitas, dados.transacoes, mes);

  const porPessoa = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const t of dados.transacoes) {
      if (mesDe(t.data) !== mes) continue;
      const chave = t.pessoa || 'Não informado';
      mapa.set(chave, (mapa.get(chave) ?? 0) + t.valor);
    }
    return [...mapa.entries()].sort((a, b) => b[1] - a[1]);
  }, [dados.transacoes, mes]);
  const maiorPessoa = porPessoa[0]?.[1] || 1;
  const anos = useMemo(() => {
    const conjunto = new Set(dados.transacoes.map((t) => t.data.slice(0, 4)));
    conjunto.add(String(new Date().getFullYear()));
    conjunto.add(mes.slice(0, 4));
    return [...conjunto].filter(Boolean).sort().reverse();
  }, [dados.transacoes, mes]);

  return (
    <section className="pagina">
      <div className="barra-acoes">
        <div className="filtro-linha">
          <SeletorMes mes={mes} anos={anos} onChange={setMes} />
        </div>
        <div className="resumo-lista">
          <span>Saídas: <b>{moeda(resumo.saidas)}</b></span>
          <span>Entradas: {moeda(resumo.entradas)}</span>
          <span className={resumo.saldo >= 0 ? 'ok' : 'alerta'}>Saldo: {moeda(resumo.saldo)}</span>
        </div>
      </div>

      <div className="grade-2">
        <article className="painel">
          <div className="painel-cabecalho">
            <h2>Por categoria</h2>
            <span className="muted">{nomeMes(mes)}</span>
          </div>
          {categorias.length === 0 ? (
            <p className="vazio">Sem lançamentos neste mês.</p>
          ) : (
            <div className="barras">
              {categorias.map((item) => (
                <div className="barra" key={item.nome}>
                  <span className="barra-nome" title={item.nome}>
                    {item.nome}
                  </span>
                  <div className="barra-trilho">
                    <div
                      className="barra-preenchida"
                      style={{ width: `${Math.max(4, (item.valor / maiorCategoria) * 100)}%`, background: item.cor }}
                    />
                  </div>
                  <span className="barra-valor">
                    {moeda(item.valor)}
                    <small> · {Math.round(item.percentual)}%</small>
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="painel">
          <div className="painel-cabecalho">
            <h2>Evolução do ano</h2>
            <span className="muted">Total: {moeda(totalAno)}</span>
          </div>
          <div className="barras">
            {meses.map((item) => (
              <div className="barra" key={item.chave}>
                <span className="barra-nome">{nomeMesCurto(item.chave)}</span>
                <div className="barra-trilho">
                  <div
                    className="barra-preenchida azul"
                    style={{ width: `${Math.max(2, (item.resumo.saidas / maiorSaida) * 100)}%` }}
                  />
                </div>
                <span className="barra-valor">{moeda(item.resumo.saidas)}</span>
              </div>
            ))}
          </div>
        </article>
      </div>

      {porPessoa.length ? (
        <article className="painel">
          <div className="painel-cabecalho">
            <h2>Por pessoa</h2>
            <span className="muted">{nomeMes(mes)}</span>
          </div>
          <div className="barras">
            {porPessoa.map(([nome, valor]) => (
              <div className="barra" key={nome}>
                <span className="barra-nome">{nome}</span>
                <div className="barra-trilho">
                  <div
                    className="barra-preenchida"
                    style={{ width: `${Math.max(4, (valor / maiorPessoa) * 100)}%` }}
                  />
                </div>
                <span className="barra-valor">{moeda(valor)}</span>
              </div>
            ))}
          </div>
        </article>
      ) : null}

      <article className="painel">
        <div className="painel-cabecalho">
          <h2>Resumo do ano {ano}</h2>
        </div>
        <table className="tabela">
          <thead>
            <tr>
              <th>Mês</th>
              <th className="num">Entradas</th>
              <th className="num">Saídas</th>
              <th className="num">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {meses
              .filter((item) => item.resumo.entradas > 0 || item.resumo.saidas > 0)
              .map((item) => (
                <tr key={item.chave}>
                  <td>{nomeMes(item.chave)}</td>
                  <td className="num">{moeda(item.resumo.entradas)}</td>
                  <td className="num">{moeda(item.resumo.saidas)}</td>
                  <td className={item.resumo.saldo >= 0 ? 'num ok' : 'num alerta'}>
                    {moeda(item.resumo.saldo)}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </article>
    </section>
  );
}
