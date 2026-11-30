import { api, consulta } from '../api.js';
import { estado } from '../estado.js';
import { navegar } from '../roteador.js';
import { cartaoEvento, cartaoLocal, listaCartoes } from '../cartoes.js';
import { dataCurta, html, icone, MESES, NIVEIS, paginacaoHtml, plural, vazioHtml } from '../ui.js';
import { cabecalho, entrada } from './estrutura.js';

const TIPOS = {
  eventos: ['Agenda de eventos', 'Programação cultural, feiras e festas de Diamantina e região.'],
  locais: ['Locais para visitar', 'Museus, igrejas, distritos e atrativos da região.'],
  natureza: ['Natureza e trilhas', 'Parques, cachoeiras e orientações para visitar a Serra do Espinhaço.'],
};
const PERIODOS = [['proximos', 'Próximos'], ['todos', 'Todos'], ['passados', 'Realizados'], ['sem_data', 'Sem data']];
const GRUPOS = [['patrimonio', 'Patrimônio'], ['natureza', 'Natureza'], ['distritos', 'Distritos'], ['servicos', 'Serviços']];
const ORDENACAO = [['', 'Nome'], ['acessibilidade', 'Nota de acessibilidade']];

function filtrosAtivos(filtros, categorias, recursos, niveis, natureza, itens) {
  const categoria = categorias.find((c) => c.slug === filtros.categoria);
  const grupo = !natureza && GRUPOS.find(([chave]) => chave === filtros.grupo);
  const [ano, mes] = (filtros.mes || '').split('-');
  const mesNome = MESES[Number(mes) - 1];
  return [
    ['categoria', categoria?.nome], ['municipio', filtros.municipio], ['grupo', grupo && grupo[1]],
    ['local_id', filtros.local_id && (itens.find((item) => item.local_vinculado_nome)?.local_vinculado_nome || 'Local selecionado')],
    ['mes', mesNome && mesNome + ' de ' + ano],
    ['de', /^\d{4}-\d{2}-\d{2}$/.test(filtros.de) && 'De ' + dataCurta(filtros.de)],
    ['ate', /^\d{4}-\d{2}-\d{2}$/.test(filtros.ate) && 'Até ' + dataCurta(filtros.ate)],
    ['gratuito', filtros.gratuito === '1' && 'Apenas gratuitos'],
    ['ordenar', filtros.ordenar === 'acessibilidade' && 'Por nota de acessibilidade'],
    ...niveis.map((valor) => ['nivel', NIVEIS[valor]?.rotulo, valor]),
    ...recursos.map((slug) => ['recursos', estado.meta.recursos.find((r) => r.slug === slug)?.nome, slug]),
  ].filter(([, nome]) => nome);
}

export async function catalogo({ el, query }, tipo) {
  const evento = tipo === 'eventos';
  const natureza = tipo === 'natureza';
  const rota = '/' + tipo;
  const endpoint = evento ? '/eventos' : '/locais';
  const [titulo, resumo] = TIPOS[tipo];
  const filtros = Object.fromEntries([...query].filter(([chave]) => [
    'q', 'periodo', 'categoria', 'municipio', 'grupo', 'mes', 'de', 'ate', 'nivel', 'recursos', 'gratuito', 'ordenar', 'pagina', 'local_id',
  ].includes(chave)));
  if (evento) {
    filtros.periodo ||= 'proximos';
    // A API usa o mês inteiro quando a URL traz também datas específicas.
    if (/^\d{4}-(?:0[1-9]|1[0-2])$/.test(filtros.mes)) {
      delete filtros.de;
      delete filtros.ate;
    } else {
      delete filtros.mes;
    }
  }
  if (natureza) filtros.grupo = 'natureza';
  const resultado = await api.get(endpoint, filtros);
  const categorias = estado.meta[evento ? 'categorias_evento' : 'categorias_local']
    .filter((c) => !natureza || c.grupo === 'natureza');
  const recursos = (filtros.recursos || '').split(',').filter(Boolean);
  const niveis = (filtros.nivel || '').split(',').filter(Boolean);
  const ativos = filtrosAtivos(filtros, categorias, recursos, niveis, natureza, resultado.itens);
  const comFiltros = ativos.length || filtros.q || filtros.local_id || evento && filtros.periodo !== 'proximos';
  const intervalo = filtros.mes || filtros.de || filtros.ate;
  const campo = (nome, rotulo, escolhas, primeira) => entrada(nome, rotulo, { valor: filtros[nome], escolhas: [['', primeira], ...escolhas] });
  const urlFiltrada = (mudancas) => rota + consulta({ ...filtros, pagina: null, ...mudancas });
  const remover = (chave, valor) => urlFiltrada({
    [chave]: valor ? filtros[chave].split(',').filter((atual) => atual !== valor) : null,
  });

  el.innerHTML = String(html`
    <div class="container catalogo">
      ${cabecalho(titulo, resumo)}
      ${evento ? html`<nav class="periodos-agenda" aria-label="Período da agenda">
        ${PERIODOS.map(([periodo, nome]) => html`<a href="${urlFiltrada({ periodo, mes: null, de: null, ate: null })}"
          ${!intervalo && filtros.periodo === periodo ? html`aria-current="true"` : ''}>${nome}</a>`)}
      </nav>` : ''}
      <form class="filtros" aria-label="Filtros do catálogo">
        ${evento ? html`<input type="hidden" name="periodo" value="${filtros.periodo}">` : ''}
        <div class="filtros__principal filtros__busca">
          ${entrada('q', evento ? 'Buscar eventos' : 'Buscar locais', { tipo: 'search', valor: filtros.q, limite: 100 })}
          <button type="submit" class="botao">${icone('search')} Buscar</button>
        </div>
        <details>
          <summary>
            ${icone('sliders-horizontal')} Mais filtros
            ${ativos.length ? html`<span class="filtros__contagem" aria-label="${plural(ativos.length, 'filtro ativo', 'filtros ativos')}">${ativos.length}</span>` : ''}
            ${icone('chevron-down')}
          </summary>
          <div class="filtros__avancado">
            <div class="form-grade">
              ${campo('categoria', 'Categoria', categorias.map((c) => [c.slug, c.nome]), 'Todas as categorias')}
              ${campo('municipio', 'Município', estado.meta.municipios.map((m) => [m, m]), 'Todos os municípios')}
              ${evento ? [
                html`<fieldset><legend>Datas</legend>
                  <p class="texto-suave texto-p">Escolha um mês inteiro ou informe datas específicas.</p>
                  <div class="form-grade">
                    ${entrada('mes', 'Mês inteiro', { tipo: 'month', valor: filtros.mes })}
                    ${entrada('de', 'A partir de', { tipo: 'date', valor: filtros.de })}
                    ${entrada('ate', 'Até', { tipo: 'date', valor: filtros.ate })}
                  </div>
                </fieldset>`,
                html`<label class="marcar"><input name="gratuito" type="checkbox" value="1" ${filtros.gratuito === '1' ? html`checked` : ''}> Apenas gratuitos</label>`,
              ] : [
                natureza ? '' : campo('grupo', 'Tipo de atrativo', GRUPOS, 'Todos os tipos'),
                entrada('ordenar', 'Ordenar por', { valor: filtros.ordenar, escolhas: ORDENACAO }),
              ]}
            </div>
            <fieldset><legend>Nível de acessibilidade</legend><div class="grade-opcoes">
              ${Object.entries(NIVEIS).map(([valor, nivel]) => html`<label class="marcar">
                <input name="nivel" type="checkbox" value="${valor}" ${niveis.includes(valor) ? html`checked` : ''}> ${nivel.rotulo}
              </label>`)}
            </div></fieldset>
            <fieldset><legend>Recursos de acessibilidade</legend><div class="grade-opcoes">
              ${estado.meta.recursos.map((r) => html`<label class="marcar">
                <input name="recursos" type="checkbox" value="${r.slug}" ${recursos.includes(r.slug) ? html`checked` : ''}> ${r.nome}
              </label>`)}
            </div></fieldset>
            <div class="grupo-botoes"><button type="submit" class="botao">Aplicar filtros</button></div>
          </div>
        </details>
      </form>
      <section class="secao catalogo__resultados" aria-labelledby="resultado-catalogo">
        <div class="secao__cabecalho">
          <h2 id="resultado-catalogo">${plural(resultado.total, 'resultado', 'resultados')}</h2>
          ${comFiltros ? html`<a class="link-seta" href="${rota}">Limpar filtros</a>` : ''}
        </div>
        ${ativos.length ? html`<ul class="filtros-ativos" aria-label="Filtros aplicados">
          ${ativos.map(([chave, nome, valor]) => html`<li><a href="${remover(chave, valor)}" aria-label="Remover filtro ${nome}">${nome} ${icone('x')}</a></li>`)}
        </ul>` : ''}
        ${resultado.itens.length ? listaCartoes(resultado.itens, evento ? cartaoEvento : cartaoLocal)
          : vazioHtml({ titulo: 'Nenhum resultado', texto: 'Experimente outro termo ou ajuste os filtros.',
              acoes: evento ? html`<a class="botao" href="/eventos?periodo=todos">Ver todos os eventos</a>` : '' })}
        ${paginacaoHtml(resultado)}
      </section>
    </div>`);
  const form = el.querySelector('form');
  if (evento) form.addEventListener('change', (e) => {
    if (!e.target.value) return;
    const { mes, de, ate } = form.elements;
    if (e.target === mes) {
      de.value = '';
      ate.value = '';
    } else if (e.target === de || e.target === ate) {
      mes.value = '';
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    const parametros = Object.fromEntries(dados);
    parametros.nivel = dados.getAll('nivel');
    parametros.recursos = dados.getAll('recursos');
    parametros.local_id = filtros.local_id;
    if (!evento && !natureza && (filtros.grupo || '') !== parametros.grupo && filtros.categoria === parametros.categoria) parametros.categoria = '';
    navegar(rota + consulta(parametros) + '#resultado-catalogo');
  });
  el.querySelectorAll('[data-pagina]').forEach((b) => b.addEventListener('click', () => {
    navegar(rota + consulta({ ...filtros, pagina: b.dataset.pagina }) + '#resultado-catalogo');
  }));
  return { titulo };
}
