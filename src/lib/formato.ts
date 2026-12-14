// Formatação e cálculos de data/valor, sem dependências.

export const moeda = (valor: number): string =>
  (Number.isFinite(valor) ? valor : 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });

export const numero = (valor: number): string =>
  (Number.isFinite(valor) ? valor : 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

export const paraNumero = (texto: string): number => {
  const limpo = String(texto).replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  const n = Number(limpo);
  return Number.isFinite(n) ? n : 0;
};

export const hojeISO = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const isoParaData = (iso: string): Date => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, (m || 1) - 1, d || 1);
};

export const dataParaISO = (data: Date): string =>
  `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;

export const formatarData = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  return isoParaData(iso).toLocaleDateString('pt-BR');
};

export const formatarDataCurta = (iso: string): string => {
  const d = isoParaData(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const mesAtual = (base = new Date()): string =>
  `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}`;

export const nomeMes = (chave: string): string => {
  const [ano, mes] = chave.split('-').map(Number);
  return new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};

export const nomeMesCurto = (chave: string): string => {
  const [ano, mes] = chave.split('-').map(Number);
  return `${new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}/${String(ano).slice(2)}`;
};

export const somarMeses = (chave: string, meses: number): string => {
  const [ano, mes] = chave.split('-').map(Number);
  const d = new Date(ano, mes - 1 + meses, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export const mesDe = (iso: string): string => iso.slice(0, 7);

export const diasAte = (iso: string): number => {
  const alvo = isoParaData(iso).getTime();
  const hoje = isoParaData(hojeISO()).getTime();
  return Math.round((alvo - hoje) / 86400000);
};

// Data de vencimento dentro de um mês (chave yyyy-mm), com dia limitado ao
// último dia do mês (ex.: dia 31 em fevereiro).
export const vencimentoNoMes = (chave: string, dia: number): string => {
  const [ano, mes] = chave.split('-').map(Number);
  const ultimoDia = new Date(ano, mes, 0).getDate();
  return `${ano}-${String(mes).padStart(2, '0')}-${String(Math.min(dia, ultimoDia)).padStart(2, '0')}`;
};
