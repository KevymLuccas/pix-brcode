import { describe, expect, it } from 'vitest';
import { codificarCampo, decodificarTlv, PixErro } from '../src/index.js';

describe('codificarCampo', () => {
  it('codifica ID + tamanho com 2 dígitos + valor', () => {
    expect(codificarCampo('58', 'BR')).toBe('5802BR');
    expect(codificarCampo('00', '01')).toBe('000201');
  });

  it('preenche tamanhos menores que 10 com zero à esquerda', () => {
    expect(codificarCampo('05', '***')).toBe('0503***');
    expect(codificarCampo('60', 'BRASILIA')).toBe('6008BRASILIA');
  });

  it('aceita exatamente 99 caracteres e rejeita 100', () => {
    expect(codificarCampo('26', 'x'.repeat(99))).toBe('2699' + 'x'.repeat(99));
    expect(() => codificarCampo('26', 'x'.repeat(100))).toThrowError(/99/);
  });

  it('rejeita ID inválido e valor vazio', () => {
    expect(() => codificarCampo('5', 'BR')).toThrow(PixErro);
    expect(() => codificarCampo('ab', 'BR')).toThrow(PixErro);
    expect(() => codificarCampo('59', '')).toThrow(PixErro);
  });
});

describe('decodificarTlv', () => {
  it('decodifica uma sequência de campos', () => {
    expect(decodificarTlv('0002015802BR0503***')).toEqual([
      { id: '00', valor: '01' },
      { id: '58', valor: 'BR' },
      { id: '05', valor: '***' },
    ]);
  });

  it('é o inverso de codificarCampo', () => {
    const texto = codificarCampo('00', 'br.gov.bcb.pix') + codificarCampo('01', 'teste@exemplo.com.br');
    const campos = decodificarTlv(texto);
    expect(campos.map((c) => codificarCampo(c.id, c.valor)).join('')).toBe(texto);
  });

  it('devolve lista vazia para texto vazio', () => {
    expect(decodificarTlv('')).toEqual([]);
  });

  it('rejeita tamanho maior que o restante do texto', () => {
    expect(() => decodificarTlv('5910Loja')).toThrowError(/declara 10/);
  });

  it('rejeita cabeçalho não numérico ou truncado', () => {
    expect(() => decodificarTlv('AB02BR')).toThrow(PixErro);
    expect(() => decodificarTlv('5802BR58')).toThrow(PixErro);
  });
});
