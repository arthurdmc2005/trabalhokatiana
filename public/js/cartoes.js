// Cartões de evento e de local, usados em várias páginas.
import { html, icone, partesData, MESES_CURTOS, periodo, seloNivel, estrelas, formatarNota, plural } from './ui.js';
import { botaoFavorito } from './favoritos.js';

/** Só aceita endereços http(s) em links externos. */
export function urlSegura(url) {
  return /^https?:\/\//i.test(String(url || '')) ? url : null;
}

export const ondeEvento = (e) =>
  [...new Set([e.local_nome || e.local_vinculado_nome, e.distrito, e.municipio].filter(Boolean))].join(' · ');

function blocoData(e) {
  if (!e.data_inicio) {
    return html`<div class="cartao-evento__data"><span class="cartao-evento__semdata">Data a divulgar</span></div>`;
  }
  const a = partesData(e.data_inicio);
  const varios = e.data_fim && e.data_fim !== e.data_inicio;
  const b = varios ? partesData(e.data_fim) : null;
  return html`
    <div class="cartao-evento__data" aria-hidden="true">
      <span class="cartao-evento__dia">${String(a.dia).padStart(2, '0')}</span>
      <span class="cartao-evento__mes">${MESES_CURTOS[a.mes]}</span>
      <span class="cartao-evento__ano">${a.ano}</span>
      ${b ? html`<span class="cartao-evento__ate">até ${String(b.dia).padStart(2, '0')} ${MESES_CURTOS[b.mes]}</span>` : ''}
    </div>`;
}

function resumoComunidade(item) {
  if (!item.total_avaliacoes) return '';
  return html`<span class="nota-linha" title="Nota de acessibilidade dada por visitantes">
    ${estrelas(item.media_acessibilidade, { rotulo: 'Acessibilidade segundo visitantes' })}
    <span aria-hidden="true">${formatarNota(item.media_acessibilidade)}</span>
    <span class="texto-suave texto-p">(${plural(item.total_avaliacoes, 'avaliação', 'avaliações')})</span>
  </span>`;
}

export function cartaoEvento(e, { nivelTitulo = 3 } = {}) {
  const titulo = nivelTitulo === 2
    ? html`<h2 class="cartao__titulo"><a href="/eventos/${e.id}">${e.titulo}</a></h2>`
    : html`<h3><a href="/eventos/${e.id}">${e.titulo}</a></h3>`;
  return html`
    <article class="cartao cartao-evento" style="--cor-cat: ${e.categoria_cor}">
      ${blocoData(e)}
      <div class="cartao-evento__corpo">
        <p class="etiqueta">${icone(e.categoria_icone)} ${e.categoria_nome}</p>
        ${titulo}
        <p class="meta">${icone('calendar')} <span>${periodo(e.data_inicio, e.data_fim)}${e.horario ? html` · ${e.horario}` : ''}</span></p>
        <p class="meta">${icone('map-pin')} <span>${ondeEvento(e)}</span></p>
        <div class="selos">
          ${e.data_inicio && !e.data_confirmada ? html`<span class="selo selo--atencao">${icone('clock')} Data prevista</span>` : ''}
          ${e.gratuito === true ? html`<span class="selo selo--info">${icone('ticket')} Gratuito</span>` : ''}
          ${seloNivel(e.nivel_acessibilidade)}
          ${(e.recursos || []).slice(0, 3).map((r) => html`<span class="selo selo--ok" title="${r.descricao}">${icone(r.icone)} ${r.nome}</span>`)}
          ${resumoComunidade(e)}
        </div>
      </div>
      ${botaoFavorito('evento', e.id, e.titulo)}
    </article>`;
}

export function cartaoLocal(l) {
  return html`
    <article class="cartao cartao-local" style="--cor-cat: ${l.categoria_cor}">
      <div class="cartao-local__capa" aria-hidden="true">${icone(l.categoria_icone)}</div>
      <div class="cartao-local__corpo">
        <p class="etiqueta">${l.categoria_nome}</p>
        <h3><a href="/locais/${l.id}">${l.nome}</a></h3>
        <p class="meta">${icone('map-pin')} <span>${[l.bairro_distrito, l.municipio].filter(Boolean).join(' · ')}</span></p>
        <p class="cartao-local__resumo">${l.descricao}</p>
        <div class="selos">
          ${seloNivel(l.nivel_acessibilidade)}
          ${(l.recursos || []).slice(0, 3).map((r) => html`<span class="selo selo--ok" title="${r.descricao}">${icone(r.icone)} ${r.nome}</span>`)}
          ${l.barreiras_abertas ? html`<span class="selo selo--atencao">${icone('triangle-alert')} ${plural(l.barreiras_abertas, 'barreira relatada', 'barreiras relatadas')}</span>` : ''}
          ${resumoComunidade(l)}
        </div>
      </div>
      ${botaoFavorito('local', l.id, l.nome)}
    </article>`;
}

export const listaCartoes = (itens, fn, classe = '') => html`
  <ul class="grade-cartoes ${classe}">${itens.map((item) => html`<li>${fn(item)}</li>`)}</ul>`;
