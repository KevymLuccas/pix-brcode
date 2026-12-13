#!/usr/bin/env node
import { executarCli } from './cli.js';

process.exitCode = executarCli(process.argv.slice(2), {
  saida: (texto) => console.log(texto),
  erro: (texto) => console.error(texto),
});
