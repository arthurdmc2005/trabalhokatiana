import { api } from '../api.js';
import { navegar } from '../roteador.js';
import { avisar, html, TIPOS_BARREIRA } from '../ui.js';
import { cabecalho, cadastrarEnvio, entrada, formulario, todosOsItens } from './estrutura.js';

export default async function relatar({ el, query }) {
  const locais = await todosOsItens('/locais');
  const titulo = 'Relatar barreira';
  el.innerHTML = String(html`<div class="container pagina-estreita">
    ${cabecalho(titulo, 'Descreva a barreira encontrada. Você pode acompanhar a resposta em Minha conta.')}
    ${formulario([
      entrada('local_id', 'Local cadastrado', { valor: query.get('local_id'), escolhas: [['', 'Outro local ou serviço'], ...locais.map((l) => [l.id, l.nome])] }),
      entrada('local_texto', 'Nome ou endereço de outro local', { limite: 160 }),
      entrada('tipo', 'Tipo de barreira', { exigido: true, escolhas: [['', 'Selecione'], ...Object.entries(TIPOS_BARREIRA)] }),
      entrada('descricao', 'Descrição da barreira', { texto: true, exigido: true, limite: 1500 }),
    ], 'Enviar relato')}
  </div>`);
  cadastrarEnvio(el.querySelector('form'), async (dados) => {
    await api.post('/relatos', dados);
    avisar('Relato registrado.', 'ok');
    await navegar('/conta');
  });
  return { titulo };
}
