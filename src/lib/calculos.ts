// Cálculos do domínio: mês, faturas e vencimentos.
import type { Cartao, ContaFixa, Receita, Transacao } from './tipos';
import { dataParaISO, hojeISO, isoParaData, mesDe, mesAtual, somarMeses, vencimentoNoMes } from './formato';

export type Ciclo = { inicio: string; fim: string; vencimento: string; competencia: string };

// Ciclo de fatura: compras do dia seguinte ao fechamento anterior até o
// fechamento do mês de referência. O vencimento cai no mesmo mês do fechamento
// quando o dia é maior que o fechamento; senão, no mês seguinte.
export function cicloDaFatura(cartao: Cartao, referencia = new Date()): Ciclo {
  const fechamento = Math.min(Math.max(cartao.diaFechamento, 1), 28);
  const vencimentoDia = Math.min(Math.max(cartao.diaVencimento, 1), 28);
  const ano = referencia.getFullYear();
  const mes = referencia.getMonth() + 1;
  const competencia = `${ano}-${String(mes).padStart(2, '0')}`;

  const fim = vencimentoNoMes(competencia, fechamento);
  const anterior = somarMeses(competencia, -1);
  const inicio = (() => {
    const d = isoParaData(vencimentoNoMes(anterior, fechamento));
    d.setDate(d.getDate() + 1);
    return dataParaISO(d);
  })();

  const mesVencimento = vencimentoDia > fechamento ? competencia : somarMeses(competencia, 1);
  return { inicio, fim, vencimento: vencimentoNoMes(mesVencimento, vencimentoDia), competencia };
}

export function transacoesDoCiclo(transacoes: Transacao[], cartao: Cartao, ciclo: Ciclo): Transacao[] {
  return transacoes.filter(
    (t) => t.cartaoId === cartao.id && t.data >= ciclo.inicio && t.data <= ciclo.fim
  );
}

export function totalDoCiclo(transacoes: Transacao[], cartao: Cartao, ciclo: Ciclo): number {
  return transacoesDoCiclo(transacoes, cartao, ciclo).reduce((soma, t) => soma + t.valor, 0);
}

export type Fatura = {
  cartao: Cartao;
  ciclo: Ciclo;
  total: number;
  pago: number;
  aberto: number;
  itens: Transacao[];
};

export function faturaDe(transacoes: Transacao[], cartao: Cartao, referencia = new Date()): Fatura {
  const ciclo = cicloDaFatura(cartao, referencia);
  const itens = transacoesDoCiclo(transacoes, cartao, ciclo);
  const pago = itens.filter((t) => t.status === 'pago').reduce((s, t) => s + t.valor, 0);
  const total = itens.reduce((s, t) => s + t.valor, 0);
  return { cartao, ciclo, total, pago, aberto: total - pago, itens };
}

export function proximasFaturas(transacoes: Transacao[], cartao: Cartao, quantidade = 3): Fatura[] {
  const hoje = new Date();
  return Array.from({ length: quantidade }, (_, indice) => {
    const referencia = new Date(hoje.getFullYear(), hoje.getMonth() + indice, 1);
    return faturaDe(transacoes, cartao, referencia);
  });
}

// --- mês -------------------------------------------------------------------

export type ResumoMes = {
  entradas: number;
  recebidas: number;
  saidas: number;
  pagas: number;
  pendentes: number;
  saldo: number;
};

export function resumoDoMes(receitas: Receita[], transacoes: Transacao[], mes: string): ResumoMes {
  const receitasDoMes = receitas.filter((r) => mesDe(r.dataRecebida ?? r.dataPrevista) === mes);
  const saidasDoMes = transacoes.filter((t) => mesDe(t.data) === mes);
  const entradas = receitasDoMes.reduce((s, r) => s + r.valor, 0);
  const recebidas = receitasDoMes
    .filter((r) => r.dataRecebida)
    .reduce((s, r) => s + r.valor, 0);
  const pagas = saidasDoMes.filter((t) => t.status === 'pago').reduce((s, t) => s + t.valor, 0);
  const pendentes = saidasDoMes.filter((t) => t.status === 'pendente').reduce((s, t) => s + t.valor, 0);
  return {
    entradas,
    recebidas,
    saidas: pagas + pendentes,
    pagas,
    pendentes,
    saldo: entradas - (pagas + pendentes)
  };
}

export type TotalCategoria = { nome: string; cor: string; valor: number; percentual: number };

export function porCategoria(
  transacoes: Transacao[],
  categorias: { id: string; nome: string; cor: string }[],
  mes: string
): TotalCategoria[] {
  const doMes = transacoes.filter((t) => mesDe(t.data) === mes);
  const total = doMes.reduce((s, t) => s + t.valor, 0) || 1;
  const mapa = new Map<string, { nome: string; cor: string; valor: number }>();
  for (const t of doMes) {
    const categoria = categorias.find((c) => c.id === t.categoriaId);
    const chave = categoria?.id ?? 'sem';
    const atual = mapa.get(chave) ?? {
      nome: categoria?.nome ?? 'Sem categoria',
      cor: categoria?.cor ?? '#94a1b1',
      valor: 0
    };
    atual.valor += t.valor;
    mapa.set(chave, atual);
  }
  return [...mapa.values()]
    .map((item) => ({ ...item, percentual: (item.valor / total) * 100 }))
    .sort((a, b) => b.valor - a.valor);
}

// --- vencimentos -----------------------------------------------------------

export type Vencimento = {
  chave: string;
  titulo: string;
  detalhe: string;
  valor: number;
  data: string;
  dias: number;
  tipo: 'fixa' | 'fatura' | 'transacao';
};

export function proximosVencimentos(
  dados: { cartoes: Cartao[]; fixas: ContaFixa[]; transacoes: Transacao[] },
  transacoes: Transacao[],
  limiteDias = 15
): Vencimento[] {
  const hoje = hojeISO();
  const lista: Vencimento[] = [];
  const mes = mesAtual();

  for (const fixa of dados.fixas.filter((f) => f.ativo)) {
    let data = vencimentoNoMes(mes, fixa.diaVencimento);
    if (data < hoje) data = vencimentoNoMes(somarMeses(mes, 1), fixa.diaVencimento);
    const dias = Math.round((isoParaData(data).getTime() - isoParaData(hoje).getTime()) / 86400000);
    if (dias <= limiteDias) {
      lista.push({
        chave: `fixa-${fixa.id}-${data}`,
        titulo: fixa.nome,
        detalhe: 'Conta fixa',
        valor: fixa.valor,
        data,
        dias,
        tipo: 'fixa'
      });
    }
  }

  for (const cartao of dados.cartoes.filter((c) => c.ativo)) {
    const fatura = faturaDe(transacoes, cartao);
    if (fatura.total <= 0) continue;
    const dias = Math.round((isoParaData(fatura.ciclo.vencimento).getTime() - isoParaData(hoje).getTime()) / 86400000);
    if (dias <= limiteDias) {
      lista.push({
        chave: `fatura-${cartao.id}-${fatura.ciclo.vencimento}`,
        titulo: `Fatura ${cartao.nome}`,
        detalhe: 'Cartão de crédito',
        valor: fatura.aberto,
        data: fatura.ciclo.vencimento,
        dias,
        tipo: 'fatura'
      });
    }
  }

  for (const t of transacoes.filter((item) => item.status === 'pendente')) {
    const dias = Math.round((isoParaData(t.data).getTime() - isoParaData(hoje).getTime()) / 86400000);
    if (dias <= limiteDias && dias >= -30) {
      lista.push({
        chave: `transacao-${t.id}`,
        titulo: t.descricao,
        detalhe: 'Lançamento pendente',
        valor: t.valor,
        data: t.data,
        dias,
        tipo: 'transacao'
      });
    }
  }

  return lista.sort((a, b) => a.dias - b.dias);
}

export function rotuloDias(dias: number): string {
  if (dias < 0) return `${Math.abs(dias)} dia(s) em atraso`;
  if (dias === 0) return 'Vence hoje';
  if (dias === 1) return 'Vence amanhã';
  return `Em ${dias} dias`;
}
