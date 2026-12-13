/**
 * Validação cruzada com uma implementação independente.
 *
 * `pix-utils` (https://www.npmjs.com/package/pix-utils) é usada apenas como devDependency:
 * centenas de payloads aleatórios (semente fixa, resultados reproduzíveis) são gerados por uma
 * biblioteca e lidos pela outra, nos dois sentidos, conferindo chave, valor, nome, cidade, txid
 * e descrição. Também compara o CRC com uma segunda implementação de CRC16 feita com tabela.
 */
import { createDynamicPix, createStaticPix, parsePix } from 'pix-utils';
import { describe, expect, it } from 'vitest';
import {
  cnpjValido,
  crc16,
  gerarPix,
  lerPix,
  limparTexto,
  normalizarChave,
  validarPix,
} from '../src/index.js';
import { DINAMICO_OFICIAL, ESTATICO_OFICIAL, MULTIARRANJO_OFICIAL } from './vetores.js';

const QUANTIDADE = 600;

// ---------------------------------------------------------------------------------------------
// Gerador pseudoaleatório com semente (mulberry32) para que as falhas sejam reproduzíveis.
function criarAleatorio(semente: number) {
  let estado = semente >>> 0;
  const proximo = () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const inteiro = (min: number, max: number) => min + Math.floor(proximo() * (max - min + 1));
  const escolher = <T>(lista: readonly T[]): T => lista[inteiro(0, lista.length - 1)]!;
  const texto = (alfabeto: string, min: number, max: number) =>
    Array.from({ length: inteiro(min, max) }, () => escolher([...alfabeto])).join('');
  return { proximo, inteiro, escolher, texto };
}
type Aleatorio = ReturnType<typeof criarAleatorio>;

const DIGITOS = '0123456789';
const ALFANUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const HEX = '0123456789abcdef';
const LETRAS_ASCII = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const LETRAS_ACENTUADAS = LETRAS_ASCII + 'áàâãéêíóôõúüçÁÀÂÃÉÊÍÓÔÕÚÜÇ';

function cpfAleatorio(a: Aleatorio): string {
  const base = a.texto(DIGITOS, 9, 9).split('').map(Number);
  for (const tamanho of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) soma += base[i]! * (tamanho + 1 - i);
    const resto = (soma * 10) % 11;
    base.push(resto === 10 ? 0 : resto);
  }
  const cpf = base.join('');
  return /^(\d)\1{10}$/.test(cpf) ? cpfAleatorio(a) : cpf;
}

function cnpjAleatorio(a: Aleatorio, alfanumerico: boolean): string {
  const base = a.texto(alfanumerico ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' : DIGITOS, 12, 12);
  for (let dv1 = 0; dv1 < 10; dv1++) {
    for (let dv2 = 0; dv2 < 10; dv2++) {
      const cnpj = `${base}${dv1}${dv2}`;
      if (cnpjValido(cnpj)) return cnpj;
    }
  }
  return cnpjAleatorio(a, alfanumerico);
}

function chaveAleatoria(a: Aleatorio): string {
  switch (a.inteiro(0, 5)) {
    case 0:
      return cpfAleatorio(a);
    case 1:
      return cnpjAleatorio(a, false);
    case 2:
      return cnpjAleatorio(a, true);
    case 3:
      return `${a.texto('abcdefghijklmnopqrstuvwxyz0123456789._', 1, 20).replace(/^\.|\.$/g, 'x')}@${a.texto('abcdefghijklmnopqrstuvwxyz', 2, 12)}.exemplo.com.br`;
    case 4:
      return `+55${a.inteiro(1, 9)}${a.inteiro(1, 9)}9${a.texto(DIGITOS, 8, 8)}`;
    default:
      return [8, 4, 4, 4, 12].map((n) => a.texto(HEX, n, n)).join('-');
  }
}

function palavras(a: Aleatorio, alfabeto: string, maxPalavras: number): string {
  return Array.from({ length: a.inteiro(1, maxPalavras) }, () => a.texto(alfabeto, 1, 10)).join(' ');
}

function valorAleatorio(a: Aleatorio): number | undefined {
  switch (a.inteiro(0, 4)) {
    case 0:
      return undefined;
    case 1:
      return a.inteiro(1, 99) / 100; // centavos
    case 2:
      return a.inteiro(1, 999_999) / 100; // valores comuns
    case 3:
      return a.inteiro(1, 999_999_999_999) / 100; // até 9999999999.99
    default:
      return a.inteiro(1, 5000); // valores inteiros
  }
}

// ---------------------------------------------------------------------------------------------
// Segunda implementação de CRC16/CCITT-FALSE, em estilo diferente (tabela pré-calculada).
const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n << 8;
  for (let k = 0; k < 8; k++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff;
  return c;
});
function crcPorTabela(texto: string): string {
  let crc = 0xffff;
  for (const byte of Buffer.from(texto, 'utf8')) {
    crc = ((crc << 8) & 0xffff) ^ TABELA_CRC[((crc >> 8) ^ byte) & 0xff]!;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

// ---------------------------------------------------------------------------------------------

describe('validação cruzada com pix-utils', () => {
  it('pix-utils aceita os exemplos oficiais do Banco Central, assim como esta biblioteca', () => {
    for (const payload of [ESTATICO_OFICIAL, DINAMICO_OFICIAL, MULTIARRANJO_OFICIAL]) {
      expect('error' in parsePix(payload)).toBe(false);
      expect(validarPix(payload)).toEqual({ valido: true });
    }
  });

  it(`${QUANTIDADE} payloads gerados por gerarPix são lidos pelo pix-utils com os mesmos dados`, () => {
    const a = criarAleatorio(20260101);
    let concordancias = 0;
    for (let i = 0; i < QUANTIDADE; i++) {
      const chave = chaveAleatoria(a);
      const nome = palavras(a, LETRAS_ACENTUADAS, 5);
      const cidade = palavras(a, LETRAS_ACENTUADAS, 3);
      const valor = valorAleatorio(a);
      const txid = a.proximo() < 0.5 ? undefined : a.texto(ALFANUM, 1, 25);
      const descricao = a.proximo() < 0.5 ? undefined : palavras(a, LETRAS_ASCII + DIGITOS, 6);

      const payload = gerarPix({ chave, nome, cidade, valor, txid, descricao });
      const nosso = lerPix(payload);
      const deles = parsePix(payload);

      const contexto = `payload #${i}: ${payload}`;
      expect('error' in deles, contexto).toBe(false);
      if ('error' in deles || deles.type !== 'STATIC') throw new Error(`não estático: ${contexto}`);

      expect(deles.pixKey, contexto).toBe(normalizarChave(chave).chave);
      expect(deles.pixKey, contexto).toBe(nosso.chave);
      expect(deles.merchantName, contexto).toBe(nosso.nome);
      expect(deles.merchantName, contexto).toBe(limparTexto(nome).slice(0, 25).trimEnd());
      expect(deles.merchantCity, contexto).toBe(nosso.cidade);
      expect(deles.merchantCity, contexto).toBe(limparTexto(cidade).slice(0, 15).trimEnd());
      expect(deles.txid, contexto).toBe(txid ?? '***');
      expect(deles.infoAdicional, contexto).toBe(nosso.descricao);
      if (valor === undefined) {
        expect(nosso.valor, contexto).toBeUndefined();
        expect(deles.transactionAmount ?? 0, contexto).toBe(0);
      } else {
        expect(nosso.valor, contexto).toBe(valor);
        expect(deles.transactionAmount, contexto).toBe(valor);
      }
      // pix-utils reconstrói o payload em maiúsculas; o resultado deve continuar válido aqui.
      // (os tipos de parsePix omitem toBRCode, mas o objeto devolvido o possui)
      const reconstruido = lerPix((deles as unknown as { toBRCode(): string }).toBRCode());
      expect(reconstruido.chave, contexto).toBe(nosso.chave);
      expect(reconstruido.nome, contexto).toBe(nosso.nome.toUpperCase());
      expect(reconstruido.valor, contexto).toBe(nosso.valor);
      concordancias++;
    }
    expect(concordancias).toBe(QUANTIDADE);
  });

  it(`${QUANTIDADE} payloads gerados pelo pix-utils são validados e lidos por lerPix`, () => {
    const a = criarAleatorio(4242);
    let concordancias = 0;
    for (let i = 0; i < QUANTIDADE; i++) {
      const pixKey = normalizarChave(chaveAleatoria(a)).chave;
      const merchantName = palavras(a, LETRAS_ASCII, 3).slice(0, 25).trim();
      const merchantCity = palavras(a, LETRAS_ASCII, 2).slice(0, 15).trim();
      const valor = valorAleatorio(a);
      const txid = a.proximo() < 0.5 ? undefined : a.texto(ALFANUM, 1, 25);
      // O template 26 tem no máximo 99 caracteres: GUI (18) + chave (4 + n) + descrição (4 + d).
      const espaco = 99 - 18 - (4 + pixKey.length) - 4;
      const infoAdicional =
        a.proximo() < 0.5 ? undefined : palavras(a, LETRAS_ASCII, 4).slice(0, espaco).trim() || undefined;
      const criado = createStaticPix({
        merchantName,
        merchantCity,
        pixKey,
        transactionAmount: valor ?? 0,
        ...(txid ? { txid } : {}),
        ...(infoAdicional ? { infoAdicional } : {}),
      });
      if ('error' in criado) throw new Error(`pix-utils recusou #${i}: ${criado.message}`);
      const payload = criado.toBRCode();
      const contexto = `payload #${i}: ${payload}`;

      expect(validarPix(payload), contexto).toEqual({ valido: true });
      expect(crcPorTabela(payload.slice(0, -4)), contexto).toBe(payload.slice(-4));
      const nosso = lerPix(payload);
      expect(nosso.tipo).toBe('estatico');
      expect(nosso.chave, contexto).toBe(pixKey);
      expect(nosso.tipoChave, contexto).toBe(normalizarChave(pixKey).tipo);
      expect(nosso.nome, contexto).toBe(merchantName.toUpperCase());
      expect(nosso.cidade, contexto).toBe(merchantCity.toUpperCase());
      expect(nosso.valor, contexto).toBe(valor);
      expect(nosso.txid, contexto).toBe(txid ?? '***');
      expect(nosso.descricao, contexto).toBe(infoAdicional);
      expect(nosso.usoUnico, contexto).toBe(false);
      concordancias++;
    }
    expect(concordancias).toBe(QUANTIDADE);
  });

  it('payloads dinâmicos do pix-utils são lidos com a URL correta', () => {
    const a = criarAleatorio(77);
    for (let i = 0; i < 100; i++) {
      const url = `pix.exemplo.com.br/qr/v2/${a.texto(HEX, 32, 32)}`;
      const oneTime = a.proximo() < 0.5;
      const criado = createDynamicPix({
        merchantName: palavras(a, LETRAS_ASCII, 2).slice(0, 25).trim(),
        merchantCity: palavras(a, LETRAS_ASCII, 2).slice(0, 15).trim(),
        url,
        oneTime,
      });
      if ('error' in criado) throw new Error(criado.message);
      const dados = lerPix(criado.toBRCode());
      expect(dados).toMatchObject({ tipo: 'dinamico', url, usoUnico: oneTime });
      expect(dados.chave).toBeUndefined();
    }
  });

  it('as duas bibliotecas recusam os mesmos payloads adulterados (1 caractere trocado)', () => {
    const a = criarAleatorio(99);
    let recusadosPelasDuas = 0;
    for (let i = 0; i < QUANTIDADE; i++) {
      const payload = gerarPix({
        chave: chaveAleatoria(a),
        nome: palavras(a, LETRAS_ASCII, 3),
        cidade: palavras(a, LETRAS_ASCII, 2),
        valor: valorAleatorio(a),
      });
      const pos = a.inteiro(0, payload.length - 5); // qualquer posição antes do CRC
      const original = payload[pos]!;
      let novo = original;
      while (novo === original) novo = a.escolher([...ALFANUM]);
      const adulterado = payload.slice(0, pos) + novo + payload.slice(pos + 1);

      expect(validarPix(adulterado).valido, adulterado).toBe(false);
      expect('error' in parsePix(adulterado), adulterado).toBe(true);
      recusadosPelasDuas++;
    }
    expect(recusadosPelasDuas).toBe(QUANTIDADE);
  });
});

describe('CRC16 contra uma segunda implementação (tabela)', () => {
  it('a implementação por tabela também produz 29B1 para "123456789"', () => {
    expect(crcPorTabela('123456789')).toBe('29B1');
  });

  it('as duas implementações concordam em 2000 textos aleatórios', () => {
    const a = criarAleatorio(1234);
    for (let i = 0; i < 2000; i++) {
      const texto = a.texto(LETRAS_ACENTUADAS + DIGITOS + ' .*-@', 0, 300);
      expect(crc16(texto), texto).toBe(crcPorTabela(texto));
    }
  });
});
