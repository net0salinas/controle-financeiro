'use client';

import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import ModalData from './ModalData';
import SeletorMes from './SeletorMes';
import AutorizacaoModal from './AutorizacaoModal';
import { IconeDesmarcar, IconeExcluir, IconePagamento } from './icones';
import { atualizarReceita, excluirRegistro, novaReceita } from '@/lib/repos';
import { excluirComAutorizacao } from '@/lib/autorizacao';
import { formatarData, hojeISO, mesAtual, mesDe, moeda, nomeMes, paraNumero } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';
import type { Receita } from '@/lib/tipos';

type PedidoExclusao = {
  descricao: string;
  tabela: string;
  registroId: string;
  executar: (cliente: SupabaseClient) => Promise<void>;
};

const TIPOS: { valor: 'salario' | 'va' | 'vale' | 'outro'; rotulo: string }[] = [
  { valor: 'salario', rotulo: 'Salário' },
  { valor: 'va', rotulo: 'Vale alimentação' },
  { valor: 'vale', rotulo: 'Vale' },
  { valor: 'outro', rotulo: 'Outro' }
];

export default function ReceitasView({
  dados,
  souAdministrador
}: {
  dados: DadosApp;
  souAdministrador: boolean;
}) {
  const [mes, setMes] = useState(mesAtual());
  const [tipo, setTipo] = useState<'salario' | 'va' | 'vale' | 'outro'>('salario');
  const [descricao, setDescricao] = useState('');
  const [pessoa, setPessoa] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hojeISO());
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [recebendo, setRecebendo] = useState<Receita | null>(null);
  const [pedido, setPedido] = useState<PedidoExclusao | null>(null);

  const anos = useMemo(() => {
    const conjunto = new Set(dados.receitas.map((r) => (r.dataRecebida ?? r.dataPrevista).slice(0, 4)));
    conjunto.add(String(new Date().getFullYear()));
    conjunto.add(mes.slice(0, 4));
    return [...conjunto].filter(Boolean).sort().reverse();
  }, [dados.receitas, mes]);

  const lista = useMemo(
    () => dados.receitas.filter((r) => mesDe(r.dataRecebida ?? r.dataPrevista) === mes),
    [dados.receitas, mes]
  );
  const previsto = lista.reduce((soma, r) => soma + r.valor, 0);
  const recebido = lista.filter((r) => r.dataRecebida).reduce((soma, r) => soma + r.valor, 0);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const valorNumero = paraNumero(valor);
    if (!(valorNumero > 0)) return setAviso('Informe um valor maior que zero.');
    setSalvando(true);
    setAviso('');
    try {
      await novaReceita({
        tipo,
        descricao: descricao.trim() || null,
        pessoa: pessoa.trim() || null,
        valor: valorNumero,
        dataPrevista: data,
        dataRecebida: null
      });
      setDescricao('');
      setPessoa('');
      setValor('');
      await dados.recarregar();
      setMensagem('Entrada cadastrada.');
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function registrarRecebimento(r: Receita, dataRecebimento: string) {
    await atualizarReceita(r.id, { dataRecebida: dataRecebimento });
    setRecebendo(null);
    await dados.recarregar();
    setMensagem(`"${r.descricao || 'Entrada'}" recebida em ${formatarData(dataRecebimento)}.`);
  }

  async function desmarcar(r: Receita) {
    await atualizarReceita(r.id, { dataRecebida: null });
    await dados.recarregar();
  }

  async function remover(r: Receita) {
    const rotulo = TIPOS.find((t) => t.valor === r.tipo)?.rotulo ?? 'Outro';
    const descricao = `Excluir a entrada "${r.descricao || rotulo}" · ${moeda(r.valor)} · ${formatarData(r.dataRecebida ?? r.dataPrevista)}`;
    if (souAdministrador) {
      if (!window.confirm(`${descricao}?`)) return;
      try {
        await excluirRegistro('receitas', r.id);
        await dados.recarregar();
        setMensagem('Entrada excluída.');
      } catch (falha) {
        setMensagem(falha instanceof Error ? falha.message : String(falha));
      }
      return;
    }
    setPedido({
      descricao,
      tabela: 'receitas',
      registroId: r.id,
      executar: async (cliente) => {
        const { error } = await cliente.from('receitas').delete().eq('id', r.id);
        if (error) throw new Error(error.message);
      }
    });
  }

  async function autorizar(login: string, senha: string) {
    if (!pedido) return;
    await excluirComAutorizacao({ login, senha, ...pedido });
    setPedido(null);
    await dados.recarregar();
    setMensagem('Exclusão autorizada e registrada.');
  }

  return (
    <section className="pagina">
      <div className="barra-acoes">
        <div className="filtro-linha">
          <SeletorMes mes={mes} anos={anos} onChange={setMes} />
        </div>
        <div className="resumo-lista">
          <span>Previsto: <b>{moeda(previsto)}</b></span>
          <span className="ok">Recebido: {moeda(recebido)}</span>
        </div>
      </div>

      {mensagem ? <p className="nota sucesso">{mensagem}</p> : null}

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
          <label className="campo curto">
            <span>Quem recebeu</span>
            <input
              value={pessoa}
              onChange={(e) => setPessoa(e.target.value)}
              placeholder="Ex.: Beatriz"
            />
          </label>
          <label className="campo">
            <span>Descrição</span>
            <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Pagamento" />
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
                <th>Quem recebeu</th>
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
                  <td>{r.pessoa || '—'}</td>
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
                    <div className="acoes-col">
                      <button
                        type="button"
                        className="icone-btn perigo"
                        title="Excluir"
                        aria-label="Excluir entrada"
                        onClick={() => void remover(r)}
                      >
                        <IconeExcluir />
                      </button>
                      {r.dataRecebida ? (
                        <button
                          type="button"
                          className="icone-btn"
                          title="Desmarcar recebimento"
                          aria-label="Desmarcar recebimento"
                          onClick={() => void desmarcar(r)}
                        >
                          <IconeDesmarcar />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="icone-btn pagamento"
                          title="Registrar recebimento"
                          aria-label="Registrar recebimento"
                          onClick={() => setRecebendo(r)}
                        >
                          <IconePagamento />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {recebendo ? (
        <ModalData
          titulo="Registrar recebimento"
          descricao={`${recebendo.descricao || 'Entrada'} · ${moeda(recebendo.valor)}${
            recebendo.pessoa ? ` · Quem recebeu: ${recebendo.pessoa}` : ''
          }`}
          rotulo="Data do recebimento"
          inicial={hojeISO()}
          textoConfirmar="Confirmar recebimento"
          onConfirmar={(dataRecebimento) => registrarRecebimento(recebendo, dataRecebimento)}
          onFechar={() => setRecebendo(null)}
        />
      ) : null}

      {pedido ? (
        <AutorizacaoModal
          descricao={pedido.descricao}
          onAutorizar={autorizar}
          onFechar={() => setPedido(null)}
        />
      ) : null}
    </section>
  );
}
