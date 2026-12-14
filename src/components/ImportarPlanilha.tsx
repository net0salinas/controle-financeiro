'use client';

import { useState } from 'react';
import { executarImportacao, prepararImportacao, type Previa, type ResultadoImportacao } from '@/lib/importar';
import { lerXlsx } from '@/lib/xlsx';
import type { DadosApp } from '@/lib/useDados';

export default function ImportarPlanilha({ dados }: { dados: DadosApp }) {
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [nomeArquivo, setNomeArquivo] = useState('');
  const [lendo, setLendo] = useState(false);
  const [importando, setImportando] = useState(false);
  const [progresso, setProgresso] = useState({ feitos: 0, total: 0 });
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null);
  const [erro, setErro] = useState('');

  async function escolher(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;
    setLendo(true);
    setErro('');
    setPrevia(null);
    setResultado(null);
    setNomeArquivo(arquivo.name);
    try {
      const { abas } = await lerXlsx(await arquivo.arrayBuffer());
      const pronta = await prepararImportacao(abas);
      setPrevia(pronta);
      if (!pronta.itens.length) setErro('Nenhum lançamento reconhecido. Confira se a planilha segue o modelo.');
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setLendo(false);
    }
  }

  async function importar() {
    if (!previa) return;
    setImportando(true);
    setErro('');
    setResultado(null);
    try {
      const r = await executarImportacao(
        previa,
        { categorias: dados.categorias, cartoes: dados.cartoes },
        (feitos, total) => setProgresso({ feitos, total })
      );
      setResultado(r);
      await dados.recarregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setImportando(false);
    }
  }

  return (
    <article className="painel">
      <div className="painel-cabecalho">
        <div>
          <h2>Importar planilha</h2>
          <p className="muted">
            Traz o histórico do arquivo .xlsx (abas mensais, fatura do cartão e entradas).
          </p>
        </div>
      </div>

      <label className="campo">
        <span>Arquivo .xlsx</span>
        <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => void escolher(e)} />
      </label>

      {lendo ? <p className="nota">Lendo {nomeArquivo}...</p> : null}
      {erro ? <p className="erro">{erro}</p> : null}

      {previa ? (
        <>
          <div className="resumo-lista" style={{ marginTop: 12 }}>
            <span>
              <b>{previa.itens.filter((i) => !i.receita).length}</b> lançamentos
            </span>
            <span>
              <b>{previa.itens.filter((i) => i.receita).length}</b> entradas
            </span>
            <span>
              <b>{previa.categorias.length}</b> categorias
            </span>
            <span>
              <b>{previa.cartoes.length}</b> cartão(ões)
            </span>
            <span>
              <b>{previa.meses.length}</b> mês(es)
            </span>
            <span className="muted">{previa.ignoradas} linha(s) ignorada(s)</span>
          </div>

          {previa.avisos.map((aviso) => (
            <p className="nota" key={aviso}>
              {aviso}
            </p>
          ))}

          <p className="nota">
            A importação é segura: reimportar o mesmo arquivo não duplica lançamentos (cada linha recebe um
            código fixo).
          </p>

          <div className="acoes-form">
            <button className="primario" onClick={() => void importar()} disabled={importando}>
              {importando
                ? `Importando ${progresso.feitos}/${progresso.total}...`
                : `Importar ${previa.itens.length} registro(s)`}
            </button>
          </div>
        </>
      ) : null}

      {resultado ? (
        <p className="nota">
          Importado: {resultado.transacoes} lançamento(s) e {resultado.receitas} entrada(s).
          {' '}Novas categorias: {resultado.categorias} · novos cartões: {resultado.cartoes}.
          {resultado.offline ? ' Sem conexão: os registros entraram na fila e serão enviados depois.' : ''}
        </p>
      ) : null}
    </article>
  );
}
