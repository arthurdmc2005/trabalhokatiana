import { api } from '../api.js';
import { cartaoEvento, cartaoLocal, listaCartoes } from '../cartoes.js';
import { html, vazioHtml } from '../ui.js';
import { cabecalho } from './estrutura.js';

export default async function roteiro({ el }) {
  const { eventos, locais } = await api.get('/favoritos');
  const titulo = 'Meu roteiro';
  function desenhar() {
    el.innerHTML = String(html`<div class="container">
      ${cabecalho(titulo, 'Eventos e locais que você salvou para planejar sua visita.')}
      ${eventos.some((e) => e.data_inicio) ? html`<p><a class="botao" href="/api/favoritos/agenda.ics" download>Baixar agenda do roteiro (.ics)</a></p>` : ''}
      <section class="secao"><h2>Eventos salvos</h2>${eventos.length ? listaCartoes(eventos, cartaoEvento)
        : vazioHtml({ titulo: 'Sem eventos salvos', texto: 'Escolha um evento na agenda e salve-o no roteiro.', acoes: html`<a class="botao" href="/eventos?periodo=todos">Ver eventos</a>` })}</section>
      <section class="secao"><h2>Locais salvos</h2>${locais.length ? listaCartoes(locais, cartaoLocal)
        : vazioHtml({ titulo: 'Sem locais salvos', texto: 'Use o botão de salvar nos locais de interesse.', acoes: html`<a class="botao" href="/locais">Explorar locais</a>` })}</section>
    </div>`);
  }
  function remover({ detail: { tipo, id, salvo } }) {
    if (salvo) return;
    const lista = tipo === 'evento' ? eventos : locais;
    const indice = lista.findIndex((item) => item.id === id);
    if (indice < 0) return;
    lista.splice(indice, 1);
    desenhar();
    el.querySelector('h1').setAttribute('tabindex', '-1');
    el.querySelector('h1').focus({ preventScroll: true });
  }
  desenhar();
  return { titulo,
    aoMontar: () => document.addEventListener('dpt:favorito', remover),
    aoSair: () => document.removeEventListener('dpt:favorito', remover),
  };
}
