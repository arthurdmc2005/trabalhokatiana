// Painel administrativo: moderação, usuários e indicadores.
import { Router } from 'express';
import { db, um, todos, executar, hoje } from '../db.js';
import { ErroHttp, Validador, idDaRota, STATUS_RELATO } from '../util.js';
import { exigirAdmin } from '../auth.js';
import { paginacao, formatarEvento } from '../consultas.js';

export const rotasAdmin = Router();
rotasAdmin.use(exigirAdmin);

rotasAdmin.get('/resumo', (_req, res) => {
  const dia = hoje();
  const contar = (sql, ...p) => um(sql, ...p).n;
  res.json({
    totais: {
      eventos_publicados: contar(`SELECT COUNT(*) AS n FROM eventos WHERE status = 'publicado'`),
      eventos_proximos: contar(
        `SELECT COUNT(*) AS n FROM eventos WHERE status = 'publicado' AND COALESCE(data_fim, data_inicio) >= ?`, dia,
      ),
      sugestoes_pendentes: contar(`SELECT COUNT(*) AS n FROM eventos WHERE status = 'pendente'`),
      locais: contar('SELECT COUNT(*) AS n FROM locais'),
      usuarios: contar('SELECT COUNT(*) AS n FROM usuarios'),
      avaliacoes: contar('SELECT COUNT(*) AS n FROM avaliacoes'),
      favoritos: contar('SELECT COUNT(*) AS n FROM favoritos'),
      relatos_abertos: contar(`SELECT COUNT(*) AS n FROM relatos_barreira WHERE status IN ('aberto', 'em_analise')`),
    },
    eventos_por_categoria: todos(
      `SELECT c.nome, c.cor, COUNT(e.id) AS total
         FROM categorias c LEFT JOIN eventos e ON e.categoria_id = c.id AND e.status = 'publicado'
        WHERE c.tipo = 'evento' GROUP BY c.id ORDER BY total DESC, c.nome`,
    ),
    locais_por_categoria: todos(
      `SELECT c.nome, c.cor, COUNT(l.id) AS total
         FROM categorias c LEFT JOIN locais l ON l.categoria_id = c.id
        WHERE c.tipo = 'local' GROUP BY c.id ORDER BY total DESC, c.nome`,
    ),
    locais_por_nivel: todos(
      'SELECT nivel_acessibilidade AS nivel, COUNT(*) AS total FROM locais GROUP BY nivel_acessibilidade',
    ),
    relatos_por_status: todos('SELECT status, COUNT(*) AS total FROM relatos_barreira GROUP BY status'),
    medias: {
      ...um('SELECT ROUND(AVG(nota), 1) AS geral, ROUND(AVG(nota_acessibilidade), 1) AS acessibilidade FROM avaliacoes'),
    },
    melhor_avaliados: todos(
      `SELECT l.id, l.nome, ROUND(AVG(a.nota_acessibilidade), 1) AS media, COUNT(*) AS total
         FROM avaliacoes a JOIN locais l ON l.id = a.alvo_id
        WHERE a.alvo_tipo = 'local' GROUP BY l.id ORDER BY media DESC, total DESC LIMIT 5`,
    ),
  });
});

/* ---- Eventos: listagem completa (qualquer status) e moderação de sugestões ---- */

rotasAdmin.get('/eventos', (req, res) => {
  const condicoes = [];
  const params = [];
  if (['publicado', 'pendente', 'rejeitado'].includes(req.query.status)) {
    condicoes.push('e.status = ?');
    params.push(req.query.status);
  }
  if (req.query.q) {
    condicoes.push('normalizar(e.titulo) LIKE normalizar(?)');
    params.push(`%${String(req.query.q).slice(0, 100)}%`);
  }
  const onde = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';
  const { limite, pagina, deslocamento } = paginacao(req.query, { padrao: 20 });
  const total = db.prepare(`SELECT COUNT(*) AS n FROM eventos e ${onde}`).get(...params).n;
  const itens = db
    .prepare(
      `SELECT e.id, e.titulo, e.descricao, e.data_inicio, e.data_fim, e.horario, e.data_confirmada, e.status,
              e.municipio, e.local_nome, e.fonte_nome, e.fonte_url, e.motivo_rejeicao, e.criado_em,
              e.gratuito, e.nivel_acessibilidade,
              c.nome AS categoria_nome, c.cor AS categoria_cor, c.icone AS categoria_icone,
              l.nome AS local_vinculado_nome, u.nome AS autor_nome, u.email AS autor_email
         FROM eventos e
         JOIN categorias c ON c.id = e.categoria_id
         LEFT JOIN locais l ON l.id = e.local_id
         LEFT JOIN usuarios u ON u.id = e.criado_por
         ${onde}
        ORDER BY e.status = 'pendente' DESC, e.data_inicio IS NULL, e.data_inicio DESC, e.id DESC
        LIMIT ? OFFSET ?`,
    )
    .all(...params, limite, deslocamento)
    .map(formatarEvento);
  res.json({ itens, total, pagina, paginas: Math.max(Math.ceil(total / limite), 1) });
});

rotasAdmin.put('/eventos/:id/status', (req, res) => {
  const id = idDaRota(req.params.id);
  const d = new Validador(req.body)
    .opcao('status', ['publicado', 'pendente', 'rejeitado'], { obrigatorio: true, rotulo: 'a situação' })
    .texto('motivo_rejeicao', { max: 500, rotulo: 'o motivo' })
    .concluir();
  if (d.status === 'rejeitado' && !d.motivo_rejeicao) {
    throw new ErroHttp(400, 'Explique o motivo da recusa para quem enviou a sugestão.', {
      motivo_rejeicao: 'Explique o motivo da recusa para quem enviou a sugestão.',
    });
  }
  const { changes } = executar(
    `UPDATE eventos SET status = ?, motivo_rejeicao = ?, atualizado_em = datetime('now') WHERE id = ?`,
    d.status, d.status === 'rejeitado' ? d.motivo_rejeicao : null, id,
  );
  if (!changes) throw new ErroHttp(404, 'Evento não encontrado.');
  res.json({ id, status: d.status });
});

/* ---- Avaliações ---- */

rotasAdmin.get('/avaliacoes', (_req, res) => {
  const itens = todos(
    `SELECT a.id, a.alvo_tipo, a.alvo_id, a.nota, a.nota_acessibilidade, a.comentario, a.atualizado_em,
            u.nome AS autor, u.email AS autor_email,
            CASE a.alvo_tipo WHEN 'evento' THEN (SELECT titulo FROM eventos WHERE id = a.alvo_id)
                             ELSE (SELECT nome FROM locais WHERE id = a.alvo_id) END AS alvo_nome
       FROM avaliacoes a JOIN usuarios u ON u.id = a.usuario_id
      ORDER BY a.atualizado_em DESC LIMIT 200`,
  );
  res.json({ itens });
});

/* ---- Relatos de barreiras ---- */

rotasAdmin.get('/relatos', (req, res) => {
  const filtro = STATUS_RELATO.includes(req.query.status) ? 'WHERE rb.status = ?' : '';
  const params = filtro ? [req.query.status] : [];
  const itens = db
    .prepare(
      `SELECT rb.id, rb.local_id, COALESCE(l.nome, rb.local_texto) AS local, rb.tipo, rb.descricao,
              rb.status, rb.resposta, rb.criado_em, rb.atualizado_em, u.nome AS autor, u.email AS autor_email
         FROM relatos_barreira rb
         LEFT JOIN locais l ON l.id = rb.local_id
         JOIN usuarios u ON u.id = rb.usuario_id
         ${filtro}
        ORDER BY CASE rb.status WHEN 'aberto' THEN 0 WHEN 'em_analise' THEN 1 WHEN 'resolvido' THEN 2 ELSE 3 END,
                 rb.criado_em DESC
        LIMIT 200`,
    )
    .all(...params);
  res.json({ itens });
});

rotasAdmin.put('/relatos/:id', (req, res) => {
  const id = idDaRota(req.params.id);
  const d = new Validador(req.body)
    .opcao('status', STATUS_RELATO, { obrigatorio: true, rotulo: 'a situação' })
    .texto('resposta', { max: 1000, rotulo: 'a resposta' })
    .concluir();
  const { changes } = executar(
    `UPDATE relatos_barreira SET status = ?, resposta = ?, atualizado_em = datetime('now') WHERE id = ?`,
    d.status, d.resposta, id,
  );
  if (!changes) throw new ErroHttp(404, 'Relato não encontrado.');
  res.json({ id, status: d.status });
});

rotasAdmin.delete('/relatos/:id', (req, res) => {
  const { changes } = executar('DELETE FROM relatos_barreira WHERE id = ?', idDaRota(req.params.id));
  if (!changes) throw new ErroHttp(404, 'Relato não encontrado.');
  res.json({ ok: true });
});

/* ---- Usuários ---- */

rotasAdmin.get('/usuarios', (_req, res) => {
  const itens = todos(
    `SELECT u.id, u.nome, u.email, u.papel, u.criado_em,
            (SELECT COUNT(*) FROM avaliacoes a WHERE a.usuario_id = u.id) AS avaliacoes,
            (SELECT COUNT(*) FROM relatos_barreira r WHERE r.usuario_id = u.id) AS relatos,
            (SELECT COUNT(*) FROM eventos e WHERE e.criado_por = u.id) AS eventos_enviados
       FROM usuarios u ORDER BY u.papel = 'admin' DESC, u.nome COLLATE NOCASE`,
  );
  res.json({ itens });
});

rotasAdmin.put('/usuarios/:id/papel', (req, res) => {
  const id = idDaRota(req.params.id);
  const d = new Validador(req.body)
    .opcao('papel', ['usuario', 'admin'], { obrigatorio: true, rotulo: 'o perfil' })
    .concluir();
  if (id === req.usuario.id) throw new ErroHttp(400, 'Você não pode alterar o seu próprio perfil de acesso.');
  const { changes } = executar('UPDATE usuarios SET papel = ? WHERE id = ?', d.papel, id);
  if (!changes) throw new ErroHttp(404, 'Usuário não encontrado.');
  res.json({ id, papel: d.papel });
});
