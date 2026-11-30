import { api } from '../api.js';
import { html, paragrafos } from '../ui.js';
import { cabecalho } from './estrutura.js';
import { linkExterno } from './detalhe.js';

export default async function contatos({ el }) {
  const { itens } = await api.get('/contatos');
  const titulo = 'Contatos úteis';
  el.innerHTML = String(html`<div class="container">
    ${cabecalho(titulo, 'Canais oficiais para informações de turismo, cultura e visitação.')}
    <div class="grade-cartoes contatos-grade">
      ${itens.map((c) => html`<article class="painel">
        <p class="etiqueta">${c.categoria}</p><h2>${c.nome}</h2>${paragrafos(c.descricao)}
        ${c.telefone ? html`<p><strong>Telefone</strong><br><a href="tel:${c.telefone.replace(/[^+\d]/g, '')}">${c.telefone}</a></p>` : ''}
        ${c.email ? html`<p><strong>E-mail</strong><br><a href="mailto:${c.email}">${c.email}</a></p>` : ''}
        ${c.endereco ? html`<p><strong>Endereço</strong><br>${c.endereco}</p>` : ''}
        ${c.horario ? html`<p><strong>Horário</strong><br>${c.horario}</p>` : ''}
        ${c.site ? html`<p>${linkExterno(c.site, 'Site oficial')}</p>` : ''}
        ${c.fonte_url ? html`<p class="fonte-oficial">${linkExterno(c.fonte_url, c.fonte_nome || 'Fonte oficial')}</p>` : ''}
      </article>`)}
    </div>
  </div>`);
  return { titulo };
}
