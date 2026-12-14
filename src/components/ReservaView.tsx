'use client';

import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import AutorizacaoModal from './AutorizacaoModal';
import {
  excluirMovimentoReserva,
  novoMovimentoReserva,
  salvarMetaReserva
} from '@/lib/repos';
import { excluirComAutorizacao } from '@/lib/autorizacao';
import { formatarData, hojeISO, mesDe, moeda, paraNumero } from '@/lib/formato';
import { IconeExcluir } from './icones';
import type { DadosApp } from '@/lib/useDados';

type Props = { dados: DadosApp; souAdministrador: boolean };

type PedidoExclusao = {
  descricao: string;
  tabela: string;
  registroId: string;
  executar: (cliente: SupabaseClient) => Promise<void>;
};

export default function ReservaView({ dados, souAdministrador }: Props) {
  const [data, setData] = useState(hojeISO());
  const [tipo, setTipo] = useState<'entrada' | 'saida'>('entrada');
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [metaTexto, setMetaTexto] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [pedido, setPedido] = useState<PedidoExclusao | null>(null);

  useEffect(() => {
    setMetaTexto(dados.reserva.meta ? String(dados.reserva.meta).replace('.', ',') : '');
  }, [dados.reserva.meta]);

  const entradas = dados.reserva.movimentos
    .filter((m) => m.tipo === 'entrada')
    .reduce((soma, m) => soma + m.valor, 0);
  const saidas = dados.reserva.movimentos
    .filter((m) => m.tipo === 'saida')
    .reduce((soma, m) => soma + m.valor, 0);
  const saldo = entradas - saidas;
  const meta = dados.reserva.meta;
  const percentual = meta > 0 ? Math.min(100, (saldo / meta) * 100) : 0;
  const falta = Math.max(0, meta - saldo);

  // Média de saídas dos últimos meses com lançamento (usada para sugerir a meta).
  const mediaSaidas = useMemo(() => {
    const porMes = new Map<string, number>();
    for (const t of dados.transacoes) {
      const chave = mesDe(t.data);
      porMes.set(chave, (porMes.get(chave) ?? 0) + t.valor);
    }
    const meses = [...porMes.keys()].sort().slice(-3);
    if (!meses.length) return 0;
    const total = meses.reduce((soma, chave) => soma + (porMes.get(chave) ?? 0), 0);
    return total / meses.length;
  }, [dados.transacoes]);

  const sugestao = Math.round(mediaSaidas * 6 * 100) / 100;

  const aporteMedio = useMemo(() => {
    const entradasReserva = dados.reserva.movimentos.filter((m) => m.tipo === 'entrada');
    if (!entradasReserva.length) return 0;
    const meses = new Set(entradasReserva.map((m) => mesDe(m.data)));
    const total = entradasReserva.reduce((soma, m) => soma + m.valor, 0);
    return total / meses.size;
  }, [dados.reserva.movimentos]);

  const mesesParaMeta = aporteMedio > 0 ? Math.ceil(falta / aporteMedio) : null;

  async function salvarMovimento(evento: FormEvent) {
    evento.preventDefault();
    const valorNumero = paraNumero(valor);
    if (!(valorNumero > 0)) return setAviso('Informe um valor maior que zero.');
    setSalvando(true);
    setAviso('');
    try {
      await novoMovimentoReserva({
        data,
        tipo,
        valor: valorNumero,
        descricao: descricao.trim() || (tipo === 'entrada' ? 'Aporte' : 'Retirada')
      });
      setValor('');
      setDescricao('');
      await dados.recarregar();
      setAviso(tipo === 'entrada' ? 'Aporte registrado.' : 'Retirada registrada.');
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function salvarMeta(evento: FormEvent) {
    evento.preventDefault();
    const valorMeta = paraNumero(metaTexto);
    if (!(valorMeta > 0)) return setAviso('Informe a meta da reserva.');
    const casaId = dados.casa?.id;
    if (!casaId) return setAviso('Casa não encontrada. Recarregue o aplicativo.');
    setSalvando(true);
    try {
      await salvarMetaReserva(casaId, valorMeta);
      await dados.recarregar();
      setAviso('Meta atualizada.');
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function remover(id: string) {
    const movimento = dados.reserva.movimentos.find((m) => m.id === id);
    if (souAdministrador) {
      if (!window.confirm('Excluir este movimento da reserva?')) return;
      try {
        await excluirMovimentoReserva(id);
        await dados.recarregar();
      } catch (falha) {
        setAviso(falha instanceof Error ? falha.message : String(falha));
      }
      return;
    }
    setPedido({
      descricao: `Excluir movimento da reserva${movimento ? ` · ${moeda(movimento.valor)}` : ''}`,
      tabela: 'reserva_movimentos',
      registroId: id,
      executar: async (cliente) => {
        const { error } = await cliente.from('reserva_movimentos').delete().eq('id', id);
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

  return (
    <section className="pagina">
      <div className="kpis">
        <article className="kpi positivo">
          <small>Saldo da reserva</small>
          <strong>{moeda(saldo)}</strong>
          <span>{moeda(entradas)} aportado · {moeda(saidas)} retirado</span>
        </article>
        <article className="kpi">
          <small>Meta</small>
          <strong>{meta > 0 ? moeda(meta) : 'não definida'}</strong>
          <span>{meta > 0 ? `${Math.round(percentual)}% atingido` : 'informe uma meta'}</span>
        </article>
        <article className="kpi">
          <small>Falta para a meta</small>
          <strong>{meta > 0 ? moeda(falta) : '—'}</strong>
          <span>{mesesParaMeta ? `~${mesesParaMeta} mês(es) no ritmo atual` : 'sem aportes ainda'}</span>
        </article>
        <article className="kpi">
          <small>Aporte médio</small>
          <strong>{moeda(aporteMedio)}</strong>
          <span>{dados.reserva.movimentos.filter((m) => m.tipo === 'entrada').length} aporte(s)</span>
        </article>
      </div>

      <article className="painel">
        <div className="painel-cabecalho">
          <div>
            <h2>Meta da reserva</h2>
            <p className="muted">Sugestão: 6 vezes a média de gastos dos últimos meses.</p>
          </div>
          {sugestao > 0 ? <span className="muted">sugerida: {moeda(sugestao)}</span> : null}
        </div>

        <div className="progresso-meta">
          <div className="progresso-trilho">
            <div
              className="progresso-barra"
              style={{ width: `${meta > 0 ? percentual : 0}%` }}
            />
          </div>
          <span>{meta > 0 ? `${Math.round(percentual)}% da meta` : 'defina a meta'}</span>
        </div>

        <form onSubmit={salvarMeta} className="grade-campos">
          <label className="campo curto">
            <span>Meta (R$)</span>
            <input
              value={metaTexto}
              onChange={(e) => setMetaTexto(e.target.value)}
              placeholder="0,00"
              inputMode="decimal"
            />
          </label>
          <div className="acoes-form" style={{ marginTop: 0 }}>
            <button className="secundario" type="submit" disabled={salvando}>
              Salvar meta
            </button>
            {sugestao > 0 ? (
              <button
                type="button"
                className="texto"
                onClick={() => setMetaTexto(String(sugestao).replace('.', ','))}
              >
                usar sugestão
              </button>
            ) : null}
          </div>
        </form>
      </article>

      <form className="painel formulario" onSubmit={salvarMovimento}>
        <div className="painel-cabecalho">
          <h2>Novo movimento</h2>
        </div>
        <div className="grade-campos">
          <label className="campo curto">
            <span>Tipo</span>
            <select value={tipo} onChange={(e) => setTipo(e.target.value as 'entrada' | 'saida')}>
              <option value="entrada">Entrada (aporte)</option>
              <option value="saida">Saída (retirada)</option>
            </select>
          </label>
          <label className="campo curto">
            <span>Data</span>
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
          <label className="campo curto">
            <span>Valor (R$)</span>
            <input
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="0,00"
              inputMode="decimal"
            />
          </label>
          <label className="campo largo">
            <span>Descrição</span>
            <input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Opcional"
            />
          </label>
        </div>
        {aviso ? <p className="nota">{aviso}</p> : null}
        <div className="acoes-form">
          <button className="primario" type="submit" disabled={salvando}>
            {salvando ? 'Salvando...' : 'Registrar movimento'}
          </button>
        </div>
      </form>

      <div className="painel tabela-caixa">
        {dados.reserva.movimentos.length === 0 ? (
          <p className="vazio">Nenhum movimento na reserva.</p>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Tipo</th>
                <th>Descrição</th>
                <th className="num">Valor</th>
                <th className="acoes" />
              </tr>
            </thead>
            <tbody>
              {dados.reserva.movimentos.map((m) => (
                <tr key={m.id}>
                  <td>{formatarData(m.data)}</td>
                  <td>
                    <span className={m.tipo === 'entrada' ? 'etiqueta ok' : 'etiqueta alerta'}>
                      {m.tipo === 'entrada' ? 'Entrada' : 'Saída'}
                    </span>
                  </td>
                  <td>{m.descricao || '—'}</td>
                  <td className="num">{moeda(m.valor)}</td>
                  <td className="acoes">
                    <div className="acoes-col">
                      <button
                        type="button"
                        className="icone-btn perigo"
                        title="Excluir movimento"
                        aria-label="Excluir movimento"
                        onClick={() => void remover(m.id)}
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
