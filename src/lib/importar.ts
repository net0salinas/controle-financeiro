// Importação da planilha antiga para o banco do aplicativo.
//
// Regras aprendidas com a planilha "Controle de gastos 2026":
// - cada aba é um mês; algumas abas têm datas defasadas, então o mês vem do
//   nome da aba e o dia vem da célula;
// - a fatura do cartão aparece em um bloco iniciado por "CARTÃO <nome>";
// - receitas ficam nas colunas H/I (ex.: "V.A" e o valor).
import { gravar, gravarMuitos } from './repos';
import { serialParaISO, type Aba } from './xlsx';
import type { Tabela } from './tipos';

export type ItemImportado = {
  id: string;
  data: string;
  descricao: string;
  valor: number;
  categoria: string | null;
  forma: 'pix' | 'debito' | 'credito' | 'dinheiro' | 'boleto' | 'folha' | 'va' | 'vale';
  status: 'pago' | 'pendente';
  cartao: string | null;
  parcelaNumero: number | null;
  parcelaTotal: number | null;
  grupo: string | null;
  pessoa: string | null;
  assinatura: boolean;
  receita?: 'salario' | 'va' | 'vale' | 'outro';
};

export type Previa = {
  itens: ItemImportado[];
  categorias: string[];
  cartoes: string[];
  meses: string[];
  ignoradas: number;
  avisos: string[];
};

const MESES: Record<string, number> = {
  janeiro: 1,
  fevereiro: 2,
  marco: 3,
  abril: 4,
  maio: 5,
  junho: 6,
  julho: 7,
  agosto: 8,
  setembro: 9,
  outubro: 10,
  novembro: 11,
  dezembro: 12
};

const semAcento = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Pessoas que aparecem nas descrições da planilha atual. Novos nomes entram
// depois, direto no aplicativo.
const PESSOAS: [RegExp, string][] = [
  [/\bvaldir\b/i, 'Valdir'],
  [/\bbeatriz\b/i, 'Beatriz'],
  [/\bmatheus\b/i, 'Matheus']
];

const ASSINATURAS = /\b(iptv|crunchyroll|gamers ?club|academia|netflix|spotify|prime video|disney\+?|hbo|youtube premium|globoplay|deezer)\b/i;

// "Compra - Parcela 8/10" e "Compra - 8/10" viram a mesma compra.
const limparParcela = (texto: string): string =>
  texto
    .replace(/\s*[-–—]?\s*parcela\s*\d{1,2}\s*\/\s*\d{1,2}\s*$/i, '')
    .replace(/\s*[-–—]?\s*\d{1,2}\s*\/\s*\d{1,2}\s*$/, '')
    .trim() || texto;

const pessoaDe = (texto: string): string | null => {
  for (const [padrao, nome] of PESSOAS) if (padrao.test(texto)) return nome;
  return null;
};

const numero = (texto: string): number => {
  const limpo = String(texto ?? '').replace(/\s/g, '');
  if (!limpo) return 0;
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const valor = Number(normalizado);
  return Number.isFinite(valor) ? valor : 0;
};

const titulo = (texto: string) =>
  texto
    .toLowerCase()
    .split(/\s+/)
    .map((p) => (p.length > 2 ? p.charAt(0).toUpperCase() + p.slice(1) : p))
    .join(' ');

const formaDe = (texto: string): ItemImportado['forma'] => {
  const t = semAcento(texto);
  if (/\bva\b|vale alimenta/.test(t)) return 'va';
  if (t.includes('debito')) return 'debito';
  if (t.includes('credito')) return 'credito';
  if (t.includes('boleto')) return 'boleto';
  if (t.includes('folha')) return 'folha';
  if (t.includes('dinheiro')) return 'dinheiro';
  if (t.includes('vale')) return 'vale';
  return 'pix';
};

const statusDe = (texto: string): ItemImportado['status'] => {
  const t = semAcento(texto);
  if (t.includes('pago') && !t.includes('nao')) return 'pago';
  if (t.includes('nao pago')) return 'pendente';
  return 'pago';
};

async function idDe(texto: string): Promise<string> {
  let bytes: Uint8Array;
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (cryptoApi?.subtle) {
    const digest = await cryptoApi.subtle.digest('SHA-256', new TextEncoder().encode(texto));
    bytes = new Uint8Array(digest).slice(0, 16);
  } else {
    bytes = new Uint8Array(16);
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < texto.length; i += 1) {
      h1 = Math.imul(h1 ^ texto.charCodeAt(i), 16777619);
      h2 = Math.imul(h2 + texto.charCodeAt(i), 2246822519);
    }
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = (i < 8 ? h1 >>> (i * 4) : h2 >>> ((i - 8) * 4)) & 0xff;
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const diaNoMes = (ano: number, mes: number, dia: number) => {
  const ultimo = new Date(ano, mes, 0).getDate();
  return Math.min(Math.max(dia, 1), ultimo);
};

export async function prepararImportacao(abas: Aba[]): Promise<Previa> {
  // Ano: o mais frequente entre as datas válidas.
  const contagem = new Map<number, number>();
  for (const aba of abas) {
    if (/resumo|plan/i.test(aba.nome)) continue;
    for (const linha of aba.linhas) {
      const iso = serialParaISO(linha[0] ?? '');
      if (iso) {
        const ano = Number(iso.slice(0, 4));
        contagem.set(ano, (contagem.get(ano) ?? 0) + 1);
      }
    }
  }
  const ano = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? new Date().getFullYear();

  const itens: ItemImportado[] = [];
  const categorias = new Set<string>();
  const cartoes = new Set<string>();
  const meses = new Set<string>();
  const avisos: string[] = [];
  let ignoradas = 0;

  for (const aba of abas) {
    const mes = MESES[semAcento(aba.nome)];
    if (!mes) continue;
    const competencia = `${ano}-${String(mes).padStart(2, '0')}`;
    let cartaoAtual: string | null = null;

    for (let i = 0; i < aba.linhas.length; i += 1) {
      const linha = aba.linhas[i];
      const a = String(linha[0] ?? '').trim();
      const b = String(linha[1] ?? '').trim();
      const c = String(linha[2] ?? '').trim();
      const d = String(linha[3] ?? '').trim();
      const e = String(linha[4] ?? '').trim();
      const f = String(linha[5] ?? '').trim();
      const h = String(linha[7] ?? '').trim();
      const iv = String(linha[8] ?? '').trim();

      if (/^cart[aã]o/i.test(a)) {
        cartaoAtual = titulo(a.replace(/^cart[aã]o\s*/i, '')) || 'Cartão';
        cartoes.add(cartaoAtual);
        continue;
      }
      if (/^data$/i.test(a)) continue;

      const iso = serialParaISO(a);
      const dia = iso ? Number(iso.slice(8, 10)) : 1;
      const data = `${competencia}-${String(diaNoMes(ano, mes, dia)).padStart(2, '0')}`;

      // Receitas ficam nas colunas H/I.
      const valorReceita = numero(iv);
      if (valorReceita > 0 && h && h !== '-') {
        const tipo = /v\.?\s*a/i.test(h)
          ? 'va'
          : /pagamento|sal[aá]rio/i.test(h)
            ? 'salario'
            : /vale/i.test(h)
              ? 'vale'
              : 'outro';
        itens.push({
          id: await idDe(`${aba.nome}|${i + 1}|receita|${tipo}|${valorReceita}|${data}`),
          data,
          descricao: h,
          valor: valorReceita,
          categoria: null,
          forma: tipo === 'va' ? 'va' : tipo === 'vale' ? 'vale' : 'folha',
          status: 'pago',
          cartao: null,
          parcelaNumero: null,
          parcelaTotal: null,
          grupo: null,
          pessoa: null,
          assinatura: false,
          receita: tipo
        });
        meses.add(competencia);
        continue;
      }

      const valor = numero(e);
      if (!iso || !b || !(valor > 0)) {
        if (e || b) ignoradas += 1;
        continue;
      }

      const parcela = /(\d{1,2})\s*\/\s*(\d{1,2})\s*$/.exec(b);
      const numeroParcela = parcela ? Number(parcela[1]) : null;
      const totalParcela = parcela ? Number(parcela[2]) : null;
      const base = parcela ? b.slice(0, parcela.index).trim() : b;

      if (c) categorias.add(c);
      itens.push({
        id: await idDe(`${aba.nome}|${i + 1}|${data}|${b}|${valor}|${cartaoAtual ?? ''}`),
        data,
        descricao: b,
        valor,
        categoria: c || null,
        forma: cartaoAtual ? 'credito' : formaDe(d),
        status: statusDe(f),
        cartao: cartaoAtual,
        parcelaNumero: totalParcela ? numeroParcela : null,
        parcelaTotal: totalParcela,
        grupo:
          totalParcela && totalParcela > 1
            ? await idDe(
                `grupo|${competencia.slice(0, 4)}|${semAcento(limparParcela(base))}`
              )
            : null,
        pessoa: pessoaDe(b),
        assinatura:
          ASSINATURAS.test(b) ||
          (semAcento(c) === 'entretenimento' && !totalParcela)
      });
      meses.add(competencia);
    }
  }

  if (!itens.length) avisos.push('Nenhum lançamento foi reconhecido na planilha.');

  return {
    itens,
    categorias: [...categorias].sort((a, b) => a.localeCompare(b)),
    cartoes: [...cartoes],
    meses: [...meses].sort(),
    ignoradas,
    avisos
  };
}

const CORES = ['#c2410c', '#1d4ed8', '#0891b2', '#be123c', '#7c3aed', '#0f766e', '#b45309', '#4338ca', '#db2777', '#a16207', '#be185d', '#475569', '#9f1239', '#6d28d9', '#15803d'];

export type ResultadoImportacao = {
  transacoes: number;
  receitas: number;
  categorias: number;
  cartoes: number;
  ignoradas: number;
  offline: boolean;
};

export async function executarImportacao(
  previa: Previa,
  atuais: { categorias: { id: string; nome: string }[]; cartoes: { id: string; nome: string }[] },
  onProgresso?: (feitos: number, total: number) => void
): Promise<ResultadoImportacao> {
  let offline = false;

  // Categorias: reaproveita por nome; cria as que faltam com id determinístico.
  const mapaCategoria = new Map<string, string>();
  for (const c of atuais.categorias) mapaCategoria.set(semAcento(c.nome), c.id);

  let novasCategorias = 0;
  for (const [indice, nome] of previa.categorias.entries()) {
    const chave = semAcento(nome);
    if (mapaCategoria.has(chave)) continue;
    const id = await idDe(`categoria|${chave}`);
    const resultado = await gravar('categorias', 'insert', {
      id,
      nome,
      cor: CORES[indice % CORES.length],
      tipo: 'despesa'
    });
    offline = offline || resultado.offline;
    mapaCategoria.set(chave, id);
    novasCategorias += 1;
  }

  // Cartões: idem.
  const mapaCartao = new Map<string, string>();
  for (const c of atuais.cartoes) mapaCartao.set(semAcento(c.nome), c.id);

  let novosCartoes = 0;
  for (const nome of previa.cartoes) {
    const chave = semAcento(nome);
    if (mapaCartao.has(chave)) continue;
    const id = await idDe(`cartao|${chave}`);
    const resultado = await gravar('cartoes', 'insert', {
      id,
      nome,
      banco: null,
      limite: null,
      dia_fechamento: 15,
      dia_vencimento: 22,
      ativo: true
    });
    offline = offline || resultado.offline;
    mapaCartao.set(chave, id);
    novosCartoes += 1;
  }

  const transacoes: Record<string, unknown>[] = [];
  const receitas: Record<string, unknown>[] = [];

  for (const item of previa.itens) {
    if (item.receita) {
      receitas.push({
        id: item.id,
        tipo: item.receita,
        descricao: item.descricao,
        valor: item.valor,
        data_prevista: item.data,
        data_recebida: item.data,
        importado: true
      });
    } else {
      transacoes.push({
        id: item.id,
        data: item.data,
        descricao: item.descricao,
        categoria_id: item.categoria ? mapaCategoria.get(semAcento(item.categoria)) ?? null : null,
        valor: item.valor,
        forma: item.forma,
        cartao_id: item.cartao ? mapaCartao.get(semAcento(item.cartao)) ?? null : null,
        status: item.status,
        parcela_numero: item.parcelaNumero,
        parcela_total: item.parcelaTotal,
        grupo_parcela: item.grupo,
        conta_fixa_id: null,
        pessoa: item.pessoa,
        assinatura: item.assinatura,
        importado: true,
        observacoes: 'Importado da planilha'
      });
    }
  }

  const total = transacoes.length + receitas.length;
  let feitos = 0;
  const gravarLote = async (tabela: Tabela, linhas: Record<string, unknown>[]) => {
    const TAMANHO = 150;
    for (let i = 0; i < linhas.length; i += TAMANHO) {
      const lote = linhas.slice(i, i + TAMANHO);
      const resultado = await gravarEmLote(tabela, lote);
      offline = offline || resultado;
      feitos += lote.length;
      onProgresso?.(feitos, total);
    }
  };

  await gravarLote('transacoes', transacoes);
  await gravarLote('receitas', receitas);

  return {
    transacoes: transacoes.length,
    receitas: receitas.length,
    categorias: novasCategorias,
    cartoes: novosCartoes,
    ignoradas: previa.ignoradas,
    offline
  };
}

// Envia um lote de uma vez; sem conexão, enfileira item por item.
async function gravarEmLote(tabela: Tabela, linhas: Record<string, unknown>[]): Promise<boolean> {
  const resultado = await gravarMuitos(tabela, linhas);
  return resultado.offline;
}
