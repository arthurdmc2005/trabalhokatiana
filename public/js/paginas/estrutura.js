import { api } from '../api.js';
import { html, icone, campo, erroGeral, lerFormulario, limparErros, mostrarErros, comBotaoOcupado } from '../ui.js';

export const cabecalho = (titulo, resumo) => html`
  <header class="cabecalho-pagina"><h1>${titulo}</h1>
    ${resumo ? html`<p class="cabecalho-pagina__resumo">${resumo}</p>` : ''}
  </header>`;

export function opcoes(itens, atual) {
  return itens.map(([valor, nome]) => html`<option value="${valor}" ${String(valor) === String(atual ?? '') ? html`selected` : ''}>${nome}</option>`);
}

export function entrada(nome, rotulo, { valor = '', tipo = 'text', exigido = false, escolhas, texto = false, autocomplete, limite, minimo, passo, alternarSenha = false } = {}) {
  const obrigatorio = exigido ? html`required` : '';
  const id = nome + (tipo === 'search' && nome === 'q' ? '-pagina' : '');
  const attrs = html`name="${nome}" aria-describedby="${id}-erro" ${obrigatorio}`;
  const controle = escolhas
    ? html`<select id="${id}" ${attrs}>${opcoes(escolhas, valor)}</select>`
    : texto
      ? html`<textarea id="${id}" ${attrs} rows="4" maxlength="${limite || 4000}">${valor ?? ''}</textarea>`
      : html`<input id="${id}" ${attrs} type="${tipo}" value="${valor ?? ''}"
          ${autocomplete ? html`autocomplete="${autocomplete}"` : ''}
          ${limite ? html`maxlength="${limite}"` : ''}
          ${minimo ? html`minlength="${minimo}"` : ''}
          ${passo ? html`step="${passo}"` : ''}>`;
  const controleComBotao = alternarSenha ? html`<div class="campo-senha">
    ${controle}
    <button type="button" class="botao botao--secundario" aria-controls="${id}" data-alternar-senha>
      ${icone('eye')} <span>Mostrar senha</span>
    </button>
  </div>` : controle;
  return campo({ nome: id, rotulo, controle: controleComBotao, largo: texto });
}

export function cadastrarEnvio(form, enviar) {
  form.addEventListener('submit', (evento) => {
    evento.preventDefault();
    limparErros(form);
    const botao = evento.submitter || form.querySelector('[type="submit"]');
    comBotaoOcupado(botao, async () => {
      try {
        await enviar(lerFormulario(form), form);
      } catch (erro) {
        mostrarErros(form, erro);
      }
    });
  });
}

export function formulario(campos, acao, classe = '') {
  return html`<form class="painel pilha ${classe}">${erroGeral()}<div class="form-grade">${campos}</div>
    <div><button type="submit" class="botao">${acao}</button></div></form>`;
}

export async function todosOsItens(caminho, parametros = {}) {
  const primeiro = await api.get(caminho, { ...parametros, limite: 200 });
  const demais = await Promise.all(Array.from({ length: primeiro.paginas - 1 }, (_, i) =>
    api.get(caminho, { ...parametros, limite: 200, pagina: i + 2 })));
  return [primeiro, ...demais].flatMap((resultado) => resultado.itens);
}
