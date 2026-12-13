/**
 * Remove acentos e diacríticos: `"São João"` → `"Sao Joao"`, `"Açaí"` → `"Acai"`.
 */
export function removerAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/**
 * Prepara um texto livre para o BR Code: remove acentos, descarta caracteres fora do ASCII
 * imprimível, junta espaços repetidos e apara as pontas.
 */
export function limparTexto(texto: string): string {
  return removerAcentos(texto)
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Corta o texto em `maximo` caracteres, sem deixar espaço sobrando no final. */
export function truncar(texto: string, maximo: number): string {
  return texto.length <= maximo ? texto : texto.slice(0, maximo).trimEnd();
}
