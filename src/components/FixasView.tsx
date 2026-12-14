'use client';

import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import SeletorMes from './SeletorMes';
import { atualizarFixa, novaFixa, novaTransacao } from '@/lib/repos';
import { mesAtual, moeda, nomeMes, vencimentoNoMes } from '@/lib/formato';
import type { DadosApp } from '@/lib/useDados';

export default function FixasView({ dados }: { dados: DadosApp }) {
  const [mes, setMes] = useState(mesAtual());
  const [nome, setNome] = useState('');
  const [valor, setValor] = useState('');
  const [dia, setDia] = useState('5');
  const [categoriaId, setCategoriaId] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState('');

  const total = useMemo(
    () => dados.fixas.filter((f) => f.ativo).reduce((soma, f) => soma + f.valor, 0),
    [dados.fixas]
  );

  const anos = useMemo(() => {
    const conjunto = new Set(dados.transacoes.map((t) => t.data.slice(0, 4)));
    conjunto.add(String(new Date().getFullYear()));
    conjunto.add(mes.slice(0, 4));
    return [...conjunto].filter(Boolean).sort().reverse();
  }, [dados.transacoes, mes]);

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    const valorNumero = Number(valor.replace(/\./g, '').replace(',', '.'));
    if (!nome.trim() || !(valorNumero > 0)) return setAviso('Informe nome e valor.');
    setSalvando(true);
    setAviso('');
    try {
      await novaFixa({
        nome: nome.trim(),
        categoriaId: categoriaId || null,
        valor: valorNumero,
        diaVencimento: Number(dia) || 1,
        ativo: true
      });
      setNome('');
      setValor('');
      await dados.recarregar();
      setAviso('Conta fixa cadastrada.');
    } catch (falha) {
      setAviso(falha instanceof Error ? falha.message : String(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function alternar(fixaId: string, ativo: boolean) {
    await atualizarFixa(fixaId, { ativo: !ativo });
    await dados.recarregar();
  }

  async function lancarMes() {
    const ativas = dados.fixas.filter((f) => f.ativo);
    const jaLancadas = new Set(
      dados.transacoes
        .filter((t) => t.contaFixaId && t.data.startsWith(mes))
        .map((t) => t.contaFixaId)
    );
    let criadas = 0;
    for (const fixa of ativas) {
      if (jaLancadas.has(fixa.id)) continue;
      await novaTransacao({
        data: vencimentoNoMes(mes, fixa.diaVencimento),
        descricao: fixa.nome,
        categoriaId: fixa.categoriaId,
        valor: fixa.valor,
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
    await dados.recarregar();
    setAviso(
      criadas === 0
        ? 'As contas deste mês já estavam lançadas.'
        : `${criadas} conta(s) lançada(s) em ${nomeMes(mes)}.`
    );
  }

  return (
    <section className="pagina">
      <div className="barra-acoes">
        <div className="filtro-linha">
          <SeletorMes mes={mes} anos={anos} onChange={setMes} />
        </div>
        <div className="dir-acoes">
          <span className="muted">Total mensal: {moeda(total)}</span>
          <button className="primario" onClick={() => void lancarMes()}>
            Lançar contas de {nomeMes(mes)}
          </button>
        </div>
      </div>

      <form className="painel formulario" onSubmit={salvar}>
        <div className="painel-cabecalho">
          <h2>Nova conta fixa</h2>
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
            {salvando ? 'Salvando...' : 'Cadastrar'}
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
                    <button className="texto" onClick={() => void alternar(fixa.id, fixa.ativo)}>
                      {fixa.ativo ? 'Desativar' : 'Ativar'}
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
