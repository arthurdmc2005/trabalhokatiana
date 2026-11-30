import { api } from '../api.js';
import { html } from '../ui.js';
import { cabecalho } from './estrutura.js';
import { linkExterno, linkItem } from './detalhe.js';

export default async function sobre({ el }) {
  const [{ itens: municipio }, { itens: fontes }] = await Promise.all([api.get('/municipio'), api.get('/fontes')]);
  const titulo = 'Sobre o projeto';
  el.innerHTML = String(html`<div class="container">
    ${cabecalho(titulo, 'Diamantina para Todos é um projeto acadêmico sobre acessibilidade, turismo e recursos naturais.')}
    <p>Arthur Dias · Dayvid Eduardo · Renan Azevedo</p>
    <section class="secao pilha"><h2>Diamantina em números</h2>
      <dl class="indicadores">${municipio.map((m) => html`<div class="painel"><dt>${m.rotulo}</dt><dd>${m.valor}</dd>
        <div>${linkExterno(m.fonte_url, m.fonte_nome || 'Fonte oficial')}</div></div>`)}</dl>
    </section>
    <section class="secao pilha" id="fontes"><h2>Fontes oficiais</h2>
      ${fontes.map((f) => html`<details class="painel"><summary>${f.nome} (${f.total})</summary>
        <ul>${f.paginas.map((p) => html`<li>
          ${linkExterno(p.url, 'Abrir referência oficial')}
          <ul>${p.itens.map((i) => html`<li>${i.id && ['local', 'evento'].includes(i.tipo) ? linkItem(i.tipo, i.id, i.item) : i.item}</li>`)}</ul>
        </li>`)}</ul>
      </details>`)}
    </section>
  </div>`);
  return { titulo };
}
