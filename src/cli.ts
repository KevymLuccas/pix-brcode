import type { TipoChave } from './chave.js';
import { PixErro } from './erros.js';
import { gerarPix, type OpcoesPix } from './gerar.js';
import { lerPix, type DadosPix } from './ler.js';
import { validarPix } from './validar.js';
import { VERSAO } from './versao.js';

/** Saídas usadas pela CLI (injetáveis para testes). */
export interface SaidaCli {
  saida: (texto: string) => void;
  erro: (texto: string) => void;
}

const AJUDA = `pix-brcode ${VERSAO} - gera e lê payloads Pix "copia e cola" (BR Code)

Uso:
  pix-brcode gerar --chave <chave> --nome <nome> --cidade <cidade> [opções]
  pix-brcode ler "<payload>" [--json]
  pix-brcode validar "<payload>" [--json]

Opções de "gerar":
  --chave <chave>       CPF, CNPJ, e-mail, telefone (+55...) ou chave aleatória
  --nome <nome>         nome do recebedor (até 25 caracteres)
  --cidade <cidade>     cidade do recebedor (até 15 caracteres)
  --valor <valor>       valor em reais, ex.: 10.50 ou "10,50"
  --txid <txid>         identificador da transação (até 25 letras/dígitos)
  --descricao <texto>   mensagem exibida ao pagador
  --cep <cep>           CEP do recebedor (8 dígitos)
  --tipo-chave <tipo>   força o tipo: cpf, cnpj, email, telefone ou aleatoria
  --uso-unico           marca o QR Code para ser pago uma única vez (campo 01 = 12)
  --estrito             gera erro em vez de cortar textos longos
  --json                imprime o resultado em JSON

Outros:
  -h, --help            mostra esta ajuda
  -v, --version         mostra a versão

Códigos de saída: 0 = sucesso, 1 = dados ou payload inválidos, 2 = uso incorreto.`;

const OPCOES_COM_VALOR = new Set([
  'chave',
  'nome',
  'cidade',
  'valor',
  'txid',
  'descricao',
  'cep',
  'tipo-chave',
]);
const OPCOES_BOOLEANAS = new Set(['uso-unico', 'estrito', 'json', 'help', 'version']);
const ATALHOS: Record<string, string> = { h: 'help', v: 'version' };

class ErroDeUso extends Error {}

interface ArgumentosLidos {
  posicionais: string[];
  opcoes: Map<string, string | true>;
}

function lerArgumentos(args: string[]): ArgumentosLidos {
  const posicionais: string[] = [];
  const opcoes = new Map<string, string | true>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    let nome: string;
    let valor: string | undefined;
    if (arg.startsWith('--') && arg.length > 2) {
      const igual = arg.indexOf('=');
      nome = igual === -1 ? arg.slice(2) : arg.slice(2, igual);
      valor = igual === -1 ? undefined : arg.slice(igual + 1);
    } else if (/^-[a-z]$/i.test(arg) && ATALHOS[arg.slice(1)]) {
      nome = ATALHOS[arg.slice(1)]!;
    } else {
      posicionais.push(arg);
      continue;
    }
    if (OPCOES_BOOLEANAS.has(nome)) {
      if (valor !== undefined) throw new ErroDeUso(`A opção --${nome} não recebe valor`);
      opcoes.set(nome, true);
    } else if (OPCOES_COM_VALOR.has(nome)) {
      if (valor === undefined) {
        const proximo = args[i + 1];
        if (proximo === undefined || proximo.startsWith('--')) {
          throw new ErroDeUso(`A opção --${nome} precisa de um valor`);
        }
        valor = proximo;
        i++;
      }
      opcoes.set(nome, valor);
    } else {
      throw new ErroDeUso(`Opção desconhecida: ${arg}`);
    }
  }
  return { posicionais, opcoes };
}

function formatarReais(valor: number): string {
  const [inteiro, decimais] = valor.toFixed(2).split('.');
  return `R$ ${inteiro!.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimais}`;
}

const NOMES_TIPO: Record<TipoChave, string> = {
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'e-mail',
  telefone: 'telefone',
  aleatoria: 'chave aleatória',
};

function descrever(dados: DadosPix): string {
  const linhas = [
    `Pix ${dados.tipo === 'estatico' ? 'estático' : 'dinâmico'} - CRC ${dados.crc} conferido`,
  ];
  const campo = (rotulo: string, valor: string) => linhas.push(`  ${rotulo.padEnd(11)}${valor}`);
  if (dados.chave !== undefined) {
    campo('Chave:', dados.chave + (dados.tipoChave ? ` (${NOMES_TIPO[dados.tipoChave]})` : ''));
  }
  if (dados.url !== undefined) campo('URL:', dados.url);
  campo('Nome:', dados.nome);
  campo('Cidade:', dados.cidade);
  campo('Valor:', dados.valor !== undefined ? formatarReais(dados.valor) : 'livre (o pagador informa)');
  if (dados.txid !== undefined) campo('txid:', dados.txid);
  if (dados.descricao !== undefined) campo('Descrição:', dados.descricao);
  if (dados.cep !== undefined) campo('CEP:', dados.cep);
  if (dados.usoUnico) campo('Uso único:', 'sim');
  return linhas.join('\n');
}

function exigirPayload(posicionais: string[], comando: string): string {
  if (posicionais.length !== 1) {
    throw new ErroDeUso(`Uso: pix-brcode ${comando} "<payload>" (use aspas em volta do payload)`);
  }
  return posicionais[0]!;
}

function texto(opcoes: Map<string, string | true>, nome: string): string | undefined {
  const valor = opcoes.get(nome);
  return typeof valor === 'string' ? valor : undefined;
}

/**
 * Executa a linha de comando com os argumentos informados (sem `node` e o nome do script).
 *
 * @returns o código de saída do processo.
 */
export function executarCli(args: string[], io: SaidaCli): number {
  try {
    const { posicionais, opcoes } = lerArgumentos(args);
    if (opcoes.has('version')) {
      io.saida(VERSAO);
      return 0;
    }
    const [comando, ...resto] = posicionais;
    if (opcoes.has('help') || comando === undefined || comando === 'ajuda') {
      io.saida(AJUDA);
      return comando === undefined && !opcoes.has('help') ? 2 : 0;
    }
    const json = opcoes.has('json');

    switch (comando) {
      case 'gerar': {
        if (resto.length > 0) throw new ErroDeUso(`Argumento inesperado: ${resto[0]}`);
        for (const obrigatoria of ['chave', 'nome', 'cidade']) {
          if (!opcoes.has(obrigatoria)) throw new ErroDeUso(`Informe --${obrigatoria}`);
        }
        const entrada: OpcoesPix = {
          chave: texto(opcoes, 'chave')!,
          nome: texto(opcoes, 'nome')!,
          cidade: texto(opcoes, 'cidade')!,
          usoUnico: opcoes.has('uso-unico'),
          truncar: !opcoes.has('estrito'),
        };
        const opcionais = ['valor', 'txid', 'descricao', 'cep'] as const;
        for (const nome of opcionais) {
          const valor = texto(opcoes, nome);
          if (valor !== undefined) entrada[nome] = valor;
        }
        const tipoChave = texto(opcoes, 'tipo-chave');
        if (tipoChave !== undefined) entrada.tipoChave = tipoChave as TipoChave;
        const payload = gerarPix(entrada);
        io.saida(json ? JSON.stringify({ payload }, null, 2) : payload);
        return 0;
      }
      case 'ler': {
        const dados = lerPix(exigirPayload(resto, 'ler'));
        io.saida(json ? JSON.stringify(dados, null, 2) : descrever(dados));
        return 0;
      }
      case 'validar': {
        const resultado = validarPix(exigirPayload(resto, 'validar'));
        if (json) io.saida(JSON.stringify(resultado, null, 2));
        else if (resultado.valido) io.saida('Payload Pix válido.');
        else io.erro(`Payload Pix inválido: ${resultado.motivo}`);
        return resultado.valido ? 0 : 1;
      }
      default:
        throw new ErroDeUso(`Comando desconhecido: ${comando} (use gerar, ler ou validar)`);
    }
  } catch (erro) {
    if (erro instanceof ErroDeUso) {
      io.erro(`erro: ${erro.message}\nUse "pix-brcode --help" para ver as opções.`);
      return 2;
    }
    if (erro instanceof PixErro) {
      io.erro(`erro: ${erro.message}`);
      return 1;
    }
    throw erro;
  }
}
