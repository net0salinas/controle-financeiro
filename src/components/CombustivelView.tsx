'use client';

import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import AutorizacaoModal from './AutorizacaoModal';
import { IconeEditar, IconeExcluir } from './icones';
import {
  atualizarAbastecimento,
  excluirRegistro,
  novoAbastecimento
} from '@/lib/repos';
import { excluirComAutorizacao } from '@/lib/autorizacao';
import { formatarData, hojeISO, moeda, paraNumero } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';
import type { Abastecimento } from '@/lib/tipos';

type PedidoExclusao = {
  descricao: string;
  tabela: string;
  registroId: string;
  executar: (cliente: SupabaseClient) => Promise<void>;
};

type LinhaCombustivel = Abastecimento & {
  kmRodados: number | null;
  kmPorLitro: number | null;
  precoLitro: number;
  custoPorKm: number | null;
};

const numero = (valor: number, casas = 2) =>
  valor.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

const litrosTexto = (valor: number) => `${numero(valor, 1)} l`;

function calcular(abastecimentos: Abastecimento[]) {
  const asc = [...abastecimentos].sort((a, b) => a.km - b.km || a.data.localeCompare(b.data));
  const linhas: LinhaCombustivel[] = asc.map((item, indice) => {
    const anterior = indice > 0 ? asc[indice - 1] : null;
    const kmRodados = anterior && item.km > anterior.km ? item.km - anterior.km : null;
    const precoLitro = item.litros > 0 ? item.valor / item.litros : 0;
    return {
      ...item,
      kmRodados,
      kmPorLitro: kmRodados != null && item.litros > 0 ? kmRodados / item.litros : null,
      precoLitro,
      custoPorKm: kmRodados != null && kmRodados > 0 ? item.valor / kmRodados : null
    };
  });
  const validos = linhas.filter((l) => l.kmRodados != null);
  const somaKm = validos.reduce((s, l) => s + (l.kmRodados ?? 0), 0);
  const somaLitrosConsumo = validos.reduce((s, l) => s + l.litros, 0);
  const somaValorConsumo = validos.reduce((s, l) => s + l.valor, 0);
  const totalGasto = linhas.reduce((s, l) => s + l.valor, 0);
  const totalLitros = linhas.reduce((s, l) => s + l.litros, 0);
  const totalKm = linhas.length > 1 ? linhas[linhas.length - 1].km - linhas[0].km : 0;
  return {
    linhas: [...linhas].reverse(),
    resumo: {
      mediaKmL: somaLitrosConsumo > 0 ? somaKm / somaLitrosConsumo : null,
      custoPorKm: somaKm > 0 ? somaValorConsumo / somaKm : null,
      precoMedioLitro: totalLitros > 0 ? totalGasto / totalLitros : null,
      totalGasto,
      totalLitros,
      totalKm
    }
  };
}

export default function CombustivelView({
  dados,
  souAdministrador
}: {
  dados: DadosApp;
  souAdministrador: boolean;
}) {
  const [data, setData] = useState(hojeISO());
  const [km, setKm] = useState('');
  const [litros, setLitros] = useState('');
  const [valor, setValor] = useState('');
  const [posto, setPosto] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [pedido, setPedido] = useState<PedidoExclusao | null>(null);

  const { linhas, resumo } = useMemo(() => calcular(dados.abastecimentos), [dados.abastecimentos]);

  function limparFormulario() {
    setData(hojeISO());
    setKm('');
    setLitros('');
    setValor('');
    setPosto('');
    setObservacoes('');
    setEditandoId(null);
    setAviso('');
  }

  function editar(item: Abastecimento) {
    setData(item.data);
    setKm(String(item.km).replace('.', ','));
    setLitros(String(item.litros).replace('.', ','));
    setValor(String(item.valor).replace('.', ','));
    setPosto(item.posto ?? '');
    setObservacoes(item.observacoes ?? '');
    setEditandoId(item.id);
    setAviso('');
    setMensagem('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const kmNumero = paraNumero(km);
    const litrosNumero = paraNumero(litros);
    const valorNumero = paraNumero(valor);
    if (!(kmNumero > 0)) return setAviso('Informe o km atual do odômetro.');
    if (!(litrosNumero > 0)) return setAviso('Informe quantos litros foram abastecidos.');
    if (!(valorNumero > 0)) return setAviso('Informe o valor total do abastecimento.');
    if (!data) return setAviso('Informe a data.');
    setSalvando(true);
    setAviso('');
    setMensagem('');
    try {
      const dadosAbastecimento = {
        data,
        km: kmNumero,
        litros: litrosNumero,
        valor: valorNumero,
        posto: posto.trim() || null,
        observacoes: observacoes.trim() || null
      };
      if (editandoId) {
        await atualizarAbastecimento(editandoId, dadosAbastecimento);
      } else {
        await novoAbastecimento(dadosAbastecimento);
      }
      limparFormulario();
      await dados.recarregar();
      setMensagem('Abastecimento salvo.');
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  function remover(item: Abastecimento) {
    const descricao = `Excluir o abastecimento de ${formatarData(item.data)} · ${numero(item.km, 0)} km · ${moeda(item.valor)}?`;
    if (souAdministrador) {
      if (!window.confirm(descricao)) return;
      void (async () => {
        try {
          await excluirRegistro('combustivel', item.id);
          await dados.recarregar();
          setMensagem('Abastecimento excluído.');
        } catch (falha) {
          setMensagem(falha instanceof Error ? falha.message : String(falha));
        }
      })();
      return;
    }
    setPedido({
      descricao,
      tabela: 'combustivel',
      registroId: item.id,
      executar: async (cliente) => {
        const { error } = await cliente.from('combustivel').delete().eq('id', item.id);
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
      <div className="resumo-lista">
        <span>
          Média: <b>{resumo.mediaKmL != null ? `${numero(resumo.mediaKmL)} km/l` : '—'}</b>
        </span>
        <span>
          Custo/km: <b>{resumo.custoPorKm != null ? `R$ ${numero(resumo.custoPorKm)}` : '—'}</b>
        </span>
        <span>
          Preço/l: <b>{resumo.precoMedioLitro != null ? `R$ ${numero(resumo.precoMedioLitro)}` : '—'}</b>
        </span>
        <span>
          Total: <b>{moeda(resumo.totalGasto)}</b> · {litrosTexto(resumo.totalLitros)} ·{' '}
          {numero(resumo.totalKm, 0)} km
        </span>
      </div>

      {mensagem ? <p className="nota sucesso">{mensagem}</p> : null}

      <form className="painel formulario" onSubmit={salvar}>
        <div className="painel-cabecalho">
          <h2>{editandoId ? 'Editar abastecimento' : 'Novo abastecimento'}</h2>
          {editandoId ? (
            <button type="button" className="texto" onClick={limparFormulario}>
              Cancelar edição
            </button>
          ) : (
            <span className="muted">Km do painel, litros e valor da nota</span>
          )}
        </div>
        <div className="grade-campos">
          <label className="campo curto">
            <span>Data</span>
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
          </label>
          <label className="campo curto">
            <span>Km atual (odômetro)</span>
            <input
              value={km}
              onChange={(e) => setKm(e.target.value)}
              placeholder="45320"
              inputMode="decimal"
              required
            />
          </label>
          <label className="campo curto">
            <span>Litros</span>
            <input
              value={litros}
              onChange={(e) => setLitros(e.target.value)}
              placeholder="40,5"
              inputMode="decimal"
              required
            />
          </label>
          <label className="campo curto">
            <span>Valor total (R$)</span>
            <input
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="0,00"
              inputMode="decimal"
              required
            />
          </label>
          <label className="campo">
            <span>Posto</span>
            <input
              value={posto}
              onChange={(e) => setPosto(e.target.value)}
              placeholder="Opcional (Ex.: Shell, Ipiranga)"
            />
          </label>
          <label className="campo">
            <span>Observações</span>
            <input
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Opcional"
            />
          </label>
        </div>
        {aviso ? <p className="erro">{aviso}</p> : null}
        <div className="acoes-form">
          <button className="primario" type="submit" disabled={salvando}>
            {salvando ? 'Salvando...' : editandoId ? 'Salvar alterações' : 'Salvar abastecimento'}
          </button>
          {editandoId ? (
            <button type="button" className="secundario" onClick={limparFormulario}>
              Cancelar
            </button>
          ) : null}
        </div>
      </form>

      <div className="painel tabela-caixa">
        {linhas.length === 0 ? (
          <p className="vazio">
            Nenhum abastecimento registrado. Cadastre o primeiro com o km do painel, litros e valor.
          </p>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th className="num">Km</th>
                <th>Posto</th>
                <th className="num">Litros</th>
                <th className="num">Valor</th>
                <th className="num">Km rodados</th>
                <th className="num">Km/l</th>
                <th className="num">R$/km</th>
                <th className="num">R$/l</th>
                <th className="acoes" />
              </tr>
            </thead>
            <tbody>
              {linhas.map((item) => (
                <tr key={item.id}>
                  <td>{formatarData(item.data)}</td>
                  <td className="num">{numero(item.km, 0)}</td>
                  <td>{item.posto || '—'}</td>
                  <td className="num">{litrosTexto(item.litros)}</td>
                  <td className="num">{moeda(item.valor)}</td>
                  <td className="num">{item.kmRodados != null ? numero(item.kmRodados, 0) : '—'}</td>
                  <td className="num">{item.kmPorLitro != null ? numero(item.kmPorLitro) : '—'}</td>
                  <td className="num">{item.custoPorKm != null ? `R$ ${numero(item.custoPorKm)}` : '—'}</td>
                  <td className="num">R$ {numero(item.precoLitro)}</td>
                  <td className="acoes">
                    <div className="acoes-col">
                      {item.observacoes ? (
                        <button
                          type="button"
                          className="icone-btn"
                          title={item.observacoes}
                          aria-label="Ver observação"
                          onClick={() => window.alert(item.observacoes || '')}
                        >
                          i
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="icone-btn"
                        title="Editar abastecimento"
                        aria-label="Editar abastecimento"
                        onClick={() => editar(item)}
                      >
                        <IconeEditar />
                      </button>
                      <button
                        type="button"
                        className="icone-btn perigo"
                        title="Excluir abastecimento"
                        aria-label="Excluir abastecimento"
                        onClick={() => remover(item)}
                      >
                        <IconeExcluir />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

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
