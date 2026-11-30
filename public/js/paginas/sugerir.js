import { api } from '../api.js';
import { navegar } from '../roteador.js';
import { avisar, html } from '../ui.js';
import { ehAdmin } from '../estado.js';
import { camposCatalogo, dadosCatalogo } from './editores.js';
import { cabecalho, cadastrarEnvio, formulario, todosOsItens } from './estrutura.js';

export default async function sugerir({ el }) {
  const locais = await todosOsItens('/locais');
  const admin = ehAdmin();
  const titulo = admin ? 'Cadastrar evento' : 'Sugerir evento';
  el.innerHTML = String(html`<div class="container">
    ${cabecalho(titulo, admin ? 'Registre a programação e cite a divulgação oficial.' : 'Inclua a divulgação oficial. A equipe de administração revisará a sugestão antes de publicar.')}
    ${formulario(camposCatalogo('evento', locais, {}, { admin }), admin ? 'Publicar evento' : 'Enviar sugestão')}
  </div>`);
  cadastrarEnvio(el.querySelector('form'), async (dados) => {
    const { id, status } = await api.post('/eventos', dadosCatalogo(dados, 'evento'));
    avisar(status === 'publicado' ? 'Evento publicado.' : 'Sugestão enviada para análise.', 'ok');
    await navegar(status === 'publicado' ? '/eventos/' + id : '/conta');
  });
  return { titulo };
}
