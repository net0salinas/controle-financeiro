// Fila offline: guarda no aparelho as alterações feitas sem internet e as
// reenvia, em ordem, quando a conexão volta. Cada registro já nasce com o
// próprio UUID, então reenviar não duplica nada.
import type { Acao, OperacaoFila, Tabela } from './tipos';

const CHAVE = 'cf:fila';

export function lerFila(): OperacaoFila[] {
  if (typeof window === 'undefined') return [];
  try {
    const texto = window.localStorage.getItem(CHAVE);
    const lista = texto ? (JSON.parse(texto) as OperacaoFila[]) : [];
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function gravarFila(lista: OperacaoFila[]): void {
  window.localStorage.setItem(CHAVE, JSON.stringify(lista));
}

export function enfileirar(tabela: Tabela, acao: Acao, dados: Record<string, unknown>): OperacaoFila {
  const operacao: OperacaoFila = {
    id: crypto.randomUUID(),
    tabela,
    acao,
    dados,
    criadoEm: new Date().toISOString()
  };
  const lista = lerFila();
  lista.push(operacao);
  gravarFila(lista);
  return operacao;
}

export function removerDaFila(id: string): void {
  gravarFila(lerFila().filter((item) => item.id !== id));
}

export function limparFila(): void {
  gravarFila([]);
}

export function tamanhoFila(): number {
  return lerFila().length;
}
