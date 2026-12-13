import { describe, expect, it } from 'vitest';
import { limparTexto, removerAcentos } from '../src/index.js';

describe('removerAcentos', () => {
  it('remove acentos, til e cedilha', () => {
    expect(removerAcentos('São João')).toBe('Sao Joao');
    expect(removerAcentos('Açaí Pão de Mel')).toBe('Acai Pao de Mel');
    expect(removerAcentos('ÁÉÍÓÚ àèìòù âêô ãõ ü ç')).toBe('AEIOU aeiou aeo ao u c');
  });

  it('mantém texto sem acentos intacto', () => {
    expect(removerAcentos('Loja Exemplo 123')).toBe('Loja Exemplo 123');
  });
});

describe('limparTexto', () => {
  it('junta espaços repetidos e apara as pontas', () => {
    expect(limparTexto('  Loja    Exemplo  ')).toBe('Loja Exemplo');
  });

  it('troca caracteres fora do ASCII imprimível por espaço', () => {
    expect(limparTexto('Loja\tExemplo\n')).toBe('Loja Exemplo');
    expect(limparTexto('Café ☕ Exemplo')).toBe('Cafe Exemplo');
  });
});
