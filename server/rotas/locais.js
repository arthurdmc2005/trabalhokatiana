import { Router } from 'express';
import { db, um, todos, executar, transacao, hoje } from '../db.js';
import { ErroHttp, Validador, idDaRota, normalizar, NIVEIS_ACESSIBILIDADE } from '../util.js';
import { exigirAdmin } from '../auth.js';
import {
  listaDaQuery, condicaoRecurso, colunasAvaliacao, anexarRecursos, recursosDaComunidade,
  gravarRecursos, paginacao,
} from '../consultas.js';

export const rotasLocais = Router();

const SELECAO = `
  SELECT l.*, c.slug AS categoria_slug, c.nome AS categoria_nome, c.grupo AS categoria_grupo,
         c.icone AS categoria_icone, c.cor AS categoria_cor,
         ${colunasAvaliacao('local', 'l')},
         (SELECT COUNT(*) FROM relatos_barreira rb
           WHERE rb.local_id = l.id AND rb.status IN ('aberto', 'em_analise')) AS barreiras_abertas
    FROM locais l
    JOIN categorias c ON c.id = l.categoria_id`;

rotasLocais.get('/', (req, res) => {
  const condicoes = [];
  const params = [];
  const q = req.query;
  if (q.q) {
    condicoes.push(`normalizar(l.nome || ' ' || l.descricao || ' ' || COALESCE(l.bairro_distrito, '') || ' ' ||
      l.municipio || ' ' || COALESCE(l.endereco, '')) LIKE ?`);
    params.push(`%${normalizar(String(q.q).slice(0, 100))}%`);
  }
  if (q.categoria) {
    condicoes.push('c.slug = ?');
    params.push(String(q.categoria));
  }
  if (q.grupo) {
    condicoes.push('c.grupo = ?');
    params.push(String(q.grupo));
  }
  if (q.municipio) {
    condicoes.push('l.municipio = ?');
    params.push(String(q.municipio));
  }
  const niveis = listaDaQuery(q.nivel).filter((n) => NIVEIS_ACESSIBILIDADE.includes(n));
  if (niveis.length) {
    condicoes.push(`l.nivel_acessibilidade IN (${niveis.map(() => '?').join(',')})`);
    params.push(...niveis);
  }
  for (const slug of listaDaQuery(q.recursos)) {
    condicoes.push(condicaoRecurso('local', 'l'));
    params.push(slug, slug);
  }
  if (q.com_coordenadas === '1') condicoes.push('l.latitude IS NOT NULL AND l.longitude IS NOT NULL');

  const onde = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';
  const ordem = q.ordenar === 'acessibilidade'
    ? 'media_acessibilidade IS NULL, media_acessibilidade DESC, l.nome'
    : 'l.nome COLLATE NOCASE';
  const { limite, pagina, deslocamento } = paginacao(q);
  const total = db
    .prepare(`SELECT COUNT(*) AS n FROM locais l JOIN categorias c ON c.id = l.categoria_id ${onde}`)
    .get(...params).n;
  const itens = db
    .prepare(`${SELECAO} ${onde} ORDER BY ${ordem} LIMIT ? OFFSET ?`)
    .all(...params, limite, deslocamento)
    .map((l) => ({ ...l }));
  anexarRecursos('local', itens);
  res.json({ itens, total, pagina, paginas: Math.max(Math.ceil(total / limite), 1) });
});

rotasLocais.get('/:id', (req, res) => {
  const id = idDaRota(req.params.id);
  const linha = db.prepare(`${SELECAO} WHERE l.id = ?`).get(id);
  if (!linha) throw new ErroHttp(404, 'Local não encontrado.');
  const local = { ...linha };
  anexarRecursos('local', [local]);
  local.recursos_comunidade = recursosDaComunidade('local', id);
  local.favorito = req.usuario
    ? Boolean(um(`SELECT 1 AS ok FROM favoritos WHERE usuario_id = ? AND alvo_tipo = 'local' AND alvo_id = ?`, req.usuario.id, id))
    : false;
  local.proximos_eventos = todos(
    `SELECT e.id, e.titulo, e.data_inicio, e.data_fim, e.horario, e.data_confirmada,
            c.nome AS categoria_nome, c.icone AS categoria_icone, c.cor AS categoria_cor
       FROM eventos e JOIN categorias c ON c.id = e.categoria_id
      WHERE e.local_id = ? AND e.status = 'publicado' AND COALESCE(e.data_fim, e.data_inicio) >= ?
      ORDER BY e.data_inicio LIMIT 6`,
    id, hoje(),
  ).map((e) => ({ ...e, data_confirmada: Boolean(e.data_confirmada) }));
  local.barreiras = todos(
    `SELECT rb.id, rb.tipo, rb.descricao, rb.status, rb.resposta, rb.criado_em, rb.atualizado_em
       FROM relatos_barreira rb
      WHERE rb.local_id = ? AND rb.status <> 'arquivado'
      ORDER BY rb.criado_em DESC LIMIT 20`,
    id,
  );
  res.json({ local });
});

function validarLocal(corpo) {
  const v = new Validador(corpo)
    .texto('nome', { obrigatorio: true, min: 3, max: 140, rotulo: 'o nome' })
    .inteiro('categoria_id', { obrigatorio: true, rotulo: 'a categoria' })
    .texto('descricao', { obrigatorio: true, min: 20, max: 4000, rotulo: 'a descrição' })
    .texto('endereco', { max: 200, rotulo: 'o endereço' })
    .texto('bairro_distrito', { max: 80, rotulo: 'o bairro ou distrito' })
    .texto('municipio', { obrigatorio: true, max: 80, rotulo: 'o município' })
    .numero('latitude', { min: -90, max: 90, rotulo: 'a latitude' })
    .numero('longitude', { min: -180, max: 180, rotulo: 'a longitude' })
    .texto('horario', { max: 400, rotulo: 'o horário' })
    .texto('entrada', { max: 300, rotulo: 'a entrada' })
    .texto('telefone', { max: 80, rotulo: 'o telefone' })
    .texto('email', { max: 160, rotulo: 'o e-mail' })
    .url('site')
    .texto('como_chegar', { max: 1500, rotulo: 'como chegar' })
    .texto('dificuldade', { max: 300, rotulo: 'a dificuldade' })
    .texto('regras_visitacao', { max: 2000, rotulo: 'as regras de visitação' })
    .texto('infraestrutura', { max: 1000, rotulo: 'a infraestrutura' })
    .texto('orgao_gestor', { max: 160, rotulo: 'o órgão gestor' })
    .texto('tombamento', { max: 300, rotulo: 'o tombamento' })
    .opcao('nivel_acessibilidade', NIVEIS_ACESSIBILIDADE, { padrao: 'nao_informado', rotulo: 'o nível de acessibilidade' })
    .texto('acessibilidade_info', { max: 1500, rotulo: 'as informações de acessibilidade' })
    .texto('fonte_nome', { max: 160, rotulo: 'o nome da fonte' })
    .url('fonte_url', { rotulo: 'o link da fonte oficial' })
    .listaInteiros('recursos');
  const d = v.dados;
  if (!v.erros.categoria_id && !um(`SELECT id FROM categorias WHERE id = ? AND tipo = 'local'`, d.categoria_id)) {
    v.erro('categoria_id', 'Selecione uma categoria válida.');
  }
  if ((d.latitude === null) !== (d.longitude === null)) {
    v.erro(d.latitude === null ? 'latitude' : 'longitude', 'Informe latitude e longitude juntas (ou deixe as duas em branco).');
  }
  return v.concluir();
}

const COLUNAS = [
  'nome', 'categoria_id', 'descricao', 'endereco', 'bairro_distrito', 'municipio', 'latitude', 'longitude',
  'horario', 'entrada', 'telefone', 'email', 'site', 'como_chegar', 'dificuldade', 'regras_visitacao',
  'infraestrutura', 'orgao_gestor', 'tombamento', 'nivel_acessibilidade', 'acessibilidade_info',
  'fonte_nome', 'fonte_url',
];
const valores = (d) => COLUNAS.map((c) => d[c] ?? null);

rotasLocais.post('/', exigirAdmin, (req, res) => {
  const d = validarLocal(req.body);
  const id = transacao(() => {
    const { lastInsertRowid } = executar(
      `INSERT INTO locais (${COLUNAS.join(', ')}) VALUES (${COLUNAS.map(() => '?').join(', ')})`,
      ...valores(d),
    );
    gravarRecursos('local', lastInsertRowid, d.recursos);
    return Number(lastInsertRowid);
  });
  res.status(201).json({ id });
});

rotasLocais.put('/:id', exigirAdmin, (req, res) => {
  const id = idDaRota(req.params.id);
  if (!um('SELECT id FROM locais WHERE id = ?', id)) throw new ErroHttp(404, 'Local não encontrado.');
  const d = validarLocal(req.body);
  transacao(() => {
    executar(
      `UPDATE locais SET ${COLUNAS.map((c) => `${c} = ?`).join(', ')}, atualizado_em = datetime('now') WHERE id = ?`,
      ...valores(d), id,
    );
    gravarRecursos('local', id, d.recursos);
  });
  res.json({ id });
});

rotasLocais.delete('/:id', exigirAdmin, (req, res) => {
  const id = idDaRota(req.params.id);
  const { changes } = transacao(() => {
    // Eventos vinculados continuam existindo: guardam o nome do local como texto.
    executar(
      `UPDATE eventos SET local_nome = COALESCE(local_nome, (SELECT nome FROM locais WHERE id = ?)) WHERE local_id = ?`,
      id, id,
    );
    executar(
      `UPDATE relatos_barreira SET local_texto = COALESCE(local_texto, (SELECT nome FROM locais WHERE id = ?)) WHERE local_id = ?`,
      id, id,
    );
    executar(`DELETE FROM favoritos WHERE alvo_tipo = 'local' AND alvo_id = ?`, id);
    executar(`DELETE FROM avaliacoes WHERE alvo_tipo = 'local' AND alvo_id = ?`, id);
    return executar('DELETE FROM locais WHERE id = ?', id);
  });
  if (!changes) throw new ErroHttp(404, 'Local não encontrado.');
  res.json({ ok: true });
});
