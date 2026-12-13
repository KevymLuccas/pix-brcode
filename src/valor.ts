import { PixErro } from './erros.js';

/** Maior valor que cabe nos 13 caracteres do campo 54 (`9999999999.99`). */
export const VALOR_MAXIMO = 9_999_999_999.99;

function emCentavos(entrada: number | string): number {
  let valor = entrada;
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) {
      throw new PixErro('VALOR_INVALIDO', `Valor inválido: ${valor}`);
    }
    if (valor < 0) return -1;
    if (valor >= 1e15) return Number.MAX_SAFE_INTEGER;
    // Aceita o número se ele estiver a poucos ULPs de um valor com 2 casas
    // (ex.: 0.1 + 0.2), sem aceitar frações reais de centavo (ex.: 10.555).
    const fixo = valor.toFixed(2);
    const tolerancia = Number.EPSILON * Math.max(1, valor) * 4;
    if (Math.abs(Number(fixo) - valor) > tolerancia) {
      throw new PixErro('VALOR_INVALIDO', `O valor ${valor} tem mais de 2 casas decimais`);
    }
    valor = fixo;
  }
  if (typeof valor !== 'string') {
    throw new PixErro('VALOR_INVALIDO', 'O valor deve ser número ou texto');
  }
  let texto = valor.trim().replace(/^R\$\s*/i, '');
  if (texto.includes(',')) {
    // Formato brasileiro: "1.234,56" → "1234.56"
    texto = texto.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  }
  const partes = /^(\d+)(?:\.(\d{1,2}))?$/.exec(texto);
  if (!partes) {
    throw new PixErro(
      'VALOR_INVALIDO',
      `Valor inválido: "${valor}" (use por exemplo 10.50, "10,50" ou "1.234,56", com até 2 casas decimais)`,
    );
  }
  const inteiro = Number(partes[1]);
  const decimais = Number((partes[2] ?? '').padEnd(2, '0'));
  return inteiro * 100 + decimais;
}

/**
 * Converte o valor para o formato do campo 54: ponto decimal e exatamente 2 casas (`"10.50"`).
 * Aceita número (`10.5`) ou texto (`"10.50"`, `"10,50"`, `"R$ 1.234,56"`).
 *
 * @throws {PixErro} com código `VALOR_INVALIDO` se o valor for zero, negativo, tiver mais de
 * 2 casas decimais ou não couber em 13 caracteres.
 */
export function formatarValor(valor: number | string): string {
  const centavos = emCentavos(valor);
  if (centavos <= 0) {
    throw new PixErro('VALOR_INVALIDO', 'O valor deve ser maior que zero');
  }
  if (centavos > Math.round(VALOR_MAXIMO * 100)) {
    throw new PixErro(
      'VALOR_INVALIDO',
      'O valor excede o máximo do BR Code (13 caracteres: 9999999999.99)',
    );
  }
  const inteiro = Math.floor(centavos / 100);
  const resto = String(centavos % 100).padStart(2, '0');
  return `${inteiro}.${resto}`;
}
