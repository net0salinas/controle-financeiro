'use client';

import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import SeletorMes from './SeletorMes';
import AutorizacaoModal from './AutorizacaoModal';
import { atualizarFixa, excluirRegistro, novaFixa, novaTransacao } from '@/lib/repos';
import { excluirComAutorizacao } from '@/lib/autorizacao';
import { mesAtual, moeda, nomeMes, paraNumero, vencimentoNoMes } from '@/lib/formato';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DadosApp } from '@/lib/useDados';
import type { ContaFixa } from '@/lib/tipos';

type Props = { dados: DadosApp; souAdministrador: boolean };

type PedidoExclusao = {
  descricao: string;
  tabela: string;
  registroId: string;
  executar: (cliente: SupabaseClient) => Promise<void>;
};

const formaValor = (valor: number): string => valor.toFixed(2).replace('.', ',');

export default function FixasView({ dados, souAdministrador }: Props) {
  const [mes, setMes] = useState(mesAtual());
  const [nome, setNome] = useState('');
  const [valor, setValor] = useState('');
  const [dia, setDia] = useState('5');
  const [categoriaId, setCategoriaId] = useState('');
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [pedido, setPedido] = useState<PedidoExclusao | null>(null);
  const [lancandoAberto, setLancandoAberto] = useState(false);
  const [valoresLancamento, setValoresLancamento] = useState<Record<string, string>>({});
  const [lancando, setLancando] = useState(false);

  const ativas = useMemo(() => dados.fixas.filter((f) => f.ativo), [dados.fixas]);

  const total = useMemo(
    () => ativas.reduce((soma, f) => soma + f.valor, 0),
    [ativas]
  );

  const anos = useMemo(() => {
    const conjunto = new Set(dados.transacoes.map((t) => t.data.slice(0, 4)));
    conjunto.add(String(new Date().getFullYear()));
    conjunto.add(mes.slice(0, 4));
    return [...conjunto].filter(Boolean).sort().reverse();
  }, [dados.transacoes, mes]);

  function limparForm() {
    setEditandoId(null);
    setNome('');
    setValor('');
    setDia('5');
    setCategoriaId('');
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const valorNumero = paraNumero(valor);
    if (!nome.trim() || !(valorNumero > 0)) return setAviso('Informe nome e valor.');
    setSalvando(true);
    setAviso('');
    try {
      if (editandoId) {
        await atualizarFixa(editandoId, {
          nome: nome.trim(),
          categoriaId: categoriaId || null,
          valor: valorNumero,
          diaVencimento: Number(dia) || 1
        });
        setAviso('Conta fixa atualizada. Os lançamentos novos usam o valor novo; os já lançados continuam.');
      } else {
        await novaFixa({
          nome: nome.trim(),
          categoriaId: categoriaId || null,
          valor: valorNumero,
          diaVencimento: Number(dia) || 1,
          ativo: true
        });
        setAviso('Conta fixa cadastrada.');
      }
      limparForm();
      await dados.recarregar();
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  function editar(fixa: ContaFixa) {
    setEditandoId(fixa.id);
    setNome(fixa.nome);
    setValor(formaValor(fixa.valor));
    setDia(String(fixa.diaVencimento));
    setCategoriaId(fixa.categoriaId ?? '');
    setAviso('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function alternar(fixaId: string, ativo: boolean) {
    await atualizarFixa(fixaId, { ativo: !ativo });
    await dados.recarregar();
  }

  async function remover(fixa: ContaFixa) {
    const descricao = `Excluir conta fixa "${fixa.nome}" · ${moeda(fixa.valor)}`;
    if (souAdministrador) {
      if (!window.confirm(`${descricao}? Os lançamentos já criados continuam na lista de transações.`)) return;
      try {
        await excluirRegistro('contas_fixas', fixa.id);
        if (editandoId === fixa.id) limparForm();
        await dados.recarregar();
        setAviso('Conta fixa excluída.');
      } catch (falha) {
        setAviso(falha instanceof Error ? falha.message : String(falha));
      }
      return;
    }
    setPedido({
      descricao,
      tabela: 'contas_fixas',
      registroId: fixa.id,
      executar: async (cliente) => {
        const { error } = await cliente.from('contas_fixas').delete().eq('id', fixa.id);
        if (error) throw new Error(error.message);
      }
    });
  }

  async function autorizar(login: string, senha: string) {
    if (!pedido) return;
    await excluirComAutorizacao({ login, senha, ...pedido });
    setPedido(null);
    await dados.recarregar();
    setAviso('Exclusão autorizada e registrada.');
  }

  function abrirLancamento() {
    const iniciais: Record<string, string> = {};
    for (const fixa of ativas) iniciais[fixa.id] = formaValor(fixa.valor);
    setValoresLancamento(iniciais);
    setLancandoAberto(true);
  }

  const jaLancadas = useMemo(
    () =>
      new Set(
        dados.transacoes
          .filter((t) => t.contaFixaId && t.data.startsWith(mes))
          .map((t) => t.contaFixaId as string)
      ),
    [dados.transacoes, mes]
  );

  async function confirmarLancamento() {
    setLancando(true);
    try {
      let criadas = 0;
      for (const fixa of ativas) {
        if (jaLancadas.has(fixa.id)) continue;
        const valorMes = paraNumero(valoresLancamento[fixa.id] ?? '');
        if (!(valorMes > 0)) continue;
        await novaTransacao({
          data: vencimentoNoMes(mes, fixa.diaVencimento),
          descricao: fixa.nome,
          categoriaId: fixa.categoriaId,
          valor: valorMes,
          forma: 'boleto',
          cartaoId: null,
          status: 'pendente',
          parcelaNumero: null,
          parcelaTotal: null,
          grupoParcela: null,
          contaFixaId: fixa.id,
          pessoa: null,
          assinatura: false,
          observacoes: null
        });
        criadas += 1;
      }
      setLancandoAberto(false);
      await dados.recarregar();
      setAviso(
        criadas === 0
          ? 'As contas deste mês já estavam lançadas.'
          : `${criadas} conta(s) lançada(s) em ${nomeMes(mes)} com os valores conferidos.`
      );
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setLancando(false);
    }
  }

  return (
    <section className="pagina">
      <div className="barra-acoes">
        <div className="filtro-linha">
          <SeletorMes mes={mes} anos={anos} onChange={setMes} />
        </div>
        <div className="dir-acoes">
          <span className="muted">Total mensal: {moeda(total)}</span>
          <button className="primario" onClick={abrirLancamento}>
            Lançar contas de {nomeMes(mes)}
          </button>
        </div>
      </div>

      <form className="painel formulario" onSubmit={salvar}>
        <div className="painel-cabecalho">
          <h2>{editandoId ? 'Editar conta fixa' : 'Nova conta fixa'}</h2>
          {editandoId ? (
            <button type="button" className="texto" onClick={limparForm}>
              Cancelar edição
            </button>
          ) : null}
        </div>
        <div className="grade-campos">
          <label className="campo largo">
            <span>Nome</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Condomínio, faculdade..." />
          </label>
          <label className="campo curto">
            <span>Valor (R$)</span>
            <input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" inputMode="decimal" />
          </label>
          <label className="campo curto">
            <span>Dia do vencimento</span>
            <input type="number" min={1} max={31} value={dia} onChange={(e) => setDia(e.target.value)} />
          </label>
          <label className="campo">
            <span>Categoria</span>
            <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
              <option value="">Sem categoria</option>
              {dados.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        {aviso ? <p className="nota">{aviso}</p> : null}
        <div className="acoes-form">
          <button className="primario" type="submit" disabled={salvando}>
            {salvando ? 'Salvando...' : editandoId ? 'Salvar alterações' : 'Cadastrar'}
          </button>
        </div>
      </form>

      <div className="painel tabela-caixa">
        {dados.fixas.length === 0 ? (
          <p className="vazio">Nenhuma conta fixa cadastrada.</p>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Conta</th>
                <th>Vencimento</th>
                <th className="num">Valor</th>
                <th>Situação</th>
                <th className="acoes" />
              </tr>
            </thead>
            <tbody>
              {dados.fixas.map((fixa) => (
                <tr key={fixa.id} className={fixa.ativo ? '' : 'inativa'}>
                  <td>
                    <b>{fixa.nome}</b>
                  </td>
                  <td>Dia {fixa.diaVencimento}</td>
                  <td className="num">{moeda(fixa.valor)}</td>
                  <td>
                    <span className={fixa.ativo ? 'etiqueta ok' : 'etiqueta'}>
                      {fixa.ativo ? 'Ativa' : 'Inativa'}
                    </span>
                  </td>
                  <td className="acoes">
                    <button className="texto" onClick={() => editar(fixa)}>
                      Editar
                    </button>
                    <button className="texto" onClick={() => void alternar(fixa.id, fixa.ativo)}>
                      {fixa.ativo ? 'Desativar' : 'Ativar'}
                    </button>
                    <button className="texto perigo" onClick={() => void remover(fixa)}>
                      Excluir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {lancandoAberto ? (
        <div className="modal-fundo" onClick={() => setLancandoAberto(false)}>
          <form
            className="modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              void confirmarLancamento();
            }}
          >
            <h2>Lançar contas de {nomeMes(mes)}</h2>
            <p className="muted">
              Confira ou ajuste o valor de cada conta para este mês (o valor padrão da conta não
              muda). As contas já lançadas neste mês serão ignoradas.
            </p>
            {ativas.length === 0 ? (
              <p className="vazio">Nenhuma conta fixa ativa.</p>
            ) : (
              ativas.map((fixa) => (
                <label className="campo" key={fixa.id}>
                  <span>
                    {fixa.nome} · Dia {fixa.diaVencimento}
                    {jaLancadas.has(fixa.id) ? ' · já lançada (será ignorada)' : ''}
                  </span>
                  <input
                    value={valoresLancamento[fixa.id] ?? ''}
                    onChange={(e) =>
                      setValoresLancamento({ ...valoresLancamento, [fixa.id]: e.target.value })
                    }
                    inputMode="decimal"
                    placeholder="0,00"
                  />
                </label>
              ))
            )}
            <div className="acoes-form">
              <button className="primario" type="submit" disabled={lancando}>
                {lancando ? 'Lançando...' : 'Confirmar lançamento'}
              </button>
              <button className="secundario" type="button" onClick={() => setLancandoAberto(false)}>
                Cancelar
              </button>
            </div>
          </form>
        </div>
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
