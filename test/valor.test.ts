import { describe, expect, it } from 'vitest';
import { formatarValor, PixErro } from '../src/index.js';

describe('formatarValor', () => {
  it('formata números com exatamente 2 casas decimais', () => {
    expect(formatarValor(10)).toBe('10.00');
    expect(formatarValor(10.5)).toBe('10.50');
    expect(formatarValor(1234.56)).toBe('1234.56');
  });

  it('aceita o menor valor possível, 0.01', () => {
    expect(formatarValor(0.01)).toBe('0.01');
    expect(formatarValor('0,01')).toBe('0.01');
  });

  it('não sofre com imprecisão de ponto flutuante', () => {
    expect(formatarValor(0.1 + 0.2)).toBe('0.30');
    expect(formatarValor(1.15)).toBe('1.15');
    expect(formatarValor(19.99)).toBe('19.99');
  });

  it('aceita texto no formato brasileiro e internacional', () => {
    expect(formatarValor('10.50')).toBe('10.50');
    expect(formatarValor('10,5')).toBe('10.50');
    expect(formatarValor('1.234,56')).toBe('1234.56');
    expect(formatarValor('R$ 1.234.567,89')).toBe('1234567.89');
    expect(formatarValor(' 7 ')).toBe('7.00');
  });

  it('aceita valores grandes até o limite de 13 caracteres', () => {
    expect(formatarValor(1_000_000)).toBe('1000000.00');
    expect(formatarValor('9999999999.99')).toBe('9999999999.99');
    expect(formatarValor(9_999_999_999.99)).toBe('9999999999.99');
  });

  it('aceita números grandes cujo produto por 100 sofre arredondamento binário', () => {
    // Regressão: 1307105529.13 * 100 = 130710552912.99998 em ponto flutuante.
    expect(formatarValor(1307105529.13)).toBe('1307105529.13');
    expect(formatarValor(8765432109.87)).toBe('8765432109.87');
  });

  it('rejeita valores acima do limite', () => {
    expect(() => formatarValor('10000000000.00')).toThrowError(/máximo/);
    expect(() => formatarValor(1e12)).toThrow(PixErro);
  });

  it('rejeita zero e negativos', () => {
    expect(() => formatarValor(0)).toThrowError(/maior que zero/);
    expect(() => formatarValor('0,00')).toThrowError(/maior que zero/);
    expect(() => formatarValor(-5)).toThrow(PixErro);
    expect(() => formatarValor('-5')).toThrow(PixErro);
  });

  it('rejeita mais de 2 casas decimais', () => {
    expect(() => formatarValor(10.555)).toThrowError(/2 casas/);
    expect(() => formatarValor(1.005)).toThrowError(/2 casas/);
    expect(() => formatarValor(9999999999.995)).toThrowError(/2 casas/);
    expect(() => formatarValor('10.555')).toThrow(PixErro);
  });

  it('rejeita texto não numérico, NaN e Infinity', () => {
    for (const ruim of ['abc', '10.5.5', '', '1e3']) {
      expect(() => formatarValor(ruim)).toThrow(PixErro);
    }
    expect(() => formatarValor(Number.NaN)).toThrow(PixErro);
    expect(() => formatarValor(Number.POSITIVE_INFINITY)).toThrow(PixErro);
  });
});
