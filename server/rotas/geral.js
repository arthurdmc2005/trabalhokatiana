// Dados de apoio: categorias, recursos, contatos, município, fontes e números da plataforma.
import { Router } from 'express';
import { todos, um, hoje } from '../db.js';

export const rotasGerais = Router();

rotasGerais.get('/meta', (_req, res) => {
  const categorias = todos('SELECT id, slug, nome, tipo, grupo, icone, cor FROM categorias ORDER BY tipo, id');
  res.json({
    categorias_evento: categorias.filter((c) => c.tipo === 'evento'),
    categorias_local: categorias.filter((c) => c.tipo === 'local'),
    recursos: todos('SELECT id, slug, nome, descricao, publico, icone FROM recursos_acessibilidade ORDER BY id'),
    municipios: todos(
      `SELECT municipio FROM (
         SELECT municipio FROM eventos WHERE status = 'publicado'
         UNION SELECT municipio FROM locais
       ) ORDER BY municipio = 'Diamantina' DESC, municipio COLLATE NOCASE`,
    ).map((m) => m.municipio),
    hoje: hoje(),
  });
});

rotasGerais.get('/resumo', (_req, res) => {
  const dia = hoje();
  res.json({
    eventos_proximos: um(
      `SELECT COUNT(*) AS n FROM eventos WHERE status = 'publicado' AND COALESCE(data_fim, data_inicio) >= ?`, dia,
    ).n,
    eventos_total: um(`SELECT COUNT(*) AS n FROM eventos WHERE status = 'publicado'`).n,
    locais_total: um('SELECT COUNT(*) AS n FROM locais').n,
    locais_natureza: um(
      `SELECT COUNT(*) AS n FROM locais l JOIN categorias c ON c.id = l.categoria_id WHERE c.grupo = 'natureza'`,
    ).n,
    locais_com_info_acessibilidade: um(
      `SELECT COUNT(*) AS n FROM locais WHERE nivel_acessibilidade <> 'nao_informado'`,
    ).n,
    avaliacoes_total: um('SELECT COUNT(*) AS n FROM avaliacoes').n,
    municipios: um(
      `SELECT COUNT(*) AS n FROM (SELECT municipio FROM eventos WHERE status = 'publicado' UNION SELECT municipio FROM locais)`,
    ).n,
  });
});

rotasGerais.get('/contatos', (_req, res) => {
  res.json({ itens: todos('SELECT * FROM contatos_uteis ORDER BY ordem, nome COLLATE NOCASE') });
});

rotasGerais.get('/municipio', (_req, res) => {
  res.json({ itens: todos('SELECT * FROM dados_municipio ORDER BY ordem, rotulo') });
});

// Transparência: de onde vem cada informação publicada na plataforma.
rotasGerais.get('/fontes', (_req, res) => {
  const linhas = todos(
    `SELECT fonte_nome AS nome, fonte_url AS url, 'evento' AS tipo, titulo AS item, id AS item_id
       FROM eventos WHERE status = 'publicado' AND fonte_url IS NOT NULL
     UNION ALL
     SELECT fonte_nome, fonte_url, 'local', nome, id FROM locais WHERE fonte_url IS NOT NULL
     UNION ALL
     SELECT fonte_nome, fonte_url, 'contato', nome, id FROM contatos_uteis WHERE fonte_url IS NOT NULL
     UNION ALL
     SELECT fonte_nome, fonte_url, 'municipio', rotulo, NULL FROM dados_municipio WHERE fonte_url IS NOT NULL`,
  );
  const fontes = new Map();
  for (const linha of linhas) {
    const nome = linha.nome || 'Fonte oficial';
    if (!fontes.has(nome)) fontes.set(nome, { nome, total: 0, paginas: new Map() });
    const fonte = fontes.get(nome);
    fonte.total += 1;
    if (!fonte.paginas.has(linha.url)) fonte.paginas.set(linha.url, []);
    fonte.paginas.get(linha.url).push({ tipo: linha.tipo, item: linha.item, id: linha.item_id });
  }
  res.json({
    itens: [...fontes.values()]
      .map((f) => ({ nome: f.nome, total: f.total, paginas: [...f.paginas].map(([url, itens]) => ({ url, itens })) }))
      .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR')),
  });
});
