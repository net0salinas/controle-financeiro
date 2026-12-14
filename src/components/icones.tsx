// Ícones do aplicativo: SVG simples, sem bibliotecas.
// Todos herdam a cor do texto (currentColor) e têm 16 px por padrão.
import type { SVGProps } from 'react';

type Props = { tamanho?: number } & SVGProps<SVGSVGElement>;

function base(tamanho: number) {
  return {
    width: tamanho,
    height: tamanho,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false
  };
}

// Cédula com cifrão: pagar / registrar pagamento.
export function IconePagamento({ tamanho = 16, ...props }: Props) {
  return (
    <svg {...base(tamanho)} {...props}>
      <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
      <path d="M12 8.4v7.2" />
      <path d="M10 10.2c0-.8.9-1.3 2-1.3s2 .5 2 1.3-.8 1.2-2 1.5-2 .7-2 1.5.9 1.3 2 1.3 2-.5 2-1.3" />
    </svg>
  );
}

// Lápis: editar.
export function IconeEditar({ tamanho = 16, ...props }: Props) {
  return (
    <svg {...base(tamanho)} {...props}>
      <path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3Z" />
      <path d="M14.5 6.5l3 3" />
    </svg>
  );
}

// Lixeira: excluir.
export function IconeExcluir({ tamanho = 16, ...props }: Props) {
  return (
    <svg {...base(tamanho)} {...props}>
      <path d="M4 7h16" />
      <path d="M9 7V5h6v2" />
      <path d="M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12" />
      <path d="M10 11v5M14 11v5" />
    </svg>
  );
}

// Seta voltando: desmarcar.
export function IconeDesmarcar({ tamanho = 16, ...props }: Props) {
  return (
    <svg {...base(tamanho)} {...props}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </svg>
  );
}

// QR code: copiar Pix.
export function IconePix({ tamanho = 16, ...props }: Props) {
  return (
    <svg {...base(tamanho)} {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM20 14v2M14 20h2M20 18v3" />
    </svg>
  );
}

// Documento: anexo / nota fiscal / boleto.
export function IconeAnexo({ tamanho = 16, ...props }: Props) {
  return (
    <svg {...base(tamanho)} {...props}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5" />
      <path d="M9 13h6M9 17h4" />
    </svg>
  );
}

// Corrente: copiar link.
export function IconeLink({ tamanho = 16, ...props }: Props) {
  return (
    <svg {...base(tamanho)} {...props}>
      <path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1" />
      <path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" />
    </svg>
  );
}

// Círculo com visto: marcar pago.
export function IconeConcluir({ tamanho = 16, ...props }: Props) {
  return (
    <svg {...base(tamanho)} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 2.5 2.5L16 9" />
    </svg>
  );
}

// Recibo: mercado.
export function IconeRecibo({ tamanho = 16, ...props }: Props) {
  return (
    <svg {...base(tamanho)} {...props}>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
      <path d="M9 8h6M9 12h6M9 16h4" />
    </svg>
  );
}
