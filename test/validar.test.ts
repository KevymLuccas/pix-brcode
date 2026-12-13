import { describe, expect, it } from 'vitest';
import { gerarPix, validarPix } from '../src/index.js';
import { comCrc, DINAMICO_OFICIAL, ESTATICO_OFICIAL } from './vetores.js';

describe('validarPix', () => {
  it('aprova payloads válidos (oficiais e gerados)', () => {
    expect(validarPix(ESTATICO_OFICIAL)).toEqual({ valido: true });
    expect(validarPix(DINAMICO_OFICIAL)).toEqual({ valido: true });
    const gerado = gerarPix({ chave: '12345678909', nome: 'Loja Exemplo', cidade: 'Natal', valor: 5 });
    expect(validarPix(gerado)).toEqual({ valido: true });
  });

  it('reprova com código e motivo legível, sem lançar erro', () => {
    const resultado = validarPix(comCrc(ESTATICO_OFICIAL, 'ABCD'));
    expect(resultado.valido).toBe(false);
    if (!resultado.valido) {
      expect(resultado.codigo).toBe('CRC_INVALIDO');
      expect(resultado.motivo).toMatch(/CRC inválido/);
    }
  });

  it('nunca lança erro, mesmo com entradas absurdas', () => {
    for (const entrada of ['', 'abc', '6304', '0002016304ABCD', undefined, null, 42, {}]) {
      const resultado = validarPix(entrada as never);
      expect(resultado.valido).toBe(false);
    }
  });
});
