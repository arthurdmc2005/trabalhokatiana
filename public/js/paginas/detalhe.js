import { api } from '../api.js';
import { estado } from '../estado.js';
import { navegar, recarregar } from '../roteador.js';
import { botaoFavoritoTexto } from '../favoritos.js';
import { ondeEvento, urlSegura } from '../cartoes.js';
import { avisar, confirmar, dataHora, estrelas, html, icone, paragrafos, periodo, seloNivel, seloStatus, STATUS_EVENTO, STATUS_RELATO, TIPOS_BARREIRA } from '../ui.js';
import { cabecalho, cadastrarEnvio, entrada, formulario } from './estrutura.js';

export const linkExterno = (url, texto) => urlSegura(url) ? html`<a href="${url}" target="_blank" rel="noopener noreferrer">${texto} ${icone('external-link')}</a>` : '';
export const linkItem = (tipo, id, nome) => html`<a href="/${tipo === 'evento' ? 'eventos' : 'locais'}/${id}">${nome}</a>`;

export function recursosFormulario(selecionados = [], rotulo = 'Recursos de acessibilidade') {
  const ids = new Set(selecionados.map((r) => r.id));
  return html`<fieldset class="campo--largo"><legend>${rotulo}</legend><div class="grade-opcoes">
    ${estado.meta.recursos.map((r) => html`<label class="marcar">
      <input name="recursos" type="checkbox" value="${r.id}" data-lista ${ids.has(r.id) ? html`checked` : ''}> ${r.nome}
    </label>`)}
    </div></fieldset>`;
}

export function mostraRelato(r, titulo = r.local) {
  return html`<article class="painel">
    <h3>${titulo || TIPOS_BARREIRA[r.tipo]}</h3>
    ${seloStatus(STATUS_RELATO, r.status)}
    ${titulo ? html`<p>${TIPOS_BARREIRA[r.tipo]}</p>` : ''}
    ${paragrafos(r.descricao)}
    ${r.resposta ? html`<p><strong>Resposta da administração</strong></p>${paragrafos(r.resposta)}` : ''}
    <p class="texto-suave">${dataHora(r.criado_em)}</p>
  </article>`;
}

const definicoes = (itens) => html`<dl class="lista-def">${itens.filter(([, valor]) => valor).map(([rotulo, valor, simbolo]) =>
  html`<div>${icone(simbolo || 'info')}<dt>${rotulo}</dt><dd>${valor}</dd></div>`)}</dl>`;

function listaRecursos(recursos) {
  return html`<ul class="recursos-lista">${recursos.map((r) => html`<li>${icone(r.icone)}
    <div><strong>${r.nome}</strong>${r.descricao ? html`<small>${r.descricao}</small>` : ''}
      ${r.confirmacoes ? html`<small>${r.confirmacoes} ${r.confirmacoes === 1 ? 'confirmação' : 'confirmações'}</small>` : ''}
    </div>
  </li>`)}</ul>`;
}

function avaliacoesHtml(dados, tipo, id, voltar) {
  const minha = dados.itens.find((a) => a.minha);
  const notas = [['', 'Selecione'], ...[1, 2, 3, 4, 5].map((n) => [n, n + ' de 5'])];
  return html`
    <section class="secao pilha" aria-labelledby="titulo-avaliacoes">
      <h2 id="titulo-avaliacoes">Avaliações de visitantes</h2>
      ${dados.resumo.total ? html`<p>Nota geral ${estrelas(dados.resumo.media_geral)} · Acessibilidade ${estrelas(dados.resumo.media_acessibilidade)} · ${dados.resumo.total} avaliação(ões)</p>` : html`<p>Este item ainda não tem avaliações.</p>`}
      ${dados.itens.map((a) => html`<article class="painel">
        <h3>${a.autor}</h3><p>Nota geral ${estrelas(a.nota)} · Acessibilidade ${estrelas(a.nota_acessibilidade)}</p>
        ${paragrafos(a.comentario)}
        ${a.recursos?.length ? html`<p>Recursos observados: ${a.recursos.map((r) => r.nome).join(', ')}</p>` : ''}
        <p class="texto-suave">${dataHora(a.atualizado_em)}</p>
      </article>`)}
      ${estado.usuario ? html`<h3>${minha ? 'Editar minha avaliação' : 'Deixar uma avaliação'}</h3>
        ${formulario([
          entrada('nota', 'Nota geral', { escolhas: notas, exigido: true, valor: minha?.nota }),
          entrada('nota_acessibilidade', 'Nota de acessibilidade', { escolhas: notas, exigido: true, valor: minha?.nota_acessibilidade }),
          entrada('comentario', 'Comentário', { texto: true, limite: 1000, valor: minha?.comentario }),
          recursosFormulario(minha?.recursos, 'Recursos que você observou'),
        ], 'Salvar avaliação', 'form-avaliacao')}
        ${minha ? html`<div><button type="button" class="botao botao--perigo" data-excluir-avaliacao="${minha.id}">Excluir minha avaliação</button></div>` : ''}
      ` : html`<p><a href="/entrar?voltar=${encodeURIComponent(voltar)}">Entre na sua conta para avaliar</a></p>`}
    </section>`;
}

export async function detalhe({ el, params, url }, tipo) {
  const evento = tipo === 'evento';
  const caminho = evento ? '/eventos' : '/locais';
  const resposta = await api.get(caminho + '/' + encodeURIComponent(params.id));
  const item = resposta[tipo];
  const titulo = evento ? item.titulo : item.nome;
  const publicado = !evento || item.status === 'publicado';
  const avaliacoes = publicado ? await api.get('/avaliacoes', { alvo_tipo: tipo, alvo_id: item.id }) : null;
  const endereco = [item.endereco, item.bairro_distrito, item.municipio].filter(Boolean).join(' · ');
  const infos = evento ? [
    ['Data', periodo(item.data_inicio, item.data_fim), 'calendar'],
    ['Horário', item.horario, 'clock'], ['Periodicidade', item.periodicidade, 'calendar-days'],
    ['Local', ondeEvento(item), 'map-pin'], ['Endereço', item.endereco, 'signpost'],
    ['Entrada', item.gratuito ? 'Gratuita' : item.preco_texto, 'ticket'],
    ['Organização', item.organizador], ['Contato', item.contato], ['Site', linkExterno(item.site, 'Site do evento')],
  ] : [
    ['Endereço', endereco, 'map-pin'], ['Horário', item.horario, 'clock'], ['Entrada', item.entrada, 'ticket'],
    ['Telefone', item.telefone], ['E-mail', item.email], ['Site', linkExterno(item.site, 'Site do local')],
    ['Como chegar', item.como_chegar], ['Dificuldade', item.dificuldade], ['Visitação', item.regras_visitacao],
    ['Infraestrutura', item.infraestrutura], ['Órgão gestor', item.orgao_gestor], ['Proteção patrimonial', item.tombamento],
  ];
  el.innerHTML = String(html`<div class="container">
    ${cabecalho(titulo, item.categoria_nome)}
    <div class="selos">${seloNivel(item.nivel_acessibilidade)}
      ${!publicado ? seloStatus(STATUS_EVENTO, item.status) : ''}
      ${evento && item.data_inicio && !item.data_confirmada ? html`<span class="selo selo--atencao">Data prevista</span>` : ''}
    </div>
    ${item.motivo_rejeicao ? html`<p>${item.motivo_rejeicao}</p>` : ''}
    <div class="grupo-botoes acoes-detalhe nao-imprimir">
      ${publicado ? botaoFavoritoTexto(tipo, item.id, titulo) : ''}
      ${evento && item.data_inicio ? html`<a class="botao botao--secundario" href="/api/eventos/${item.id}/agenda.ics" download>Baixar agenda (.ics)</a>` : ''}
      ${item.latitude != null && item.longitude != null && publicado ? html`<a class="botao botao--secundario" href="/mapa?alvo=${tipo}-${item.id}">Ver no mapa</a>` : ''}
      ${!evento ? html`<a class="botao botao--secundario" href="/relatar-barreira?local_id=${item.id}">Relatar barreira</a>` : ''}
      ${evento && item.local_id ? html`<a class="botao botao--secundario" href="/locais/${item.local_id}">Ver local do evento</a>` : ''}
    </div>
    <div class="detalhe-grade secao">
      <section class="painel prosa"><h2>Sobre</h2>${paragrafos(item.descricao)}
        ${urlSegura(item.fonte_url) ? html`<p class="fonte-oficial">${linkExterno(item.fonte_url, item.fonte_nome || 'Ver fonte oficial')}</p>` : ''}
      </section>
      <section class="painel"><h2>${evento ? 'Serviço' : 'Informações para a visita'}</h2>${definicoes(infos)}</section>
    </div>
    <section class="secao pilha"><h2>Acessibilidade</h2>
      ${paragrafos(item.acessibilidade_info || 'Consulte os recursos listados e confirme as condições da visita com o local ou a organização.')}
      ${item.recursos?.length ? html`<h3>Recursos informados pela fonte</h3>${listaRecursos(item.recursos)}` : ''}
      ${item.recursos_comunidade?.length ? html`<h3>Recursos observados por visitantes</h3>${listaRecursos(item.recursos_comunidade)}` : ''}
    </section>
    ${item.proximos_eventos?.length ? html`<section class="secao"><h2>Próximos eventos neste local</h2><ul>
      ${item.proximos_eventos.map((e) => html`<li>${linkItem('evento', e.id, e.titulo)} · ${periodo(e.data_inicio, e.data_fim)}</li>`)}
      </ul></section>` : ''}
    ${item.barreiras?.length ? html`<section class="secao pilha"><h2>Barreiras relatadas pela comunidade</h2>${item.barreiras.map((r) => mostraRelato(r))}</section>` : ''}
    ${avaliacoes ? avaliacoesHtml(avaliacoes, tipo, item.id, url.pathname + url.search) : ''}
  </div>`);
  const form = el.querySelector('.form-avaliacao');
  if (form) cadastrarEnvio(form, async (dados) => {
    await api.post('/avaliacoes', { ...dados, alvo_tipo: tipo, alvo_id: item.id });
    avisar('Avaliação salva.', 'ok');
    await recarregar();
    document.getElementById('titulo-avaliacoes')?.setAttribute('tabindex', '-1');
    document.getElementById('titulo-avaliacoes')?.focus({ preventScroll: true });
  });
  const excluir = el.querySelector('[data-excluir-avaliacao]');
  excluir?.addEventListener('click', async () => {
    if (!await confirmar({ titulo: 'Excluir avaliação', mensagem: 'Deseja excluir sua avaliação?', acao: 'Excluir', perigo: true })) return;
    try {
      await api.delete('/avaliacoes/' + excluir.dataset.excluirAvaliacao);
      avisar('Avaliação excluída.', 'ok');
      await navegar(url.pathname + '#titulo-avaliacoes', { substituir: true });
    } catch (erro) { avisar(erro.message, 'erro'); }
  });
  return { titulo };
}
