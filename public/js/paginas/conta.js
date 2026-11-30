import { api } from '../api.js';
import { estado, definirUsuario } from '../estado.js';
import { avisar, dataHora, estrelas, html, periodo, seloStatus, STATUS_EVENTO } from '../ui.js';
import { linkItem, mostraRelato } from './detalhe.js';
import { cabecalho, cadastrarEnvio, entrada, formulario } from './estrutura.js';

export default async function conta({ el }) {
  const [avaliacoes, relatos, sugestoes] = await Promise.all([
    api.get('/minhas/avaliacoes'), api.get('/relatos/meus'), api.get('/minhas/sugestoes'),
  ]);
  const titulo = 'Minha conta';
  el.innerHTML = String(html`<div class="container">
    ${cabecalho(titulo, estado.usuario.email)}
    <div class="grupo-botoes">
      <a class="botao botao--secundario" href="/roteiro">Meu roteiro</a>
      <a class="botao botao--secundario" href="/sugerir-evento">Sugerir evento</a>
      <a class="botao botao--secundario" href="/relatar-barreira">Relatar barreira</a>
    </div>
    <section class="secao"><h2>Meu perfil</h2>
      ${formulario([
        entrada('nome', 'Nome', { exigido: true, minimo: 2, limite: 80, valor: estado.usuario.nome, autocomplete: 'name' }),
        entrada('senha_atual', 'Senha atual (para alterar a senha)', { tipo: 'password', autocomplete: 'current-password' }),
        entrada('nova_senha', 'Nova senha', { tipo: 'password', autocomplete: 'new-password', minimo: 8, limite: 200 }),
      ], 'Salvar perfil')}
    </section>
    <div class="detalhe-grade">
      <section class="secao pilha"><h2>Meus relatos</h2>
        ${relatos.itens.length ? relatos.itens.map((r) => mostraRelato(r)) : html`<p>Você ainda não enviou relatos.</p>`}
      </section>
      <section class="secao pilha"><h2>Minhas sugestões</h2>
        ${sugestoes.itens.length ? sugestoes.itens.map((s) => html`<article class="painel"><h3>${linkItem('evento', s.id, s.titulo)}</h3>
          ${seloStatus(STATUS_EVENTO, s.status)} <p>${periodo(s.data_inicio, s.data_fim)}</p>
          ${s.motivo_rejeicao ? html`<p>${s.motivo_rejeicao}</p>` : ''}</article>`) : html`<p>Você ainda não sugeriu eventos.</p>`}
      </section>
    </div>
    <section class="secao pilha"><h2>Minhas avaliações</h2>
      ${avaliacoes.itens.length ? avaliacoes.itens.map((a) => html`<article class="painel">
        <h3>${linkItem(a.alvo_tipo, a.alvo_id, a.alvo_nome)}</h3>
        <p>Nota geral ${estrelas(a.nota)} · Acessibilidade ${estrelas(a.nota_acessibilidade)}</p>
        <p>${a.comentario}</p><p class="texto-suave">${dataHora(a.atualizado_em)}</p>
      </article>`) : html`<p>Você ainda não publicou avaliações.</p>`}
    </section>
  </div>`);
  cadastrarEnvio(el.querySelector('form'), async (dados, form) => {
    const { usuario } = await api.put('/auth/perfil', dados);
    definirUsuario(usuario);
    form.reset();
    form.elements.nome.value = usuario.nome;
    form.elements.nome.defaultValue = usuario.nome;
    avisar('Perfil atualizado.', 'ok');
  });
  return { titulo };
}
