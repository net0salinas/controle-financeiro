// Tipos centrais do aplicativo. Tudo que circula entre telas e dados passa por aqui.

export type Papel = 'usuario';

export type FormaPagamento =
  | 'pix'
  | 'debito'
  | 'credito'
  | 'dinheiro'
  | 'boleto'
  | 'folha'
  | 'va'
  | 'vale';

export type StatusTransacao = 'pago' | 'pendente';

export type Categoria = {
  id: string;
  nome: string;
  cor: string;
  tipo: 'despesa' | 'receita';
  criadoEm?: string;
  atualizadoEm?: string;
};

export type Cartao = {
  id: string;
  nome: string;
  banco: string | null;
  limite: number | null;
  diaFechamento: number;
  diaVencimento: number;
  ativo: boolean;
  criadoEm?: string;
  atualizadoEm?: string;
};

export type Transacao = {
  id: string;
  data: string; // yyyy-mm-dd
  descricao: string;
  categoriaId: string | null;
  valor: number;
  forma: FormaPagamento;
  cartaoId: string | null;
  status: StatusTransacao;
  dataPagamento?: string | null;
  parcelaNumero: number | null;
  parcelaTotal: number | null;
  grupoParcela: string | null;
  contaFixaId: string | null;
  pessoa: string | null;
  assinatura: boolean;
  notaMercado?: boolean;
  codigoPagamento?: string | null;
  anexoNome?: string | null;
  anexoCaminho?: string | null;
  importado?: boolean;
  observacoes: string | null;
  usuarioId?: string | null;
  criadoEm?: string;
  atualizadoEm?: string;
};

export type Membro = {
  usuarioId: string;
  nome: string;
  email: string;
  login: string;
  papel: 'dono' | 'administrador' | 'membro';
  criadoEm?: string;
};

export type Autorizacao = {
  id: string;
  solicitanteId: string;
  autorizadorId: string;
  tabela: string;
  registroId: string | null;
  descricao: string | null;
  criadoEm?: string;
};

export type Casa = {
  id: string;
  nome: string;
  donoId: string;
  codigoConvite: string;
  membros: Membro[];
};

export type Receita = {
  id: string;
  tipo: 'salario' | 'va' | 'vale' | 'outro';
  descricao: string | null;
  pessoa: string | null;
  valor: number;
  dataPrevista: string;
  dataRecebida: string | null;
  importado?: boolean;
  criadoEm?: string;
  atualizadoEm?: string;
};

export type HistoricoItem = {
  id: string;
  criadoEm: string;
  usuarioId: string | null;
  usuario: string;
  acao: 'criar' | 'alterar' | 'excluir';
  tabela: string;
  descricao: string;
};

export type ContaFixa = {
  id: string;
  nome: string;
  categoriaId: string | null;
  valor: number;
  diaVencimento: number;
  ativo: boolean;
  criadoEm?: string;
  atualizadoEm?: string;
};

export type MovimentoReserva = {
  id: string;
  data: string;
  tipo: 'entrada' | 'saida';
  valor: number;
  descricao: string | null;
  criadoEm?: string;
  atualizadoEm?: string;
};

export type Reserva = {
  meta: number;
  movimentos: MovimentoReserva[];
};

export type Tabela =
  | 'categorias'
  | 'cartoes'
  | 'transacoes'
  | 'receitas'
  | 'contas_fixas'
  | 'reserva_movimentos'
  | 'reserva_config'
  | 'combustivel'
  | 'autorizacoes';

export type Abastecimento = {
  id: string;
  data: string;
  km: number;
  litros: number;
  valor: number;
  posto: string | null;
  observacoes: string | null;
  usuarioId?: string | null;
};

export type Acao = 'insert' | 'update' | 'delete';

export type OperacaoFila = {
  id: string;
  tabela: Tabela;
  acao: Acao;
  dados: Record<string, unknown>;
  criadoEm: string;
};

export type Conta = {
  id: string;
  email: string;
};

export type EstadoDados = {
  categorias: Categoria[];
  cartoes: Cartao[];
  transacoes: Transacao[];
  receitas: Receita[];
  fixas: ContaFixa[];
  carregado: boolean;
  carregando: boolean;
  erro: string;
  pendentes: number;
  online: boolean;
};
