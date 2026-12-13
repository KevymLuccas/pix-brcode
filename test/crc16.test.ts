import { describe, expect, it } from 'vitest';
import { crc16, crc16Numero } from '../src/index.js';
import { DINAMICO_OFICIAL, ESTATICO_OFICIAL, MULTIARRANJO_OFICIAL } from './vetores.js';

describe('crc16 (CRC-16/CCITT-FALSE)', () => {
  it('produz o valor de verificação padrão 0x29B1 para "123456789"', () => {
    expect(crc16Numero('123456789')).toBe(0x29b1);
    expect(crc16('123456789')).toBe('29B1');
  });

  it('devolve 0xFFFF (valor inicial) para texto vazio', () => {
    expect(crc16('')).toBe('FFFF');
  });

  it('sempre devolve 4 dígitos hexadecimais maiúsculos, com zeros à esquerda', () => {
    for (const texto of ['A', 'pix', '0002010', 'abc123', 'Loja Exemplo']) {
      expect(crc16(texto)).toMatch(/^[0-9A-F]{4}$/);
    }
    // Procura um texto cujo CRC comece com zero para garantir o preenchimento.
    let achou = false;
    for (let i = 0; i < 5000 && !achou; i++) {
      if (crc16Numero(String(i)) < 0x1000) {
        expect(crc16(String(i))).toMatch(/^0[0-9A-F]{3}$/);
        achou = true;
      }
    }
    expect(achou).toBe(true);
  });

  it('confere o CRC 1D3D do exemplo estático oficial (incluindo "6304" no cálculo)', () => {
    expect(crc16(ESTATICO_OFICIAL.slice(0, -4))).toBe('1D3D');
  });

  it('confere o CRC 64E4 do exemplo dinâmico oficial', () => {
    expect(crc16(DINAMICO_OFICIAL.slice(0, -4))).toBe('64E4');
  });

  it('confere o CRC AD38 do exemplo com múltiplos arranjos do Manual do BR Code', () => {
    expect(crc16(MULTIARRANJO_OFICIAL.slice(0, -4))).toBe('AD38');
  });

  it('calcula sobre bytes UTF-8 (caracteres acentuados mudam o resultado)', () => {
    expect(crc16('Sao Paulo')).not.toBe(crc16('São Paulo'));
  });
});
