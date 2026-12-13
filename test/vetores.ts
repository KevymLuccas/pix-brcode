/**
 * Vetores de teste oficiais do Banco Central do Brasil, copiados literalmente dos manuais.
 *
 * Fontes:
 * - Manual de Padrões para Iniciação do Pix (Regulamento Pix, anexo II):
 *   https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf
 * - BR Code Manual (versão 2, maio de 2020):
 *   https://www.bcb.gov.br/content/config/Documents/BR_Code_MANUAL_Version_2_May_2020.pdf
 */

/**
 * Manual de Padrões para Iniciação do Pix, seção 2.6.3 "Exemplo de QR Code estático" (CRC 1D3D).
 * https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf
 */
export const ESTATICO_OFICIAL =
  '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';

/**
 * Manual de Padrões para Iniciação do Pix, seção 2.7.2 "Exemplo de QR Code dinâmico" (CRC 64E4).
 * https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf
 */
export const DINAMICO_OFICIAL =
  '00020101021226700014br.gov.bcb.pix2548pix.example.com/8b3da2f39a4140d1a91abd93113bd4415204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***630464E4';

/**
 * Manual do BR Code, seção "Exemplo de BR Code": três arranjos no mesmo payload (cartões no
 * campo 04, Pix no 26 e outro arranjo no 27), CEP e template 80. CRC AD38, 270 caracteres.
 * https://www.bcb.gov.br/content/config/Documents/BR_Code_MANUAL_Version_2_May_2020.pdf
 */
export const MULTIARRANJO_OFICIAL =
  '00020104141234567890123426580014BR.GOV.BCB.PIX0136123e4567-e12b-12d1-a456-42665544000027300012BR.COM.OUTRO011001234567895204000053039865406123.455802BR5917NOME DO RECEBEDOR6008BRASILIA61087007490062190515RP12345678-201980390012BR.COM.OUTRO01190123.ABCD.3456.WXYZ6304AD38';

/** Troca os 4 últimos caracteres (CRC) por outro valor. */
export function comCrc(payload: string, crc: string): string {
  return payload.slice(0, -4) + crc;
}
