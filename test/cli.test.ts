import { describe, expect, it } from 'vitest';
import { executarCli } from '../src/cli.js';
import { lerPix, VERSAO } from '../src/index.js';
import { comCrc, DINAMICO_OFICIAL, ESTATICO_OFICIAL } from './vetores.js';

function rodar(...args: string[]) {
  const saida: string[] = [];
  const erro: string[] = [];
  const codigo = executarCli(args, {
    saida: (t) => saida.push(t),
    erro: (t) => erro.push(t),
  });
  return { codigo, saida: saida.join('\n'), erro: erro.join('\n') };
}

describe('CLI', () => {
  it('gerar: imprime o payload', () => {
    const r = rodar('gerar', '--chave', 'teste@exemplo.com.br', '--nome', 'Loja Exemplo', '--cidade', 'São Paulo', '--valor', '10.50');
    expect(r.codigo).toBe(0);
    const dados = lerPix(r.saida);
    expect(dados).toMatchObject({ chave: 'teste@exemplo.com.br', valor: 10.5, cidade: 'Sao Paulo' });
  });

  it('gerar: reproduz o exemplo oficial e aceita a sintaxe --opcao=valor', () => {
    const r = rodar(
      'gerar',
      '--chave=123e4567-e12b-12d1-a456-426655440000',
      '--nome=Fulano de Tal',
      '--cidade=BRASILIA',
    );
    expect(r.saida).toBe(ESTATICO_OFICIAL);
  });

  it('gerar: opções extras e saída JSON', () => {
    const r = rodar(
      'gerar', '--chave', '12345678909', '--nome', 'Loja Exemplo', '--cidade', 'Recife',
      '--valor', '7,25', '--txid', 'PED1', '--descricao', 'Teste', '--cep', '50000-000', '--uso-unico', '--json',
    );
    expect(r.codigo).toBe(0);
    const { payload } = JSON.parse(r.saida) as { payload: string };
    expect(lerPix(payload)).toMatchObject({ txid: 'PED1', descricao: 'Teste', cep: '50000000', usoUnico: true, valor: 7.25 });
  });

  it('gerar: --estrito rejeita nome longo; --tipo-chave força o tipo', () => {
    const longo = rodar('gerar', '--chave', 'teste@exemplo.com.br', '--nome', 'N'.repeat(30), '--cidade', 'Recife', '--estrito');
    expect(longo.codigo).toBe(1);
    expect(longo.erro).toMatch(/máximo é 25/);
    const tel = rodar('gerar', '--chave', '11912345678', '--tipo-chave', 'telefone', '--nome', 'Loja', '--cidade', 'Recife');
    expect(lerPix(tel.saida).chave).toBe('+5511912345678');
  });

  it('gerar: dados inválidos saem com código 1, uso incorreto com código 2', () => {
    expect(rodar('gerar', '--chave', 'invalida', '--nome', 'Loja', '--cidade', 'Recife').codigo).toBe(1);
    const semCidade = rodar('gerar', '--chave', 'teste@exemplo.com.br', '--nome', 'Loja');
    expect(semCidade.codigo).toBe(2);
    expect(semCidade.erro).toMatch(/--cidade/);
    expect(rodar('gerar', '--chave').codigo).toBe(2);
    expect(rodar('gerar', '--cor', 'azul').codigo).toBe(2);
  });

  it('ler: mostra os campos de forma legível', () => {
    const r = rodar('ler', DINAMICO_OFICIAL);
    expect(r.codigo).toBe(0);
    expect(r.saida).toContain('Pix dinâmico');
    expect(r.saida).toContain('pix.example.com/8b3da2f39a4140d1a91abd93113bd441');
    expect(r.saida).toContain('Uso único:');
  });

  it('ler: formata o valor em reais e aceita --json', () => {
    const payload = rodar('gerar', '--chave', 'teste@exemplo.com.br', '--nome', 'Loja', '--cidade', 'Recife', '--valor', '1234.5').saida;
    expect(rodar('ler', payload).saida).toContain('R$ 1.234,50');
    const json = JSON.parse(rodar('ler', payload, '--json').saida) as { valor: number };
    expect(json.valor).toBe(1234.5);
  });

  it('ler: payload inválido sai com código 1', () => {
    const r = rodar('ler', comCrc(ESTATICO_OFICIAL, '0000'));
    expect(r.codigo).toBe(1);
    expect(r.erro).toMatch(/CRC inválido/);
    expect(rodar('ler').codigo).toBe(2);
  });

  it('validar: códigos de saída 0 e 1', () => {
    expect(rodar('validar', ESTATICO_OFICIAL)).toMatchObject({ codigo: 0, saida: 'Payload Pix válido.' });
    const ruim = rodar('validar', comCrc(ESTATICO_OFICIAL, '0000'), '--json');
    expect(ruim.codigo).toBe(1);
    expect(JSON.parse(ruim.saida)).toMatchObject({ valido: false, codigo: 'CRC_INVALIDO' });
  });

  it('ajuda, versão e comando desconhecido', () => {
    expect(rodar('--help')).toMatchObject({ codigo: 0 });
    expect(rodar('--help').saida).toContain('pix-brcode gerar');
    expect(rodar('-v').saida).toBe(VERSAO);
    expect(rodar().codigo).toBe(2);
    expect(rodar('pagar').codigo).toBe(2);
  });
});
