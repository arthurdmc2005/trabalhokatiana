import { api } from '../api.js';
import { estado } from '../estado.js';
import { iniciarSessao } from '../sessao.js';
import { navegar } from '../roteador.js';
import { avisar, html } from '../ui.js';
import { cabecalho, cadastrarEnvio, entrada, formulario } from './estrutura.js';

export default function entrar({ el, query, url }) {
  const cadastro = url.pathname.replace(/\/$/, '') === '/cadastro';
  const titulo = cadastro ? 'Criar conta' : 'Entrar';
  const pedido = query.get('voltar') || '/conta';
  let destino = new URL('/conta', url.origin);
  if (pedido.startsWith('/')) {
    try { destino = new URL(pedido, url.origin); } catch { /* mantém o destino padrão */ }
  }
  const voltar = destino.origin === url.origin && !/^\/(?:entrar|cadastro|api)(?:\/|$)/.test(destino.pathname)
    ? destino.pathname + destino.search + destino.hash : '/conta';
  const alternar = (cadastro ? '/entrar' : '/cadastro') + '?voltar=' + encodeURIComponent(voltar);
  el.innerHTML = String(html`<div class="container acesso">
    ${cabecalho(titulo, cadastro ? 'Crie uma conta para salvar lugares e eventos no seu roteiro.' : 'Acesse seu roteiro e acompanhe suas contribuições.')}
    ${estado.usuario ? html`<p>Você está conectado como <strong>${estado.usuario.nome}</strong>.</p>
      <a class="botao" href="${voltar}">Continuar</a>` : html`
      ${formulario([
        cadastro ? entrada('nome', 'Nome', { autocomplete: 'name', exigido: true, limite: 80, minimo: 2 }) : '',
        entrada('email', 'E-mail', { tipo: 'email', autocomplete: 'email', exigido: true }),
        entrada('senha', cadastro ? 'Senha (mínimo de 8 caracteres)' : 'Senha', {
          tipo: 'password', autocomplete: cadastro ? 'new-password' : 'current-password',
          exigido: true, limite: 200, minimo: cadastro ? 8 : null, alternarSenha: true,
        }),
      ], titulo, 'form-vertical')}
      <p class="acesso__alternativa">${cadastro ? 'Já tem conta?' : 'Primeira vez por aqui?'}
        <a href="${alternar}">${cadastro ? 'Entrar' : 'Criar conta'}</a></p>
    `}
  </div>`);
  const form = el.querySelector('form');
  if (!form) return { titulo };
  const senha = form.elements.senha;
  const alternador = form.querySelector('[data-alternar-senha]');
  alternador.addEventListener('click', () => {
    const mostrar = senha.type === 'password';
    senha.type = mostrar ? 'text' : 'password';
    alternador.querySelector('span').textContent = mostrar ? 'Ocultar senha' : 'Mostrar senha';
    alternador.querySelector('use').setAttribute('href', mostrar ? '/icones.svg#eye-off' : '/icones.svg#eye');
  });
  cadastrarEnvio(form, async (dados) => {
    const { usuario } = await api.post('/auth/' + (cadastro ? 'registrar' : 'entrar'), dados);
    await iniciarSessao(usuario);
    avisar(cadastro ? 'Conta criada.' : 'Você entrou na sua conta.', 'ok');
    await navegar(voltar, { substituir: true });
  });
  return { titulo };
}
