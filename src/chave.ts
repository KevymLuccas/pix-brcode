import { PixErro } from './erros.js';

/** Tipos de chave Pix aceitos pelo DICT. */
export type TipoChave = 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria';

/** Chave Pix já normalizada no formato exigido no BR Code. */
export interface ChaveNormalizada {
  tipo: TipoChave;
  chave: string;
}

const RE_EMAIL =
  /^[a-z0-9.!#$&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const RE_TELEFONE_BR = /^\+55[1-9]{2}9\d{8}$/;
const RE_CPF_FORMATADO = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/;
const TAMANHO_MAXIMO_EMAIL = 77;

/** Valida os dígitos verificadores de um CPF (11 dígitos, sem pontuação). */
export function cpfValido(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digitos = [...cpf].map(Number);
  for (const tamanho of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) soma += digitos[i]! * (tamanho + 1 - i);
    const resto = (soma * 10) % 11;
    if ((resto === 10 ? 0 : resto) !== digitos[tamanho]) return false;
  }
  return true;
}

/**
 * Valida os dígitos verificadores de um CNPJ (14 caracteres, sem pontuação).
 * Aceita também o CNPJ alfanumérico: 12 caracteres `0-9`/`A-Z` seguidos de 2 dígitos verificadores.
 */
export function cnpjValido(cnpj: string): boolean {
  const valor = cnpj.toUpperCase();
  if (!/^[0-9A-Z]{12}\d{2}$/.test(valor) || /^(\d)\1{13}$/.test(valor)) return false;
  const numeros = [...valor].map((c) => c.charCodeAt(0) - 48);
  for (const tamanho of [12, 13]) {
    let soma = 0;
    let peso = tamanho - 7;
    for (let i = 0; i < tamanho; i++) {
      soma += numeros[i]! * peso;
      peso = peso === 2 ? 9 : peso - 1;
    }
    const resto = soma % 11;
    if ((resto < 2 ? 0 : 11 - resto) !== numeros[tamanho]) return false;
  }
  return true;
}

function normalizarCpf(bruto: string): string {
  const cpf = bruto.replace(/[\s.-]/g, '');
  if (!cpfValido(cpf)) throw new PixErro('CHAVE_INVALIDA', `CPF inválido: "${bruto}"`);
  return cpf;
}

function normalizarCnpj(bruto: string): string {
  const cnpj = bruto.replace(/[\s./-]/g, '').toUpperCase();
  if (!cnpjValido(cnpj)) throw new PixErro('CHAVE_INVALIDA', `CNPJ inválido: "${bruto}"`);
  return cnpj;
}

function normalizarEmail(bruto: string): string {
  const email = bruto.trim().toLowerCase();
  if (email.length > TAMANHO_MAXIMO_EMAIL) {
    throw new PixErro(
      'CHAVE_INVALIDA',
      `E-mail com ${email.length} caracteres; o máximo para chave Pix é ${TAMANHO_MAXIMO_EMAIL}`,
    );
  }
  if (!RE_EMAIL.test(email)) throw new PixErro('CHAVE_INVALIDA', `E-mail inválido: "${bruto}"`);
  return email;
}

function normalizarTelefone(bruto: string): string {
  let digitos = bruto.replace(/[\s().-]/g, '');
  if (digitos.startsWith('+')) digitos = digitos.slice(1);
  else if (digitos.length === 11) digitos = '55' + digitos;
  const telefone = '+' + digitos;
  if (!RE_TELEFONE_BR.test(telefone)) {
    throw new PixErro(
      'CHAVE_INVALIDA',
      `Telefone inválido: "${bruto}" (use celular brasileiro no formato +55DDD9XXXXXXXX)`,
    );
  }
  return telefone;
}

function normalizarAleatoria(bruto: string): string {
  const uuid = bruto.trim().toLowerCase();
  if (!RE_UUID.test(uuid)) {
    throw new PixErro('CHAVE_INVALIDA', `Chave aleatória inválida: "${bruto}" (esperado um UUID)`);
  }
  return uuid;
}

const NORMALIZADORES: Record<TipoChave, (bruto: string) => string> = {
  cpf: normalizarCpf,
  cnpj: normalizarCnpj,
  email: normalizarEmail,
  telefone: normalizarTelefone,
  aleatoria: normalizarAleatoria,
};

function inferirTipo(chave: string): TipoChave | undefined {
  if (chave.includes('@')) return 'email';
  if (RE_UUID.test(chave.toLowerCase())) return 'aleatoria';
  if (chave.startsWith('+') || chave.includes('(')) return 'telefone';
  const compacta = chave.replace(/[\s./-]/g, '');
  if (/^[0-9A-Za-z]{12}\d{2}$/.test(compacta) && cnpjValido(compacta)) return 'cnpj';
  if (/^\d{11}$/.test(compacta)) {
    if (cpfValido(compacta)) return 'cpf';
    if (RE_CPF_FORMATADO.test(chave)) return 'cpf';
    if (RE_TELEFONE_BR.test('+55' + compacta)) return 'telefone';
    return 'cpf';
  }
  if (/^55\d{11}$/.test(compacta) && RE_TELEFONE_BR.test('+' + compacta)) return 'telefone';
  if (/^[0-9A-Za-z]{12}\d{2}$/.test(compacta)) return 'cnpj';
  return undefined;
}

/**
 * Identifica o tipo de uma chave Pix sem lançar erro.
 * Devolve `undefined` se a chave não for válida em nenhum dos formatos.
 *
 * Regras para números ambíguos: 11 dígitos que formam um CPF válido são CPF; caso contrário,
 * se tiverem o formato de celular (DDD + 9 + 8 dígitos) são tratados como telefone.
 * Para evitar ambiguidade, informe o telefone com `+55`.
 */
export function detectarTipoChave(chave: string): TipoChave | undefined {
  try {
    return normalizarChave(chave).tipo;
  } catch {
    return undefined;
  }
}

/**
 * Valida e normaliza uma chave Pix para o formato do DICT:
 * CPF/CNPJ só com dígitos (CNPJ alfanumérico em maiúsculas), e-mail em minúsculas,
 * telefone como `+55DDDNÚMERO` e chave aleatória (EVP) como UUID em minúsculas.
 *
 * @param tipo força um tipo específico em vez de detectar automaticamente.
 * @throws {PixErro} com código `CHAVE_INVALIDA`.
 */
export function normalizarChave(chave: string, tipo?: TipoChave): ChaveNormalizada {
  if (typeof chave !== 'string' || chave.trim() === '') {
    throw new PixErro('CHAVE_INVALIDA', 'A chave Pix é obrigatória');
  }
  const bruto = chave.trim();
  if (tipo !== undefined && !(tipo in NORMALIZADORES)) {
    throw new PixErro('CHAVE_INVALIDA', `Tipo de chave desconhecido: "${String(tipo)}"`);
  }
  const tipoFinal = tipo ?? inferirTipo(bruto);
  if (!tipoFinal) {
    throw new PixErro(
      'CHAVE_INVALIDA',
      `Chave Pix não reconhecida: "${bruto}" (use CPF, CNPJ, e-mail, telefone +55 ou chave aleatória)`,
    );
  }
  return { tipo: tipoFinal, chave: NORMALIZADORES[tipoFinal](bruto) };
}
