// Leitor de .xlsx sem dependências: ZIP (deflate) + XML por expressões regulares.
// Funciona no navegador, no Electron e no Node (usa DecompressionStream).

export type Aba = { nome: string; linhas: string[][] };

const u16 = (dv: DataView, o: number) => dv.getUint16(o, true);
const u32 = (dv: DataView, o: number) => dv.getUint32(o, true);

function textoXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&');
}

async function descomprimir(dados: Uint8Array, metodo: number): Promise<Uint8Array> {
  if (metodo === 0) return dados;
  if (metodo !== 8) throw new Error(`Compactação não suportada (${metodo}).`);
  const Descompactador = (globalThis as unknown as { DecompressionStream?: typeof DecompressionStream })
    .DecompressionStream;
  if (!Descompactador) throw new Error('Este ambiente não suporta descompactar o .xlsx.');
  const fluxo = new Blob([new Uint8Array(dados)]).stream().pipeThrough(new Descompactador('deflate-raw'));
  return new Uint8Array(await new Response(fluxo).arrayBuffer());
}

function lerZip(bytes: Uint8Array): Map<string, { metodo: number; dados: Uint8Array }> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  const limite = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= limite; i -= 1) {
    if (u32(dv, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('O arquivo não parece ser uma planilha .xlsx.');

  const total = u16(dv, eocd + 10);
  let p = u32(dv, eocd + 16);
  const mapa = new Map<string, { metodo: number; dados: Uint8Array }>();
  const decodificador = new TextDecoder();

  for (let i = 0; i < total; i += 1) {
    if (u32(dv, p) !== 0x02014b50) break;
    const metodo = u16(dv, p + 10);
    const tamComp = u32(dv, p + 20);
    const tamNome = u16(dv, p + 28);
    const tamExtra = u16(dv, p + 30);
    const tamComent = u16(dv, p + 32);
    const offsetLocal = u32(dv, p + 42);
    const nome = decodificador.decode(bytes.subarray(p + 46, p + 46 + tamNome));
    const nomeLocal = u16(dv, offsetLocal + 26);
    const extraLocal = u16(dv, offsetLocal + 28);
    const inicio = offsetLocal + 30 + nomeLocal + extraLocal;
    mapa.set(nome, { metodo, dados: bytes.subarray(inicio, inicio + tamComp) });
    p += 46 + tamNome + tamExtra + tamComent;
  }
  return mapa;
}

function lerTextos(xml: string): string[] {
  const lista: string[] = [];
  for (const bloco of xml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)) {
    const partes = [...bloco[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => textoXml(t[1]));
    lista.push(partes.join(''));
  }
  return lista;
}

function colunaDe(ref: string): number {
  let n = 0;
  for (const c of ref) {
    if (c >= 'A' && c <= 'Z') n = n * 26 + (c.charCodeAt(0) - 64);
    else break;
  }
  return n - 1;
}

function lerLinhas(xml: string, textos: string[]): string[][] {
  const linhas: string[][] = [];
  for (const linha of xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const numero = Number(linha[1]);
    const celulas: string[] = [];
    // Células vazias vêm como <c .../>: precisam sair antes, senão a
    // expressão regular de <c>...</c> acaba capturando a célula seguinte.
    const conteudo = linha[2].replace(/<c[^>]*\/>/g, '');
    for (const celula of conteudo.matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = celula[1];
      const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1] ?? '';
      const tipo = /t="([^"]+)"/.exec(attrs)?.[1] ?? '';
      const corpo = celula[2];
      let valor = '';
      if (tipo === 's') {
        const v = /<v>([\s\S]*?)<\/v>/.exec(corpo);
        valor = v ? textos[Number(v[1])] ?? '' : '';
      } else if (tipo === 'inlineStr') {
        valor = [...corpo.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => textoXml(t[1])).join('');
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(corpo);
        valor = v ? textoXml(v[1]) : '';
      }
      if (ref) celulas[colunaDe(ref)] = valor;
    }
    linhas[numero - 1] = Array.from(celulas, (c) => c ?? '');
  }
  return linhas.map((linha) => linha ?? []);
}

function lerAbas(xmlWorkbook: string, xmlRels: string): { nome: string; caminho: string }[] {
  const relacoes = new Map<string, string>();
  for (const rel of xmlRels.matchAll(/<Relationship[^>]*>/g)) {
    const id = /Id="([^"]+)"/.exec(rel[0])?.[1];
    const alvo = /Target="([^"]+)"/.exec(rel[0])?.[1];
    if (id && alvo) relacoes.set(id, alvo);
  }
  const abas: { nome: string; caminho: string }[] = [];
  for (const aba of xmlWorkbook.matchAll(/<sheet[^>]*>/g)) {
    const nome = /name="([^"]+)"/.exec(aba[0])?.[1];
    const rid = /r:id="([^"]+)"/.exec(aba[0])?.[1];
    if (!nome || !rid) continue;
    const alvo = relacoes.get(rid);
    if (!alvo) continue;
    abas.push({ nome: textoXml(nome), caminho: alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}` });
  }
  return abas;
}

export async function lerXlsx(entrada: ArrayBuffer | Uint8Array): Promise<{ abas: Aba[] }> {
  const bytes = entrada instanceof Uint8Array ? entrada : new Uint8Array(entrada);
  const arquivos = lerZip(bytes);
  const abrir = async (nome: string): Promise<string> => {
    const item = arquivos.get(nome);
    if (!item) throw new Error(`Arquivo interno ausente: ${nome}`);
    return new TextDecoder().decode(await descomprimir(item.dados, item.metodo));
  };

  const textos = lerTextos(await abrir('xl/sharedStrings.xml').catch(() => ''));
  const workbook = await abrir('xl/workbook.xml');
  const rels = await abrir('xl/_rels/workbook.xml.rels');
  const lista = lerAbas(workbook, rels);

  const abas: Aba[] = [];
  for (const aba of lista) {
    const xml = await abrir(aba.caminho).catch(() => '');
    if (xml) abas.push({ nome: aba.nome, linhas: lerLinhas(xml, textos) });
  }
  return { abas };
}

// Serial do Excel (sistema 1900) para data ISO.
export function serialParaISO(valor: string): string | null {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero < 20000 || numero > 80000) return null;
  const dias = Math.floor(numero);
  const ms = Math.round((dias - 25569) * 86400000);
  const data = new Date(ms);
  if (Number.isNaN(data.getTime())) return null;
  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, '0')}-${String(
    data.getUTCDate()
  ).padStart(2, '0')}`;
}
