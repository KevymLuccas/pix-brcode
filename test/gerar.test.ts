import { describe, expect, it } from 'vitest';
import { crc16, decodificarTlv, gerarPix, lerPix, PixErro, type OpcoesPix } from '../src/index.js';
import { ESTATICO_OFICIAL } from './vetores.js';

const BASE: OpcoesPix = { chave: 'teste@exemplo.com.br', nome: 'Loja Exemplo', cidade: 'Sao Paulo' };

function campo(payload: string, id: string): string | undefined {
  return decodificarTlv(payload).find((c) => c.id === id)?.valor;
}

function erroDe(fn: () => unknown): PixErro {
  try {
    fn();
  } catch (erro) {
    if (erro instanceof PixErro) return erro;
    throw erro;
  }
  throw new Error('nenhum erro lançado');
}

describe('gerarPix', () => {
  it('reproduz exatamente o exemplo estático oficial do Banco Central', () => {
    const payload = gerarPix({
      chave: '123e4567-e12b-12d1-a456-426655440000',
      nome: 'Fulano de Tal',
      cidade: 'BRASILIA',
    });
    expect(payload).toBe(ESTATICO_OFICIAL);
  });

  it('gera os campos na ordem do BR Code, com CRC no final', () => {
    const payload = gerarPix({ ...BASE, valor: 10.5, cep: '01001-000' });
    expect(decodificarTlv(payload).map((c) => c.id)).toEqual([
      '00', '26', '52', '53', '54', '58', '59', '60', '61', '62', '63',
    ]);
    expect(payload.startsWith('000201')).toBe(true);
    expect(payload.slice(-8, -4)).toBe('6304');
    expect(payload.slice(-4)).toBe(crc16(payload.slice(0, -4)));
  });

  it('preenche os campos fixos: MCC 0000, moeda 986, país BR', () => {
    const payload = gerarPix(BASE);
    expect(campo(payload, '52')).toBe('0000');
    expect(campo(payload, '53')).toBe('986');
    expect(campo(payload, '58')).toBe('BR');
  });

  it('monta o template 26 com GUI br.gov.bcb.pix e a chave', () => {
    const template = campo(gerarPix(BASE), '26')!;
    expect(template).toBe('0014br.gov.bcb.pix0120teste@exemplo.com.br');
  });

  it('declara tamanhos TLV corretos em todos os campos', () => {
    const payload = gerarPix({ ...BASE, valor: '1.234,56', txid: 'PEDIDO42', descricao: 'Pedido 42' });
    let reconstruido = '';
    for (const { id, valor } of decodificarTlv(payload)) {
      reconstruido += id + String(valor.length).padStart(2, '0') + valor;
    }
    expect(reconstruido).toBe(payload);
    expect(payload).toContain('54071234.56');
    expect(payload).toContain('62120508PEDIDO42');
  });

  it('omite o campo 54 quando não há valor', () => {
    expect(campo(gerarPix(BASE), '54')).toBeUndefined();
    expect(campo(gerarPix({ ...BASE, valor: '' }), '54')).toBeUndefined();
  });

  it('usa txid *** por padrão e aceita txid alfanumérico de até 25 caracteres', () => {
    expect(campo(gerarPix(BASE), '62')).toBe('0503***');
    const txid = 'A'.repeat(20) + '12345';
    expect(campo(gerarPix({ ...BASE, txid }), '62')).toBe(`0525${txid}`);
  });

  it('rejeita txid com caracteres inválidos ou acima de 25', () => {
    expect(erroDe(() => gerarPix({ ...BASE, txid: 'pedido-42' })).codigo).toBe('TXID_INVALIDO');
    expect(erroDe(() => gerarPix({ ...BASE, txid: 'a'.repeat(26) })).codigo).toBe('TXID_INVALIDO');
    expect(erroDe(() => gerarPix({ ...BASE, txid: '' })).codigo).toBe('TXID_INVALIDO');
  });

  it('remove acentos do nome e da cidade', () => {
    const payload = gerarPix({ ...BASE, nome: 'Padaria Pão & Açúcar', cidade: 'São João' });
    expect(campo(payload, '59')).toBe('Padaria Pao & Acucar');
    expect(campo(payload, '60')).toBe('Sao Joao');
  });

  it('corta o nome em 25 e a cidade em 15 caracteres', () => {
    const payload = gerarPix({
      ...BASE,
      nome: 'Loja Exemplo de Utilidades Domésticas',
      cidade: 'Cidade Exemplo do Norte',
    });
    expect(campo(payload, '59')).toBe('Loja Exemplo de Utilidade');
    expect(campo(payload, '60')).toBe('Cidade Exemplo');
  });

  it('com truncar: false, rejeita textos acima do limite', () => {
    const longo = { ...BASE, nome: 'N'.repeat(26), truncar: false };
    expect(erroDe(() => gerarPix(longo)).codigo).toBe('NOME_INVALIDO');
    expect(erroDe(() => gerarPix({ ...BASE, cidade: 'C'.repeat(16), truncar: false })).codigo).toBe(
      'CIDADE_INVALIDA',
    );
    expect(gerarPix({ ...BASE, nome: 'N'.repeat(25), truncar: false })).toContain('5925' + 'N'.repeat(25));
  });

  it('inclui a descrição no campo 26-02 sem acentos', () => {
    const template = campo(gerarPix({ ...BASE, descricao: 'Pedido nº 42 – Pão' }), '26')!;
    const sub = decodificarTlv(template);
    expect(sub.find((c) => c.id === '02')?.valor).toBe('Pedido n 42 Pao');
  });

  it('corta a descrição para o template 26 nunca passar de 99 caracteres', () => {
    const template = campo(gerarPix({ ...BASE, descricao: 'x'.repeat(200) }), '26')!;
    expect(template.length).toBe(99);
    expect(() => gerarPix({ ...BASE, descricao: 'x'.repeat(200), truncar: false })).toThrowError(
      /cabem no máximo 53/,
    );
  });

  it('ignora descrição vazia', () => {
    expect(gerarPix({ ...BASE, descricao: '   ' })).toBe(gerarPix(BASE));
  });

  it('aceita a chave de e-mail mais longa possível (77 caracteres) sem descrição', () => {
    const email = 'a'.repeat(65) + '@exemplo.com';
    expect(email).toHaveLength(77);
    const template = campo(gerarPix({ ...BASE, chave: email }), '26')!;
    expect(template).toHaveLength(99);
  });

  it('normaliza cada tipo de chave antes de gravar', () => {
    const casos: Array<[string, string]> = [
      ['123.456.789-09', '12345678909'],
      ['11.222.333/0001-81', '11222333000181'],
      ['12.ABC.345/01DE-35', '12ABC34501DE35'],
      ['TESTE@EXEMPLO.COM.BR', 'teste@exemplo.com.br'],
      ['(11) 91234-5678', '+5511912345678'],
      ['123E4567-E12B-12D1-A456-426655440000', '123e4567-e12b-12d1-a456-426655440000'],
    ];
    for (const [entrada, esperada] of casos) {
      expect(lerPix(gerarPix({ ...BASE, chave: entrada })).chave).toBe(esperada);
    }
  });

  it('inclui o campo 01 = 12 quando usoUnico é true', () => {
    const payload = gerarPix({ ...BASE, usoUnico: true });
    expect(payload.startsWith('000201010212')).toBe(true);
    expect(lerPix(payload).usoUnico).toBe(true);
  });

  it('valida o CEP', () => {
    expect(campo(gerarPix({ ...BASE, cep: '01001-000' }), '61')).toBe('01001000');
    expect(erroDe(() => gerarPix({ ...BASE, cep: '1234' })).codigo).toBe('CEP_INVALIDO');
  });

  it('rejeita dados obrigatórios ausentes ou inválidos', () => {
    expect(erroDe(() => gerarPix({ ...BASE, chave: '' })).codigo).toBe('CHAVE_INVALIDA');
    expect(erroDe(() => gerarPix({ ...BASE, nome: '  ' })).codigo).toBe('NOME_INVALIDO');
    expect(erroDe(() => gerarPix({ ...BASE, cidade: '' })).codigo).toBe('CIDADE_INVALIDA');
    expect(erroDe(() => gerarPix({ ...BASE, nome: undefined as never })).codigo).toBe('NOME_INVALIDO');
    expect(erroDe(() => gerarPix({ ...BASE, valor: 0 })).codigo).toBe('VALOR_INVALIDO');
    expect(erroDe(() => gerarPix(null as never)).codigo).toBe('FORMATO_INVALIDO');
  });

  it('é determinístico', () => {
    expect(gerarPix({ ...BASE, valor: 99.9 })).toBe(gerarPix({ ...BASE, valor: '99,90' }));
  });
});
