import { PixErro } from './erros.js';

/** Um objeto de dados TLV (ID, tamanho, valor) do padrão EMV. */
export interface CampoTlv {
  /** ID de dois dígitos, por exemplo `"26"`. */
  id: string;
  /** Valor bruto do campo. */
  valor: string;
}

/**
 * Codifica um campo no formato TLV: ID (2 dígitos) + tamanho (2 dígitos) + valor.
 *
 * @example codificarCampo('58', 'BR') // '5802BR'
 */
export function codificarCampo(id: string, valor: string): string {
  if (!/^\d{2}$/.test(id)) {
    throw new PixErro('TLV_MALFORMADO', `ID de campo inválido: "${id}" (use dois dígitos)`);
  }
  if (valor.length === 0) {
    throw new PixErro('TLV_MALFORMADO', `O campo ${id} não pode ser vazio`);
  }
  if (valor.length > 99) {
    throw new PixErro(
      'CAMPO_MUITO_LONGO',
      `O campo ${id} tem ${valor.length} caracteres; o máximo do padrão EMV é 99`,
    );
  }
  return id + String(valor.length).padStart(2, '0') + valor;
}

/**
 * Decodifica uma sequência de campos TLV. Lança {@link PixErro} se a estrutura estiver quebrada.
 */
export function decodificarTlv(texto: string): CampoTlv[] {
  const campos: CampoTlv[] = [];
  let pos = 0;
  while (pos < texto.length) {
    const cabecalho = texto.slice(pos, pos + 4);
    if (!/^\d{4}$/.test(cabecalho)) {
      throw new PixErro(
        'TLV_MALFORMADO',
        `Estrutura TLV inválida na posição ${pos}: esperado ID e tamanho numéricos, encontrado "${cabecalho}"`,
      );
    }
    const id = cabecalho.slice(0, 2);
    const tamanho = Number(cabecalho.slice(2, 4));
    const inicio = pos + 4;
    const fim = inicio + tamanho;
    if (fim > texto.length) {
      throw new PixErro(
        'TLV_MALFORMADO',
        `O campo ${id} declara ${tamanho} caracteres, mas só restam ${texto.length - inicio}`,
      );
    }
    campos.push({ id, valor: texto.slice(inicio, fim) });
    pos = fim;
  }
  return campos;
}
