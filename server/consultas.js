// Trechos de consulta compartilhados entre eventos e locais.
import { db, todos, um, executar } from './db.js';
import { ErroHttp, normalizar } from './util.js';

// Função SQL para busca sem diferenciar acentos nem maiúsculas.
db.function('normalizar', { deterministic: true }, (texto) => normalizar(texto));

const TABELAS = {
  evento: { tabela: 'eventos', ligacao: 'evento_recursos', coluna: 'evento_id' },
  local: { tabela: 'locais', ligacao: 'local_recursos', coluna: 'local_id' },
};

/** Lista "a,b,c" da query string como array de textos não vazios. */
export function listaDaQuery(valor) {
  if (!valor) return [];
  return String(valor).split(',').map((v) => v.trim()).filter(Boolean).slice(0, 30);
}

/**
 * Condição SQL: o item possui o recurso de acessibilidade, seja por informação
 * oficial, seja por ter sido observado por visitantes em avaliações.
 */
export function condicaoRecurso(tipo, alias) {
  const { ligacao, coluna } = TABELAS[tipo];
  return `(
    EXISTS (SELECT 1 FROM ${ligacao} lr JOIN recursos_acessibilidade r ON r.id = lr.recurso_id
             WHERE lr.${coluna} = ${alias}.id AND r.slug = ?)
    OR EXISTS (SELECT 1 FROM avaliacoes a
                JOIN avaliacao_recursos ar ON ar.avaliacao_id = a.id
                JOIN recursos_acessibilidade r ON r.id = ar.recurso_id
               WHERE a.alvo_tipo = '${tipo}' AND a.alvo_id = ${alias}.id AND r.slug = ?)
  )`;
}

/** Subconsultas com o resumo das avaliações da comunidade. */
export function colunasAvaliacao(tipo, alias) {
  const base = `FROM avaliacoes a WHERE a.alvo_tipo = '${tipo}' AND a.alvo_id = ${alias}.id`;
  return `
    (SELECT ROUND(AVG(a.nota), 1) ${base}) AS media_geral,
    (SELECT ROUND(AVG(a.nota_acessibilidade), 1) ${base}) AS media_acessibilidade,
    (SELECT COUNT(*) ${base}) AS total_avaliacoes`;
}

/** Acrescenta a cada item a lista de recursos de acessibilidade informados oficialmente. */
export function anexarRecursos(tipo, itens) {
  if (!itens.length) return itens;
  const { ligacao, coluna } = TABELAS[tipo];
  const marcadores = itens.map(() => '?').join(',');
  const linhas = db
    .prepare(
      `SELECT lr.${coluna} AS alvo_id, r.id, r.slug, r.nome, r.descricao, r.publico, r.icone
         FROM ${ligacao} lr JOIN recursos_acessibilidade r ON r.id = lr.recurso_id
        WHERE lr.${coluna} IN (${marcadores})
        ORDER BY r.id`,
    )
    .all(...itens.map((i) => i.id));
  const porAlvo = new Map();
  for (const { alvo_id, ...recurso } of linhas) {
    if (!porAlvo.has(alvo_id)) porAlvo.set(alvo_id, []);
    porAlvo.get(alvo_id).push(recurso);
  }
  for (const item of itens) item.recursos = porAlvo.get(item.id) || [];
  return itens;
}

/** Recursos observados por visitantes (com quantas pessoas confirmaram cada um). */
export function recursosDaComunidade(tipo, id) {
  return todos(
    `SELECT r.id, r.slug, r.nome, r.descricao, r.publico, r.icone, COUNT(*) AS confirmacoes
       FROM avaliacoes a
       JOIN avaliacao_recursos ar ON ar.avaliacao_id = a.id
       JOIN recursos_acessibilidade r ON r.id = ar.recurso_id
      WHERE a.alvo_tipo = ? AND a.alvo_id = ?
      GROUP BY r.id
      ORDER BY confirmacoes DESC, r.id`,
    tipo,
    id,
  );
}

/** Substitui os recursos oficiais vinculados a um evento/local. */
export function gravarRecursos(tipo, id, idsRecursos) {
  const { ligacao, coluna } = TABELAS[tipo];
  executar(`DELETE FROM ${ligacao} WHERE ${coluna} = ?`, id);
  for (const recursoId of idsRecursos) {
    if (!um('SELECT id FROM recursos_acessibilidade WHERE id = ?', recursoId)) {
      throw new ErroHttp(400, 'Recurso de acessibilidade inválido.', { recursos: 'Recurso de acessibilidade inválido.' });
    }
    executar(`INSERT INTO ${ligacao} (${coluna}, recurso_id) VALUES (?, ?)`, id, recursoId);
  }
}

/** Confere se o evento/local existe (e, se evento, se está publicado). */
export function alvoExiste(tipo, id) {
  if (tipo === 'evento') return Boolean(um(`SELECT id FROM eventos WHERE id = ? AND status = 'publicado'`, id));
  if (tipo === 'local') return Boolean(um('SELECT id FROM locais WHERE id = ?', id));
  return false;
}

/** Lê e limita os parâmetros de paginação. */
export function paginacao(query, { padrao = 12, maximo = 200 } = {}) {
  const limite = Math.min(Math.max(parseInt(query.limite, 10) || padrao, 1), maximo);
  const pagina = Math.max(parseInt(query.pagina, 10) || 1, 1);
  return { limite, pagina, deslocamento: (pagina - 1) * limite };
}

/** SQLite não aceita booleanos: converte para 1/0/null. */
export const bit = (valor) => (valor === null || valor === undefined ? null : valor ? 1 : 0);

export function formatarEvento(linha) {
  if (!linha) return linha;
  const evento = { ...linha };
  evento.data_confirmada = Boolean(evento.data_confirmada);
  evento.gratuito = evento.gratuito === null ? null : Boolean(evento.gratuito);
  return evento;
}
