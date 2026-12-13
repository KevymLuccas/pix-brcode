import { describe, expect, it } from 'vitest';
import {
  cnpjValido,
  cpfValido,
  detectarTipoChave,
  normalizarChave,
  PixErro,
} from '../src/index.js';

// Documentos fictícios usados em exemplos públicos (dígitos verificadores válidos).
const CPF = '12345678909';
const CNPJ = '11222333000181';
const CNPJ_ALFANUMERICO = '12ABC34501DE35';
const EVP = '123e4567-e12b-12d1-a456-426655440000';

describe('cpfValido / cnpjValido', () => {
  it('valida dígitos verificadores do CPF', () => {
    expect(cpfValido(CPF)).toBe(true);
    expect(cpfValido('12345678900')).toBe(false);
    expect(cpfValido('11111111111')).toBe(false);
    expect(cpfValido('1234567890')).toBe(false);
  });

  it('valida dígitos verificadores do CNPJ numérico', () => {
    expect(cnpjValido(CNPJ)).toBe(true);
    expect(cnpjValido('11222333000182')).toBe(false);
    expect(cnpjValido('00000000000000')).toBe(false);
  });

  it('valida o CNPJ alfanumérico (exemplo do Manual de Iniciação do Pix)', () => {
    expect(cnpjValido(CNPJ_ALFANUMERICO)).toBe(true);
    expect(cnpjValido(CNPJ_ALFANUMERICO.toLowerCase())).toBe(true);
    expect(cnpjValido('12ABC34501DE36')).toBe(false);
  });
});

describe('normalizarChave', () => {
  it('CPF: remove pontuação', () => {
    expect(normalizarChave('123.456.789-09')).toEqual({ tipo: 'cpf', chave: CPF });
    expect(normalizarChave(CPF)).toEqual({ tipo: 'cpf', chave: CPF });
  });

  it('CPF formatado com dígito errado é rejeitado (não vira telefone)', () => {
    expect(() => normalizarChave('123.456.789-00')).toThrowError(/CPF inválido/);
  });

  it('CNPJ: remove pontuação', () => {
    expect(normalizarChave('11.222.333/0001-81')).toEqual({ tipo: 'cnpj', chave: CNPJ });
  });

  it('CNPJ alfanumérico: remove pontuação e converte para maiúsculas', () => {
    expect(normalizarChave('12.abc.345/01de-35')).toEqual({
      tipo: 'cnpj',
      chave: CNPJ_ALFANUMERICO,
    });
  });

  it('CNPJ com dígito errado é rejeitado', () => {
    expect(() => normalizarChave('11.222.333/0001-82')).toThrowError(/CNPJ inválido/);
  });

  it('e-mail: apara espaços e converte para minúsculas', () => {
    expect(normalizarChave('  Teste@Exemplo.COM.br ')).toEqual({
      tipo: 'email',
      chave: 'teste@exemplo.com.br',
    });
  });

  it('e-mail inválido ou acima de 77 caracteres é rejeitado', () => {
    expect(() => normalizarChave('teste@@exemplo.com')).toThrow(PixErro);
    expect(() => normalizarChave('teste exemplo@exemplo.com')).toThrow(PixErro);
    const longo = 'a'.repeat(66) + '@exemplo.com'; // 78 caracteres
    expect(() => normalizarChave(longo)).toThrowError(/77/);
  });

  it('telefone: aceita +55 e formatos com parênteses, espaço e hífen', () => {
    const esperado = { tipo: 'telefone', chave: '+5511912345678' };
    expect(normalizarChave('+5511912345678')).toEqual(esperado);
    expect(normalizarChave('+55 (11) 91234-5678')).toEqual(esperado);
    expect(normalizarChave('(11) 91234-5678')).toEqual(esperado);
    expect(normalizarChave('11 91234-5678')).toEqual(esperado);
    expect(normalizarChave('5511912345678')).toEqual(esperado);
  });

  it('telefone: rejeita fixo, DDD inválido e outros países', () => {
    expect(() => normalizarChave('+551133334444')).toThrowError(/Telefone/);
    expect(() => normalizarChave('+5501912345678')).toThrowError(/Telefone/);
    expect(() => normalizarChave('+14155552671')).toThrowError(/Telefone/);
  });

  it('chave aleatória (EVP): aceita UUID e converte para minúsculas', () => {
    expect(normalizarChave(EVP.toUpperCase())).toEqual({ tipo: 'aleatoria', chave: EVP });
  });

  it('respeita o tipo forçado', () => {
    // 11 dígitos que também são CPF válido: forçando telefone, vira +55...
    expect(normalizarChave('11912345678', 'telefone').chave).toBe('+5511912345678');
    expect(() => normalizarChave(CPF, 'email')).toThrow(PixErro);
    expect(() => normalizarChave(CPF, 'xyz' as never)).toThrowError(/desconhecido/);
  });

  it('rejeita chave vazia ou irreconhecível', () => {
    expect(() => normalizarChave('')).toThrowError(/obrigatória/);
    expect(() => normalizarChave('   ')).toThrow(PixErro);
    expect(() => normalizarChave('loja-exemplo')).toThrowError(/não reconhecida/);
    expect(() => normalizarChave(undefined as unknown as string)).toThrow(PixErro);
  });

  it('o erro tem o código CHAVE_INVALIDA', () => {
    try {
      normalizarChave('nada');
      expect.unreachable();
    } catch (erro) {
      expect(erro).toBeInstanceOf(PixErro);
      expect((erro as PixErro).codigo).toBe('CHAVE_INVALIDA');
    }
  });
});

describe('detectarTipoChave', () => {
  it('identifica cada tipo de chave', () => {
    expect(detectarTipoChave(CPF)).toBe('cpf');
    expect(detectarTipoChave(CNPJ)).toBe('cnpj');
    expect(detectarTipoChave(CNPJ_ALFANUMERICO)).toBe('cnpj');
    expect(detectarTipoChave('teste@exemplo.com.br')).toBe('email');
    expect(detectarTipoChave('+5511912345678')).toBe('telefone');
    expect(detectarTipoChave(EVP)).toBe('aleatoria');
  });

  it('devolve undefined em vez de lançar erro', () => {
    expect(detectarTipoChave('abc')).toBeUndefined();
    expect(detectarTipoChave('12345678900')).toBeUndefined();
  });
});
