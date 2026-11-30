import { api } from '../api.js';
import { html, icone, vazioHtml } from '../ui.js';
import { cartaoEvento, cartaoLocal, listaCartoes } from '../cartoes.js';

const GUIAS = [
  {
    icone: 'landmark', titulo: 'Patrimônio histórico',
    texto: 'Museus, igrejas e casarões.',
    href: '/locais?grupo=patrimonio',
  },
  {
    icone: 'trees', titulo: 'Natureza e trilhas',
    texto: 'Parques, cachoeiras e mirantes.',
    href: '/natureza',
  },
  {
    icone: 'accessibility', titulo: 'Condições de acesso',
    texto: 'Locais com informações de acessibilidade.',
    href: '/locais?nivel=acessivel,parcial',
  },
];

export default async function paginaInicio({ el }) {
  const [eventos, patrimonio, natureza] = await Promise.all([
    api.get('/eventos', { periodo: 'proximos', limite: 3 }),
    api.get('/locais', { grupo: 'patrimonio', limite: 2 }),
    api.get('/locais', { grupo: 'natureza', limite: 1 }),
  ]);
  const destaques = [...patrimonio.itens, ...natureza.itens];

  el.innerHTML = String(html`
    <section class="heroi" aria-labelledby="titulo-inicio">
      <div class="container heroi__grade">
        <div class="heroi__conteudo">
          <p class="heroi__local">${icone('map-pin')} Minas Gerais, Brasil</p>
          <h1 id="titulo-inicio">Explore Diamantina</h1>
          <p class="heroi__texto">Encontre eventos, lugares históricos e trilhas. Consulte as condições de acesso antes de planejar sua visita.</p>
          <div class="grupo-botoes">
            <a class="botao" href="/eventos">${icone('calendar-days')} Ver agenda</a>
            <a class="botao botao--secundario" href="/mapa">${icone('map')} Abrir mapa</a>
          </div>
        </div>
        <figure class="heroi__foto">
          <img src="/img/centro-historico-950.webp" srcset="/img/centro-historico-480.webp 480w, /img/centro-historico-950.webp 950w"
            sizes="(min-width: 1264px) 560px, (min-width: 850px) 46vw, calc(100vw - 32px)"
            width="950" height="713" fetchpriority="high"
            alt="Vista de Diamantina com telhados de cerâmica entre morros cobertos de vegetação.">
          <figcaption>Centro Histórico <span aria-hidden="true">·</span>
            <a href="https://bancodeimagens.iphan.gov.br/banco-imagens/diamantina/">Til Pestana / Iphan</a>
            <span><a href="https://creativecommons.org/licenses/by-nc/4.0/deed.pt-br">CC BY-NC 4.0</a></span>
          </figcaption>
        </figure>
      </div>
    </section>

    <div class="container">
      <section class="secao" aria-labelledby="titulo-proximos">
        <div class="secao__cabecalho">
          <h2 id="titulo-proximos">Próximos eventos</h2>
          <div class="grupo-botoes acoes-agenda">
            <a href="/eventos?gratuito=1">${icone('ticket')} Gratuitos</a>
            <a href="/eventos">Agenda completa ${icone('arrow-right')}</a>
          </div>
        </div>
        ${eventos.itens.length
          ? listaCartoes(eventos.itens, cartaoEvento)
          : vazioHtml({
            iconeNome: 'calendar', titulo: 'Nenhum evento com data marcada',
            texto: 'Veja os eventos tradicionais e as edições já realizadas.',
            acoes: html`<a class="botao" href="/eventos?periodo=sem_data">Eventos sem data divulgada</a>
                        <a class="botao botao--secundario" href="/eventos?periodo=passados">Edições realizadas</a>`,
          })}
      </section>

      <section class="secao" aria-labelledby="titulo-guias">
        <div class="secao__cabecalho"><h2 id="titulo-guias">Planeje sua visita</h2></div>
        <ul class="guias-inicio">
          ${GUIAS.map((guia) => html`<li>
            <a href="${guia.href}" class="guia-inicio">
              <span class="guia-inicio__icone">${icone(guia.icone)}</span>
              <span><strong>${guia.titulo}</strong><span class="guia-inicio__texto">${guia.texto}</span></span>
              ${icone('chevron-right', 'guia-inicio__seta')}
            </a>
          </li>`)}
        </ul>
      </section>

      ${destaques.length ? html`
        <section class="secao" aria-labelledby="titulo-lugares">
          <div class="secao__cabecalho">
            <h2 id="titulo-lugares">Lugares para conhecer</h2>
            <a class="link-seta" href="/locais">Ver todos os locais ${icone('arrow-right')}</a>
          </div>
          ${listaCartoes(destaques, cartaoLocal)}
        </section>` : ''}

      <section class="secao" aria-labelledby="titulo-participe">
        <div class="chamada">
          <div>
            <h2 id="titulo-participe">Participe do guia</h2>
            <p>Avise sobre barreiras de acessibilidade ou sugira um evento da região.</p>
          </div>
          <div class="grupo-botoes">
            <a class="botao" href="/relatar-barreira">${icone('flag')} Relatar barreira</a>
            <a class="botao botao--secundario" href="/sugerir-evento">${icone('calendar-plus')} Sugerir evento</a>
          </div>
        </div>
      </section>
    </div>`);

  return { titulo: null };
}
