'use client';

// Seletor de mês e ano separados. Trabalha com a chave "yyyy-mm".
const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro'
];

type Props = {
  mes: string;
  anos: string[];
  onChange: (mes: string) => void;
};

export default function SeletorMes({ mes, anos, onChange }: Props) {
  const [anoAtual, mesAtualTexto] = mes.split('-');
  const listaAnos = [...new Set([...anos, anoAtual, String(new Date().getFullYear())])]
    .filter(Boolean)
    .sort()
    .reverse();

  function trocarMes(numero: number) {
    onChange(`${anoAtual}-${String(numero).padStart(2, '0')}`);
  }

  function trocarAno(ano: string) {
    onChange(`${ano}-${mesAtualTexto || '01'}`);
  }

  return (
    <>
      <label className="campo curto">
        <span>Mês</span>
        <select value={Number(mesAtualTexto)} onChange={(e) => trocarMes(Number(e.target.value))}>
          {MESES.map((nome, indice) => (
            <option key={nome} value={indice + 1}>
              {nome}
            </option>
          ))}
        </select>
      </label>
      <label className="campo curto">
        <span>Ano</span>
        <select value={anoAtual} onChange={(e) => trocarAno(e.target.value)}>
          {listaAnos.map((ano) => (
            <option key={ano} value={ano}>
              {ano}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
