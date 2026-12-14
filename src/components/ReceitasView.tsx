'use client';

import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { atualizarReceita, novaReceita } from '@/lib/repos';
import { formatarData, hojeISO, mesAtual, mesDe, moeda, nomeMes } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';

const TIPOS: { valor: 'salario' | 'va' | 'vale' | 'outro'; rotulo: string }[] = [
  { valor: 'salario', rotulo: 'Salário' },
  { valor: 'va', rotulo: 'Vale alimentação' },
  { valor: 'vale', rotulo: 'Vale' },
  { valor: 'outro', rotulo: 'Outro' }
];

export default function ReceitasView({ dados }: { dados: DadosApp }) {
  const [mes, setMes] = useState(mesAtual());
  const [tipo, setTipo] = useState<'salario' | 'va' | 'vale' | 'outro'>('salario');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeISO());
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');

  const lista = useMemo(
    () => dados.receitas.filter((r) => mesDe(r.dataRecebida ?? r.dataPrevista) === mes),
    [dados.receitas, mes]
  );
  const previsto = lista.reduce((soma, r) => soma + r.valor, 0);
  const recebido = lista.filter((r) => r.dataRecebida).reduce((soma, r) => soma + r.valor, 0);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const valorNumero = Number(valor.replace(/\./g, '').replace(',', '.'));
    if (!(valorNumero > 0)) return setAviso('Informe um valor maior que zero.');
    setSalvando(true);
    setAviso('');
    try {
      await novaReceita({
        tipo,
        descricao: descricao.trim() || null,
        valor: valorNumero,
        dataPrevista: data,
        dataRecebida: null
      });
      setDescricao('');
      setValor('');
      await dados.recarregar();
      setAviso('Entrada cadastrada.');
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function marcarRecebida(id: string, recebida: boolean) {
    await atualizarReceita(id, { dataRecebida: recebida ? null : hojeISO() });
    await dados.recarregar();
  }

  return (
    <section className="pagina">
      <div className="barra-acoes">
        <label className="campo curto">
          <span>Mês</span>
          <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} />
        </label>
        <div className="resumo-lista">
          <span>Previsto: <b>{moeda(previsto)}</b></span>
          <span className="ok">Recebido: {moeda(recebido)}</span>
        </div>
      </div>

      <form className="painel formulario" onSubmit={salvar}>
        <div className="painel-cabecalho">
          <h2>Nova entrada</h2>
          <span className="muted">{nomeMes(mes)}</span>
        </div>
        <div className="grade-campos">
          <label className="campo curto">
            <span>Tipo</span>
            <select value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
              {TIPOS.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.rotulo}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Descrição</span>
            <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Opcional" />
          </label>
          <label className="campo curto">
            <span>Valor (R$)</span>
            <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" inputMode="decimal" />
          </label>
          <label className="campo">
            <span>Data prevista</span>
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
        </div>
        {aviso ? <p className="nota">{aviso}</p> : null}
        <div className="acoes-form">
          <button className="primario" type="submit" disabled={salvando}>
            {salvando ? 'Salvando...' : 'Cadastrar entrada'}
          </button>
        </div>
      </form>

      <div className="painel tabela-caixa">
        {lista.length === 0 ? (
          <p className="vazio">Nenhuma entrada neste mês.</p>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Descrição</th>
                <th>Prevista</th>
                <th>Recebida</th>
                <th className="num">Valor</th>
                <th className="acoes" />
              </tr>
            </thead>
            <tbody>
              {lista.map((r) => (
                <tr key={r.id}>
                  <td>{TIPOS.find((t) => t.valor === r.tipo)?.rotulo ?? 'Outro'}</td>
                  <td>{r.descricao || '—'}</td>
                  <td>{formatarData(r.dataPrevista)}</td>
                  <td>
                    {r.dataRecebida ? (
                      <span className="etiqueta ok">{formatarData(r.dataRecebida)}</span>
                    ) : (
                      <span className="etiqueta alerta">A receber</span>
                    )}
                  </td>
                  <td className="num">{moeda(r.valor)}</td>
                  <td className="acoes">
                    <button className="texto" onClick={() => void marcarRecebida(r.id, Boolean(r.dataRecebida))}>
                      {r.dataRecebida ? 'Desmarcar' : 'Marcar recebida'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
