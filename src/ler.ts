import { detectarTipoChave, type TipoChave } from './chave.js';
import { crc16 } from './crc16.js';
import { PixErro } from './erros.js';
import { GUI_PIX } from './gerar.js';
import { decodificarTlv, type CampoTlv } from './tlv.js';

/** Dados extraídos de um BR Code Pix. */
export interface DadosPix {
  /** `estatico` quando traz a chave Pix; `dinamico` quando traz uma URL (location) do PSP. */
  tipo: 'estatico' | 'dinamico';
  /** Campo 00 (Payload Format Indicator), sempre `"01"`. */
  versao: string;
  /** Campo 01 (Point of Initiation Method): `"11"`, `"12"` ou ausente. */
  pontoIniciacao?: string;
  /** `true` quando o campo 01 é `"12"` (o QR Code não deve ser pago mais de uma vez). */
  usoUnico: boolean;
  /** Chave Pix (campo 26-01), presente no QR Code estático. */
  chave?: string;
  /** Tipo da chave, quando reconhecido. */
  tipoChave?: TipoChave;
  /** URL do payload JSON (campo 26-25), presente no QR Code dinâmico. Sem `https://`. */
  url?: string;
  /** Mensagem ao pagador (campo 26-02, infoAdicional). */
  descricao?: string;
  /** ISPB do facilitador de serviço de saque (campo 26-03), usado no Pix Saque. */
  fss?: string;
  /** Merchant Category Code (campo 52). */
  mcc: string;
  /** Código ISO 4217 da moeda (campo 53); `"986"` é o real. */
  moeda: string;
  /** Valor em reais (campo 54), quando informado. */
  valor?: number;
  /** Valor exatamente como aparece no payload, por exemplo `"10.50"`. */
  valorTexto?: string;
  /** Código do país (campo 58). */
  pais: string;
  /** Nome do recebedor (campo 59). */
  nome: string;
  /** Cidade do recebedor (campo 60). */
  cidade: string;
  /** CEP (campo 61), quando informado. */
  cep?: string;
  /** Identificador da transação (campo 62-05); `***` quando não usado. */
  txid?: string;
  /** CRC16 do payload (campo 63), em maiúsculas. */
  crc: string;
  /** Todos os campos de primeiro nível, na ordem em que aparecem. */
  campos: CampoTlv[];
}

function exigir(campos: Map<string, string>, id: string, nome: string): string {
  const valor = campos.get(id);
  if (valor === undefined) {
    throw new PixErro('CAMPO_OBRIGATORIO_AUSENTE', `Campo obrigatório ausente: ${id} (${nome})`);
  }
  return valor;
}

/**
 * Confere o CRC de um payload. Não valida o restante da estrutura.
 *
 * @returns `true` se o payload termina em `6304XXXX` e o CRC confere.
 */
export function crcConfere(payload: string): boolean {
  const texto = payload.trim();
  if (!/6304[0-9A-Fa-f]{4}$/.test(texto)) return false;
  return crc16(texto.slice(0, -4)) === texto.slice(-4).toUpperCase();
}

/**
 * Lê um payload "Pix Copia e Cola" (BR Code), confere o CRC e devolve os campos tipados.
 * Funciona com QR Codes estáticos (com chave) e dinâmicos (com URL). Não acessa a rede.
 *
 * @throws {PixErro} se o payload estiver malformado, o CRC não conferir ou não for um Pix.
 */
export function lerPix(payload: string): DadosPix {
  if (typeof payload !== 'string' || payload.trim() === '') {
    throw new PixErro('PAYLOAD_VAZIO', 'O payload está vazio');
  }
  const texto = payload.trim();

  if (!/6304[0-9A-Fa-f]{4}$/.test(texto)) {
    throw new PixErro('CRC_AUSENTE', 'O payload deve terminar com o campo 63 (6304 + 4 dígitos hexadecimais)');
  }
  const campos = decodificarTlv(texto);
  const ultimo = campos[campos.length - 1];
  if (!ultimo || ultimo.id !== '63' || ultimo.valor.length !== 4) {
    throw new PixErro('CRC_AUSENTE', 'O campo 63 (CRC) deve ser o último do payload');
  }
  const crcInformado = ultimo.valor.toUpperCase();
  const crcCalculado = crc16(texto.slice(0, -4));
  if (crcInformado !== crcCalculado) {
    throw new PixErro(
      'CRC_INVALIDO',
      `CRC inválido: o payload informa ${crcInformado}, mas o calculado é ${crcCalculado}`,
    );
  }

  if (campos[0]?.id !== '00' || campos[0].valor !== '01') {
    throw new PixErro('FORMATO_INVALIDO', 'O payload deve começar com o campo 00 igual a "01" (000201)');
  }

  const mapa = new Map<string, string>();
  for (const campo of campos) {
    if (mapa.has(campo.id)) {
      throw new PixErro('FORMATO_INVALIDO', `Campo ${campo.id} repetido`);
    }
    mapa.set(campo.id, campo.valor);
  }

  // O Pix pode estar em qualquer template de 26 a 51, identificado pelo GUI.
  let contaPix: Map<string, string> | undefined;
  for (const campo of campos) {
    const id = Number(campo.id);
    if (id < 26 || id > 51) continue;
    let subcampos: CampoTlv[];
    try {
      subcampos = decodificarTlv(campo.valor);
    } catch {
      continue;
    }
    const gui = subcampos.find((s) => s.id === '00')?.valor;
    if (gui?.toLowerCase() === GUI_PIX) {
      contaPix = new Map(subcampos.map((s) => [s.id, s.valor]));
      break;
    }
  }
  if (!contaPix) {
    throw new PixErro('NAO_E_PIX', `Nenhum campo de 26 a 51 contém o GUI ${GUI_PIX}`);
  }

  const chave = contaPix.get('01');
  const url = contaPix.get('25');
  if (chave === undefined && url === undefined) {
    throw new PixErro(
      'CAMPO_OBRIGATORIO_AUSENTE',
      'O template Pix não contém chave (26-01) nem URL (26-25)',
    );
  }

  const dados: DadosPix = {
    tipo: url !== undefined && chave === undefined ? 'dinamico' : 'estatico',
    versao: '01',
    usoUnico: mapa.get('01') === '12',
    mcc: exigir(mapa, '52', 'Merchant Category Code'),
    moeda: exigir(mapa, '53', 'Transaction Currency'),
    pais: exigir(mapa, '58', 'Country Code'),
    nome: exigir(mapa, '59', 'Merchant Name'),
    cidade: exigir(mapa, '60', 'Merchant City'),
    crc: crcInformado,
    campos,
  };

  const ponto = mapa.get('01');
  if (ponto !== undefined) dados.pontoIniciacao = ponto;
  if (chave !== undefined) {
    dados.chave = chave;
    const tipoChave = detectarTipoChave(chave);
    if (tipoChave) dados.tipoChave = tipoChave;
  }
  if (url !== undefined) dados.url = url;
  const descricao = contaPix.get('02');
  if (descricao !== undefined) dados.descricao = descricao;
  const fss = contaPix.get('03');
  if (fss !== undefined) dados.fss = fss;

  const valorTexto = mapa.get('54');
  if (valorTexto !== undefined) {
    if (!/^\d+(\.\d+)?$/.test(valorTexto)) {
      throw new PixErro('VALOR_INVALIDO', `Valor inválido no campo 54: "${valorTexto}"`);
    }
    dados.valor = Number(valorTexto);
    dados.valorTexto = valorTexto;
  }

  const cep = mapa.get('61');
  if (cep !== undefined) dados.cep = cep;

  const adicionais = mapa.get('62');
  if (adicionais !== undefined) {
    let subcampos: CampoTlv[];
    try {
      subcampos = decodificarTlv(adicionais);
    } catch (erro) {
      throw new PixErro(
        'TLV_MALFORMADO',
        `Campo 62 malformado: ${erro instanceof Error ? erro.message : String(erro)}`,
      );
    }
    const txid = subcampos.find((s) => s.id === '05')?.valor;
    if (txid !== undefined) dados.txid = txid;
  }

  return dados;
}
