// Anexos (boleto/Pix) no Supabase Storage.
//
// O arquivo vai para o balde privado "anexos", na pasta da casa:
//   <casa_id>/<uuid>-<nome-do-arquivo>
// Sem internet, o arquivo fica guardado no IndexedDB do aparelho e sobe
// sozinho quando a conexão volta.
import { obterCliente } from './supabase';
import { copiarTexto } from './clipboard';

export const BUCKET = 'anexos';

const BANCO = 'cf-anexos';
const LOJA = 'fila';
const CHAVE_CONTAGEM = 'cf:anexos-pendentes';

export type AnexoPendente = {
  id: string;
  casaId: string;
  caminho: string;
  nome: string;
  tipo: string;
  blob: Blob;
  criadoEm: string;
};

function semRede(erro: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const texto = String((erro as { message?: string })?.message || erro || '').toLowerCase();
  return texto.includes('failed to fetch') || texto.includes('networkerror') || texto.includes('fetch failed');
}

export function nomeSeguro(nome: string): string {
  const limpo = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return limpo.slice(-80) || 'arquivo';
}

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Este aparelho não guarda arquivos offline.'));
      return;
    }
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => {
      const db = pedido.result;
      if (!db.objectStoreNames.contains(LOJA)) db.createObjectStore(LOJA, { keyPath: 'id' });
    };
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error ?? new Error('Falha ao abrir o armazenamento local.'));
  });
}

async function comLoja<T>(
  modo: IDBTransactionMode,
  acao: (loja: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await abrirBanco();
  return new Promise<T>((resolve, reject) => {
    const transacao = db.transaction(LOJA, modo);
    const pedido = acao(transacao.objectStore(LOJA));
    pedido.onsuccess = () => resolve(pedido.result);
    pedido.onerror = () => reject(pedido.error);
    transacao.oncomplete = () => db.close();
  });
}

function atualizarContagem(total: number): void {
  if (typeof window === 'undefined') return;
  if (total > 0) window.localStorage.setItem(CHAVE_CONTAGEM, String(total));
  else window.localStorage.removeItem(CHAVE_CONTAGEM);
}

export function contarAnexosPendentes(): number {
  if (typeof window === 'undefined') return 0;
  return Number(window.localStorage.getItem(CHAVE_CONTAGEM) || 0) || 0;
}

async function guardarPendente(item: AnexoPendente): Promise<void> {
  await comLoja('readwrite', (loja) => loja.put(item));
  const atuais = await listarPendentes();
  atualizarContagem(atuais.length);
}

export async function listarPendentes(): Promise<AnexoPendente[]> {
  try {
    const lista = await comLoja<AnexoPendente[]>('readonly', (loja) => loja.getAll());
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

async function removerPendente(id: string): Promise<void> {
  await comLoja('readwrite', (loja) => loja.delete(id));
  const atuais = await listarPendentes();
  atualizarContagem(atuais.length);
}

function mensagemDeErro(erro: unknown): string {
  const texto = String((erro as { message?: string })?.message || erro || '');
  if (/bucket not found|bucket.*not.*exist/i.test(texto)) {
    return 'O espaço de anexos ainda não existe no banco. Execute o supabase/schema.sql no SQL Editor.';
  }
  if (/row-level security|policy|permission|unauthorized|403/i.test(texto)) {
    return 'Sem permissão para enviar o anexo. Confira se você é membro da casa e rode o schema.sql.';
  }
  return texto || 'Não foi possível enviar o anexo.';
}

export type ResultadoAnexo = { caminho: string; nome: string; offline: boolean };

export async function enviarAnexo(
  casaId: string,
  arquivo: File,
  transacaoId: string | null
): Promise<ResultadoAnexo> {
  const nome = arquivo.name || 'anexo';
  const caminho = `${casaId}/${crypto.randomUUID()}-${nomeSeguro(nome)}`;
  try {
    const cliente = obterCliente();
    const { error } = await cliente.storage
      .from(BUCKET)
      .upload(caminho, arquivo, { upsert: true, contentType: arquivo.type || undefined });
    if (error) throw error;
    return { caminho, nome, offline: false };
  } catch (erro) {
    if (!semRede(erro)) throw new Error(mensagemDeErro(erro));
    await guardarPendente({
      id: caminho,
      casaId,
      caminho,
      nome,
      tipo: arquivo.type || 'application/octet-stream',
      blob: arquivo,
      criadoEm: new Date().toISOString()
    });
    return { caminho, nome, offline: true };
  }
}

export async function enviarAnexosPendentes(): Promise<{ enviados: number; restantes: number }> {
  let pendentes: AnexoPendente[] = [];
  try {
    pendentes = await listarPendentes();
  } catch {
    return { enviados: 0, restantes: contarAnexosPendentes() };
  }
  if (!pendentes.length) {
    atualizarContagem(0);
    return { enviados: 0, restantes: 0 };
  }

  let enviados = 0;
  for (const item of pendentes) {
    try {
      const cliente = obterCliente();
      const { error } = await cliente.storage
        .from(BUCKET)
        .upload(item.caminho, item.blob, { upsert: true, contentType: item.tipo });
      if (error) throw error;
      await removerPendente(item.id);
      enviados += 1;
    } catch (erro) {
      if (semRede(erro)) break;
      // erro lógico (arquivo já existe, balde ausente): tenta de novo mais tarde
      break;
    }
  }
  return { enviados, restantes: (await listarPendentes()).length };
}

export async function urlDoAnexo(caminho: string, segundos = 3600): Promise<string> {
  const cliente = obterCliente();
  const { data, error } = await cliente.storage.from(BUCKET).createSignedUrl(caminho, segundos);
  if (error) throw new Error(mensagemDeErro(error));
  return data.signedUrl;
}

export async function abrirAnexo(caminho: string): Promise<void> {
  const url = await urlDoAnexo(caminho, 3600);
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.click();
}

export async function copiarLinkDoAnexo(caminho: string): Promise<string> {
  const url = await urlDoAnexo(caminho, 86400);
  await copiarTexto(url);
  return url;
}
