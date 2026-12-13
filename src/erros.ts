/**
 * Códigos de erro estáveis, úteis para tratar falhas sem depender do texto da mensagem.
 */
export type CodigoErroPix =
  | 'CHAVE_INVALIDA'
  | 'NOME_INVALIDO'
  | 'CIDADE_INVALIDA'
  | 'VALOR_INVALIDO'
  | 'TXID_INVALIDO'
  | 'DESCRICAO_INVALIDA'
  | 'CEP_INVALIDO'
  | 'CAMPO_MUITO_LONGO'
  | 'PAYLOAD_VAZIO'
  | 'TLV_MALFORMADO'
  | 'CRC_AUSENTE'
  | 'CRC_INVALIDO'
  | 'FORMATO_INVALIDO'
  | 'CAMPO_OBRIGATORIO_AUSENTE'
  | 'NAO_E_PIX';

/** Erro lançado por todas as funções da biblioteca. */
export class PixErro extends Error {
  readonly codigo: CodigoErroPix;

  constructor(codigo: CodigoErroPix, mensagem: string) {
    super(mensagem);
    this.name = 'PixErro';
    this.codigo = codigo;
  }
}
