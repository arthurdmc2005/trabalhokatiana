// Participação da comunidade: avaliações, favoritos (roteiro) e relatos de barreiras.
import { Router } from 'express';
import { db, um, todos, executar, transacao } from '../db.js';
import { ErroHttp, Validador, idDaRota, TIPOS_BARREIRA } from '../util.js';
import { exigirLogin } from '../auth.js';
import { alvoExiste, anexarRecursos, colunasAvaliacao, formatarEvento } from '../consultas.js';
import { gerarIcs } from '../ics.js';

const TIPOS_ALVO = ['evento', 'local'];

function lerAlvo(tipo, id) {
  if (!TIPOS_ALVO.includes(tipo)) throw new ErroHttp(400, 'Tipo inválido.');
  const alvoId = Number(id);
  if (!Number.isInteger(alvoId) || alvoId <= 0 || !alvoExiste(tipo, alvoId)) {
    throw new ErroHttp(404, tipo === 'evento' ? 'Evento não encontrado.' : 'Local não encontrado.');
  }
  return alvoId;
}

/* ---------------------------------- Avaliações ---------------------------------- */

export const rotasAvaliacoes = Router();

function recursosDasAvaliacoes(avaliacoes) {
  if (!avaliacoes.length) return avaliacoes;
  const linhas = db
    .prepare(
      `SELECT ar.avaliacao_id, r.id, r.slug, r.nome, r.icone
         FROM avaliacao_recursos ar JOIN recursos_acessibilidade r ON r.id = ar.recurso_id
        WHERE ar.avaliacao_id IN (${avaliacoes.map(() => '?').join(',')}) ORDER BY r.id`,
    )
    .all(...avaliacoes.map((a) => a.id));
  for (const a of avaliacoes) a.recursos = [];
  const porId = new Map(avaliacoes.map((a) => [a.id, a]));
  for (const { avaliacao_id, ...recurso } of linhas) porId.get(avaliacao_id).recursos.push(recurso);
  return avaliacoes;
}

rotasAvaliacoes.get('/', (req, res) => {
  const tipo = String(req.query.alvo_tipo || '');
  const alvoId = lerAlvo(tipo, req.query.alvo_id);
  const itens = todos(
    `SELECT a.id, a.usuario_id, u.nome AS autor, a.nota, a.nota_acessibilidade, a.comentario,
            a.criado_em, a.atualizado_em
       FROM avaliacoes a JOIN usuarios u ON u.id = a.usuario_id
      WHERE a.alvo_tipo = ? AND a.alvo_id = ?
      ORDER BY a.atualizado_em DESC`,
    tipo, alvoId,
  ).map((a) => ({ ...a, minha: req.usuario?.id === a.usuario_id }));
  recursosDasAvaliacoes(itens);
  const resumo = um(
    `SELECT COUNT(*) AS total, ROUND(AVG(nota), 1) AS media_geral,
            ROUND(AVG(nota_acessibilidade), 1) AS media_acessibilidade
       FROM avaliacoes WHERE alvo_tipo = ? AND alvo_id = ?`,
    tipo, alvoId,
  );
  res.json({ itens, resumo: { ...resumo } });
});

// Cria ou atualiza a avaliação da pessoa logada (uma por evento/local).
rotasAvaliacoes.post('/', exigirLogin, (req, res) => {
  const d = new Validador(req.body)
    .opcao('alvo_tipo', TIPOS_ALVO, { obrigatorio: true, rotulo: 'o tipo' })
    .inteiro('alvo_id', { obrigatorio: true, min: 1, rotulo: 'o item avaliado' })
    .inteiro('nota', { obrigatorio: true, min: 1, max: 5, rotulo: 'a nota geral' })
    .inteiro('nota_acessibilidade', { obrigatorio: true, min: 1, max: 5, rotulo: 'a nota de acessibilidade' })
    .texto('comentario', { max: 1000, rotulo: 'o comentário' })
    .listaInteiros('recursos')
    .concluir();
  const alvoId = lerAlvo(d.alvo_tipo, d.alvo_id);

  const { id, nova } = transacao(() => {
    const existente = um(
      'SELECT id FROM avaliacoes WHERE usuario_id = ? AND alvo_tipo = ? AND alvo_id = ?',
      req.usuario.id, d.alvo_tipo, alvoId,
    );
    let avaliacaoId;
    if (existente) {
      avaliacaoId = existente.id;
      executar(
        `UPDATE avaliacoes SET nota = ?, nota_acessibilidade = ?, comentario = ?, atualizado_em = datetime('now') WHERE id = ?`,
        d.nota, d.nota_acessibilidade, d.comentario, avaliacaoId,
      );
      executar('DELETE FROM avaliacao_recursos WHERE avaliacao_id = ?', avaliacaoId);
    } else {
      avaliacaoId = Number(executar(
        `INSERT INTO avaliacoes (usuario_id, alvo_tipo, alvo_id, nota, nota_acessibilidade, comentario)
         VALUES (?, ?, ?, ?, ?, ?)`,
        req.usuario.id, d.alvo_tipo, alvoId, d.nota, d.nota_acessibilidade, d.comentario,
      ).lastInsertRowid);
    }
    for (const recursoId of d.recursos) {
      if (!um('SELECT id FROM recursos_acessibilidade WHERE id = ?', recursoId)) {
        throw new ErroHttp(400, 'Recurso de acessibilidade inválido.');
      }
      executar('INSERT INTO avaliacao_recursos (avaliacao_id, recurso_id) VALUES (?, ?)', avaliacaoId, recursoId);
    }
    return { id: avaliacaoId, nova: !existente };
  });
  res.status(nova ? 201 : 200).json({ id, nova });
});

rotasAvaliacoes.delete('/:id', exigirLogin, (req, res) => {
  const id = idDaRota(req.params.id);
  const avaliacao = um('SELECT id, usuario_id FROM avaliacoes WHERE id = ?', id);
  if (!avaliacao) throw new ErroHttp(404, 'Avaliação não encontrada.');
  if (avaliacao.usuario_id !== req.usuario.id && req.usuario.papel !== 'admin') {
    throw new ErroHttp(403, 'Você só pode excluir a sua própria avaliação.');
  }
  executar('DELETE FROM avaliacoes WHERE id = ?', id);
  res.json({ ok: true });
});

/* ----------------------------- Favoritos / Meu roteiro ----------------------------- */

export const rotasFavoritos = Router();
rotasFavoritos.use(exigirLogin);

function eventosFavoritos(usuarioId) {
  return todos(
    `SELECT e.id, e.titulo, e.descricao, e.local_nome, e.endereco, e.municipio, e.distrito,
            e.data_inicio, e.data_fim, e.horario, e.data_confirmada, e.gratuito,
            e.nivel_acessibilidade, e.acessibilidade_info, e.fonte_url, e.periodicidade,
            c.slug AS categoria_slug, c.nome AS categoria_nome, c.icone AS categoria_icone, c.cor AS categoria_cor,
            l.nome AS local_vinculado_nome, f.criado_em AS favoritado_em,
            ${colunasAvaliacao('evento', 'e')}
       FROM favoritos f
       JOIN eventos e ON e.id = f.alvo_id AND e.status = 'publicado'
       JOIN categorias c ON c.id = e.categoria_id
       LEFT JOIN locais l ON l.id = e.local_id
      WHERE f.usuario_id = ? AND f.alvo_tipo = 'evento'
      ORDER BY e.data_inicio IS NULL, e.data_inicio`,
    usuarioId,
  ).map(formatarEvento);
}

rotasFavoritos.get('/', (req, res) => {
  const eventos = eventosFavoritos(req.usuario.id);
  const locais = todos(
    `SELECT l.id, l.nome, l.descricao, l.endereco, l.bairro_distrito, l.municipio, l.horario, l.entrada,
            l.nivel_acessibilidade, l.latitude, l.longitude,
            c.slug AS categoria_slug, c.nome AS categoria_nome, c.grupo AS categoria_grupo,
            c.icone AS categoria_icone, c.cor AS categoria_cor, f.criado_em AS favoritado_em,
            ${colunasAvaliacao('local', 'l')}
       FROM favoritos f
       JOIN locais l ON l.id = f.alvo_id
       JOIN categorias c ON c.id = l.categoria_id
      WHERE f.usuario_id = ? AND f.alvo_tipo = 'local'
      ORDER BY l.nome COLLATE NOCASE`,
    req.usuario.id,
  ).map((l) => ({ ...l }));
  anexarRecursos('evento', eventos);
  anexarRecursos('local', locais);
  res.json({ eventos, locais });
});

// Todos os eventos do roteiro em um único arquivo de agenda.
rotasFavoritos.get('/agenda.ics', (req, res) => {
  const eventos = eventosFavoritos(req.usuario.id).filter((e) => e.data_inicio);
  if (!eventos.length) throw new ErroHttp(409, 'Seu roteiro ainda não tem eventos com data definida.');
  res.set({
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'attachment; filename="meu-roteiro-diamantina.ics"',
  });
  res.send(gerarIcs(eventos, `${req.protocol}://${req.get('host')}`));
});

rotasFavoritos.post('/', (req, res) => {
  const d = new Validador(req.body)
    .opcao('alvo_tipo', TIPOS_ALVO, { obrigatorio: true, rotulo: 'o tipo' })
    .inteiro('alvo_id', { obrigatorio: true, min: 1, rotulo: 'o item' })
    .concluir();
  const alvoId = lerAlvo(d.alvo_tipo, d.alvo_id);
  executar(
    'INSERT OR IGNORE INTO favoritos (usuario_id, alvo_tipo, alvo_id) VALUES (?, ?, ?)',
    req.usuario.id, d.alvo_tipo, alvoId,
  );
  res.status(201).json({ favorito: true });
});

rotasFavoritos.delete('/:tipo/:id', (req, res) => {
  if (!TIPOS_ALVO.includes(req.params.tipo)) throw new ErroHttp(400, 'Tipo inválido.');
  executar(
    'DELETE FROM favoritos WHERE usuario_id = ? AND alvo_tipo = ? AND alvo_id = ?',
    req.usuario.id, req.params.tipo, idDaRota(req.params.id),
  );
  res.json({ favorito: false });
});

/* ------------------------------ Relatos de barreiras ------------------------------ */

export const rotasRelatos = Router();

rotasRelatos.post('/', exigirLogin, (req, res) => {
  const v = new Validador(req.body)
    .inteiro('local_id', { min: 1, rotulo: 'o local' })
    .texto('local_texto', { max: 160, rotulo: 'o local' })
    .opcao('tipo', TIPOS_BARREIRA, { obrigatorio: true, rotulo: 'o tipo de barreira' })
    .texto('descricao', { obrigatorio: true, min: 15, max: 1500, rotulo: 'a descrição' });
  const d = v.dados;
  if (d.local_id !== null && !v.erros.local_id && !um('SELECT id FROM locais WHERE id = ?', d.local_id)) {
    v.erro('local_id', 'Local não encontrado.');
  }
  if (d.local_id === null && !d.local_texto) v.erro('local_texto', 'Informe onde fica a barreira.');
  v.concluir();
  const { lastInsertRowid } = executar(
    'INSERT INTO relatos_barreira (usuario_id, local_id, local_texto, tipo, descricao) VALUES (?, ?, ?, ?, ?)',
    req.usuario.id, d.local_id, d.local_texto, d.tipo, d.descricao,
  );
  res.status(201).json({ id: Number(lastInsertRowid) });
});

rotasRelatos.get('/meus', exigirLogin, (req, res) => {
  const itens = todos(
    `SELECT rb.id, rb.local_id, COALESCE(l.nome, rb.local_texto) AS local, rb.tipo, rb.descricao,
            rb.status, rb.resposta, rb.criado_em, rb.atualizado_em
       FROM relatos_barreira rb LEFT JOIN locais l ON l.id = rb.local_id
      WHERE rb.usuario_id = ? ORDER BY rb.criado_em DESC`,
    req.usuario.id,
  );
  res.json({ itens });
});

/* --------------------------- Minhas contribuições (perfil) --------------------------- */

export const rotasMinhas = Router();
rotasMinhas.use(exigirLogin);

rotasMinhas.get('/avaliacoes', (req, res) => {
  const itens = todos(
    `SELECT a.id, a.alvo_tipo, a.alvo_id, a.nota, a.nota_acessibilidade, a.comentario, a.atualizado_em,
            CASE a.alvo_tipo WHEN 'evento' THEN (SELECT titulo FROM eventos WHERE id = a.alvo_id)
                             ELSE (SELECT nome FROM locais WHERE id = a.alvo_id) END AS alvo_nome
       FROM avaliacoes a WHERE a.usuario_id = ? ORDER BY a.atualizado_em DESC`,
    req.usuario.id,
  );
  res.json({ itens });
});

rotasMinhas.get('/sugestoes', (req, res) => {
  const itens = todos(
    `SELECT e.id, e.titulo, e.data_inicio, e.data_fim, e.status, e.motivo_rejeicao, e.criado_em,
            c.nome AS categoria_nome
       FROM eventos e JOIN categorias c ON c.id = e.categoria_id
      WHERE e.criado_por = ? ORDER BY e.criado_em DESC`,
    req.usuario.id,
  );
  res.json({ itens });
});
