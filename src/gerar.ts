import { normalizarChave, type TipoChave } from './chave.js';
import { crc16 } from './crc16.js';
import { PixErro, type CodigoErroPix } from './erros.js';
import { limparTexto, truncar } from './texto.js';
import { codificarCampo } from './tlv.js';
import { formatarValor } from './valor.js';

/** GUI do arranjo Pix no BR Code. */
export const GUI_PIX = 'br.gov.bcb.pix';

/** Limites de tamanho definidos pelo Manual do BR Code e pelo Manual de Iniciação do Pix. */
export const LIMITES = {
  nome: 25,
  cidade: 15,
  txid: 25,
  valor: 13,
  /** Tamanho máximo de um campo/template EMV. */
  campo: 99,
} as const;

export interface OpcoesPix {
  /** Chave Pix: CPF, CNPJ, e-mail, telefone (+55...) ou chave aleatória (UUID). */
  chave: string;
  /** Nome do recebedor (campo 59). Acentos são removidos; corta em 25 caracteres. */
  nome: string;
  /** Cidade do recebedor (campo 60). Acentos são removidos; corta em 15 caracteres. */
  cidade: string;
  /** Valor em reais (campo 54). Se omitido, o pagador digita o valor no app. */
  valor?: number | string;
  /** Identificador da transação (campo 62-05): até 25 caracteres `A-Z`, `a-z`, `0-9`. Padrão `***`. */
  txid?: string;
  /** Mensagem exibida ao pagador (campo 26-02, infoAdicional). Corta no espaço que sobrar no template. */
  descricao?: string;
  /** CEP do recebedor (campo 61), 8 dígitos. Opcional. */
  cep?: string;
  /** Força o tipo da chave em vez de detectar automaticamente. */
  tipoChave?: TipoChave;
  /** Inclui o campo 01 = `12`, indicando que o QR Code deve ser pago uma única vez. */
  usoUnico?: boolean;
  /**
   * Se `true` (padrão), nome, cidade e descrição longos são cortados no limite.
   * Se `false`, um texto acima do limite gera erro.
   */
  truncar?: boolean;
}

function textoObrigatorio(
  bruto: unknown,
  campo: string,
  maximo: number,
  podeTruncar: boolean,
  codigo: CodigoErroPix,
): string {
  if (typeof bruto !== 'string') throw new PixErro(codigo, `O campo ${campo} é obrigatório`);
  const limpo = limparTexto(bruto);
  if (limpo === '') throw new PixErro(codigo, `O campo ${campo} é obrigatório`);
  if (limpo.length > maximo && !podeTruncar) {
    throw new PixErro(
      codigo,
      `O campo ${campo} tem ${limpo.length} caracteres; o máximo é ${maximo}`,
    );
  }
  return truncar(limpo, maximo);
}

function normalizarTxid(txid: string | undefined): string {
  if (txid === undefined) return '***';
  const valor = txid.trim();
  if (valor === '***') return valor;
  if (!/^[A-Za-z0-9]{1,25}$/.test(valor)) {
    throw new PixErro(
      'TXID_INVALIDO',
      `txid inválido: "${txid}" (use de 1 a ${LIMITES.txid} caracteres A-Z, a-z ou 0-9, ou "***")`,
    );
  }
  return valor;
}

function normalizarCep(cep: string): string {
  const digitos = cep.replace(/[\s.-]/g, '');
  if (!/^\d{8}$/.test(digitos)) {
    throw new PixErro('CEP_INVALIDO', `CEP inválido: "${cep}" (use 8 dígitos)`);
  }
  return digitos;
}

/**
 * Gera o payload "Pix Copia e Cola" (BR Code estático) a partir dos dados do recebedor.
 *
 * @example
 * gerarPix({ chave: 'teste@exemplo.com.br', nome: 'Loja Exemplo', cidade: 'São Paulo', valor: 10.5 })
 *
 * @throws {PixErro} se algum dado for inválido.
 */
export function gerarPix(opcoes: OpcoesPix): string {
  if (opcoes === null || typeof opcoes !== 'object') {
    throw new PixErro('FORMATO_INVALIDO', 'Informe um objeto com chave, nome e cidade');
  }
  const podeTruncar = opcoes.truncar !== false;
  const { chave } = normalizarChave(opcoes.chave, opcoes.tipoChave);
  const nome = textoObrigatorio(opcoes.nome, 'nome', LIMITES.nome, podeTruncar, 'NOME_INVALIDO');
  const cidade = textoObrigatorio(
    opcoes.cidade,
    'cidade',
    LIMITES.cidade,
    podeTruncar,
    'CIDADE_INVALIDA',
  );
  const txid = normalizarTxid(opcoes.txid);

  // Template 26: GUI + chave + descrição disputam os 99 caracteres do campo.
  let contaPix = codificarCampo('00', GUI_PIX) + codificarCampo('01', chave);
  if (opcoes.descricao !== undefined && opcoes.descricao !== null) {
    const descricao = limparTexto(String(opcoes.descricao));
    const espaco = LIMITES.campo - contaPix.length - 4;
    if (descricao !== '') {
      if (descricao.length > espaco && !podeTruncar) {
        throw new PixErro(
          'DESCRICAO_INVALIDA',
          `A descrição tem ${descricao.length} caracteres; com esta chave cabem no máximo ${Math.max(espaco, 0)}`,
        );
      }
      const cortada = truncar(descricao, espaco);
      if (cortada !== '') contaPix += codificarCampo('02', cortada);
    }
  }

  let payload = codificarCampo('00', '01');
  if (opcoes.usoUnico) payload += codificarCampo('01', '12');
  payload += codificarCampo('26', contaPix);
  payload += codificarCampo('52', '0000');
  payload += codificarCampo('53', '986');
  if (opcoes.valor !== undefined && opcoes.valor !== null && opcoes.valor !== '') {
    payload += codificarCampo('54', formatarValor(opcoes.valor));
  }
  payload += codificarCampo('58', 'BR');
  payload += codificarCampo('59', nome);
  payload += codificarCampo('60', cidade);
  if (opcoes.cep !== undefined && opcoes.cep !== '') {
    payload += codificarCampo('61', normalizarCep(opcoes.cep));
  }
  payload += codificarCampo('62', codificarCampo('05', txid));
  payload += '6304';
  return payload + crc16(payload);
}
