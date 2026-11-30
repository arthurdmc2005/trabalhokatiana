import { api, consulta } from '../api.js';
import { estado, carregarMeta } from '../estado.js';
import { navegar, recarregar } from '../roteador.js';
import { avisar, confirmar, html, lerFormulario, paginacaoHtml, periodo, seloStatus, STATUS_EVENTO, STATUS_RELATO, TIPOS_BARREIRA } from '../ui.js';
import { camposCatalogo, dadosCatalogo } from './editores.js';
import { linkExterno, linkItem, mostraRelato } from './detalhe.js';
import { cabecalho, cadastrarEnvio, entrada, formulario, todosOsItens } from './estrutura.js';

const SECOES = {
  resumo: 'Visão geral', eventos: 'Eventos e sugestões', locais: 'Locais',
  relatos: 'Barreiras', avaliacoes: 'Avaliações', usuarios: 'Usuários',
};
const INDICADORES = {
  eventos_publicados: 'Eventos publicados', eventos_proximos: 'Próximos eventos',
  sugestoes_pendentes: 'Sugestões pendentes', locais: 'Locais', usuarios: 'Usuários',
  avaliacoes: 'Avaliações', favoritos: 'Favoritos', relatos_abertos: 'Relatos em aberto',
};
const opcoesStatus = (mapa) => Object.entries(mapa).map(([id, s]) => [id, s.rotulo]);
const endereco = (secao, params) => '/admin' + consulta({ secao, ...params });
const mudar = async (caminho, dados, aviso) => {
  await api.put(caminho, dados);
  avisar(aviso, 'ok');
  await recarregar();
};
const excluir = async (caminho, nome) => {
  if (!await confirmar({ titulo: 'Confirmar exclusão', mensagem: 'Excluir ' + nome + '?', acao: 'Excluir', perigo: true })) return;
  await api.delete(caminho);
  await carregarMeta();
  avisar('Registro excluído.', 'ok');
  await recarregar();
};

function acoesCatalogo(tipo, item) {
  const secao = tipo === 'evento' ? 'eventos' : 'locais';
  return html`<div class="grupo-botoes">
    <a class="botao botao--secundario botao--p" href="${endereco(secao, { editar: item.id })}">Editar</a>
    <button type="button" class="botao botao--perigo botao--p" data-excluir="/${secao}/${item.id}" data-nome="${tipo === 'evento' ? item.titulo : item.nome}">Excluir</button>
  </div>`;
}

async function editor(secao, editar) {
  const tipo = secao === 'eventos' ? 'evento' : 'local';
  const endpoint = '/' + secao;
  const item = editar !== 'novo' ? (await api.get(endpoint + '/' + encodeURIComponent(editar)))[tipo] : {};
  const locais = tipo === 'evento' ? await todosOsItens('/locais') : [];
  return {
    conteudo: html`<h2>${item.id ? 'Editar ' : 'Cadastrar '}${tipo === 'evento' ? 'evento' : 'local'}</h2>
      <p><a href="${endereco(secao)}">Voltar à lista</a></p>
      ${formulario(camposCatalogo(tipo, locais, item, { admin: true }), 'Salvar')}`,
    ligar(el) {
      cadastrarEnvio(el.querySelector('form'), async (dados) => {
        const corpo = dadosCatalogo(dados, tipo);
        if (item.id) await api.put(endpoint + '/' + item.id, corpo);
        else await api.post(endpoint, corpo);
        await carregarMeta();
        avisar('Registro salvo.', 'ok');
        await navegar(endereco(secao));
      });
    },
  };
}

async function listarCatalogo(secao, query) {
  const evento = secao === 'eventos';
  const filtros = { q: query.get('q'), status: evento ? query.get('status') : null, pagina: query.get('pagina') };
  const lista = await api.get(evento ? '/admin/eventos' : '/locais', filtros);
  return {
    conteudo: html`<div class="grupo-botoes">
      <a class="botao" href="${endereco(secao, { editar: 'novo' })}">${evento ? 'Novo evento' : 'Novo local'}</a></div>
      <form class="painel busca-pagina" data-filtro>
        ${entrada('q', 'Buscar no cadastro', { tipo: 'search', valor: filtros.q, limite: 100 })}
        ${evento ? entrada('status', 'Situação', { valor: filtros.status, escolhas: [['', 'Todas'], ...opcoesStatus(STATUS_EVENTO)] }) : ''}
        <button class="botao botao--secundario" type="submit">Filtrar</button>
      </form>
      ${lista.itens.length ? lista.itens.map((item) => html`<article class="painel pilha">
        <h2>${linkItem(evento ? 'evento' : 'local', item.id, evento ? item.titulo : item.nome)}</h2>
        ${evento ? html`<div class="selos">${seloStatus(STATUS_EVENTO, item.status)} <span>${periodo(item.data_inicio, item.data_fim)}</span></div>` : ''}
        <p>${item.municipio} · ${item.categoria_nome} ${linkExterno(item.fonte_url, item.fonte_nome || 'Conferir divulgação oficial')}</p>
        ${acoesCatalogo(evento ? 'evento' : 'local', item)}
        ${evento ? formulario([
          entrada('status', 'Situação do evento', { valor: item.status, escolhas: opcoesStatus(STATUS_EVENTO) }),
          entrada('motivo_rejeicao', 'Motivo (se não aprovado)', { valor: item.motivo_rejeicao, limite: 500 }),
        ], 'Salvar situação', 'moderacao-evento') : ''}
      </article>`) : html`<p>Nenhum registro encontrado.</p>`}
      ${paginacaoHtml(lista)}`,
    ligar(el) {
      const filtro = el.querySelector('[data-filtro]');
      filtro.addEventListener('submit', (e) => {
        e.preventDefault();
        navegar(endereco(secao, lerFormulario(filtro)));
      });
      el.querySelectorAll('[data-pagina]').forEach((b) => b.addEventListener('click', () =>
        navegar(endereco(secao, { ...filtros, pagina: b.dataset.pagina }))));
      el.querySelectorAll('.moderacao-evento').forEach((form, i) => cadastrarEnvio(form, async (dados) => {
        await api.put('/admin/eventos/' + lista.itens[i].id + '/status', dados);
        await carregarMeta();
        avisar('Situação do evento atualizada.', 'ok');
        await recarregar();
      }));
    },
  };
}

async function moderacao(secao) {
  const { itens } = await api.get('/admin/' + secao);
  return {
    conteudo: itens.length ? itens.map((item) => {
      if (secao === 'relatos') return html`<article class="pilha">
        ${mostraRelato(item, item.local || TIPOS_BARREIRA[item.tipo])}
        ${formulario([
          entrada('status', 'Situação do relato', { valor: item.status, escolhas: opcoesStatus(STATUS_RELATO) }),
          entrada('resposta', 'Resposta ao relato', { valor: item.resposta, texto: true, limite: 1000 }),
        ], 'Salvar resposta')}
        <div><button type="button" class="botao botao--perigo botao--p" data-excluir="/admin/relatos/${item.id}" data-nome="este relato">Excluir relato</button></div>
      </article>`;
      if (secao === 'usuarios') return html`<article class="painel">
        <h2>${item.nome}</h2><p>${item.email} · ${item.papel === 'admin' ? 'Administração' : 'Visitante'}</p>
        ${item.id === estado.usuario.id ? '' : formulario([
          entrada('papel', 'Perfil de acesso', { valor: item.papel, escolhas: [['usuario', 'Visitante'], ['admin', 'Administração']] }),
        ], 'Atualizar acesso', 'form-papel')}
      </article>`;
      return html`<article class="painel">
        <h2>${linkItem(item.alvo_tipo, item.alvo_id, item.alvo_nome)}</h2>
        <p>${item.autor} · Nota geral ${item.nota}/5 · Acessibilidade ${item.nota_acessibilidade}/5</p>
        ${item.comentario ? html`<p>${item.comentario}</p>` : ''}
        <button type="button" class="botao botao--perigo botao--p" data-excluir="/avaliacoes/${item.id}" data-nome="esta avaliação">Excluir avaliação</button>
      </article>`;
    }) : html`<p>Nenhum registro disponível.</p>`,
    ligar(el) {
      const editaveis = secao === 'usuarios' ? itens.filter((u) => u.id !== estado.usuario.id) : itens;
      el.querySelectorAll('form').forEach((form, i) => cadastrarEnvio(form, (dados) => mudar(
        secao === 'usuarios' ? '/admin/usuarios/' + editaveis[i].id + '/papel' : '/admin/relatos/' + editaveis[i].id,
        dados, secao === 'usuarios' ? 'Acesso atualizado.' : 'Relato atualizado.',
      )));
    },
  };
}

export default async function admin({ el, query }) {
  const secao = Object.hasOwn(SECOES, query.get('secao')) ? query.get('secao') : 'resumo';
  let resultado;
  if (secao === 'resumo') {
    const { totais, eventos_por_categoria, locais_por_categoria } = await api.get('/admin/resumo');
    const categorias = (titulo, itens) => html`<section class="painel"><h2>${titulo}</h2><dl class="indicadores-lista">
      ${itens.filter((c) => c.total).map((c) => html`<div><dt>${c.nome}</dt><dd>${c.total}</dd></div>`)}
      </dl></section>`;
    resultado = { conteudo: html`<dl class="indicadores">
      ${Object.entries(totais).map(([id, total]) => html`<div class="painel"><dt>${INDICADORES[id]}</dt><dd>${total}</dd></div>`)}
      </dl><div class="detalhe-grade">${categorias('Eventos por categoria', eventos_por_categoria)}${categorias('Locais por categoria', locais_por_categoria)}</div>` };
  } else if (secao === 'eventos' || secao === 'locais') {
    resultado = query.has('editar') ? await editor(secao, query.get('editar')) : await listarCatalogo(secao, query);
  } else {
    resultado = await moderacao(secao);
  }
  const titulo = 'Painel administrativo';
  el.innerHTML = String(html`<div class="container">
    ${cabecalho(titulo, 'Gerencie o catálogo e as contribuições da comunidade.')}
    <nav aria-label="Seções da administração" class="grupo-botoes nav-admin">
      ${Object.entries(SECOES).map(([id, nome]) => html`<a class="botao botao--p ${id === secao ? '' : 'botao--secundario'}" href="${endereco(id)}" ${id === secao ? html`aria-current="page"` : ''}>${nome}</a>`)}
    </nav>
    <div class="pilha administra-conteudo">${resultado.conteudo}</div>
  </div>`);
  resultado.ligar?.(el);
  el.querySelectorAll('[data-excluir]').forEach((b) => b.addEventListener('click', async () => {
    try { await excluir(b.dataset.excluir, b.dataset.nome); } catch (erro) { avisar(erro.message, 'erro'); }
  }));
  // IDs de formulários repetidos são exclusivos para rótulos e mensagens acessíveis.
  el.querySelectorAll('form').forEach((form, i) => {
    for (const controle of form.querySelectorAll('[id]')) {
      const id = controle.id;
      const novo = id + '-admin-' + i;
      form.querySelector('label[for="' + id + '"]')?.setAttribute('for', novo);
      form.querySelector('[aria-describedby="' + id + '"]')?.setAttribute('aria-describedby', novo);
      controle.id = novo;
    }
  });
  return { titulo };
}
