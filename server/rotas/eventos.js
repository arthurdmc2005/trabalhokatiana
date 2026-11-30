import { Router } from 'express';
import { db, um, executar, transacao, hoje } from '../db.js';
import { ErroHttp, Validador, idDaRota, dataValida, normalizar, NIVEIS_ACESSIBILIDADE } from '../util.js';
import { exigirLogin, exigirAdmin } from '../auth.js';
import {
  listaDaQuery, condicaoRecurso, colunasAvaliacao, anexarRecursos, recursosDaComunidade,
  gravarRecursos, paginacao, bit, formatarEvento,
} from '../consultas.js';
import { gerarIcs } from '../ics.js';

export const rotasEventos = Router();

const SELECAO = `
  SELECT e.id, e.titulo, e.descricao, e.local_id, e.local_nome, e.endereco, e.municipio, e.distrito,
         e.data_inicio, e.data_fim, e.horario, e.data_confirmada, e.periodicidade,
         e.gratuito, e.preco_texto, e.organizador, e.contato, e.site,
         e.nivel_acessibilidade, e.acessibilidade_info, e.fonte_nome, e.fonte_url,
         e.status, e.motivo_rejeicao, e.criado_por, e.criado_em, e.atualizado_em,
         e.latitude AS latitude_propria, e.longitude AS longitude_propria,
         COALESCE(e.latitude, l.latitude) AS latitude,
         COALESCE(e.longitude, l.longitude) AS longitude,
         c.id AS categoria_id, c.slug AS categoria_slug, c.nome AS categoria_nome,
         c.icone AS categoria_icone, c.cor AS categoria_cor,
         l.nome AS local_vinculado_nome,
         ${colunasAvaliacao('evento', 'e')}
    FROM eventos e
    JOIN categorias c ON c.id = e.categoria_id
    LEFT JOIN locais l ON l.id = e.local_id`;

/** Monta WHERE + parâmetros a partir dos filtros da query string. */
export function filtrosEventos(query, { status = 'publicado' } = {}) {
  const condicoes = [];
  const params = [];
  if (status) {
    condicoes.push('e.status = ?');
    params.push(status);
  }
  if (query.q) {
    condicoes.push(`normalizar(e.titulo || ' ' || e.descricao || ' ' || COALESCE(e.local_nome, '') || ' ' ||
      COALESCE(e.distrito, '') || ' ' || e.municipio || ' ' || COALESCE(e.organizador, '')) LIKE ?`);
    params.push(`%${normalizar(String(query.q).slice(0, 100))}%`);
  }
  if (query.categoria) {
    condicoes.push('c.slug = ?');
    params.push(String(query.categoria));
  }
  if (query.municipio) {
    condicoes.push('e.municipio = ?');
    params.push(String(query.municipio));
  }
  if (query.local_id) {
    condicoes.push('e.local_id = ?');
    params.push(Number(query.local_id) || 0);
  }
  if (query.gratuito === '1') condicoes.push('e.gratuito = 1');

  const niveis = listaDaQuery(query.nivel).filter((n) => NIVEIS_ACESSIBILIDADE.includes(n));
  if (niveis.length) {
    condicoes.push(`e.nivel_acessibilidade IN (${niveis.map(() => '?').join(',')})`);
    params.push(...niveis);
  }
  for (const slug of listaDaQuery(query.recursos)) {
    condicoes.push(condicaoRecurso('evento', 'e'));
    params.push(slug, slug);
  }

  // Intervalo de datas: por mês (AAAA-MM) ou de/até.
  let de = dataValida(query.de) ? query.de : null;
  let ate = dataValida(query.ate) ? query.ate : null;
  if (/^\d{4}-\d{2}$/.test(query.mes || '')) {
    const [ano, mes] = query.mes.split('-').map(Number);
    if (mes >= 1 && mes <= 12) {
      de = `${query.mes}-01`;
      ate = `${query.mes}-${String(new Date(Date.UTC(ano, mes, 0)).getUTCDate()).padStart(2, '0')}`;
    }
  }
  if (de) {
    condicoes.push('COALESCE(e.data_fim, e.data_inicio) >= ?');
    params.push(de);
  }
  if (ate) {
    condicoes.push('e.data_inicio <= ?');
    params.push(ate);
  }

  const periodo = de || ate ? 'todos' : String(query.periodo || 'proximos');
  if (periodo === 'proximos') {
    condicoes.push('COALESCE(e.data_fim, e.data_inicio) >= ?');
    params.push(hoje());
  } else if (periodo === 'passados') {
    condicoes.push('COALESCE(e.data_fim, e.data_inicio) < ?');
    params.push(hoje());
  } else if (periodo === 'sem_data') {
    condicoes.push('e.data_inicio IS NULL');
  }

  const ordem = periodo === 'passados'
    ? 'e.data_inicio DESC, e.titulo'
    : 'e.data_inicio IS NULL, e.data_inicio ASC, e.titulo';
  return { onde: condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '', params, ordem };
}

rotasEventos.get('/', (req, res) => {
  const { onde, params, ordem } = filtrosEventos(req.query);
  const { limite, pagina, deslocamento } = paginacao(req.query);
  const total = db
    .prepare(`SELECT COUNT(*) AS n FROM eventos e JOIN categorias c ON c.id = e.categoria_id ${onde}`)
    .get(...params).n;
  const itens = db
    .prepare(`${SELECAO} ${onde} ORDER BY ${ordem} LIMIT ? OFFSET ?`)
    .all(...params, limite, deslocamento)
    .map(formatarEvento);
  anexarRecursos('evento', itens);
  res.json({ itens, total, pagina, paginas: Math.max(Math.ceil(total / limite), 1), hoje: hoje() });
});

/** Busca um evento; os não publicados só aparecem para quem enviou ou para a administração. */
function buscarEvento(id, usuario) {
  const evento = formatarEvento(db.prepare(`${SELECAO} WHERE e.id = ?`).get(id));
  if (!evento) throw new ErroHttp(404, 'Evento não encontrado.');
  const podeVer = evento.status === 'publicado'
    || usuario?.papel === 'admin'
    || (usuario && evento.criado_por === usuario.id);
  if (!podeVer) throw new ErroHttp(404, 'Evento não encontrado.');
  return evento;
}

rotasEventos.get('/:id', (req, res) => {
  const evento = buscarEvento(idDaRota(req.params.id), req.usuario);
  anexarRecursos('evento', [evento]);
  evento.recursos_comunidade = recursosDaComunidade('evento', evento.id);
  evento.favorito = req.usuario
    ? Boolean(um(`SELECT 1 AS ok FROM favoritos WHERE usuario_id = ? AND alvo_tipo = 'evento' AND alvo_id = ?`, req.usuario.id, evento.id))
    : false;
  res.json({ evento });
});

rotasEventos.get('/:id/agenda.ics', (req, res) => {
  const evento = buscarEvento(idDaRota(req.params.id), req.usuario);
  if (!evento.data_inicio) throw new ErroHttp(409, 'Este evento ainda não tem data divulgada.');
  const urlBase = `${req.protocol}://${req.get('host')}`;
  res.set({
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': `attachment; filename="evento-${evento.id}.ics"`,
  });
  res.send(gerarIcs([evento], urlBase));
});

/** Valida o corpo de criação/edição de evento. */
function validarEvento(corpo, { admin }) {
  const v = new Validador(corpo)
    .texto('titulo', { obrigatorio: true, min: 3, max: 140, rotulo: 'o título' })
    .inteiro('categoria_id', { obrigatorio: true, rotulo: 'a categoria' })
    .texto('descricao', { obrigatorio: true, min: 20, max: 4000, rotulo: 'a descrição' })
    .inteiro('local_id', { rotulo: 'o local' })
    .texto('local_nome', { max: 160, rotulo: 'o nome do local' })
    .texto('endereco', { max: 200, rotulo: 'o endereço' })
    .texto('municipio', { obrigatorio: true, max: 80, rotulo: 'o município' })
    .texto('distrito', { max: 80, rotulo: 'o distrito' })
    .numero('latitude', { min: -90, max: 90, rotulo: 'a latitude' })
    .numero('longitude', { min: -180, max: 180, rotulo: 'a longitude' })
    .data('data_inicio', { rotulo: 'a data de início' })
    .data('data_fim', { rotulo: 'a data de término' })
    .texto('horario', { max: 120, rotulo: 'o horário' })
    .booleano('data_confirmada', { padrao: true })
    .texto('periodicidade', { max: 120, rotulo: 'a periodicidade' })
    .booleano('gratuito', { permiteNulo: true })
    .texto('preco_texto', { max: 160, rotulo: 'o valor' })
    .texto('organizador', { max: 160, rotulo: 'o organizador' })
    .texto('contato', { max: 160, rotulo: 'o contato' })
    .url('site')
    .opcao('nivel_acessibilidade', NIVEIS_ACESSIBILIDADE, { padrao: 'nao_informado', rotulo: 'o nível de acessibilidade' })
    .texto('acessibilidade_info', { max: 1500, rotulo: 'as informações de acessibilidade' })
    .texto('fonte_nome', { max: 160, rotulo: 'o nome da fonte' })
    .url('fonte_url', { rotulo: 'o link da fonte oficial' })
    .listaInteiros('recursos');

  const d = v.dados;
  if (!v.erros.categoria_id && !um(`SELECT id FROM categorias WHERE id = ? AND tipo = 'evento'`, d.categoria_id)) {
    v.erro('categoria_id', 'Selecione uma categoria válida.');
  }
  if (d.local_id !== null && !v.erros.local_id && !um('SELECT id FROM locais WHERE id = ?', d.local_id)) {
    v.erro('local_id', 'Local não encontrado.');
  }
  if (d.local_id === null && !d.local_nome) v.erro('local_nome', 'Informe onde o evento acontece.');
  if (d.data_inicio && d.data_fim && !v.erros.data_inicio && !v.erros.data_fim && d.data_fim < d.data_inicio) {
    v.erro('data_fim', 'A data de término não pode ser anterior à de início.');
  }
  if (!d.data_inicio && d.data_fim) v.erro('data_inicio', 'Informe a data de início.');
  if (!admin) {
    // Sugestões da comunidade precisam de data e de uma fonte oficial para conferência.
    if (!d.data_inicio && !v.erros.data_inicio) v.erro('data_inicio', 'Informe a data de início.');
    if (!d.fonte_url && !v.erros.fonte_url) v.erro('fonte_url', 'Informe o link da divulgação oficial do evento.');
  }
  return v.concluir();
}

const COLUNAS = [
  'titulo', 'categoria_id', 'descricao', 'local_id', 'local_nome', 'endereco', 'municipio', 'distrito',
  'latitude', 'longitude', 'data_inicio', 'data_fim', 'horario', 'data_confirmada', 'periodicidade',
  'gratuito', 'preco_texto', 'organizador', 'contato', 'site', 'nivel_acessibilidade',
  'acessibilidade_info', 'fonte_nome', 'fonte_url',
];
const valores = (d) => COLUNAS.map((c) => (typeof d[c] === 'boolean' ? bit(d[c]) : d[c] ?? null));

// Criação: administração publica direto; demais pessoas enviam uma sugestão para moderação.
rotasEventos.post('/', exigirLogin, (req, res) => {
  const admin = req.usuario.papel === 'admin';
  const d = validarEvento(req.body, { admin });
  const status = admin ? 'publicado' : 'pendente';
  const id = transacao(() => {
    const { lastInsertRowid } = executar(
      `INSERT INTO eventos (${COLUNAS.join(', ')}, status, criado_por)
       VALUES (${COLUNAS.map(() => '?').join(', ')}, ?, ?)`,
      ...valores(d), status, req.usuario.id,
    );
    gravarRecursos('evento', lastInsertRowid, d.recursos);
    return Number(lastInsertRowid);
  });
  res.status(201).json({ id, status });
});

rotasEventos.put('/:id', exigirAdmin, (req, res) => {
  const id = idDaRota(req.params.id);
  if (!um('SELECT id FROM eventos WHERE id = ?', id)) throw new ErroHttp(404, 'Evento não encontrado.');
  const d = validarEvento(req.body, { admin: true });
  transacao(() => {
    executar(
      `UPDATE eventos SET ${COLUNAS.map((c) => `${c} = ?`).join(', ')}, atualizado_em = datetime('now') WHERE id = ?`,
      ...valores(d), id,
    );
    gravarRecursos('evento', id, d.recursos);
  });
  res.json({ id });
});

rotasEventos.delete('/:id', exigirAdmin, (req, res) => {
  const id = idDaRota(req.params.id);
  const { changes } = transacao(() => {
    executar(`DELETE FROM favoritos WHERE alvo_tipo = 'evento' AND alvo_id = ?`, id);
    executar(`DELETE FROM avaliacoes WHERE alvo_tipo = 'evento' AND alvo_id = ?`, id);
    return executar('DELETE FROM eventos WHERE id = ?', id);
  });
  if (!changes) throw new ErroHttp(404, 'Evento não encontrado.');
  res.json({ ok: true });
});
