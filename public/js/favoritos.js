// Favoritos ("Meu roteiro"): guarda quais eventos e locais a pessoa salvou e
// mantém todos os botões de coração da página sincronizados.
import { api } from './api.js';
import { estado } from './estado.js';
import { html, icone, avisar } from './ui.js';
import { navegar } from './roteador.js';

const salvos = { evento: new Set(), local: new Set() };

export async function carregarFavoritos() {
  salvos.evento.clear();
  salvos.local.clear();
  if (!estado.usuario) return;
  try {
    const { eventos, locais } = await api.get('/favoritos');
    eventos.forEach((e) => salvos.evento.add(e.id));
    locais.forEach((l) => salvos.local.add(l.id));
  } catch { /* sem favoritos por enquanto */ }
}

export const ehFavorito = (tipo, id) => salvos[tipo].has(Number(id));

const rotulo = (salvo, nome) => (salvo ? `Remover ${nome} do meu roteiro` : `Salvar ${nome} no meu roteiro`);

/** Botão de coração para cartões. */
export function botaoFavorito(tipo, id, nome) {
  const salvo = ehFavorito(tipo, id);
  return html`
    <button type="button" class="botao-favorito nao-imprimir" data-favorito="${tipo}" data-id="${id}" data-nome="${nome}"
            aria-pressed="${salvo ? 'true' : 'false'}" aria-label="${rotulo(salvo, nome)}" title="${salvo ? 'Remover do meu roteiro' : 'Salvar no meu roteiro'}">
      ${icone('heart')}
    </button>`;
}

/** Botão com texto para as páginas de detalhe. */
export function botaoFavoritoTexto(tipo, id, nome) {
  const salvo = ehFavorito(tipo, id);
  return html`
    <button type="button" class="botao ${salvo ? '' : 'botao--secundario'}" data-favorito="${tipo}" data-id="${id}" data-nome="${nome}"
            data-com-texto aria-pressed="${salvo ? 'true' : 'false'}">
      ${icone('heart', salvo ? 'icone--cheio' : '')} <span>${salvo ? 'Salvo no meu roteiro' : 'Salvar no meu roteiro'}</span>
    </button>`;
}

function atualizarBotoes(tipo, id, salvo) {
  document.querySelectorAll(`[data-favorito="${tipo}"][data-id="${id}"]`).forEach((botao) => {
    botao.setAttribute('aria-pressed', salvo ? 'true' : 'false');
    if (botao.dataset.comTexto !== undefined) {
      botao.classList.toggle('botao--secundario', !salvo);
      botao.querySelector('.icone').classList.toggle('icone--cheio', salvo);
      botao.querySelector('span').textContent = salvo ? 'Salvo no meu roteiro' : 'Salvar no meu roteiro';
    } else {
      botao.setAttribute('aria-label', rotulo(salvo, botao.dataset.nome));
      botao.title = salvo ? 'Remover do meu roteiro' : 'Salvar no meu roteiro';
    }
  });
}

export function iniciarFavoritos() {
  document.addEventListener('click', async (evento) => {
    const botao = evento.target.closest('[data-favorito]');
    if (!botao) return;
    evento.preventDefault();
    const tipo = botao.dataset.favorito;
    const id = Number(botao.dataset.id);

    if (!estado.usuario) {
      avisar('Entre na sua conta para salvar eventos e locais no seu roteiro.');
      navegar(`/entrar?voltar=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    const salvar = !ehFavorito(tipo, id);
    botao.disabled = true;
    try {
      if (salvar) {
        await api.post('/favoritos', { alvo_tipo: tipo, alvo_id: id });
        salvos[tipo].add(id);
      } else {
        await api.delete(`/favoritos/${tipo}/${id}`);
        salvos[tipo].delete(id);
      }
      atualizarBotoes(tipo, id, salvar);
      avisar(salvar ? `${botao.dataset.nome} foi salvo no seu roteiro.` : `${botao.dataset.nome} foi removido do seu roteiro.`, 'ok');
      document.dispatchEvent(new CustomEvent('dpt:favorito', { detail: { tipo, id, salvo: salvar } }));
    } catch (erro) {
      avisar(erro.message, 'erro');
    } finally {
      botao.disabled = false;
    }
  });
}
