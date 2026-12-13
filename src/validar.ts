import { PixErro, type CodigoErroPix } from './erros.js';
import { lerPix } from './ler.js';

/** Resultado de {@link validarPix}. */
export type ResultadoValidacao =
  | { valido: true }
  | { valido: false; codigo: CodigoErroPix; motivo: string };

/**
 * Verifica se um payload "Pix Copia e Cola" é válido (estrutura TLV, CRC, GUI do Pix e campos
 * obrigatórios). Nunca lança erro.
 *
 * @example
 * const r = validarPix(payload);
 * if (!r.valido) console.log(r.motivo);
 */
export function validarPix(payload: string): ResultadoValidacao {
  try {
    lerPix(payload);
    return { valido: true };
  } catch (erro) {
    if (erro instanceof PixErro) return { valido: false, codigo: erro.codigo, motivo: erro.message };
    return {
      valido: false,
      codigo: 'FORMATO_INVALIDO',
      motivo: erro instanceof Error ? erro.message : String(erro),
    };
  }
}
