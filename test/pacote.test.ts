import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VERSAO } from '../src/index.js';

const pacote = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string;
  license: string;
  dependencies?: Record<string, string>;
};

describe('package.json', () => {
  it('VERSAO acompanha a versão do pacote', () => {
    expect(VERSAO).toBe(pacote.version);
  });

  it('não tem dependências em tempo de execução e usa licença MIT', () => {
    expect(Object.keys(pacote.dependencies ?? {})).toHaveLength(0);
    expect(pacote.license).toBe('MIT');
  });
});
