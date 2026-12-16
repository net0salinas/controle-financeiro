'use client';

import { useState } from 'react';
import CartoesView from './CartoesView';
import CombustivelView from './CombustivelView';
import ConfigView from './ConfigView';
import FixasView from './FixasView';
import MercadoView from './MercadoView';
import PainelView from './PainelView';
import ParcelasView from './ParcelasView';
import ReceitasView from './ReceitasView';
import RelatoriosView from './RelatoriosView';
import ReservaView from './ReservaView';
import AssinaturasView from './AssinaturasView';
import TransacoesView from './TransacoesView';
import { useDados } from '@/lib/useDados';
import type { Conta } from '@/lib/tipos';

type Pagina =
  | 'painel'
  | 'lancamentos'
  | 'mercado'
  | 'parcelas'
  | 'assinaturas'
  | 'cartoes'
  | 'fixas'
  | 'receitas'
  | 'reserva'
  | 'combustivel'
  | 'relatorios'
  | 'config';

const MENU: { chave: Pagina; rotulo: string; icone: string }[] = [
  { chave: 'painel', rotulo: 'Painel', icone: '▦' },
  { chave: 'lancamentos', rotulo: 'Lançamentos', icone: '◎' },
  { chave: 'mercado', rotulo: 'Mercado', icone: '▥' },
  { chave: 'parcelas', rotulo: 'Parcelas', icone: '▧' },
  { chave: 'assinaturas', rotulo: 'Assinaturas', icone: '↻' },
  { chave: 'cartoes', rotulo: 'Cartões', icone: '▭' },
  { chave: 'fixas', rotulo: 'Contas fixas', icone: '⌂' },
  { chave: 'receitas', rotulo: 'Entradas', icone: '↑' },
  { chave: 'reserva', rotulo: 'Reserva', icone: '◆' },
  { chave: 'combustivel', rotulo: 'Combustível', icone: '⛽' },
  { chave: 'relatorios', rotulo: 'Relatórios', icone: '▤' },
  { chave: 'config', rotulo: 'Configurações', icone: '⚙' }
];

const TITULOS: Record<Pagina, { titulo: string; subtitulo: string }> = {
  painel: { titulo: 'Painel', subtitulo: 'Visão do mês, vencimentos e gastos por categoria.' },
  lancamentos: { titulo: 'Lançamentos', subtitulo: 'Registre e acompanhe as saídas do dia a dia.' },
  mercado: { titulo: 'Mercado', subtitulo: 'Some as notas do mês e acerte no fim do mês.' },
  parcelas: { titulo: 'Parcelas', subtitulo: 'Quanto ainda falta em cada compra parcelada.' },
  assinaturas: { titulo: 'Assinaturas', subtitulo: 'Serviços mensais e o peso deles no orçamento.' },
  cartoes: { titulo: 'Cartões', subtitulo: 'Fatura atual, compras do ciclo e próximas faturas.' },
  fixas: { titulo: 'Contas fixas', subtitulo: 'Aluguel, condomínio, faculdade e contas recorrentes.' },
  receitas: { titulo: 'Entradas', subtitulo: 'Salário, vale, VA e outros recebimentos.' },
  reserva: { titulo: 'Reserva de emergência', subtitulo: 'Aportes, retiradas e evolução da meta.' },
  combustivel: { titulo: 'Combustível', subtitulo: 'Km, litros, consumo e custo por km.' },
  relatorios: { titulo: 'Relatórios', subtitulo: 'Comparativo por categoria e evolução do ano.' },
  config: { titulo: 'Configurações', subtitulo: 'Conta, exportação de dados e conexão.' }
};

type Props = { conta: Conta; onSair: () => Promise<void> };

export default function AppShell({ conta, onSair }: Props) {
  const [pagina, setPagina] = useState<Pagina>('painel');
  const [menuAberto, setMenuAberto] = useState(false);
  const dados = useDados(true);
  const titulo = TITULOS[pagina];
  const meuMembro = dados.casa?.membros.find((m) => m.usuarioId === conta.id);
  const souAdministrador = meuMembro?.papel === 'dono' || meuMembro?.papel === 'administrador';

  function abrir(destino: Pagina) {
    setPagina(destino);
    setMenuAberto(false);
  }

  return (
    <div className="app">
      <aside className={menuAberto ? 'menu aberto' : 'menu'}>
        <div className="marca-app">
          <img src="/icone-128.png" alt="" className="logo-app" />
          <div>
            <strong>Valdas</strong>
            <small>Controle financeiro</small>
          </div>
        </div>

        <nav>
          {MENU.map((item) => (
            <button
              key={item.chave}
              className={pagina === item.chave ? 'nav ativo' : 'nav'}
              onClick={() => abrir(item.chave)}
            >
              <span className="icone">{item.icone}</span> {item.rotulo}
              {item.chave === 'lancamentos' && dados.pendentes > 0 ? (
                <em className="pendente">{dados.pendentes}</em>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="rodape-menu">
          <div className="usuario">
            <b>{conta.email}</b>
            <small>
              {dados.casa
                ? `${dados.casa.nome} · ${souAdministrador ? 'Administrador' : 'Usuário'}`
                : dados.online
                  ? 'Conectado'
                  : 'Sem conexão'}
            </small>
          </div>
          <button className="sair" onClick={() => void onSair()}>
            Sair
          </button>
        </div>
      </aside>

      {menuAberto ? <button className="veu-menu" aria-label="Fechar menu" onClick={() => setMenuAberto(false)} /> : null}

      <main className="conteudo">
        <header className="topo">
          <button className="menu-btn" onClick={() => setMenuAberto(true)} aria-label="Abrir menu">
            ☰
          </button>
          <div>
            <h1>{titulo.titulo}</h1>
            <p>{titulo.subtitulo}</p>
          </div>
          <div className="topo-status">
            {dados.anexosPendentes > 0 ? (
              <span className="selo pendente" title="Anexos aguardando conexão">
                {dados.anexosPendentes} anexo(s)
              </span>
            ) : null}
            {dados.pendentes > 0 ? (
              <span className="selo pendente" title="Alterações aguardando conexão">
                {dados.pendentes} pendente(s)
              </span>
            ) : null}
            <span className={dados.online ? 'selo ok' : 'selo alerta'}>
              {dados.online ? 'Nuvem' : 'Offline'}
            </span>
          </div>
        </header>

        {dados.erro ? <div className="faixa">{dados.erro}</div> : null}

        {pagina === 'painel' ? <PainelView dados={dados} /> : null}
        {pagina === 'lancamentos' ? <TransacoesView dados={dados} souAdministrador={souAdministrador} /> : null}
        {pagina === 'mercado' ? <MercadoView dados={dados} souAdministrador={souAdministrador} /> : null}
        {pagina === 'parcelas' ? <ParcelasView dados={dados} /> : null}
        {pagina === 'assinaturas' ? <AssinaturasView dados={dados} /> : null}
        {pagina === 'cartoes' ? <CartoesView dados={dados} /> : null}
        {pagina === 'fixas' ? <FixasView dados={dados} souAdministrador={souAdministrador} /> : null}
        {pagina === 'receitas' ? (
          <ReceitasView dados={dados} souAdministrador={souAdministrador} />
        ) : null}
        {pagina === 'reserva' ? <ReservaView dados={dados} souAdministrador={souAdministrador} /> : null}
        {pagina === 'combustivel' ? (
          <CombustivelView dados={dados} souAdministrador={souAdministrador} />
        ) : null}
        {pagina === 'relatorios' ? <RelatoriosView dados={dados} /> : null}
        {pagina === 'config' ? <ConfigView conta={conta} dados={dados} onSair={onSair} /> : null}
      </main>
    </div>
  );
}
