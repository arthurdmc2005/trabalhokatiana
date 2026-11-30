import { atualizarUrl } from '../roteador.js';
import { html, icone, periodo, plural, seloNivel, vazioHtml } from '../ui.js';
import { api, consulta } from '../api.js';
import { estado } from '../estado.js';
import { cabecalho, entrada, todosOsItens } from './estrutura.js';
import { linkItem } from './detalhe.js';

const TIPOS = {
  local: { nome: 'Local turístico', legenda: 'Turismo', icone: 'landmark' },
  natureza: { nome: 'Atrativo natural', legenda: 'Natureza', icone: 'trees' },
  evento: { nome: 'Evento', legenda: 'Eventos', icone: 'calendar-days' },
};
const CENTRO = [-18.2448, -43.595];
const CIDADE = 'cidade-diamantina';
// Distritos do IBGE e localidades identificadas como fora da sede na agenda oficial.
const FORA_DA_CIDADE = /\b(?:biribiri|conselheiro mata|curralinho|desembargador otoni|extracao|guinda|inhai|mendanha|planalto de minas|sao joao da chapada|senador mourao|sopa)\b/;
const temCoordenadas = (p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
  && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180;
const posicao = (p) => [p.latitude, p.longitude];
const normalizar = (texto) => String(texto || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
const lerGeoJson = async (nome) => {
  try {
    const resposta = await fetch('/dados/' + nome + '.geojson');
    return resposta.ok ? await resposta.json() : null;
  } catch {
    return null;
  }
};

function simbolo(tipo) {
  return html`<span class="mapa-simbolo mapa-simbolo--${tipo}" aria-hidden="true">${icone(TIPOS[tipo].icone)}</span>`;
}

function localDoEvento(e) {
  return e.local_vinculado_nome || e.local_nome || '';
}

function dentroDoAnel(lon, lat, anel) {
  let dentro = false;
  for (let i = 0, anterior = anel.length - 1; i < anel.length; anterior = i++) {
    const [x, y] = anel[i];
    const [ax, ay] = anel[anterior];
    if ((y > lat) !== (ay > lat) && lon < x + (ax - x) * (lat - y) / (ay - y)) dentro = !dentro;
  }
  return dentro;
}

function eventoNaCidade(evento, area) {
  if (evento.tipo !== 'evento' || evento.municipio !== 'Diamantina') return false;
  if (FORA_DA_CIDADE.test(normalizar(evento.distrito)) || FORA_DA_CIDADE.test(normalizar(localDoEvento(evento)))) return false;
  if (!temCoordenadas(evento) || !area?.geometry) return true;
  const { type, coordinates } = area.geometry;
  const poligonos = type === 'Polygon' ? [coordinates] : coordinates;
  const { longitude, latitude } = evento;
  return poligonos.some(([contorno, ...furos]) => dentroDoAnel(longitude, latitude, contorno)
    && !furos.some((furo) => dentroDoAnel(longitude, latitude, furo)));
}

function metadados(p) {
  return [p.municipio, p.tipo === 'evento' ? periodo(p.data_inicio, p.data_fim) : p.categoria_nome].filter(Boolean).join(' · ');
}

function montarBase(L, mapa, { malha, regiao, ruas }, ativarCidade) {
  const estilos = {
    limite: { color: '#b1b6a3', weight: 1, dashArray: '5 5', fillColor: '#faf9ed', fillOpacity: .48 },
    parque: { color: '#719b74', weight: 1.25, fillColor: '#a7cc97', fillOpacity: .52 },
    rio: { color: '#77adc8', weight: 1.45, opacity: .83 },
    rodovia: { color: '#c99854', weight: 2.7, opacity: .95 },
    rua: { color: '#a8acb1', weight: 1.25, opacity: .86 },
    avenida: { color: '#929ba3', weight: 1.85, opacity: .95 },
  };
  for (const [nome, z] of Object.entries({ limite: 310, parque: 320, rio: 330, rua: 340, rodovia: 350, cidade: 440 })) {
    mapa.createPane(nome).style.zIndex = z;
  }

  if (malha) L.geoJSON(malha, { pane: 'limite', style: estilos.limite, interactive: false }).addTo(mapa);

  const linhas = (dados, tipo) => L.geoJSON(dados, {
    pane: tipo === 'avenida' ? 'rua' : tipo,
    filter: (f) => f.properties.tipo === tipo,
    style: estilos[tipo],
    onEachFeature: (feicao, camada) => {
      if (!feicao.properties.nome) return;
      const nome = document.createElement('span');
      nome.textContent = feicao.properties.nome;
      camada.bindTooltip(nome, { sticky: true, direction: 'top' });
    },
  });

  if (regiao) {
    const parques = linhas(regiao, 'parque').addTo(mapa);
    for (const tipo of ['rio', 'rodovia']) linhas(regiao, tipo).addTo(mapa);
    const rotulo = (nome, classe = '') => L.divIcon({
      className: 'mapa-cidade ' + classe, iconSize: [1, 1],
      html: String(html`<span>${nome}</span>`),
    });
    L.geoJSON(regiao, {
      filter: (f) => f.properties.tipo === 'cidade',
      pointToLayer(f, latlng) {
        const nome = f.properties.nome;
        const diam = nome === 'Diamantina';
        const m = L.marker(latlng, {
          pane: 'cidade', interactive: diam, keyboard: false,
          icon: diam ? L.divIcon({
            className: 'mapa-cidade', iconSize: [1, 1],
            html: String(html`<button type="button" data-cidade-mapa aria-label="Eventos na cidade de Diamantina">Diamantina</button>`),
          }) : rotulo(nome),
        });
        if (diam) m.on('add', () => {
          const botao = m.getElement().querySelector('button');
          L.DomEvent.disableClickPropagation(botao);
          botao.addEventListener('click', ativarCidade);
        });
        return m;
      },
    }).addTo(mapa);
    parques.eachLayer((camada) => {
      const nome = camada.feature.properties.nome.replace(/^Parque Estadual d[oa] /, '');
      L.marker(camada.getBounds().getCenter(), {
        pane: 'cidade', interactive: false, keyboard: false, icon: rotulo(nome, 'mapa-parque'),
      }).addTo(mapa);
    });
  }
  if (ruas) {
    const vias = L.layerGroup([linhas(ruas, 'rua'), linhas(ruas, 'avenida')]);
    const ajustarVias = () => {
      if (mapa.getZoom() >= 13) vias.addTo(mapa);
      else mapa.removeLayer(vias);
    };
    ajustarVias();
    mapa.on('zoomend', ajustarVias);
  }
  return regiao?.features?.find((f) => f.properties.tipo === 'cidade' && f.properties.nome === 'Diamantina')
    ?.geometry.coordinates.slice().reverse() || CENTRO;
}

// Marcadores próximos compartilham a mesma área de toque em zoom regional.
function agrupar(pontos, mapa, selecionado) {
  const grupos = [];
  const zoom = mapa.getZoom();
  const ordenados = [...pontos].sort((a, b) => Number(b.chave === selecionado) - Number(a.chave === selecionado));
  for (const p of ordenados) {
    const pixel = mapa.project(posicao(p), zoom);
    const grupo = grupos.find((g) => pixel.distanceTo(g.pixel) < (g.pontos[0].chave === selecionado ? .5 : 39));
    if (grupo) grupo.pontos.push(p);
    else grupos.push({ pixel, pontos: [p] });
  }
  return grupos;
}

export default async function mapa({ el, query }) {
  const alvo = query.get('alvo');
  const [locais, eventos, L, malha, regiao, ruas, areaUrbana] = await Promise.all([
    todosOsItens('/locais', { com_coordenadas: true }),
    todosOsItens('/eventos', { periodo: 'proximos' }),
    import('/vendor/leaflet/leaflet-src.esm.js'),
    lerGeoJson('malha-ibge'),
    lerGeoJson('mapa-regiao'),
    lerGeoJson('mapa-ruas'),
    lerGeoJson('diamantina-urbana'),
  ]);
  const eventosDaAgenda = new Set(eventos.map((evento) => evento.id));
  if (/^evento-\d+$/.test(alvo) && !eventos.some((e) => 'evento-' + e.id === alvo)) {
    try {
      const { evento } = await api.get('/eventos/' + alvo.slice(7));
      if (evento.status === 'publicado') eventos.push(evento);
    } catch (erro) {
      if (erro.status !== 404 && erro.status !== 400) throw erro;
    }
  }
  const itens = [
    ...locais.map((l) => ({ ...l, chave: 'local-' + l.id, tipo: l.categoria_grupo === 'natureza' ? 'natureza' : 'local', titulo: l.nome })),
    ...eventos.map((e) => ({ ...e, chave: 'evento-' + e.id, tipo: 'evento' })),
  ];
  const titulo = 'Mapa da região';
  el.innerHTML = String(html`<div class="container pagina-mapa">
    ${cabecalho(titulo)}
    <form class="painel mapa-filtros" aria-label="Filtros do mapa">
      <div class="mapa-busca">
        ${entrada('q', 'Buscar no mapa', { tipo: 'search', valor: query.get('q'), limite: 100 })}
        <button type="submit" class="botao">${icone('search')} Buscar</button>
      </div>
      <details class="mapa-opcoes" ${matchMedia('(min-width: 900px)').matches ? html`open` : ''}>
        <summary>${icone('sliders-horizontal')} Filtros <span data-filtros-mapa></span> ${icone('chevron-down')}</summary>
        <div class="mapa-opcoes__campos">
          ${entrada('tipo', 'O que mostrar', { valor: query.get('tipo'), escolhas: [
            ['', 'Todos os pontos'], ['local', 'Todos os locais'], ['natureza', 'Atrativos naturais'], ['evento', 'Eventos'],
          ] })}
          ${entrada('municipio', 'Área', { valor: query.get('cidade') === '1' ? CIDADE : query.get('municipio'), escolhas: [
            ['', 'Toda a região'], [CIDADE, 'Diamantina (cidade)'],
            ...estado.meta.municipios.map((m) => [m, m === 'Diamantina' ? 'Diamantina (município)' : m]),
          ] })}
        </div>
      </details>
    </form>
    <div class="mapa-acoes grupo-botoes">
      <button type="button" class="botao botao--secundario botao--p" data-enquadrar aria-label="Enquadrar os pontos filtrados">${icone('locate-fixed')} Enquadrar</button>
      <button type="button" class="botao botao--secundario botao--p" data-centro>${icone('calendar-days')} Eventos em Diamantina</button>
      <button type="button" class="botao botao--secundario botao--p" data-regiao hidden>Voltar à região</button>
      <a class="mapa-pular" href="#lista-mapa">Ir à lista</a>
    </div>
    <div class="mapa-grade">
      <section class="mapa-quadro" aria-label="Mapa interativo">
        <ul class="mapa-legenda" aria-label="Legenda do mapa">
          ${Object.entries(TIPOS).map(([tipo, t]) => html`<li data-legenda-tipo="${tipo}">${simbolo(tipo)} ${t.legenda}</li>`)}
        </ul>
        <div id="mapa-regiao" class="mapa-regiao" role="region" aria-label="Mapa de Diamantina e região" aria-describedby="mapa-instrucoes"></div>
        <p id="mapa-instrucoes" class="mapa-instrucoes">Selecione um marcador para abrir os detalhes. Um número indica pontos próximos entre si.</p>
      </section>
      <section class="mapa-lateral" id="lista-mapa" aria-labelledby="mapa-lista-titulo">
        <h2 id="mapa-lista-titulo">Pontos no mapa</h2>
        <p class="mapa-contagem" data-mapa-contagem role="status"></p>
        <div data-mapa-lista></div>
      </section>
    </div>
  </div>`);

  const caixa = el.querySelector('#mapa-regiao');
  const form = el.querySelector('form');
  const lista = el.querySelector('[data-mapa-lista]');
  const contagem = el.querySelector('[data-mapa-contagem]');
  const tituloLista = el.querySelector('#mapa-lista-titulo');
  const instrucoes = el.querySelector('#mapa-instrucoes');
  const botaoEnquadrar = el.querySelector('[data-enquadrar]');
  const botaoRegiao = el.querySelector('[data-regiao]');
  const botaoCidade = el.querySelector('[data-centro]');
  const opcoes = form.querySelector('details');
  const media = matchMedia('(min-width: 900px)');
  const ajustarOpcoes = () => { opcoes.open = media.matches; };
  let mapaLocal;
  let camadaMarcadores;
  let resultados = [];
  let visiveis = [];
  let filtrosAplicados;
  let selecionado = alvo;
  let grupos = [];

  function filtrosAtuais() {
    const { q, tipo, municipio } = form.elements;
    const cidade = municipio.value === CIDADE;
    return { q: q.value.trim(), tipo: cidade ? 'evento' : tipo.value, municipio: cidade ? 'Diamantina' : municipio.value, cidade };
  }

  function gravarUrl() {
    atualizarUrl('/mapa' + consulta({ ...filtrosAplicados, alvo: selecionado }));
  }

  function marcarNaLista() {
    lista.querySelectorAll('[data-ponto]').forEach((b) => {
      const ativo = b.dataset.ponto === selecionado;
      b.setAttribute('aria-pressed', String(ativo));
      b.closest('li').toggleAttribute('data-selecionado', ativo);
    });
  }

  function desenharLista() {
    const { cidade } = filtrosAplicados;
    tituloLista.textContent = cidade ? 'Eventos em Diamantina' : 'Pontos no mapa';
    contagem.textContent = cidade
      ? plural(resultados.length, 'evento', 'eventos') + ' · ' + visiveis.length + ' com ponto no mapa'
      : plural(visiveis.length, 'ponto encontrado', 'pontos encontrados');
    botaoEnquadrar.disabled = visiveis.length === 0;
    lista.innerHTML = String(resultados.length ? html`<ul class="mapa-lista">
      ${resultados.map((p) => html`<li>
        ${simbolo(p.tipo)}
        <div class="mapa-lista__info">
          <h3>${linkItem(p.tipo === 'evento' ? 'evento' : 'local', p.id, p.titulo)}</h3>
          <p>${metadados(p)}</p>
          ${cidade && localDoEvento(p) && localDoEvento(p) !== p.municipio ? html`<p>${localDoEvento(p)}</p>` : ''}
          ${seloNivel(p.nivel_acessibilidade)}
          ${!temCoordenadas(p) ? html`<p class="mapa-sem-ponto">Sem ponto no mapa</p>` : ''}
        </div>
        ${temCoordenadas(p) ? html`<button type="button" class="mapa-lista__localizar" data-ponto="${p.chave}" aria-label="Localizar ${p.titulo} no mapa" aria-pressed="false">
          ${icone('locate-fixed')}
        </button>` : ''}
      </li>`)}
    </ul>` : vazioHtml({
      titulo: cidade ? 'Nenhum evento encontrado na cidade' : 'Nenhum ponto encontrado',
      texto: cidade ? 'Consulte também a agenda completa de Diamantina.' : 'Tente outro nome ou altere os filtros.',
      acoes: cidade ? html`<a class="botao botao--secundario botao--p" href="/eventos?municipio=Diamantina">Abrir agenda</a>
        <button type="button" class="botao botao--fantasma botao--p" data-limpar-mapa>Voltar à região</button>`
        : html`<button type="button" class="botao botao--secundario botao--p" data-limpar-mapa>Limpar busca e filtros</button>`,
    }));
    marcarNaLista();
  }

  function enquadrar() {
    if (visiveis.length === 1) mapaLocal.setView(posicao(visiveis[0]), 14, { animate: false });
    else if (visiveis.length > 1) mapaLocal.fitBounds(visiveis.map(posicao), { padding: [35, 35], maxZoom: 13, animate: false });
  }

  function popup(grupo, ponto, acionador) {
    const itens = ponto ? [ponto] : grupo.pontos;
    const limites = L.latLngBounds(itens.map(posicao));
    const podeAproximar = itens.length > 1 && mapaLocal.getZoom() < 16
      && limites.getNorthWest().distanceTo(limites.getSouthEast()) > 10;
    const conteudo = document.createElement('div');
    conteudo.className = 'mapa-popup';
    conteudo.innerHTML = String(html`
      ${itens.length > 1 ? html`<p class="mapa-popup__grupo">${plural(itens.length, 'ponto nesta área', 'pontos nesta área')}</p>` : ''}
      ${podeAproximar ? html`<button type="button" class="botao botao--secundario botao--p" data-aproximar>${icone('search')} Aproximar grupo</button>` : ''}
      ${itens.map((p) => html`<article>
        <p class="mapa-popup__tipo">${simbolo(p.tipo)} ${TIPOS[p.tipo].nome}</p>
        <h3>${linkItem(p.tipo === 'evento' ? 'evento' : 'local', p.id, p.titulo)}</h3>
        <p>${metadados(p)}</p>
        ${seloNivel(p.nivel_acessibilidade)}
      </article>`)}
    `);
    const janela = L.popup({ maxWidth: 245, maxHeight: 230, offset: [0, -17] })
      .setLatLng(grupo.marcador.getLatLng()).setContent(conteudo).openOn(mapaLocal);
    if (acionador) {
      const devolverFoco = () => {
        if (acionador.isConnected) acionador.focus({ preventScroll: true });
        else caixa.focus({ preventScroll: true });
      };
      janela.getElement().addEventListener('keydown', (evento) => {
        if (evento.key !== 'Escape') return;
        evento.stopPropagation();
        mapaLocal.closePopup(janela);
        devolverFoco();
      });
      janela.getElement().querySelector('.leaflet-popup-close-button')?.addEventListener('click', devolverFoco);
    }
    conteudo.querySelector('[data-aproximar]')?.addEventListener('click', () => {
      mapaLocal.closePopup();
      mapaLocal.fitBounds(limites, { padding: [32, 32], maxZoom: 16, animate: false });
      caixa.focus({ preventScroll: true });
    });
    return janela;
  }

  function desenharMarcadores() {
    camadaMarcadores.clearLayers();
    grupos = agrupar(visiveis, mapaLocal, selecionado);
    for (const grupo of grupos) {
      const [p] = grupo.pontos;
      const varios = grupo.pontos.length > 1;
      const icon = L.divIcon({
        className: 'marcador-mapa',
        html: varios ? String(html`<span class="mapa-agrupado" aria-hidden="true">${grupo.pontos.length}</span>`) : String(simbolo(p.tipo)),
        iconSize: [42, 42],
      });
      const nome = varios ? plural(grupo.pontos.length, 'ponto próximo', 'pontos próximos') : p.titulo;
      grupo.marcador = L.marker(posicao(p), { icon, title: nome }).addTo(camadaMarcadores);
      const elemento = grupo.marcador.getElement();
      elemento.setAttribute('aria-label', nome);
      function abrirGrupo(focar) {
        selecionado = varios ? null : p.chave;
        marcarNaLista();
        gravarUrl();
        const janela = popup(grupo, null, focar ? elemento : null);
        if (focar) {
          janela.getElement()?.querySelector('.mapa-popup :is(button, a)')?.focus({ preventScroll: true });
        }
      }
      grupo.marcador.on('click', () => abrirGrupo(false));
      elemento.addEventListener('keydown', (evento) => {
        if (evento.key !== 'Enter' && evento.key !== ' ') return;
        evento.preventDefault();
        evento.stopPropagation();
        abrirGrupo(true);
      });
    }
  }

  function mostrar(ponto, acionador = null) {
    selecionado = ponto.chave;
    mapaLocal.setView(posicao(ponto), Math.max(mapaLocal.getZoom(), 15), { animate: false });
    desenharMarcadores();
    marcarNaLista();
    const grupo = grupos.find((g) => g.pontos.includes(ponto));
    if (!grupo) return;
    popup(grupo, ponto, acionador);
    if (acionador) {
      caixa.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      caixa.querySelector('.mapa-popup a')?.focus({ preventScroll: true });
      gravarUrl();
    }
  }

  function filtrar() {
    filtrosAplicados = filtrosAtuais();
    const { q, tipo, municipio, cidade } = filtrosAplicados;
    form.elements.tipo.disabled = cidade;
    if (cidade) form.elements.tipo.value = 'evento';
    botaoRegiao.hidden = !cidade;
    botaoCidade.hidden = cidade;
    caixa.toggleAttribute('data-mapa-cidade', cidade);
    el.querySelector('.mapa-legenda').toggleAttribute('data-mapa-cidade', cidade);
    instrucoes.textContent = cidade
      ? 'Os marcadores mostram os locais identificados. A lista também reúne eventos sem ponto no mapa.'
      : 'Selecione um marcador para abrir os detalhes. Um número indica pontos próximos entre si.';
    const qtdFiltros = Number(Boolean(tipo)) + Number(Boolean(municipio));
    form.querySelector('[data-filtros-mapa]').textContent = qtdFiltros ? '(' + qtdFiltros + ')' : '';
    const termos = normalizar(q).split(/\s+/).filter(Boolean);
    resultados = itens.filter((p) => {
      if (cidade ? !eventosDaAgenda.has(p.id) || !eventoNaCidade(p, areaUrbana) : !temCoordenadas(p)) return false;
      const corresponde = !tipo || (tipo === 'local' ? p.tipo !== 'evento' : p.tipo === tipo);
      const texto = normalizar([p.titulo, p.municipio, p.categoria_nome, p.endereco, localDoEvento(p)].filter(Boolean).join(' '));
      return corresponde && (!municipio || municipio === p.municipio) && termos.every((t) => texto.includes(t));
    });
    visiveis = resultados.filter(temCoordenadas);
    if (!visiveis.some((p) => p.chave === selecionado)) selecionado = null;
    desenharLista();
  }

  return { titulo, aoMontar() {
    mapaLocal = L.map(caixa, {
      scrollWheelZoom: false, zoomControl: false, maxZoom: 18, minZoom: 8, preferCanvas: true,
      zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false,
    }).setView(CENTRO, 12, { animate: false });
    L.control.zoom({ zoomInTitle: 'Aumentar zoom', zoomOutTitle: 'Diminuir zoom' }).addTo(mapaLocal);
    L.control.scale({ imperial: false }).addTo(mapaLocal);
    mapaLocal.attributionControl.setPrefix(false);
    mapaLocal.attributionControl.addAttribution('<a href="https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais/28971-base-de-faces-de-logradouros-do-brasil.html">IBGE</a> · <a href="https://geoportal.meioambiente.mg.gov.br/home">IDE-Sisema</a>');
    const centro = montarBase(L, mapaLocal, { malha, regiao, ruas }, ativarCidade);
    camadaMarcadores = L.layerGroup().addTo(mapaLocal);
    filtrar();
    ajustarVista();
    desenharMarcadores();
    mapaLocal.on('zoomend', desenharMarcadores);
    media.addEventListener('change', ajustarOpcoes);
    const alvoInicial = visiveis.find((p) => p.chave === selecionado);
    if (alvoInicial) mostrar(alvoInicial);

    function ajustarVista() {
      if (filtrosAplicados.cidade && visiveis.length < 2) mapaLocal.setView(centro, 14, { animate: false });
      else enquadrar();
    }

    function aplicarFiltros() {
      mapaLocal.closePopup();
      filtrar();
      ajustarVista();
      desenharMarcadores();
      gravarUrl();
    }
    function ativarCidade() {
      form.elements.q.value = '';
      form.elements.municipio.value = CIDADE;
      selecionado = null;
      aplicarFiltros();
      botaoRegiao.focus({ preventScroll: true });
    }
    function voltarRegiao() {
      form.elements.q.value = '';
      form.elements.tipo.value = '';
      form.elements.municipio.value = '';
      selecionado = null;
      aplicarFiltros();
      form.elements.q.focus();
    }
    form.addEventListener('submit', (e) => { e.preventDefault(); aplicarFiltros(); });
    form.addEventListener('change', (e) => { if (e.target.matches('select')) aplicarFiltros(); });
    botaoEnquadrar.addEventListener('click', () => {
      mapaLocal.closePopup();
      enquadrar();
    });
    botaoCidade.addEventListener('click', ativarCidade);
    botaoRegiao.addEventListener('click', voltarRegiao);
    lista.addEventListener('click', (e) => {
      const botao = e.target.closest('[data-ponto]');
      if (botao) mostrar(visiveis.find((p) => p.chave === botao.dataset.ponto), botao);
      else if (e.target.closest('[data-limpar-mapa]')) voltarRegiao();
    });
  }, aoSair: () => {
    media.removeEventListener('change', ajustarOpcoes);
    mapaLocal?.remove();
  } };
}
