'use client';

import { useMemo, useState } from 'react';
import { atualizarTransacao } from '@/lib/repos';
import { IconeConcluir } from './icones';
import { formatarData, formatarDataCurta, hojeISO, moeda } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';
import type { Transacao } from '@/lib/tipos';

type Grupo = {
  id: string;
  titulo: string;
  total: number;
  pago: number;
  restante: number;
  pagas: number;
  parcelas: number;
  inicio: string;
  fim: string;
  cartao: string | null;
  linhas: Transacao[];
  mensal: number;
};

// Quantidade de meses entre duas datas ISO (inclusivo), pela parte ano-mês.
const mesesEntre = (inicio: string, fim: string): number =>
  (Number(fim.slice(0, 4)) - Number(inicio.slice(0, 4))) * 12 +
  (Number(fim.slice(5, 7)) - Number(inicio.slice(5, 7))) +
  1;

// "Compra - Parcela 8/10" e "Compra - 8/10" viram o mesmo título "Compra".
const limparDescricao = (texto: string): string =>
  texto
    .replace(/\s*[-–—]?\s*parcela\s*\d{1,2}\s*\/\s*\d{1,2}\s*$/i, '')
    .replace(/\s*[-–—]?\s*\d{1,2}\s*\/\s*\d{1,2}\s*$/, '')
    .trim() || texto;

const FILTROS = [
  { chave: 'ativas', rotulo: 'Ativas' },
  { chave: 'concluidas', rotulo: 'Concluídas' },
  { chave: 'todas', rotulo: 'Todas' }
] as const;

type Filtro = (typeof FILTROS)[number]['chave'];

export default function ParcelasView({ dados }: { dados: DadosApp }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('ativas');
  const [aviso, setAviso] = useState('');

  const grupos = useMemo(() => {
    const mapa = new Map<string, Grupo>();
    for (const t of dados.transacoes) {
      if (!t.grupoParcela) continue;
      const atual: Grupo =
        mapa.get(t.grupoParcela) ?? {
          id: t.grupoParcela,
          titulo: limparDescricao(t.descricao),
          total: 0,
          pago: 0,
          restante: 0,
          pagas: 0,
          parcelas: 0,
          inicio: t.data,
          fim: t.data,
          cartao: t.cartaoId ? dados.cartoes.find((c) => c.id === t.cartaoId)?.nome ?? null : null,
          linhas: [],
          mensal: 0
        };
      atual.total += t.valor;
      if (t.status === 'pago') {
        atual.pago += t.valor;
        atual.pagas += 1;
      }
      atual.parcelas = Math.max(atual.parcelas, t.parcelaTotal ?? 0);
      if (t.data < atual.inicio) atual.inicio = t.data;
      if (t.data > atual.fim) atual.fim = t.data;
      atual.linhas.push(t);
      mapa.set(t.grupoParcela, atual);
    }
    const lista = [...mapa.values()].map((g) => {
      const linhas = [...g.linhas].sort(
        (a, b) => (a.parcelaNumero ?? 0) - (b.parcelaNumero ?? 0) || a.data.localeCompare(b.data)
      );
      return {
        ...g,
        linhas,
        titulo: limparDescricao(linhas[0]?.descricao ?? g.titulo),
        restante: g.total - g.pago,
        mensal: mesesEntre(g.inicio, g.fim) > 0 ? g.total / mesesEntre(g.inicio, g.fim) : 0
      };
    });
    return lista.sort((a, b) => b.restante - a.restante || a.fim.localeCompare(b.fim));
  }, [dados.transacoes, dados.cartoes]);

  const ativos = grupos.filter((g) => g.restante > 0);
  const totalRestante = ativos.reduce((soma, g) => soma + g.restante, 0);
  const compromissoMensal = ativos.reduce((soma, g) => soma + g.mensal, 0);
  const proximoTermino = [...ativos].sort((a, b) => a.fim.localeCompare(b.fim))[0];

  const visiveis = grupos.filter((g) =>
    filtro === 'todas' ? true : filtro === 'ativas' ? g.restante > 0 : g.restante <= 0
  );

  async function pagar(t: Transacao) {
    setAviso('');
    try {
      await atualizarTransacao(t.id, { status: 'pago', dataPagamento: hojeISO() });
      await dados.recarregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    }
  }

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
          <span>{proximoTermino ? proximoTermino.titulo : 'nenhum ativo'}</span>
        </article>
      </div>

      <div className="barra-acoes">
        <div className="abas">
          {FILTROS.map((item) => (
            <button
              key={item.chave}
              className={filtro === item.chave ? 'aba ativa' : 'aba'}
              onClick={() => setFiltro(item.chave)}
            >
              {item.rotulo}
              <span>
                {item.chave === 'ativas'
                  ? ativos.length
                  : item.chave === 'concluidas'
                    ? grupos.length - ativos.length
                    : grupos.length}
              </span>
            </button>
          ))}
        </div>
        <span className="muted">Toque em uma compra para ver as parcelas.</span>
      </div>

      {aviso ? <p className="erro">{aviso}</p> : null}

      <div className="painel parcelas-caixa">
        {visiveis.length === 0 ? (
          <p className="vazio">
            {grupos.length === 0
              ? 'Nenhum parcelamento registrado. Ao lançar com "Parcelas" maior que 1, a compra aparece aqui.'
              : 'Nada nesse filtro.'}
          </p>
        ) : (
          <div className="parcelas-lista">
            {visiveis.map((g) => {
              const percentual = g.total > 0 ? Math.min(100, (g.pago / g.total) * 100) : 0;
              const restantes = g.parcelas ? Math.max(0, g.parcelas - g.pagas) : g.linhas.filter((l) => l.status !== 'pago').length;
              const expandido = aberto === g.id;
              return (
                <div className={expandido ? 'parcela-grupo aberta' : 'parcela-grupo'} key={g.id}>
                  <button
                    type="button"
                    className="parcela-cabeca"
                    onClick={() => setAberto(expandido ? null : g.id)}
                    aria-expanded={expandido}
                  >
                    <span className="seta">{expandido ? '▾' : '▸'}</span>
                    <span className="parcela-titulo">
                      <b>{g.titulo}</b>
                      <small>
                        {g.cartao ?? 'Sem cartão'} · {formatarData(g.inicio)} a {formatarData(g.fim)}
                      </small>
                    </span>
                    <span className={g.restante > 0 ? 'parcela-pill alerta' : 'parcela-pill ok'}>
                      faltam {restantes}/{g.parcelas || '?'}
                    </span>
                    <span className="parcelas-valores">
                      <b className={g.restante > 0 ? 'alerta' : 'ok'}>{moeda(g.restante)}</b>
                      <small>de {moeda(g.total)}</small>
                    </span>
                    <span className="mini-progresso" title={`${Math.round(percentual)}% pago`}>
                      <span style={{ width: `${percentual}%` }} />
                    </span>
                  </button>

                  {expandido ? (
                    <div className="parcela-detalhe">
                      {g.linhas.map((l) => (
                        <div className={l.status === 'pago' ? 'parcela-item pago' : 'parcela-item'} key={l.id}>
                          <span className="parcela-numero">
                            {l.parcelaNumero ? `#${l.parcelaNumero}` : '#'}
                          </span>
                          <span className="parcela-data">{formatarData(l.data)}</span>
                          <span className="parcela-valor">{moeda(l.valor)}</span>
                          <span className={l.status === 'pago' ? 'etiqueta ok' : 'etiqueta alerta'}>
                            {l.status === 'pago' ? 'Pago' : 'Pendente'}
                          </span>
                          {l.status !== 'pago' ? (
                            <button
                              type="button"
                              className="icone-btn pagamento"
                              title="Marcar como pago"
                              aria-label="Marcar como pago"
                              onClick={() => void pagar(l)}
                            >
                              <IconeConcluir />
                            </button>
                          ) : (
                            <span />
                          )}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
