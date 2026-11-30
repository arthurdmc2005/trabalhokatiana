// Roteador da aplicação de página única (History API), com cuidado de acessibilidade:
// a cada troca de página o título é atualizado, o foco vai para o conteúdo e a
// mudança é anunciada para leitores de tela.
import { estado, definirUsuario, ehAdmin } from './estado.js';
import { html, anunciar, carregandoHtml, vazioHtml, icone } from './ui.js';

const rotas = [];
let token = 0;
let aoSair = null;
let enderecoAtual = null; // caminho + query da página exibida
let primeiraCarga = true;

const NOME_SITE = 'Diamantina para Todos';

/** Registra uma rota. Ex.: rota('/eventos/:id', () => import('./paginas/evento.js'), { nav: 'eventos' }) */
export function rota(padrao, carregar, opcoes = {}) {
  const chaves = [];
  const expressao = new RegExp(
    `^${padrao.replace(/:[a-z]+/gi, (chave) => {
      chaves.push(chave.slice(1));
      return '([^/]+)';
    })}/?$`,
  );
  rotas.push({ padrao, expressao, chaves, carregar, ...opcoes });
}

function encontrar(caminho) {
  for (const r of rotas) {
    const casou = r.expressao.exec(caminho);
    if (casou) {
      const params = {};
      try {
        r.chaves.forEach((chave, i) => { params[chave] = decodeURIComponent(casou[i + 1]); });
      } catch {
        return null;
      }
      return { rota: r, params };
    }
  }
  return null;
}

export function navegar(destino, { substituir = false } = {}) {
  const url = new URL(destino, location.origin);
  if (substituir) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  return renderizar();
}

/** Atualiza só a URL (ex.: filtros), sem redesenhar a página. */
export function atualizarUrl(caminhoComQuery) {
  history.replaceState(null, '', caminhoComQuery);
  enderecoAtual = location.pathname + location.search;
}

/** Redesenha a página atual (ex.: depois de login/logout). */
export const recarregar = () => renderizar({ manterPosicao: true });

function marcarMenu(nav) {
  document.querySelectorAll('[data-nav]').forEach((link) => {
    if (link.dataset.nav === nav) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function paginaDeErro(titulo, texto, iconeNome = 'compass') {
  return html`
    <div class="container" style="padding-top: 3rem">
      <h1 class="so-leitor">${titulo}</h1>
      ${vazioHtml({
        iconeNome,
        titulo,
        texto,
        acoes: html`<a class="botao" href="/">${icone('house')} Ir para o início</a>
                    <a class="botao botao--secundario" href="/eventos">Ver eventos</a>`,
      })}
    </div>`;
}

async function renderizar({ manterPosicao = false } = {}) {
  const meuToken = ++token;
  const principal = document.getElementById('conteudo');
  const url = new URL(location.href);
  enderecoAtual = url.pathname + url.search;

  try { aoSair?.(); } catch (erro) { console.error(erro); }
  aoSair = null;
  document.dispatchEvent(new CustomEvent('dpt:navegou'));

  const achada = encontrar(url.pathname);

  // Páginas restritas
  if (achada?.rota.exigeLogin && !estado.usuario) {
    return navegar(`/entrar?voltar=${encodeURIComponent(enderecoAtual)}`, { substituir: true });
  }

  const atraso = setTimeout(() => {
    if (meuToken === token) principal.innerHTML = String(html`<div class="container">${carregandoHtml()}</div>`);
  }, 250);

  const el = document.createElement('div');
  let resultado = {};
  try {
    if (!achada) {
      resultado = { titulo: 'Página não encontrada' };
      el.innerHTML = String(paginaDeErro('Página não encontrada', 'O endereço acessado não existe ou foi alterado.'));
    } else if (achada.rota.exigeAdmin && !ehAdmin()) {
      resultado = { titulo: 'Acesso restrito' };
      el.innerHTML = String(paginaDeErro('Acesso restrito', 'Esta área é exclusiva da administração da plataforma.', 'shield'));
    } else {
      const modulo = await achada.rota.carregar();
      resultado = (await modulo.default({ el, params: achada.params, query: url.searchParams, url })) || {};
    }
  } catch (erro) {
    if (erro?.status === 404) {
      resultado = { titulo: 'Não encontrado' };
      el.innerHTML = String(paginaDeErro('Não encontramos este conteúdo', erro.message));
    } else if (erro?.status === 401) {
      clearTimeout(atraso);
      if (meuToken !== token) return;
      definirUsuario(null);
      return navegar(`/entrar?voltar=${encodeURIComponent(enderecoAtual)}`, { substituir: true });
    } else {
      console.error(erro);
      resultado = { titulo: 'Erro' };
      el.innerHTML = String(paginaDeErro('Algo deu errado', erro?.message || 'Não foi possível carregar esta página.', 'triangle-alert'));
    }
  }
  clearTimeout(atraso);
  if (meuToken !== token) {
    try { resultado.aoSair?.(); } catch { /* página descartada */ }
    return;
  }

  principal.replaceChildren(el);
  aoSair = resultado.aoSair || null;
  const titulo = resultado.titulo || NOME_SITE;
  document.title = resultado.titulo ? `${resultado.titulo} — ${NOME_SITE}` : `${NOME_SITE} — eventos e localidades com informação de acessibilidade`;
  marcarMenu(achada?.rota.nav || '');
  try { resultado.aoMontar?.(); } catch (erro) { console.error(erro); }

  if (primeiraCarga) {
    primeiraCarga = false;
    if (url.hash) irParaAncora(url.hash);
    return;
  }
  if (manterPosicao) return;

  if (url.hash && irParaAncora(url.hash)) return;
  window.scrollTo({ top: 0, behavior: 'instant' });
  const alvoFoco = principal.querySelector('h1') || principal;
  if (!alvoFoco.hasAttribute('tabindex')) alvoFoco.setAttribute('tabindex', '-1');
  alvoFoco.focus({ preventScroll: true });
  anunciar(`Página carregada: ${titulo}`);
}

function irParaAncora(hash) {
  let alvo = null;
  try { alvo = document.getElementById(decodeURIComponent(hash.slice(1))); } catch { /* âncora inválida */ }
  if (!alvo) return false;
  if (!alvo.hasAttribute('tabindex')) alvo.setAttribute('tabindex', '-1');
  alvo.scrollIntoView({ block: 'start' });
  alvo.focus({ preventScroll: true });
  return true;
}

export function iniciarRoteador() {
  // Links internos navegam sem recarregar a página.
  document.addEventListener('click', (evento) => {
    if (evento.defaultPrevented || evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
    const link = evento.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download') || link.dataset.externo !== undefined) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

    // Atalhos e âncoras dentro da mesma página: só leva o foco até o destino.
    if (url.pathname + url.search === enderecoAtual && url.hash) {
      evento.preventDefault();
      irParaAncora(url.hash);
      return;
    }
    evento.preventDefault();
    navegar(url.pathname + url.search + url.hash);
  });

  window.addEventListener('popstate', () => {
    if (location.pathname + location.search === enderecoAtual) return; // só mudou a âncora
    renderizar();
  });

  return renderizar();
}
