# pix-brcode

[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/) ![Testes](https://img.shields.io/badge/testes-107%20passando-2ea44f) ![Dependências](https://img.shields.io/badge/depend%C3%AAncias-zero-blue) ![Node](https://img.shields.io/badge/node-18%2B-339933?logo=node.js&logoColor=white) ![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green)

Gere e leia payloads **Pix "copia e cola"** (BR Code) em TypeScript — com CRC16 correto, validação de chaves
e **zero dependências**.

<p align="center"><img src="docs/terminal.png" alt="pix-brcode rodando no terminal" width="90%"></p>

```ts
gerarPix({ chave: 'teste@exemplo.com.br', nome: 'Loja Exemplo', cidade: 'São Paulo', valor: 10.5 });
// '00020126420014br.gov.bcb.pix0120teste@exemplo.com.br520400005303986540510.505802BR5912Loja Exemplo6009Sao Paulo62070503***63044B25'
```

## O problema

Todo sistema que cobra via Pix acaba precisando montar aquele texto que começa com `000201...`. Parece simples,
mas é fácil errar: o tamanho de cada campo precisa ser calculado, acentos quebram a contagem, o CRC precisa
incluir o próprio `6304`, o telefone precisa do `+55`, o nome tem limite de 25 caracteres... e o banco do pagador
simplesmente recusa o código, sem dizer por quê.

O `pix-brcode` segue o **Manual do BR Code** e o **Manual de Padrões para Iniciação do Pix** do Banco Central, e é
testado contra os exemplos oficiais desses manuais e contra uma implementação independente.

## Recursos

- **`gerarPix`**: monta o BR Code estático com todos os campos obrigatórios e o CRC16-CCITT-FALSE.
- **`lerPix`**: decodifica qualquer BR Code Pix (estático ou dinâmico), confere o CRC e devolve um objeto tipado.
  QR Codes dinâmicos (com URL do PSP) são apenas lidos — a biblioteca **não acessa a rede**.
- **`validarPix`**: diz se o payload é válido e, se não for, **por quê** (`{ valido: false, codigo, motivo }`).
- **Chaves normalizadas** no formato do DICT: CPF, CNPJ (inclusive o **CNPJ alfanumérico**), e-mail, telefone
  (`+55DDD9XXXXXXXX`) e chave aleatória (UUID), com validação de dígitos verificadores.
- **Textos limpos**: remove acentos, descarta caracteres fora do ASCII e corta nome (25), cidade (15) e descrição
  (o que couber no campo 26) — ou gera erro, se você preferir (`truncar: false`).
- **Valores seguros**: aceita `10.5`, `"10,50"` ou `"R$ 1.234,56"`, sempre com 2 casas e sem surpresas de ponto
  flutuante; recusa zero, negativos e frações de centavo.
- **CLI** para gerar, ler e validar pelo terminal.
- ESM + declarações de tipo, funciona em Node.js 18+ e no navegador. **Nenhuma dependência em tempo de execução.**

## Instalação

```bash
npm install github:KevymLuccas/pix-brcode
```

O pacote é compilado automaticamente na instalação (script `prepare`). Requer Node.js 18 ou superior.

## Uso no Node.js

```ts
import { gerarPix, lerPix, validarPix } from 'pix-brcode';

const payload = gerarPix({
  chave: 'teste@exemplo.com.br', // CPF, CNPJ, e-mail, telefone ou chave aleatória
  nome: 'Loja Exemplo',          // até 25 caracteres
  cidade: 'São Paulo',           // até 15 caracteres (acentos são removidos)
  valor: 10.5,                   // opcional: sem valor, o pagador digita no app
  txid: 'PEDIDO42',              // opcional: até 25 letras/dígitos (padrão "***")
  descricao: 'Pedido 42',        // opcional: mensagem exibida ao pagador
});
// 00020126550014br.gov.bcb.pix0120teste@exemplo.com.br0209Pedido 42520400005303986540510.505802BR5912Loja Exemplo6009Sao Paulo62120508PEDIDO426304C8FA

const dados = lerPix(payload);
// {
//   tipo: 'estatico', chave: 'teste@exemplo.com.br', tipoChave: 'email',
//   nome: 'Loja Exemplo', cidade: 'Sao Paulo', valor: 10.5, valorTexto: '10.50',
//   txid: 'PEDIDO42', descricao: 'Pedido 42', crc: 'C8FA', usoUnico: false, ...
// }

validarPix(payload);                       // { valido: true }
validarPix(payload.slice(0, -4) + '0000'); // { valido: false, codigo: 'CRC_INVALIDO',
                                           //   motivo: 'CRC inválido: o payload informa 0000, mas o calculado é C8FA' }
```

Erros de entrada lançam `PixErro`, que traz um `codigo` estável além da mensagem em português:

```ts
import { gerarPix, PixErro } from 'pix-brcode';

try {
  gerarPix({ chave: '123.456.789-00', nome: 'Loja Exemplo', cidade: 'Recife' });
} catch (erro) {
  if (erro instanceof PixErro) console.log(erro.codigo, erro.message);
  // CHAVE_INVALIDA CPF inválido: "123.456.789-00"
}
```

## Uso no navegador

A biblioteca não usa nenhuma API do Node.js. Com um bundler (Vite, webpack, esbuild...) basta importar:

```ts
import { gerarPix } from 'pix-brcode';

document.querySelector('#copia-e-cola')!.textContent = gerarPix({
  chave: 'teste@exemplo.com.br',
  nome: 'Loja Exemplo',
  cidade: 'Curitiba',
  valor: '49,90',
});
```

Sem bundler, sirva a pasta `dist/` e importe como módulo ES:

```html
<script type="module">
  import { gerarPix } from './pix-brcode/dist/index.js';
  console.log(gerarPix({ chave: 'teste@exemplo.com.br', nome: 'Loja Exemplo', cidade: 'Curitiba' }));
</script>
```

## Linha de comando

```bash
npx pix-brcode gerar --chave teste@exemplo.com.br --nome "Loja Exemplo" --cidade "São Paulo" --valor 10.50
# 00020126420014br.gov.bcb.pix0120teste@exemplo.com.br520400005303986540510.505802BR5912Loja Exemplo6009Sao Paulo62070503***63044B25

npx pix-brcode ler "00020126550014br.gov.bcb.pix0120teste@exemplo.com.br0209Pedido 42520400005303986540510.505802BR5912Loja Exemplo6009Sao Paulo62120508PEDIDO426304C8FA"
```

```text
Pix estático - CRC C8FA conferido
  Chave:     teste@exemplo.com.br (e-mail)
  Nome:      Loja Exemplo
  Cidade:    Sao Paulo
  Valor:     R$ 10,50
  txid:      PEDIDO42
  Descrição: Pedido 42
```

| Comando / opção | Descrição |
| --- | --- |
| `gerar --chave --nome --cidade` | Gera o payload (obrigatórios) |
| `--valor`, `--txid`, `--descricao`, `--cep` | Campos opcionais do `gerar` |
| `--tipo-chave <tipo>` | Força `cpf`, `cnpj`, `email`, `telefone` ou `aleatoria` |
| `--uso-unico` | Adiciona o campo `01 = 12` (pagar uma única vez) |
| `--estrito` | Gera erro em vez de cortar textos longos |
| `ler "<payload>"` | Mostra os campos de um payload (confere o CRC) |
| `validar "<payload>"` | Sai com código `0` se válido e `1` se inválido |
| `--json` | Saída em JSON (para `gerar`, `ler` e `validar`) |

Códigos de saída: `0` sucesso, `1` dados ou payload inválidos, `2` uso incorreto.

## API

| Função | Retorno | Descrição |
| --- | --- | --- |
| `gerarPix(opcoes)` | `string` | Gera o BR Code estático. Lança `PixErro` se algo for inválido. |
| `lerPix(payload)` | `DadosPix` | Lê e confere um BR Code Pix (estático ou dinâmico). Lança `PixErro`. |
| `validarPix(payload)` | `{ valido, codigo?, motivo? }` | Valida sem lançar erro. |
| `normalizarChave(chave, tipo?)` | `{ tipo, chave }` | Valida e formata a chave como no DICT. |
| `detectarTipoChave(chave)` | `TipoChave \| undefined` | Identifica o tipo da chave, sem lançar erro. |
| `cpfValido(cpf)` / `cnpjValido(cnpj)` | `boolean` | Confere dígitos verificadores (CNPJ numérico ou alfanumérico). |
| `formatarValor(valor)` | `string` | Converte para o formato do campo 54 (`"1234.56"`). |
| `crc16(texto)` | `string` | CRC16-CCITT-FALSE em 4 dígitos hex maiúsculos. |
| `crcConfere(payload)` | `boolean` | Confere só o CRC de um payload. |
| `codificarCampo(id, valor)` / `decodificarTlv(texto)` | — | Utilitários TLV (ID + tamanho + valor). |
| `removerAcentos(texto)` / `limparTexto(texto)` | `string` | Normalização de texto usada nos campos. |

Opções de `gerarPix`: `chave`, `nome`, `cidade` (obrigatórias), `valor`, `txid`, `descricao`, `cep`,
`tipoChave`, `usoUnico` e `truncar` (padrão `true`).

### Chaves aceitas

| Tipo | Você pode informar | Vai para o BR Code como |
| --- | --- | --- |
| CPF | `123.456.789-09` ou `12345678909` | `12345678909` |
| CNPJ | `11.222.333/0001-81` | `11222333000181` |
| CNPJ alfanumérico | `12.abc.345/01de-35` | `12ABC34501DE35` |
| E-mail | `Teste@Exemplo.com.br` | `teste@exemplo.com.br` |
| Telefone | `+55 (11) 91234-5678`, `(11) 91234-5678` | `+5511912345678` |
| Chave aleatória | `123E4567-E12B-12D1-A456-426655440000` | `123e4567-e12b-12d1-a456-426655440000` |

Onze dígitos sem formatação são tratados como **CPF** quando os dígitos verificadores conferem; caso contrário,
como celular. Para não haver dúvida, informe o telefone com `+55` ou use `tipoChave`.

## Anatomia do BR Code

O payload é uma sequência de campos **TLV**: ID (2 dígitos) + tamanho (2 dígitos) + valor. Exemplo com o payload
gerado acima:

| ID | Campo | Exemplo | Regras |
| --- | --- | --- | --- |
| `00` | Payload Format Indicator | `000201` | Sempre `01`, sempre o primeiro campo |
| `01` | Point of Initiation Method | `010212` | Opcional; `12` = pagar uma única vez (`usoUnico`) |
| `26` | Merchant Account Information (Pix) | `2655...` | Template de até 99 caracteres com os subcampos abaixo |
| `26-00` | GUI | `0014br.gov.bcb.pix` | Identificador do arranjo Pix |
| `26-01` | Chave Pix | `0120teste@exemplo.com.br` | Estático: chave no formato do DICT (até 77) |
| `26-02` | infoAdicional | `0209Pedido 42` | Opcional; divide os 99 caracteres com a chave |
| `26-25` | URL | `2548pix.example.com/...` | Dinâmico: location do PSP, sem `https://` (só leitura) |
| `52` | Merchant Category Code | `52040000` | `0000` (não informado) |
| `53` | Moeda | `5303986` | `986` = real (ISO 4217) |
| `54` | Valor | `540510.50` | Opcional; até 13 caracteres, ponto decimal |
| `58` | País | `5802BR` | `BR` |
| `59` | Nome do recebedor | `5912Loja Exemplo` | Até 25 caracteres |
| `60` | Cidade | `6009Sao Paulo` | Até 15 caracteres |
| `61` | CEP | `610801001000` | Opcional |
| `62` | Additional Data Field | `62120508PEDIDO42` | Template com o subcampo `05` |
| `62-05` | txid (Reference Label) | `0508PEDIDO42` | Até 25 caracteres `A-Z a-z 0-9`; `***` quando não usado |
| `63` | CRC16 | `6304C8FA` | CRC16-CCITT-FALSE (polinômio `0x1021`, inicial `0xFFFF`) calculado sobre todo o payload **incluindo** `6304` |

## Renderizando o QR Code (opcional)

O `pix-brcode` gera o texto; para desenhar o QR Code use **qualquer** biblioteca de QR Code. Exemplo com o pacote
[`qrcode`](https://www.npmjs.com/package/qrcode) (dependência sua, não desta biblioteca):

```bash
npm install qrcode
```

```ts
import QRCode from 'qrcode';
import { gerarPix } from 'pix-brcode';

const payload = gerarPix({ chave: 'teste@exemplo.com.br', nome: 'Loja Exemplo', cidade: 'Recife', valor: 25 });

const dataUrl = await QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 2 }); // <img src=...>
const svg = await QRCode.toString(payload, { type: 'svg' });                                // SVG em texto
console.log(await QRCode.toString(payload, { type: 'terminal', small: true }));             // no terminal
```

Mostre também o texto do payload com um botão "copiar": é ele que o cliente cola no app do banco.

## Testes e validação

```bash
npm install
npm test           # Vitest
npm run typecheck  # tsc sem emitir arquivos
npm run build      # gera dist/
```

A suíte tem **107 testes** e cobre:

- **Exemplos oficiais do Banco Central**: o QR Code estático (CRC `1D3D`) e o dinâmico (CRC `64E4`) do Manual de
  Iniciação do Pix e o exemplo com vários arranjos do Manual do BR Code (CRC `AD38`). `gerarPix` reproduz o
  exemplo estático caractere por caractere.
- **CRC16** contra o valor de verificação padrão (`"123456789"` → `29B1`) e contra uma segunda implementação
  (por tabela) em 2.000 textos aleatórios.
- **Validação cruzada** com a biblioteca independente [`pix-utils`](https://www.npmjs.com/package/pix-utils)
  (apenas em desenvolvimento): 600 payloads aleatórios gerados aqui são lidos por ela com a mesma chave, valor,
  nome, cidade, txid e descrição; 600 gerados por ela são validados e lidos aqui; 100 dinâmicos dela são lidos
  aqui; e 600 payloads adulterados em um caractere são recusados pelas duas.
- Tamanhos TLV, remoção de acentos e cortes, cada tipo de chave, ida e volta `gerar → ler`, valores extremos
  (`0.01` e `9999999999.99`), CRC inválido, estruturas quebradas e a CLI.

## Limitações

- Gera apenas o BR Code **estático**. QR Codes dinâmicos dependem de uma cobrança criada na API Pix do seu PSP;
  aqui eles podem ser **lidos** (a URL é devolvida), mas a URL não é acessada.
- O campo `fss` (Pix Saque) é lido, mas não gerado. Templates extras, como o 80 do QR Code composto de
  recorrência, ficam disponíveis em `campos` na leitura, sem interpretação.
- Só são aceitas chaves de telefone celular brasileiras (`+55` + DDD + 9 dígitos).

## Aviso

Esta biblioteca apenas **monta e lê texto** no padrão BR Code. Ela não se comunica com bancos, PSPs, com o DICT
nem com a API Pix, não confirma pagamentos e não garante que a chave exista ou pertença ao recebedor. O nome
exibido ao pagador é sempre o que está registrado no DICT. Confira os pagamentos recebidos pelo extrato ou pela
API do seu banco.

## Referências

- [Manual de Padrões para Iniciação do Pix](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf) — Banco Central do Brasil
- [BR Code Manual](https://www.bcb.gov.br/content/config/Documents/BR_Code_MANUAL_Version_2_May_2020.pdf) — Banco Central do Brasil

## Licença

[MIT](LICENSE) © Kevym Luccas
