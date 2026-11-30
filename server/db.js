import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export const CAMINHO_BANCO = process.env.DB_PATH || join(__dirname, '..', 'dados', 'diamantina.db');

if (CAMINHO_BANCO !== ':memory:') mkdirSync(dirname(CAMINHO_BANCO), { recursive: true });

export const db = new DatabaseSync(CAMINHO_BANCO);
db.exec('PRAGMA foreign_keys = ON');
if (CAMINHO_BANCO !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
db.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));

const cacheConsultas = new Map();

/** Prepara (com cache) uma consulta SQL. */
function preparar(sql) {
  let consulta = cacheConsultas.get(sql);
  if (!consulta) {
    consulta = db.prepare(sql);
    cacheConsultas.set(sql, consulta);
  }
  return consulta;
}

export const todos = (sql, ...params) => preparar(sql).all(...params);
export const um = (sql, ...params) => preparar(sql).get(...params);
export const executar = (sql, ...params) => preparar(sql).run(...params);

/** Executa a função dentro de uma transação; desfaz tudo se houver erro. */
export function transacao(fn) {
  db.exec('BEGIN');
  try {
    const resultado = fn();
    db.exec('COMMIT');
    return resultado;
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
}

/** Data de hoje (AAAA-MM-DD) no fuso de Brasília, onde fica Diamantina. */
export function hoje() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}
