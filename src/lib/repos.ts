// Acesso aos dados. A interface nunca fala com o Supabase: passa por aqui.
// Sem internet, a gravação entra na fila local e o cache mantém a tela viva.
import { obterCliente } from './supabase';
import { enfileirar, lerFila, removerDaFila, tamanhoFila } from './fila';
import type {
  Acao,
  Autorizacao,
  Cartao,
  Casa,
  Categoria,
  ContaFixa,
  FormaPagamento,
  Membro,
  MovimentoReserva,
  Receita,
  Abastecimento,
  HistoricoItem,
  Reserva,
  StatusTransacao,
  Tabela,
  Transacao
} from './tipos';

type Linha = Record<string, unknown>;

const cacheDe = (tabela: Tabela) => `cf:cache:${tabela}`;
const CACHE_CASA = 'cf:cache:casa';

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const txt = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const nulo = (v: unknown): string | null =>
  v === null || v === undefined || v === '' ? null : String(v);

function lerCache(tabela: Tabela): Linha[] {
  if (typeof window === 'undefined') return [];
  try {
    const texto = window.localStorage.getItem(cacheDe(tabela));
    const lista = texto ? JSON.parse(texto) : [];
    return Array.isArray(lista) ? (lista as Linha[]) : [];
  } catch {
    return [];
  }
}

function gravarCache(tabela: Tabela, linhas: Linha[]): void {
  window.localStorage.setItem(cacheDe(tabela), JSON.stringify(linhas));
}

function aplicarNoCache(tabela: Tabela, acao: Acao, dados: Linha): void {
  const lista = lerCache(tabela);
  const id = String(dados.id ?? '');
  if (acao === 'insert') {
    if (!lista.some((item) => item.id === id)) lista.push(dados);
  } else if (acao === 'update') {
    const indice = lista.findIndex((item) => item.id === id);
    if (indice >= 0) lista[indice] = { ...lista[indice], ...dados };
    else lista.push(dados);
  } else {
    gravarCache(tabela, lista.filter((item) => item.id !== id));
    return;
  }
  gravarCache(tabela, lista);
}

// --- conversões -------------------------------------------------------------

const paraCategoria = (l: Linha): Categoria => ({
  id: txt(l.id),
  nome: txt(l.nome),
  cor: txt(l.cor) || '#2457c5',
  tipo: l.tipo === 'receita' ? 'receita' : 'despesa',
  criadoEm: nulo(l.criado_em) ?? undefined,
  atualizadoEm: nulo(l.atualizado_em) ?? undefined
});

const paraCartao = (l: Linha): Cartao => ({
  id: txt(l.id),
  nome: txt(l.nome),
  banco: nulo(l.banco),
  limite: l.limite === null || l.limite === undefined ? null : num(l.limite),
  diaFechamento: num(l.dia_fechamento) || 1,
  diaVencimento: num(l.dia_vencimento) || 10,
  ativo: l.ativo !== false
});

const paraTransacao = (l: Linha): Transacao => ({
  id: txt(l.id),
  data: txt(l.data).slice(0, 10),
  descricao: txt(l.descricao),
  categoriaId: nulo(l.categoria_id),
  valor: num(l.valor),
  forma: (txt(l.forma) || 'pix') as FormaPagamento,
  cartaoId: nulo(l.cartao_id),
  status: (l.status === 'pago' ? 'pago' : 'pendente') as StatusTransacao,
  dataPagamento: l.data_pagamento ? txt(l.data_pagamento).slice(0, 10) : null,
  parcelaNumero: l.parcela_numero === null || l.parcela_numero === undefined ? null : num(l.parcela_numero),
  parcelaTotal: l.parcela_total === null || l.parcela_total === undefined ? null : num(l.parcela_total),
  grupoParcela: nulo(l.grupo_parcela),
  contaFixaId: nulo(l.conta_fixa_id),
  pessoa: nulo(l.pessoa),
  assinatura: l.assinatura === true,
  notaMercado: l.nota_mercado === true,
  codigoPagamento: nulo(l.codigo_pagamento),
  anexoNome: nulo(l.anexo_nome),
  anexoCaminho: nulo(l.anexo_caminho),
  importado: l.importado === true,
  observacoes: nulo(l.observacoes),
  usuarioId: nulo(l.usuario_id)
});

const paraReceita = (l: Linha): Receita => ({
  id: txt(l.id),
  tipo: (txt(l.tipo) || 'outro') as Receita['tipo'],
  descricao: nulo(l.descricao),
  pessoa: nulo(l.pessoa),
  valor: num(l.valor),
  dataPrevista: txt(l.data_prevista).slice(0, 10),
  dataRecebida: l.data_recebida ? txt(l.data_recebida).slice(0, 10) : null,
  importado: l.importado === true
});

const paraAbastecimento = (l: Linha): Abastecimento => ({
  id: txt(l.id),
  data: txt(l.data).slice(0, 10),
  km: num(l.km),
  litros: num(l.litros),
  valor: num(l.valor),
  posto: nulo(l.posto),
  observacoes: nulo(l.observacoes),
  usuarioId: nulo(l.usuario_id)
});

const paraFixa = (l: Linha): ContaFixa => ({
  id: txt(l.id),
  nome: txt(l.nome),
  categoriaId: nulo(l.categoria_id),
  valor: num(l.valor),
  diaVencimento: num(l.dia_vencimento) || 1,
  ativo: l.ativo !== false
});

const paraMovimento = (l: Linha): MovimentoReserva => ({
  id: txt(l.id),
  data: txt(l.data).slice(0, 10),
  tipo: l.tipo === 'saida' ? 'saida' : 'entrada',
  valor: num(l.valor),
  descricao: nulo(l.descricao)
});

const paraMembro = (l: Linha): Membro => ({
  usuarioId: txt(l.usuario_id),
  nome: txt(l.nome) || txt(l.email) || 'Membro',
  email: txt(l.email),
  login: txt(l.login),
  papel:
    l.papel === 'dono'
      ? 'dono'
      : l.papel === 'administrador'
        ? 'administrador'
        : 'membro',
  criadoEm: nulo(l.criado_em) ?? undefined
});

const paraAutorizacao = (l: Linha): Autorizacao => ({
  id: txt(l.id),
  solicitanteId: txt(l.solicitante_id),
  autorizadorId: txt(l.autorizador_id),
  tabela: txt(l.tabela),
  registroId: nulo(l.registro_id),
  descricao: nulo(l.descricao),
  criadoEm: nulo(l.criado_em) ?? undefined
});

// --- leitura ----------------------------------------------------------------

export type ConjuntoDados = {
  categorias: Categoria[];
  cartoes: Cartao[];
  transacoes: Transacao[];
  receitas: Receita[];
  fixas: ContaFixa[];
  abastecimentos: Abastecimento[];
  reserva: Reserva;
  casa: Casa | null;
  autorizacoes: Autorizacao[];
};

const mapear = (bruto: {
  categorias: Linha[];
  cartoes: Linha[];
  transacoes: Linha[];
  receitas: Linha[];
  fixas: Linha[];
  abastecimentos: Linha[];
  reservaMovimentos: Linha[];
  reservaConfig: Linha[];
  casa: Linha | null;
  membros: Linha[];
  autorizacoes: Linha[];
}): ConjuntoDados => ({
  categorias: bruto.categorias.map(paraCategoria),
  cartoes: bruto.cartoes.map(paraCartao),
  transacoes: bruto.transacoes.map(paraTransacao),
  receitas: bruto.receitas.map(paraReceita),
  fixas: bruto.fixas.map(paraFixa),
  abastecimentos: bruto.abastecimentos.map(paraAbastecimento),
  reserva: {
    meta: bruto.reservaConfig.length ? num(bruto.reservaConfig[0].meta) : 0,
    movimentos: bruto.reservaMovimentos.map(paraMovimento)
  },
  casa: bruto.casa
    ? {
        id: txt(bruto.casa.id),
        nome: txt(bruto.casa.nome) || 'Minha casa',
        donoId: txt(bruto.casa.dono_id),
        codigoConvite: txt(bruto.casa.codigo_convite),
        membros: bruto.membros.map(paraMembro)
      }
    : null,
  autorizacoes: bruto.autorizacoes.map(paraAutorizacao)
});

function lerCasaDoCache(): { casa: Linha | null; membros: Linha[] } {
  if (typeof window === 'undefined') return { casa: null, membros: [] };
  try {
    const texto = window.localStorage.getItem(CACHE_CASA);
    if (!texto) return { casa: null, membros: [] };
    const dados = JSON.parse(texto) as { casa?: Linha | null; membros?: Linha[] };
    return { casa: dados?.casa ?? null, membros: Array.isArray(dados?.membros) ? dados.membros : [] };
  } catch {
    return { casa: null, membros: [] };
  }
}

function gravarCasaNoCache(casa: Linha | null, membros: Linha[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CACHE_CASA, JSON.stringify({ casa, membros }));
}

export function limparCacheDados(): void {
  if (typeof window === 'undefined') return;
  for (const chave of Object.keys(window.localStorage)) {
    if (chave.startsWith('cf:cache:')) window.localStorage.removeItem(chave);
  }
}

export function carregarDoCache(): ConjuntoDados {
  const { casa, membros } = lerCasaDoCache();
  return mapear({
    categorias: lerCache('categorias'),
    cartoes: lerCache('cartoes'),
    transacoes: lerCache('transacoes'),
    receitas: lerCache('receitas'),
    fixas: lerCache('contas_fixas'),
    abastecimentos: lerCache('combustivel'),
    reservaMovimentos: lerCache('reserva_movimentos'),
    reservaConfig: lerCache('reserva_config'),
    casa,
    membros,
    autorizacoes: lerCache('autorizacoes')
  });
}

export async function carregarTudo(): Promise<ConjuntoDados> {
  const cliente = obterCliente();
  // Garante que o usuário tenha uma casa (cadastros antigos e novos).
  const { error: erroCasa } = await cliente.rpc('cf_garantir_casa');
  if (erroCasa) throw new Error(erroCasa.message);

  const consulta = (tabela: Tabela) => cliente.from(tabela).select('*').order('criado_em', { ascending: true });
  const [categorias, cartoes, transacoes, receitas, fixas, abastecimentos, reservaMovimentos, reservaConfig, casas, membros, autorizacoes] =
    await Promise.all([
      consulta('categorias'),
      consulta('cartoes'),
      cliente.from('transacoes').select('*').order('data', { ascending: false }),
      cliente.from('receitas').select('*').order('data_prevista', { ascending: false }),
      consulta('contas_fixas'),
      cliente.from('combustivel').select('*').order('data', { ascending: false }).order('km', { ascending: false }),
      cliente.from('reserva_movimentos').select('*').order('data', { ascending: false }),
      cliente.from('reserva_config').select('*').limit(1),
      cliente.from('casas').select('*').limit(1),
      cliente.rpc('cf_membros_da_casa'),
      cliente.from('autorizacoes').select('*').order('criado_em', { ascending: false }).limit(20)
    ]);
  for (const resultado of [
    categorias,
    cartoes,
    transacoes,
    receitas,
    fixas,
    abastecimentos,
    reservaMovimentos,
    reservaConfig,
    casas,
    membros,
    autorizacoes
  ]) {
    if (resultado.error) throw new Error(resultado.error.message);
  }
  const bruto = {
    categorias: (categorias.data || []) as Linha[],
    cartoes: (cartoes.data || []) as Linha[],
    transacoes: (transacoes.data || []) as Linha[],
    receitas: (receitas.data || []) as Linha[],
    fixas: (fixas.data || []) as Linha[],
    abastecimentos: (abastecimentos.data || []) as Linha[],
    reservaMovimentos: (reservaMovimentos.data || []) as Linha[],
    reservaConfig: (reservaConfig.data || []) as Linha[],
    casa: ((casas.data || [])[0] as Linha | undefined) ?? null,
    membros: (membros.data || []) as Linha[],
    autorizacoes: (autorizacoes.data || []) as Linha[]
  };
  gravarCache('categorias', bruto.categorias);
  gravarCache('cartoes', bruto.cartoes);
  gravarCache('transacoes', bruto.transacoes);
  gravarCache('receitas', bruto.receitas);
  gravarCache('contas_fixas', bruto.fixas);
  gravarCache('combustivel', bruto.abastecimentos);
  gravarCache('reserva_movimentos', bruto.reservaMovimentos);
  gravarCache('reserva_config', bruto.reservaConfig);
  gravarCache('autorizacoes', bruto.autorizacoes);
  gravarCasaNoCache(bruto.casa, bruto.membros);
  return mapear(bruto);
}

// --- gravação ---------------------------------------------------------------

function semRede(erro: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const texto = String((erro as { message?: string })?.message || erro || '').toLowerCase();
  return texto.includes('failed to fetch') || texto.includes('networkerror') || texto.includes('fetch failed');
}

export type ResultadoGravacao = { offline: boolean };

export async function gravarMuitos(tabela: Tabela, linhas: Linha[]): Promise<ResultadoGravacao> {
  if (!linhas.length) return { offline: false };
  try {
    const cliente = obterCliente();
    const { error } = await cliente.from(tabela).upsert(linhas, { onConflict: 'id' });
    if (error) throw error;
    for (const linha of linhas) aplicarNoCache(tabela, 'insert', linha);
    return { offline: false };
  } catch (erro) {
    if (!semRede(erro)) throw erro;
    for (const linha of linhas) {
      enfileirar(tabela, 'insert', linha);
      aplicarNoCache(tabela, 'insert', linha);
    }
    return { offline: true };
  }
}

export async function gravar(tabela: Tabela, acao: Acao, dados: Linha): Promise<ResultadoGravacao> {
  try {
    const cliente = obterCliente();
    if (acao === 'insert') {
      const { error } = await cliente.from(tabela).upsert(dados, { onConflict: 'id' });
      if (error) throw error;
    } else if (acao === 'update') {
      const { id, ...resto } = dados;
      const { error } = await cliente.from(tabela).update(resto).eq('id', String(id));
      if (error) throw error;
    } else {
      const { error } = await cliente.from(tabela).delete().eq('id', String(dados.id));
      if (error) throw error;
    }
    aplicarNoCache(tabela, acao, dados);
    return { offline: false };
  } catch (erro) {
    if (!semRede(erro)) throw erro;
    enfileirar(tabela, acao, dados);
    aplicarNoCache(tabela, acao, dados);
    return { offline: true };
  }
}

export async function sincronizar(): Promise<{ enviados: number; restantes: number; erro?: string }> {
  const fila = lerFila();
  if (!fila.length) return { enviados: 0, restantes: 0 };
  let cliente;
  try {
    cliente = obterCliente();
  } catch (erro) {
    return { enviados: 0, restantes: fila.length, erro: (erro as Error).message };
  }
  let enviados = 0;
  for (const operacao of fila) {
    try {
      if (operacao.acao === 'insert') {
        const { error } = await cliente.from(operacao.tabela).upsert(operacao.dados, { onConflict: 'id' });
        if (error) throw error;
      } else if (operacao.acao === 'update') {
        const { id, ...resto } = operacao.dados;
        const { error } = await cliente.from(operacao.tabela).update(resto).eq('id', String(id));
        if (error) throw error;
      } else {
        const { error } = await cliente.from(operacao.tabela).delete().eq('id', String(operacao.dados.id));
        if (error) throw error;
      }
      removerDaFila(operacao.id);
      enviados += 1;
    } catch (erro) {
      if (semRede(erro)) return { enviados, restantes: tamanhoFila(), erro: 'Sem conexão com a nuvem.' };
      // erro lógico (registro já removido, por exemplo) não deve travar a fila
      removerDaFila(operacao.id);
    }
  }
  return { enviados, restantes: tamanhoFila() };
}

export { tamanhoFila };

// --- atalhos por entidade ---------------------------------------------------

export const novaCategoria = (nome: string, cor: string, tipo: 'despesa' | 'receita') =>
  gravar('categorias', 'insert', { id: crypto.randomUUID(), nome, cor, tipo });

export const novoCartao = (dados: Omit<Cartao, 'id'>) =>
  gravar('cartoes', 'insert', {
    id: crypto.randomUUID(),
    nome: dados.nome,
    banco: dados.banco,
    limite: dados.limite,
    dia_fechamento: dados.diaFechamento,
    dia_vencimento: dados.diaVencimento,
    ativo: dados.ativo
  });

export const novaReceita = (dados: Omit<Receita, 'id'>) =>
  gravar('receitas', 'insert', {
    id: crypto.randomUUID(),
    tipo: dados.tipo,
    descricao: dados.descricao,
    pessoa: dados.pessoa ?? null,
    valor: dados.valor,
    data_prevista: dados.dataPrevista,
    data_recebida: dados.dataRecebida
  });

export const novaFixa = (dados: Omit<ContaFixa, 'id'>) =>
  gravar('contas_fixas', 'insert', {
    id: crypto.randomUUID(),
    nome: dados.nome,
    categoria_id: dados.categoriaId,
    valor: dados.valor,
    dia_vencimento: dados.diaVencimento,
    ativo: dados.ativo
  });

const linhaDeTransacao = (t: Omit<Transacao, 'id'> & { id?: string }): Linha => {
  const linha: Linha = {
    id: t.id ?? crypto.randomUUID(),
    data: t.data,
    descricao: t.descricao,
    categoria_id: t.categoriaId,
    valor: t.valor,
    forma: t.forma,
    cartao_id: t.cartaoId,
    status: t.status,
    data_pagamento: t.dataPagamento ?? null,
    parcela_numero: t.parcelaNumero,
    parcela_total: t.parcelaTotal,
    grupo_parcela: t.grupoParcela,
    conta_fixa_id: t.contaFixaId,
    pessoa: t.pessoa,
    assinatura: t.assinatura,
    nota_mercado: t.notaMercado ?? false,
    codigo_pagamento: t.codigoPagamento ?? null,
    anexo_nome: t.anexoNome ?? null,
    anexo_caminho: t.anexoCaminho ?? null,
    observacoes: t.observacoes
  };
  // Só envia usuario_id quando já existe (senão o banco usa auth.uid()).
  if (t.usuarioId) linha.usuario_id = t.usuarioId;
  return linha;
};

export const novaTransacao = (t: Omit<Transacao, 'id'>) => gravar('transacoes', 'insert', linhaDeTransacao(t));

export const atualizarTransacao = (id: string, t: Partial<Omit<Transacao, 'id'>>) => {
  const linha: Linha = { id };
  if (t.data !== undefined) linha.data = t.data;
  if (t.descricao !== undefined) linha.descricao = t.descricao;
  if (t.categoriaId !== undefined) linha.categoria_id = t.categoriaId;
  if (t.valor !== undefined) linha.valor = t.valor;
  if (t.forma !== undefined) linha.forma = t.forma;
  if (t.cartaoId !== undefined) linha.cartao_id = t.cartaoId;
  if (t.status !== undefined) linha.status = t.status;
  if (t.dataPagamento !== undefined) linha.data_pagamento = t.dataPagamento;
  if (t.pessoa !== undefined) linha.pessoa = t.pessoa;
  if (t.assinatura !== undefined) linha.assinatura = t.assinatura;
  if (t.notaMercado !== undefined) linha.nota_mercado = t.notaMercado;
  if (t.codigoPagamento !== undefined) linha.codigo_pagamento = t.codigoPagamento;
  if (t.anexoNome !== undefined) linha.anexo_nome = t.anexoNome;
  if (t.anexoCaminho !== undefined) linha.anexo_caminho = t.anexoCaminho;
  if (t.observacoes !== undefined) linha.observacoes = t.observacoes;
  return gravar('transacoes', 'update', linha);
};

export const excluirTransacao = (id: string) => gravar('transacoes', 'delete', { id });

export const excluirRegistro = (tabela: Tabela, id: string) => gravar(tabela, 'delete', { id });

export const novoAbastecimento = (dados: Omit<Abastecimento, 'id'>) =>
  gravar('combustivel', 'insert', {
    id: crypto.randomUUID(),
    data: dados.data,
    km: dados.km,
    litros: dados.litros,
    valor: dados.valor,
    posto: dados.posto ?? null,
    observacoes: dados.observacoes ?? null
  });

export const atualizarAbastecimento = (id: string, dados: Partial<Omit<Abastecimento, 'id'>>) => {
  const linha: Linha = { id };
  if (dados.data !== undefined) linha.data = dados.data;
  if (dados.km !== undefined) linha.km = dados.km;
  if (dados.litros !== undefined) linha.litros = dados.litros;
  if (dados.valor !== undefined) linha.valor = dados.valor;
  if (dados.posto !== undefined) linha.posto = dados.posto;
  if (dados.observacoes !== undefined) linha.observacoes = dados.observacoes;
  return gravar('combustivel', 'update', linha);
};

export const atualizarReceita = (id: string, dados: Partial<Omit<Receita, 'id'>>) => {
  const linha: Linha = { id };
  if (dados.dataRecebida !== undefined) linha.data_recebida = dados.dataRecebida;
  if (dados.valor !== undefined) linha.valor = dados.valor;
  if (dados.descricao !== undefined) linha.descricao = dados.descricao;
  if (dados.pessoa !== undefined) linha.pessoa = dados.pessoa;
  return gravar('receitas', 'update', linha);
};

export const atualizarFixa = (id: string, dados: Partial<Omit<ContaFixa, 'id'>>) => {
  const linha: Linha = { id };
  if (dados.nome !== undefined) linha.nome = dados.nome;
  if (dados.valor !== undefined) linha.valor = dados.valor;
  if (dados.diaVencimento !== undefined) linha.dia_vencimento = dados.diaVencimento;
  if (dados.categoriaId !== undefined) linha.categoria_id = dados.categoriaId;
  if (dados.ativo !== undefined) linha.ativo = dados.ativo;
  return gravar('contas_fixas', 'update', linha);
};

export const atualizarCartao = (id: string, dados: Partial<Omit<Cartao, 'id'>>) => {
  const linha: Linha = { id };
  if (dados.nome !== undefined) linha.nome = dados.nome;
  if (dados.banco !== undefined) linha.banco = dados.banco;
  if (dados.limite !== undefined) linha.limite = dados.limite;
  if (dados.diaFechamento !== undefined) linha.dia_fechamento = dados.diaFechamento;
  if (dados.diaVencimento !== undefined) linha.dia_vencimento = dados.diaVencimento;
  if (dados.ativo !== undefined) linha.ativo = dados.ativo;
  return gravar('cartoes', 'update', linha);
};

// --- reserva de emergência -------------------------------------------------

export const novoMovimentoReserva = (m: Omit<MovimentoReserva, 'id'>) =>
  gravar('reserva_movimentos', 'insert', {
    id: crypto.randomUUID(),
    data: m.data,
    tipo: m.tipo,
    valor: m.valor,
    descricao: m.descricao
  });

export const excluirMovimentoReserva = (id: string) =>
  gravar('reserva_movimentos', 'delete', { id });

export const salvarMetaReserva = (casaId: string, meta: number) =>
  gravar('reserva_config', 'insert', { id: casaId, casa_id: casaId, meta });

// --- casa e convite ---------------------------------------------------------

async function chamarRpc<T>(nome: string, argumentos?: Record<string, unknown>): Promise<T> {
  const { data, error } = await obterCliente().rpc(nome, argumentos);
  if (error) throw new Error(error.message);
  return data as T;
}

export const renovarConvite = () => chamarRpc<string>('cf_renovar_convite');

export const entrarNaCasa = (codigo: string, nome: string) =>
  chamarRpc<string>('cf_entrar_na_casa', { p_codigo: codigo, p_nome: nome || null });

export const sairDaCasa = () => chamarRpc<string>('cf_sair_da_casa');

export const removerMembro = (usuarioId: string) =>
  chamarRpc<void>('cf_remover_membro', { p_usuario: usuarioId });

export const adicionarMembro = (usuarioId: string, nome: string) =>
  chamarRpc<string>('cf_adicionar_membro', { p_usuario: usuarioId, p_nome: nome || null });

export const marcarSenhaProvisoria = (usuarioId: string) =>
  chamarRpc<void>('cf_marcar_senha_provisoria', { p_usuario: usuarioId });

export const primeiroLogin = async (): Promise<boolean> => {
  try {
    return Boolean(await chamarRpc<boolean>('cf_primeiro_login'));
  } catch {
    return false;
  }
};

export const limparPrimeiroLogin = () => chamarRpc<void>('cf_limpar_primeiro_login');

export async function listarHistorico(dias = 90, limite = 200): Promise<HistoricoItem[]> {
  const dados = await chamarRpc<Linha[] | null>('cf_historico', { p_dias: dias, p_limite: limite });
  return (dados ?? []).map((l) => ({
    id: txt(l.id),
    criadoEm: txt(l.criado_em),
    usuarioId: nulo(l.usuario_id),
    usuario: txt(l.usuario) || 'Alguém',
    acao: (txt(l.acao) || 'alterar') as HistoricoItem['acao'],
    tabela: txt(l.tabela),
    descricao: txt(l.descricao) || txt(l.tabela)
  }));
}

export const alterarCargo = (usuarioId: string, cargo: 'administrador' | 'membro') =>
  chamarRpc<void>('cf_alterar_cargo', { p_usuario: usuarioId, p_cargo: cargo });

export const renomearLogin = (usuarioId: string, login: string) =>
  chamarRpc<string>('cf_renomear_login', { p_usuario: usuarioId, p_login: login });

export const loginDisponivel = (login: string) =>
  chamarRpc<boolean>('cf_login_disponivel', { p_login: login });

export const limparImportados = () =>
  chamarRpc<{ transacoes: number; receitas: number }>('cf_limpar_importados');

export const limparLancamentos = (mes: string | null = null) =>
  chamarRpc<{ transacoes: number; receitas: number }>('cf_limpar_lancamentos', { p_mes: mes });
