import { describe, expect, it } from 'vitest';
import { codificarCampo, crc16, crcConfere, gerarPix, lerPix, PixErro } from '../src/index.js';
import { comCrc, DINAMICO_OFICIAL, ESTATICO_OFICIAL, MULTIARRANJO_OFICIAL } from './vetores.js';

function codigoDoErro(fn: () => unknown): string {
  try {
    fn();
  } catch (erro) {
    if (erro instanceof PixErro) return erro.codigo;
    throw erro;
  }
  return 'NENHUM';
}

/** Monta um payload a partir de campos já codificados, calculando o CRC. */
function montar(...campos: string[]): string {
  const corpo = campos.join('') + '6304';
  return corpo + crc16(corpo);
}

describe('lerPix', () => {
  it('lê o exemplo estático oficial', () => {
    const dados = lerPix(ESTATICO_OFICIAL);
    expect(dados).toMatchObject({
      tipo: 'estatico',
      versao: '01',
      usoUnico: false,
      chave: '123e4567-e12b-12d1-a456-426655440000',
      tipoChave: 'aleatoria',
      mcc: '0000',
      moeda: '986',
      pais: 'BR',
      nome: 'Fulano de Tal',
      cidade: 'BRASILIA',
      txid: '***',
      crc: '1D3D',
    });
    expect(dados.valor).toBeUndefined();
    expect(dados.url).toBeUndefined();
  });

  it('lê o exemplo dinâmico oficial (URL em vez de chave, sem acessar a rede)', () => {
    const dados = lerPix(DINAMICO_OFICIAL);
    expect(dados).toMatchObject({
      tipo: 'dinamico',
      pontoIniciacao: '12',
      usoUnico: true,
      url: 'pix.example.com/8b3da2f39a4140d1a91abd93113bd441',
      nome: 'Fulano de Tal',
      cidade: 'BRASILIA',
      crc: '64E4',
    });
    expect(dados.chave).toBeUndefined();
  });

  it('encontra o Pix entre vários arranjos, com GUI em maiúsculas, CEP e template 80', () => {
    const dados = lerPix(MULTIARRANJO_OFICIAL);
    expect(dados).toMatchObject({
      tipo: 'estatico',
      chave: '123e4567-e12b-12d1-a456-426655440000',
      valor: 123.45,
      valorTexto: '123.45',
      nome: 'NOME DO RECEBEDOR',
      cep: '70074900',
      txid: 'RP12345678-2019',
      crc: 'AD38',
    });
    expect(dados.campos.map((c) => c.id)).toContain('80');
  });

  it('faz a ida e volta gerar → ler preservando todos os dados', () => {
    const payload = gerarPix({
      chave: '+55 11 91234-5678',
      nome: 'Café Exemplo',
      cidade: 'Belém',
      valor: '1.500,00',
      txid: 'VENDA2026',
      descricao: 'Mesa 7',
      cep: '66000-000',
      usoUnico: true,
    });
    expect(lerPix(payload)).toMatchObject({
      tipo: 'estatico',
      chave: '+5511912345678',
      tipoChave: 'telefone',
      nome: 'Cafe Exemplo',
      cidade: 'Belem',
      valor: 1500,
      valorTexto: '1500.00',
      txid: 'VENDA2026',
      descricao: 'Mesa 7',
      cep: '66000000',
      usoUnico: true,
    });
  });

  it('ida e volta com valores extremos: 0.01 e 9999999999.99', () => {
    const base = { chave: 'teste@exemplo.com.br', nome: 'Loja Exemplo', cidade: 'Recife' };
    expect(lerPix(gerarPix({ ...base, valor: 0.01 })).valor).toBe(0.01);
    const grande = lerPix(gerarPix({ ...base, valor: '9999999999.99' }));
    expect(grande.valorTexto).toBe('9999999999.99');
    expect(grande.valor).toBe(9999999999.99);
  });

  it('aceita espaços e quebra de linha nas pontas (texto colado)', () => {
    expect(lerPix(`  ${ESTATICO_OFICIAL}\n`).crc).toBe('1D3D');
  });

  it('aceita CRC em letras minúsculas', () => {
    expect(lerPix(comCrc(ESTATICO_OFICIAL, '1d3d')).crc).toBe('1D3D');
  });

  it('detecta CRC errado', () => {
    expect(codigoDoErro(() => lerPix(comCrc(ESTATICO_OFICIAL, '1D3E')))).toBe('CRC_INVALIDO');
    expect(() => lerPix(comCrc(ESTATICO_OFICIAL, '0000'))).toThrowError(/calculado é 1D3D/);
  });

  it('detecta alteração em qualquer caractere do conteúdo', () => {
    const payload = gerarPix({
      chave: 'teste@exemplo.com.br',
      nome: 'Loja Exemplo',
      cidade: 'Curitiba',
      valor: 25,
    });
    const adulterado = payload.replace('25.00', '95.00');
    expect(adulterado).not.toBe(payload);
    expect(codigoDoErro(() => lerPix(adulterado))).toBe('CRC_INVALIDO');
  });

  it('rejeita payload vazio, sem CRC ou com CRC fora do lugar', () => {
    expect(codigoDoErro(() => lerPix(''))).toBe('PAYLOAD_VAZIO');
    expect(codigoDoErro(() => lerPix(null as never))).toBe('PAYLOAD_VAZIO');
    expect(codigoDoErro(() => lerPix(ESTATICO_OFICIAL.slice(0, -8)))).toBe('CRC_AUSENTE');
    expect(codigoDoErro(() => lerPix(ESTATICO_OFICIAL + '6304ABCD'))).not.toBe('NENHUM');
  });

  it('rejeita estrutura TLV quebrada', () => {
    const corpo = '000201261A0014br.gov.bcb.pix6304';
    expect(codigoDoErro(() => lerPix(corpo + crc16(corpo)))).toBe('TLV_MALFORMADO');
  });

  it('rejeita payload que não começa com 000201', () => {
    const payload = montar(codificarCampo('00', '02'), codificarCampo('59', 'X'));
    expect(codigoDoErro(() => lerPix(payload))).toBe('FORMATO_INVALIDO');
  });

  it('rejeita BR Code sem o GUI do Pix', () => {
    const payload = montar(
      codificarCampo('00', '01'),
      codificarCampo('26', codificarCampo('00', 'br.com.outro') + codificarCampo('01', 'abc')),
      codificarCampo('52', '0000'),
      codificarCampo('53', '986'),
      codificarCampo('58', 'BR'),
      codificarCampo('59', 'Loja Exemplo'),
      codificarCampo('60', 'Recife'),
    );
    expect(codigoDoErro(() => lerPix(payload))).toBe('NAO_E_PIX');
  });

  it('rejeita template Pix sem chave e sem URL', () => {
    const payload = montar(
      codificarCampo('00', '01'),
      codificarCampo('26', codificarCampo('00', 'br.gov.bcb.pix')),
      codificarCampo('52', '0000'),
      codificarCampo('53', '986'),
      codificarCampo('58', 'BR'),
      codificarCampo('59', 'Loja Exemplo'),
      codificarCampo('60', 'Recife'),
    );
    expect(codigoDoErro(() => lerPix(payload))).toBe('CAMPO_OBRIGATORIO_AUSENTE');
  });

  it('rejeita payload sem nome do recebedor (59)', () => {
    const payload = montar(
      codificarCampo('00', '01'),
      codificarCampo('26', codificarCampo('00', 'br.gov.bcb.pix') + codificarCampo('01', 'teste@exemplo.com.br')),
      codificarCampo('52', '0000'),
      codificarCampo('53', '986'),
      codificarCampo('58', 'BR'),
      codificarCampo('60', 'Recife'),
    );
    expect(() => lerPix(payload)).toThrowError(/59/);
  });

  it('rejeita campo repetido e valor não numérico', () => {
    const base = [
      codificarCampo('00', '01'),
      codificarCampo('26', codificarCampo('00', 'br.gov.bcb.pix') + codificarCampo('01', 'teste@exemplo.com.br')),
      codificarCampo('52', '0000'),
      codificarCampo('53', '986'),
    ];
    const fim = [codificarCampo('58', 'BR'), codificarCampo('59', 'Loja'), codificarCampo('60', 'Recife')];
    expect(codigoDoErro(() => lerPix(montar(...base, ...fim, codificarCampo('59', 'Outra'))))).toBe(
      'FORMATO_INVALIDO',
    );
    expect(codigoDoErro(() => lerPix(montar(...base, codificarCampo('54', '10,50'), ...fim)))).toBe(
      'VALOR_INVALIDO',
    );
  });
});

describe('crcConfere', () => {
  it('confere apenas o CRC', () => {
    expect(crcConfere(ESTATICO_OFICIAL)).toBe(true);
    expect(crcConfere(DINAMICO_OFICIAL)).toBe(true);
    expect(crcConfere(comCrc(ESTATICO_OFICIAL, 'FFFF'))).toBe(false);
    expect(crcConfere('texto qualquer')).toBe(false);
  });
});
