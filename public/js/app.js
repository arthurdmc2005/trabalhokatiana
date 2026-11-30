// Ponto de entrada do front-end.
import { estado, aoMudarSessao, carregarMeta, ehAdmin } from './estado.js';
import { html, icone, avisar } from './ui.js';
import { rota, iniciarRoteador, navegar } from './roteador.js';
import { iniciarAcessibilidade } from './acessibilidade.js';
import { iniciarFavoritos } from './favoritos.js';
import { restaurarSessao, encerrarSessao } from './sessao.js';

/* --------------------------------- Rotas --------------------------------- */

rota('/', () => import('./paginas/inicio.js'), { nav: 'inicio' });
rota('/eventos', () => import('./paginas/eventos.js'), { nav: 'eventos' });
rota('/eventos/:id', () => import('./paginas/evento.js'), { nav: 'eventos' });
rota('/locais', () => import('./paginas/locais.js'), { nav: 'locais' });
rota('/locais/:id', () => import('./paginas/local.js'), { nav: 'locais' });
rota('/natureza', () => import('./paginas/natureza.js'), { nav: 'natureza' });
rota('/mapa', () => import('./paginas/mapa.js'), { nav: 'mapa' });
rota('/busca', () => import('./paginas/busca.js'));
rota('/acessibilidade', () => import('./paginas/acessibilidade.js'), { nav: 'acessibilidade' });
rota('/relatar-barreira', () => import('./paginas/relatar.js'), { nav: 'acessibilidade', exigeLogin: true });
rota('/contatos', () => import('./paginas/contatos.js'), { nav: 'contatos' });
rota('/sobre', () => import('./paginas/sobre.js'), { nav: 'sobre' });
rota('/entrar', () => import('./paginas/entrar.js'));
rota('/cadastro', () => import('./paginas/entrar.js'));
rota('/conta', () => import('./paginas/conta.js'), { exigeLogin: true });
rota('/roteiro', () => import('./paginas/roteiro.js'), { exigeLogin: true });
rota('/sugerir-evento', () => import('./paginas/sugerir.js'), { nav: 'eventos', exigeLogin: true });
rota('/admin', () => import('./paginas/admin.js'), { exigeLogin: true, exigeAdmin: true });

/* ----------------------------- Área da conta ----------------------------- */

const areaConta = document.getElementById('area-conta');

function desenharConta() {
  const u = estado.usuario;
  if (!u) {
    areaConta.innerHTML = String(html`
      <a class="conta-botao" href="/entrar" aria-label="Entrar ou criar conta">
        ${icone('log-in')} <span class="conta-botao__nome" style="max-width:none">Entrar</span>
      </a>`);
    return;
  }
  areaConta.innerHTML = String(html`
    <button type="button" class="conta-botao" id="botao-conta" aria-expanded="false" aria-controls="menu-conta" aria-label="Menu da conta de ${u.nome}">
      ${icone('user')} <span class="conta-botao__nome">${u.nome.split(' ')[0]}</span> ${icone('chevron-down')}
    </button>
    <div class="conta-menu" id="menu-conta" hidden>
      <p class="conta-menu__quem"><strong>${u.nome}</strong><span class="texto-suave">${u.email}</span></p>
      <a href="/roteiro">${icone('heart')} Meu roteiro</a>
      <a href="/conta">${icone('user')} Minha conta</a>
      <a href="/sugerir-evento">${icone('calendar-plus')} Sugerir evento</a>
      <a href="/relatar-barreira">${icone('flag')} Relatar barreira</a>
      ${ehAdmin() ? html`<a href="/admin">${icone('shield')} Painel administrativo</a>` : ''}
      <button type="button" data-sair>${icone('log-out')} Sair</button>
    </div>`);
}

function fecharMenuConta({ focar = false } = {}) {
  const botao = document.getElementById('botao-conta');
  const menu = document.getElementById('menu-conta');
  if (!botao || menu.hidden) return;
  menu.hidden = true;
  botao.setAttribute('aria-expanded', 'false');
  if (focar) botao.focus();
}

areaConta.addEventListener('click', async (evento) => {
  const botao = evento.target.closest('#botao-conta');
  if (botao) {
    const menu = document.getElementById('menu-conta');
    const abrir = menu.hidden;
    menu.hidden = !abrir;
    botao.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    if (abrir) menu.querySelector('a, button').focus();
    return;
  }
  if (evento.target.closest('[data-sair]')) {
    try {
      await encerrarSessao();
      avisar('Você saiu da sua conta.', 'ok');
      navegar('/');
    } catch (erro) {
      avisar(erro.message, 'erro');
    }
  }
});

document.addEventListener('click', (evento) => {
  if (!evento.target.closest('#area-conta')) fecharMenuConta();
});
document.addEventListener('keydown', (evento) => {
  if (evento.key !== 'Escape') return;
  fecharMenuConta({ focar: areaConta.contains(document.activeElement) });
  fecharMenuPrincipal({ focar: menuPrincipal.contains(document.activeElement) });
});

/* ------------------------- Menu principal (telas pequenas) ------------------------- */

const botaoMenu = document.getElementById('botao-menu');
const menuPrincipal = document.getElementById('menu-principal');

function fecharMenuPrincipal({ focar = false } = {}) {
  if (!menuPrincipal.hasAttribute('data-aberto')) return;
  menuPrincipal.removeAttribute('data-aberto');
  botaoMenu.setAttribute('aria-expanded', 'false');
  if (focar) botaoMenu.focus();
}

botaoMenu.addEventListener('click', () => {
  const abrir = !menuPrincipal.hasAttribute('data-aberto');
  menuPrincipal.toggleAttribute('data-aberto', abrir);
  botaoMenu.setAttribute('aria-expanded', abrir ? 'true' : 'false');
});

document.addEventListener('dpt:navegou', () => {
  fecharMenuPrincipal();
  fecharMenuConta();
});

/* --------------------------------- Busca geral --------------------------------- */

document.getElementById('form-busca').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const termo = evento.target.elements.q.value.trim();
  navegar(termo ? `/busca?q=${encodeURIComponent(termo)}` : '/busca');
});

/* -------------------------- Atalhos "ir para..." do topo -------------------------- */

document.querySelector('.atalhos').addEventListener('click', (evento) => {
  const link = evento.target.closest('a[data-atalho]');
  if (!link) return;
  evento.preventDefault();
  evento.stopPropagation();
  const alvo = document.querySelector(link.getAttribute('href'));
  if (!alvo) return;
  // Em telas pequenas o menu fica recolhido: abre antes de levar o foco.
  if (alvo === menuPrincipal && getComputedStyle(menuPrincipal).display === 'none') botaoMenu.click();
  alvo.scrollIntoView({ block: 'start' });
  (alvo === menuPrincipal ? menuPrincipal.querySelector('a') : alvo).focus({ preventScroll: true });
});

/* -------------------------------- Inicialização -------------------------------- */

aoMudarSessao(desenharConta);
iniciarAcessibilidade();
iniciarFavoritos();

try {
  await Promise.all([restaurarSessao(), carregarMeta()]);
} catch (erro) {
  console.error(erro);
}
desenharConta();
await iniciarRoteador();
