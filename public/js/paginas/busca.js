import { api, consulta } from '../api.js';
import { cartaoEvento, cartaoLocal, listaCartoes } from '../cartoes.js';
import { html, vazioHtml } from '../ui.js';
import { navegar } from '../roteador.js';
import { cabecalho, entrada } from './estrutura.js';

export default async function busca({ el, query }) {
  const q = (query.get('q') || '').trim().slice(0, 100);
  const [eventos, locais] = q ? await Promise.all([
    api.get('/eventos', { q, periodo: 'todos', limite: 6 }),
    api.get('/locais', { q, limite: 6 }),
  ]) : [];
  const secao = (titulo, resultado, cartao, destino) => html`<section class="secao">
    <div class="secao__cabecalho"><h2>${titulo} (${resultado.total})</h2>
      ${resultado.total > resultado.itens.length ? html`<a href="${destino}">Ver todos</a>` : ''}</div>
    ${resultado.total ? listaCartoes(resultado.itens, cartao) : html`<p>Nenhum resultado nesta categoria.</p>`}
  </section>`;
  el.innerHTML = String(html`<div class="container">
    ${cabecalho('Busca geral', 'Encontre eventos, locais turísticos e atrativos naturais.')}
    <form class="painel busca-pagina" role="search">${entrada('q', 'Termo de busca', { tipo: 'search', valor: q, limite: 100 })}
      <button class="botao" type="submit">Buscar</button></form>
    ${q ? eventos.total || locais.total ? [
      secao('Eventos', eventos, cartaoEvento, '/eventos' + consulta({ q, periodo: 'todos' })),
      secao('Locais', locais, cartaoLocal, '/locais' + consulta({ q })),
    ] : html`<section class="secao">${vazioHtml({ titulo: 'Nenhum resultado', texto: 'Experimente outro termo ou um nome mais curto.' })}</section>` : ''}
  </div>`);
  el.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    navegar('/busca' + consulta({ q: e.currentTarget.elements.q.value.trim() }));
  });
  return { titulo: 'Busca geral' };
}
