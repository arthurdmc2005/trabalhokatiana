import { estado } from '../estado.js';
import { abrirPainelAcessibilidade } from '../acessibilidade.js';
import { html, icone, NIVEIS, PUBLICOS, seloNivel } from '../ui.js';
import { cabecalho } from './estrutura.js';

export default function acessibilidade({ el }) {
  const titulo = 'Acessibilidade';
  el.innerHTML = String(html`<div class="container">
    ${cabecalho(titulo, 'Consulte os recursos divulgados, as avaliações de visitantes e os relatos registrados para cada lugar.')}
    <div class="grupo-botoes">
      <a class="botao" href="/relatar-barreira">Relatar barreira</a>
      <a class="botao botao--secundario" href="/locais?nivel=acessivel,parcial">Locais com informações de acesso</a>
    </div>
    <section class="secao pilha"><h2>O que os níveis indicam</h2>
      <div class="grade-cartoes">${Object.entries(NIVEIS).map(([id, n]) => html`<article class="painel">
        <h3>${seloNivel(id)}</h3><p>${n.descricao}</p>
      </article>`)}</div>
    </section>
    <section class="secao pilha"><h2>Recursos disponíveis nos filtros</h2>
      <ul class="recursos-lista">${estado.meta.recursos.map((r) => html`<li>${icone(r.icone)}
        <div><strong>${r.nome}</strong><small>${PUBLICOS[r.publico]}</small><small>${r.descricao}</small>
          <a href="/locais?recursos=${r.slug}">Ver locais com este recurso</a></div>
      </li>`)}</ul>
    </section>
    <section class="secao prosa"><h2>Ferramentas do site</h2>
      <p>Ajuste a fonte, o contraste e o espaçamento, ou ative o tradutor VLibras nas opções de acessibilidade.</p>
      <button type="button" class="botao botao--secundario" data-opcoes-acessibilidade>${icone('sliders-horizontal')} Abrir opções de acessibilidade</button>
    </section>
  </div>`);
  const botao = el.querySelector('[data-opcoes-acessibilidade]');
  botao.addEventListener('click', () => abrirPainelAcessibilidade(botao));
  return { titulo };
}
