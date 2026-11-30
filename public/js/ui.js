// Utilitários de interface: HTML seguro, ícones, datas, avisos, diálogos e formulários.

/* ------------------------------ HTML seguro ------------------------------ */

class HtmlSeguro {
  constructor(valor) { this.valor = valor; }
  toString() { return this.valor; }
}

const escapar = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function inserir(valor) {
  if (valor === null || valor === undefined || valor === false || valor === true) return '';
  if (valor instanceof HtmlSeguro) return valor.valor;
  if (Array.isArray(valor)) return valor.map(inserir).join('');
  return escapar(valor);
}

/**
 * Template literal que escapa automaticamente tudo o que é interpolado.
 * Só trechos criados por outro html`...` entram sem escape — assim nenhum dado
 * vindo do banco consegue injetar marcação na página.
 */
export function html(partes, ...valores) {
  let saida = '';
  partes.forEach((parte, i) => {
    saida += parte;
    if (i < valores.length) saida += inserir(valores[i]);
  });
  return new HtmlSeguro(saida);
}

/** Converte texto com quebras de linha em parágrafos. */
export function paragrafos(texto) {
  return String(texto || '')
    .split(/\n{2,}|\r\n\r\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => html`<p>${p}</p>`);
}

export function icone(nome, classe = '') {
  return html`<svg class="icone ${classe}" aria-hidden="true" focusable="false"><use href="/icones.svg#${nome}"/></svg>`;
}

/* --------------------------------- Datas --------------------------------- */

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

export { MESES, MESES_CURTOS };

/** "2026-12-05" -> { ano, mes (0-11), dia, semana (0-6) } sem depender de fuso horário. */
export function partesData(iso) {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const semana = new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay();
  return { ano, mes: mes - 1, dia, semana };
}

export function dataLonga(iso, { comSemana = true } = {}) {
  if (!iso) return '';
  const p = partesData(iso);
  const base = `${p.dia === 1 ? '1º' : p.dia} de ${MESES[p.mes]} de ${p.ano}`;
  return comSemana ? `${DIAS[p.semana]}, ${base}` : base;
}

export function dataCurta(iso) {
  if (!iso) return '';
  const p = partesData(iso);
  return `${String(p.dia).padStart(2, '0')}/${String(p.mes + 1).padStart(2, '0')}/${p.ano}`;
}

/** Período legível: "5 de dezembro de 2026" ou "5 a 8 de dezembro de 2026". */
export function periodo(inicio, fim) {
  if (!inicio) return 'Data a divulgar';
  if (!fim || fim === inicio) return dataLonga(inicio);
  const a = partesData(inicio);
  const b = partesData(fim);
  const dia = (p) => (p.dia === 1 ? '1º' : p.dia);
  if (a.ano === b.ano && a.mes === b.mes) return `${dia(a)} a ${dia(b)} de ${MESES[a.mes]} de ${a.ano}`;
  if (a.ano === b.ano) return `${dia(a)} de ${MESES[a.mes]} a ${dia(b)} de ${MESES[b.mes]} de ${a.ano}`;
  return `${dataLonga(inicio, { comSemana: false })} a ${dataLonga(fim, { comSemana: false })}`;
}

/** Data e hora vindas do banco ("2026-11-30 14:30:00", em UTC) no formato local. */
export function dataHora(texto) {
  if (!texto) return '';
  const data = new Date(`${texto.replace(' ', 'T')}Z`);
  if (Number.isNaN(data.getTime())) return texto;
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/* ------------------------- Acessibilidade: rótulos ------------------------- */

export const NIVEIS = {
  acessivel: { rotulo: 'Acessível', classe: 'selo--ok', icone: 'circle-check', descricao: 'Há informação oficial de que o local ou evento oferece condições de acesso para pessoas com deficiência ou mobilidade reduzida.' },
  parcial: { rotulo: 'Parcialmente acessível', classe: 'selo--atencao', icone: 'circle-minus', descricao: 'Parte dos espaços ou serviços é acessível, mas existem limitações.' },
  nao_acessivel: { rotulo: 'Acesso difícil', classe: 'selo--erro', icone: 'circle-x', descricao: 'A fonte oficial indica barreiras importantes (escadas, terreno acidentado, ausência de adaptações).' },
  nao_informado: { rotulo: 'Acessibilidade não informada', classe: '', icone: 'circle-help', descricao: 'As fontes oficiais consultadas não informam as condições de acessibilidade.' },
};

export function seloNivel(nivel) {
  const n = NIVEIS[nivel] || NIVEIS.nao_informado;
  return html`<span class="selo ${n.classe}">${icone(n.icone)} ${n.rotulo}</span>`;
}

export const PUBLICOS = {
  motora: 'Deficiência física e mobilidade reduzida',
  visual: 'Deficiência visual',
  auditiva: 'Deficiência auditiva',
  geral: 'Para todas as pessoas',
};

export const TIPOS_BARREIRA = {
  fisica: 'Barreira física (degrau, calçada, rampa, banheiro)',
  comunicacao: 'Comunicação (falta de Libras, legenda, audiodescrição)',
  sinalizacao: 'Sinalização (placas, braile, piso tátil)',
  atendimento: 'Atendimento',
  transporte: 'Transporte e estacionamento',
  digital: 'Site ou aplicativo',
  outra: 'Outra',
};

export const STATUS_RELATO = {
  aberto: { rotulo: 'Aberto', classe: 'selo--atencao', icone: 'circle-alert' },
  em_analise: { rotulo: 'Em análise', classe: 'selo--info', icone: 'clock' },
  resolvido: { rotulo: 'Resolvido', classe: 'selo--ok', icone: 'circle-check' },
  arquivado: { rotulo: 'Arquivado', classe: '', icone: 'archive' },
};

export const STATUS_EVENTO = {
  publicado: { rotulo: 'Publicado', classe: 'selo--ok', icone: 'circle-check' },
  pendente: { rotulo: 'Aguardando análise', classe: 'selo--atencao', icone: 'clock' },
  rejeitado: { rotulo: 'Não aprovado', classe: 'selo--erro', icone: 'circle-x' },
};

export function seloStatus(mapa, status) {
  const s = mapa[status] || { rotulo: status, classe: '', icone: 'info' };
  return html`<span class="selo ${s.classe}">${icone(s.icone)} ${s.rotulo}</span>`;
}

/** Estrelas (apenas visual) + texto equivalente para leitores de tela. */
export function estrelas(nota, { rotulo = 'Nota' } = {}) {
  if (nota === null || nota === undefined) return '';
  const cheias = Math.round(nota);
  return html`<span class="estrelas" role="img" aria-label="${rotulo}: ${formatarNota(nota)} de 5">
    ${[1, 2, 3, 4, 5].map((i) => (i <= cheias
      ? html`<svg class="icone" data-cheia aria-hidden="true"><use href="/icones.svg#star"/></svg>`
      : html`<svg class="icone" aria-hidden="true"><use href="/icones.svg#star"/></svg>`))}
  </span>`;
}

export const formatarNota = (nota) => Number(nota).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/* ------------------------- Avisos e leitores de tela ------------------------- */

/** Anuncia uma mensagem para leitores de tela sem mover o foco. */
export function anunciar(mensagem) {
  const regiao = document.getElementById('anuncio');
  regiao.textContent = '';
  setTimeout(() => { regiao.textContent = mensagem; }, 60);
}

/** Aviso rápido no canto da tela (também lido por leitores de tela). */
export function avisar(mensagem, tipo = 'info') {
  const area = document.getElementById('avisos');
  const el = document.createElement('div');
  el.className = `aviso-rapido aviso-rapido--${tipo}`;
  el.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  el.innerHTML = String(html`
    ${icone(tipo === 'erro' ? 'circle-alert' : tipo === 'ok' ? 'circle-check' : 'info')}
    <p>${mensagem}</p>
    <button type="button" aria-label="Fechar aviso">${icone('x')}</button>`);
  const fechar = () => el.remove();
  el.querySelector('button').addEventListener('click', fechar);
  area.append(el);
  setTimeout(fechar, tipo === 'erro' ? 9000 : 6000);
}

/* --------------------------------- Diálogos --------------------------------- */

/**
 * Abre um diálogo modal (elemento <dialog>: o navegador cuida de prender o foco
 * e de fechar com Esc). Devolve o elemento; ele é removido da página ao fechar.
 */
export function abrirDialogo({ titulo, conteudo, largo = false, aoFechar, acionador = document.activeElement } = {}) {
  const dialogo = document.createElement('dialog');
  dialogo.className = `dialogo${largo ? ' dialogo--largo' : ''}`;
  const idTitulo = `dlg-${Math.random().toString(36).slice(2, 8)}`;
  dialogo.setAttribute('aria-labelledby', idTitulo);
  dialogo.innerHTML = String(html`
    <div class="dialogo__cabecalho">
      <h2 id="${idTitulo}">${titulo}</h2>
      <button type="button" class="botao-fechar" data-fechar aria-label="Fechar">${icone('x')}</button>
    </div>
    ${conteudo}`);
  dialogo.addEventListener('click', (evento) => {
    if (evento.target.closest('[data-fechar]')) dialogo.close();
    // Clique no fundo escurecido (fora da caixa) também fecha.
    else if (evento.target === dialogo) {
      const caixa = dialogo.getBoundingClientRect();
      const fora = evento.clientX < caixa.left || evento.clientX > caixa.right || evento.clientY < caixa.top || evento.clientY > caixa.bottom;
      if (fora) dialogo.close();
    }
  });
  dialogo.addEventListener('close', () => {
    dialogo.remove();
    aoFechar?.(dialogo.returnValue);
    if (acionador?.isConnected) acionador.focus();
  });
  document.body.append(dialogo);
  dialogo.showModal();
  return dialogo;
}

/** Pede confirmação antes de uma ação. Resolve com true ou false. */
export function confirmar({ titulo, mensagem, acao = 'Confirmar', perigo = false }) {
  return new Promise((resolver) => {
    const dialogo = abrirDialogo({
      titulo,
      conteudo: html`
        <div class="dialogo__corpo"><p>${mensagem}</p></div>
        <div class="dialogo__rodape">
          <button type="button" class="botao botao--secundario" data-fechar>Cancelar</button>
          <button type="button" class="botao ${perigo ? 'botao--perigo' : ''}" data-confirmar>${acao}</button>
        </div>`,
      aoFechar: (valor) => resolver(valor === 'sim'),
    });
    dialogo.querySelector('[data-confirmar]').addEventListener('click', () => dialogo.close('sim'));
  });
}

/* -------------------------------- Formulários -------------------------------- */

/** Lê os campos de um formulário como objeto simples (checkbox múltiplo vira lista). */
export function lerFormulario(form) {
  const dados = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') {
      if (el.dataset.lista !== undefined) {
        if (!dados[el.name]) dados[el.name] = [];
        if (el.checked) dados[el.name].push(/^\d+$/.test(el.value) ? Number(el.value) : el.value);
      } else {
        dados[el.name] = el.checked;
      }
    } else if (el.type === 'radio') {
      if (el.checked) dados[el.name] = el.value;
      else if (!(el.name in dados)) dados[el.name] = null;
    } else {
      const senha = el.type === 'password' || /^(current|new)-password$/.test(el.autocomplete);
      dados[el.name] = el.value === '' || (!senha && el.value.trim() === '') ? null : el.value;
    }
  }
  return dados;
}

/** Limpa mensagens de erro do formulário. */
export function limparErros(form) {
  form.querySelectorAll('[aria-invalid="true"]').forEach((el) => el.removeAttribute('aria-invalid'));
  form.querySelectorAll('.campo__erro').forEach((el) => { el.textContent = ''; });
  const geral = form.querySelector('[data-erro-geral]');
  if (geral) {
    geral.hidden = true;
    geral.querySelector('p').textContent = '';
  }
}

/**
 * Mostra os erros devolvidos pela API junto de cada campo (ligados por
 * aria-describedby) e leva o foco ao primeiro campo com problema.
 */
export function mostrarErros(form, erro) {
  limparErros(form);
  const campos = erro.campos || {};
  let primeiro = null;
  for (const [nome, mensagem] of Object.entries(campos)) {
    const controle = form.elements[nome];
    const alvo = controle instanceof RadioNodeList ? controle[0] : controle;
    const caixaErro = form.querySelector(`[data-erro="${nome}"]`);
    if (caixaErro) caixaErro.textContent = mensagem;
    if (alvo) {
      alvo.setAttribute('aria-invalid', 'true');
      if (!primeiro) primeiro = alvo;
    }
  }
  const geral = form.querySelector('[data-erro-geral]');
  if (geral) {
    geral.querySelector('p').textContent = erro.message;
    geral.hidden = false;
  } else if (!primeiro) {
    avisar(erro.message, 'erro');
  }
  if (primeiro) primeiro.focus();
  else if (geral) geral.focus();
  anunciar(erro.message);
}

/** Bloco de erro geral para o topo dos formulários. */
export const erroGeral = () => html`
  <div class="aviso aviso--erro" data-erro-geral role="alert" tabindex="-1" hidden>
    ${icone('circle-alert')}<p></p>
  </div>`;

/**
 * Campo de formulário completo: rótulo, controle, ajuda e espaço para erro.
 * `controle` é um html`...` com o input/select/textarea (com id e name iguais a `nome`).
 */
export function campo({ nome, rotulo, controle, ajuda = null, opcional = false, largo = false }) {
  return html`
    <div class="campo ${largo ? 'campo--largo' : ''}">
      <label for="${nome}">${rotulo} ${opcional ? html`<span class="campo__opcional">(opcional)</span>` : ''}</label>
      ${controle}
      ${ajuda ? html`<p class="campo__ajuda" id="${nome}-ajuda">${ajuda}</p>` : ''}
      <p class="campo__erro" data-erro="${nome}" id="${nome}-erro"></p>
    </div>`;
}

/** Desabilita o botão de envio enquanto a requisição está em andamento. */
export async function comBotaoOcupado(botao, fn) {
  if (!botao) return fn();
  const original = botao.innerHTML;
  botao.disabled = true;
  botao.setAttribute('aria-busy', 'true');
  try {
    return await fn();
  } finally {
    botao.disabled = false;
    botao.removeAttribute('aria-busy');
    botao.innerHTML = original;
  }
}

/** Atraso para não disparar buscas a cada tecla. */
export function comAtraso(fn, ms = 300) {
  let temporizador;
  return (...args) => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => fn(...args), ms);
  };
}

export const carregandoHtml = (texto = 'Carregando…') => html`
  <div class="carregando" role="status"><span class="carregando__giro" aria-hidden="true"></span>${texto}</div>`;

export function vazioHtml({ iconeNome = 'search', titulo, texto, acoes = '' }) {
  return html`
    <div class="vazio">
      ${icone(iconeNome)}
      <h2>${titulo}</h2>
      <p>${texto}</p>
      ${acoes ? html`<div class="grupo-botoes">${acoes}</div>` : ''}
    </div>`;
}

export function migalhas(itens) {
  return html`
    <nav class="migalhas" aria-label="Você está em">
      <ol>
        <li><a href="/">Início</a></li>
        ${itens.map((item) => (item.href
          ? html`<li><a href="${item.href}">${item.rotulo}</a></li>`
          : html`<li aria-current="page">${item.rotulo}</li>`))}
      </ol>
    </nav>`;
}

/** Paginação simples (anterior / próxima). */
export function paginacaoHtml({ pagina, paginas }) {
  if (paginas <= 1) return '';
  return html`
    <nav class="paginacao" aria-label="Paginação">
      <button type="button" class="botao botao--secundario botao--p" data-pagina="${pagina - 1}" ${pagina <= 1 ? html`disabled` : ''}>
        ${icone('chevron-left')} Anterior
      </button>
      <p>Página ${pagina} de ${paginas}</p>
      <button type="button" class="botao botao--secundario botao--p" data-pagina="${pagina + 1}" ${pagina >= paginas ? html`disabled` : ''}>
        Próxima ${icone('chevron-right')}
      </button>
    </nav>`;
}
