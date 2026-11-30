import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';

process.env.DB_PATH = ':memory:';
const [{ app }, { popularSeVazio }] = await Promise.all([
  import('../server/app.js'),
  import('../server/seed.js'),
]);

let servidor;
let base;
before(async () => {
  popularSeVazio();
  servidor = app.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  base = 'http://127.0.0.1:' + servidor.address().port;
});
after(() => servidor?.close());

function cliente() {
  let cookie = '';
  return async (caminho, { metodo = 'GET', corpo, status = 200 } = {}) => {
    const headers = cookie ? { Cookie: cookie } : {};
    if (corpo !== undefined) headers['Content-Type'] = 'application/json';
    const resposta = await fetch(base + caminho, { method: metodo, headers, body: JSON.stringify(corpo) });
    const sessao = resposta.headers.get('set-cookie');
    if (sessao) cookie = sessao.split(';')[0];
    const dados = resposta.headers.get('content-type')?.includes('application/json') ? await resposta.json() : await resposta.text();
    assert.equal(resposta.status, status, metodo + ' ' + caminho + ' ' + JSON.stringify(dados).slice(0, 340));
    return { dados, headers: resposta.headers };
  };
}

test('Catálogo público, filtros, detalhes, mapa, agenda e fontes', async () => {
  const get = cliente();
  const { dados: inicio } = await get('/');
  assert.match(inicio, /Diamantina para Todos/);
  const { dados: locais } = await get('/api/locais?q=museu&limite=2');
  assert.equal(locais.itens.length, 2);
  assert.ok(locais.paginas > 1);
  const { dados: natureza } = await get('/api/locais?grupo=natureza&recursos=cadeira-adaptada-trilha');
  assert.equal(natureza.itens.length, 3);
  assert.ok(natureza.itens.every((l) => l.categoria_grupo === 'natureza' && l.nivel_acessibilidade === 'parcial'));
  const { dados: eventos } = await get('/api/eventos?mes=2026-10&q=vesperata');
  assert.equal(eventos.itens.length, 2);
  const evento = eventos.itens[0];
  const { dados: detalhe } = await get('/api/eventos/' + evento.id);
  assert.match(detalhe.evento.fonte_url, /^https:/);
  const { dados: ics, headers } = await get('/api/eventos/' + evento.id + '/agenda.ics');
  assert.match(headers.get('content-type'), /^text\/calendar/);
  assert.match(ics, /BEGIN:VEVENT/);
  const { dados: fontes } = await get('/api/fontes');
  assert.ok(fontes.itens.some((f) => f.nome.includes('Prefeitura')));
  const { dados: contatos } = await get('/api/contatos');
  assert.ok(contatos.itens.every((c) => c.fonte_url.startsWith('https://')));
  const { dados: malha } = await get('/dados/malha-ibge.geojson');
  assert.equal((typeof malha === 'string' ? JSON.parse(malha) : malha).features.length, 5);
  for (const [arquivo, tipos] of [
    ['mapa-regiao', ['cidade', 'parque', 'rio', 'rodovia']],
    ['mapa-ruas', ['rua', 'avenida']],
  ]) {
    const { dados } = await get('/dados/' + arquivo + '.geojson');
    const { features } = typeof dados === 'string' ? JSON.parse(dados) : dados;
    assert.deepEqual(new Set(features.map((f) => f.properties.tipo)), new Set(tipos));
  }
  const { dados: area } = await get('/dados/diamantina-urbana.geojson');
  const recorte = typeof area === 'string' ? JSON.parse(area) : area;
  assert.equal(recorte.properties.nome, 'Área urbana de Diamantina');
  assert.ok(['Polygon', 'MultiPolygon'].includes(recorte.geometry.type));
});

test('Conta, favoritos, roteiro, avaliações, relatos e aprovação administrativa', async () => {
  const visitante = cliente();
  const admin = cliente();
  const publico = cliente();
  const { dados: { usuario } } = await visitante('/api/auth/registrar', {
    metodo: 'POST', corpo: { nome: 'Visitante Teste', email: 'visita@example.test', senha: 'minha senha 123' }, status: 201,
  });
  assert.equal(usuario.papel, 'usuario');
  const { dados: perfil } = await visitante('/api/auth/perfil', {
    metodo: 'PUT', corpo: { nome: 'Visitante Atualizado' },
  });
  assert.equal(perfil.usuario.nome, 'Visitante Atualizado');
  await visitante('/api/admin/resumo', { status: 403 });
  const { dados: { itens: [local] } } = await visitante('/api/locais?limite=1');
  const { dados: { itens: [evento] } } = await visitante('/api/eventos?mes=2026-10&limite=1');
  for (const [tipo, item] of [['evento', evento], ['local', local]]) {
    await visitante('/api/favoritos', { metodo: 'POST', corpo: { alvo_tipo: tipo, alvo_id: item.id }, status: 201 });
  }
  const { dados: roteiro } = await visitante('/api/favoritos');
  assert.deepEqual(roteiro.eventos.map((e) => e.id), [evento.id]);
  assert.deepEqual(roteiro.locais.map((l) => l.id), [local.id]);
  const { dados: agenda } = await visitante('/api/favoritos/agenda.ics');
  assert.match(agenda, /BEGIN:VCALENDAR/);
  await visitante('/api/favoritos/local/' + local.id, { metodo: 'DELETE' });
  assert.deepEqual((await visitante('/api/favoritos')).dados.locais, []);
  const corpoAvaliacao = { alvo_tipo: 'local', alvo_id: local.id, nota: 4, nota_acessibilidade: 3, comentario: 'Visita de teste' };
  const { dados: { id: avaliacao } } = await visitante('/api/avaliacoes', { metodo: 'POST', corpo: corpoAvaliacao, status: 201 });
  await visitante('/api/avaliacoes', { metodo: 'POST', corpo: { ...corpoAvaliacao, nota: 5 } });
  const { dados: { resumo } } = await publico('/api/avaliacoes?alvo_tipo=local&alvo_id=' + local.id);
  assert.equal(resumo.total, 1);
  assert.equal(resumo.media_geral, 5);
  await visitante('/api/avaliacoes/' + avaliacao, { metodo: 'DELETE' });

  const { dados: { id: relato } } = await visitante('/api/relatos', {
    metodo: 'POST', corpo: { local_id: local.id, tipo: 'fisica', descricao: 'Barreira simulada para teste da plataforma.' }, status: 201,
  });
  const { dados: { categorias_evento: [categoria] } } = await publico('/api/meta');
  const { dados: sugestao } = await visitante('/api/eventos', {
    metodo: 'POST', corpo: { titulo: 'Evento de teste', categoria_id: categoria.id, local_id: local.id,
      descricao: 'Evento simulado para teste da plataforma.', municipio: 'Diamantina', data_inicio: '2099-12-01',
      fonte_url: 'https://www.diamantina.mg.gov.br/portal/agenda' }, status: 201,
  });
  assert.equal(sugestao.status, 'pendente');
  const caminho = '/api/eventos/' + sugestao.id;
  await publico(caminho, { status: 404 });
  assert.equal((await visitante(caminho)).dados.evento.status, 'pendente');
  await admin('/api/auth/entrar', { metodo: 'POST', corpo: { email: 'admin@diamantina.local', senha: 'admin12345' } });
  await admin('/api/admin/eventos/' + sugestao.id + '/status', { metodo: 'PUT', corpo: { status: 'publicado' } });
  assert.equal((await publico(caminho)).dados.evento.status, 'publicado');
  await admin('/api/admin/relatos/' + relato, { metodo: 'PUT', corpo: { status: 'resolvido', resposta: 'Resposta do teste' } });
  const { dados: meusRelatos } = await visitante('/api/relatos/meus');
  assert.equal(meusRelatos.itens[0].status, 'resolvido');
  assert.equal(meusRelatos.itens[0].resposta, 'Resposta do teste');
  await visitante('/api/auth/sair', { metodo: 'POST', corpo: {} });
  await visitante('/api/favoritos', { status: 401 });
});

test('Administração cadastra, edita e exclui locais e eventos', async () => {
  const admin = cliente();
  const publico = cliente();
  await admin('/api/auth/entrar', { metodo: 'POST', corpo: { email: 'admin@diamantina.local', senha: 'admin12345' } });
  const { dados: meta } = await admin('/api/meta');
  const camposComuns = {
    descricao: 'Registro simulado para testar o catálogo.',
    municipio: 'Diamantina',
    fonte_url: 'https://www.diamantina.mg.gov.br/portal/turismo',
  };
  const corpoLocal = { ...camposComuns, nome: 'Local de teste', categoria_id: meta.categorias_local[0].id };
  const { dados: local } = await admin('/api/locais', { metodo: 'POST', corpo: corpoLocal, status: 201 });
  const caminhoLocal = '/api/locais/' + local.id;
  await admin(caminhoLocal, { metodo: 'PUT', corpo: { ...corpoLocal, nome: 'Local atualizado' } });
  assert.equal((await publico(caminhoLocal)).dados.local.nome, 'Local atualizado');
  const corpoEvento = { ...camposComuns, titulo: 'Evento administrativo', categoria_id: meta.categorias_evento[0].id, local_id: local.id };
  const { dados: evento } = await admin('/api/eventos', { metodo: 'POST', corpo: corpoEvento, status: 201 });
  assert.equal(evento.status, 'publicado');
  const caminhoEvento = '/api/eventos/' + evento.id;
  await admin(caminhoEvento, { metodo: 'PUT', corpo: { ...corpoEvento, titulo: 'Evento atualizado' } });
  assert.equal((await publico(caminhoEvento)).dados.evento.titulo, 'Evento atualizado');
  await admin(caminhoEvento, { metodo: 'DELETE' });
  await publico(caminhoEvento, { status: 404 });
  await admin(caminhoLocal, { metodo: 'DELETE' });
  await publico(caminhoLocal, { status: 404 });
});
