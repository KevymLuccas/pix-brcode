const encoder = new TextEncoder();

/**
 * CRC-16/CCITT-FALSE (polinômio 0x1021, valor inicial 0xFFFF, sem reflexão, sem XOR final),
 * o algoritmo exigido pelo campo 63 do BR Code. O texto é processado como bytes UTF-8.
 *
 * @returns o CRC como número (0 a 0xFFFF).
 */
export function crc16Numero(texto: string): number {
  let crc = 0xffff;
  for (const byte of encoder.encode(texto)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

/**
 * Calcula o CRC-16/CCITT-FALSE e devolve 4 dígitos hexadecimais maiúsculos, como no BR Code.
 *
 * @example crc16('123456789') // '29B1'
 */
export function crc16(texto: string): string {
  return crc16Numero(texto).toString(16).toUpperCase().padStart(4, '0');
}
