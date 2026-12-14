// Copiar texto para a área de transferência, com alternativa para navegadores
// (ou janelas) que bloqueiam a API moderna.
export async function copiarTexto(texto: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return;
    }
  } catch {
    // tenta a alternativa abaixo
  }
  const area = document.createElement('textarea');
  area.value = texto;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '-1000px';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const copiou = document.execCommand('copy');
  area.remove();
  if (!copiou) throw new Error('Não foi possível copiar.');
}
