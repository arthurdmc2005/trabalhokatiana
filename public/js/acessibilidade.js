// Ferramentas de acessibilidade da própria interface: tamanho do texto, temas
// (claro, escuro, alto contraste), espaçamento, leitura em voz alta e VLibras.
// As preferências ficam salvas no navegador (localStorage).
import { html, icone, abrirDialogo, anunciar, avisar } from './ui.js';

const CHAVE = 'dpt:acessibilidade';
const TAMANHOS = ['pequena', 'normal', 'grande', 'maior', 'maxima'];
const NOMES_TAMANHO = { pequena: 'Pequeno', normal: 'Padrão', grande: 'Grande', maior: 'Muito grande', maxima: 'Máximo' };
const NOMES_TEMA = { claro: 'Claro', escuro: 'Escuro', contraste: 'Alto contraste' };

const raiz = document.documentElement;
let prefs = ler();
let estadoVLibras = 'inativo';

function ler() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {};
  } catch {
    return {};
  }
}

function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(prefs)); } catch { /* armazenamento indisponível */ }
}

const temaAtual = () => raiz.dataset.tema || 'claro';
const tamanhoAtual = () => prefs.fonte || 'normal';

function aplicar() {
  if (prefs.tema) raiz.dataset.tema = prefs.tema;
  if (prefs.fonte && prefs.fonte !== 'normal') raiz.dataset.fonte = prefs.fonte;
  else delete raiz.dataset.fonte;
  raiz.toggleAttribute('data-espacamento', Boolean(prefs.espacamento));
  if (prefs.espacamento) raiz.dataset.espacamento = 'amplo';
  if (prefs.semAnimacao) raiz.dataset.animacao = 'reduzida'; else delete raiz.dataset.animacao;
  if (prefs.destacarLinks) raiz.dataset.links = 'destacados'; else delete raiz.dataset.links;
  if (prefs.fonteSimples) raiz.dataset.tipografia = 'simples'; else delete raiz.dataset.tipografia;

  const botaoContraste = document.querySelector('[data-acao="contraste"]');
  botaoContraste?.setAttribute('aria-pressed', temaAtual() === 'contraste' ? 'true' : 'false');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', temaAtual() === 'claro' ? '#1d4a7a' : '#000000');
  document.dispatchEvent(new CustomEvent('dpt:tema', { detail: temaAtual() }));
}

function definir(mudancas, mensagem) {
  prefs = { ...prefs, ...mudancas };
  salvar();
  aplicar();
  if (mensagem) anunciar(mensagem);
}

function mudarTamanho(passo) {
  const i = TAMANHOS.indexOf(tamanhoAtual());
  const novo = TAMANHOS[Math.min(Math.max(i + passo, 0), TAMANHOS.length - 1)];
  if (novo === tamanhoAtual()) {
    anunciar(passo > 0 ? 'O texto já está no tamanho máximo.' : 'O texto já está no tamanho mínimo.');
    return;
  }
  definir({ fonte: novo }, `Tamanho do texto: ${NOMES_TAMANHO[novo]}.`);
}

function alternarContraste() {
  if (temaAtual() === 'contraste') {
    definir({ tema: prefs.temaAnterior || 'claro' }, 'Alto contraste desativado.');
  } else {
    definir({ temaAnterior: temaAtual(), tema: 'contraste' }, 'Alto contraste ativado.');
  }
}

/* ----------------------------- Leitura em voz alta ----------------------------- */

const voz = { lendo: false, fila: [], vigia: null };

function botaoOuvir() {
  return document.querySelector('[data-acao="ouvir"]');
}

function atualizarBotaoOuvir() {
  const botao = botaoOuvir();
  if (!botao) return;
  botao.setAttribute('aria-pressed', voz.lendo ? 'true' : 'false');
  botao.querySelector('[data-rotulo-ouvir]').textContent = voz.lendo ? 'Parar leitura' : 'Ouvir a página';
  botao.querySelector('use').setAttribute('href', `/icones.svg#${voz.lendo ? 'square' : 'volume-2'}`);
  botao.setAttribute('aria-label', voz.lendo ? 'Parar a leitura em voz alta' : 'Ouvir a página em voz alta');
}

export function pararLeitura() {
  if (!('speechSynthesis' in window)) return;
  voz.fila = [];
  clearTimeout(voz.vigia);
  window.speechSynthesis.cancel();
  if (voz.lendo) {
    voz.lendo = false;
    atualizarBotaoOuvir();
  }
}

/** Texto visível do conteúdo principal, dividido em trechos curtos (frases). */
function trechosDaPagina() {
  const principal = document.getElementById('conteudo');
  const copia = principal.cloneNode(true);
  copia.querySelectorAll('script, style, svg, button, select, input, textarea, .nao-ler, [aria-hidden="true"], .leaflet-container, dialog')
    .forEach((el) => el.remove());
  // Garante pausa entre blocos de texto.
  copia.querySelectorAll('h1, h2, h3, h4, p, li, dt, dd, th, td, summary, legend, label').forEach((el) => el.append('. '));
  const texto = copia.textContent.replace(/\s+/g, ' ').replace(/(\s*\.){2,}/g, '.').trim();
  const frases = texto.match(/[^.!?]+[.!?]*/g) || [];
  const trechos = [];
  let atual = '';
  for (const frase of frases) {
    if ((atual + frase).length > 220 && atual) {
      trechos.push(atual.trim());
      atual = '';
    }
    atual += frase;
  }
  if (atual.trim()) trechos.push(atual.trim());
  return trechos.filter((t) => /[\p{L}\p{N}]/u.test(t));
}

function falarProximo() {
  if (!voz.lendo) return;
  const trecho = voz.fila.shift();
  if (!trecho) {
    voz.lendo = false;
    atualizarBotaoOuvir();
    anunciar('Leitura concluída.');
    return;
  }
  const fala = new SpeechSynthesisUtterance(trecho);
  fala.lang = 'pt-BR';
  const vozPt = window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('pt'));
  if (vozPt) fala.voice = vozPt;
  fala.rate = 1;
  fala.onstart = () => clearTimeout(voz.vigia);
  fala.onend = falarProximo;
  fala.onerror = (evento) => {
    if (evento.error === 'canceled' || evento.error === 'interrupted') return;
    falhaDeVoz();
  };
  window.speechSynthesis.speak(fala);
}

function falhaDeVoz() {
  pararLeitura();
  avisar('Não foi possível iniciar a leitura em voz alta. Seu navegador pode não ter uma voz em português instalada; você também pode usar o leitor de tela do seu aparelho.', 'erro');
}

function alternarLeitura() {
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    avisar('Este navegador não oferece leitura em voz alta. Use o leitor de tela do seu aparelho.', 'erro');
    return;
  }
  if (voz.lendo) {
    pararLeitura();
    anunciar('Leitura interrompida.');
    return;
  }
  const trechos = trechosDaPagina();
  if (!trechos.length) return;
  window.speechSynthesis.cancel();
  voz.fila = trechos;
  voz.lendo = true;
  atualizarBotaoOuvir();
  // Se a fala não começar em alguns segundos, avisa em vez de ficar muda.
  clearTimeout(voz.vigia);
  voz.vigia = setTimeout(() => { if (voz.lendo && !window.speechSynthesis.speaking) falhaDeVoz(); }, 4000);
  falarProximo();
}

/* ----------------------------------- VLibras ----------------------------------- */

function carregarVLibras() {
  if (estadoVLibras === 'carregando' || estadoVLibras === 'pronto') return;
  const widget = document.querySelector('[vw]');
  const script = document.createElement('script');
  const atualizar = (estado) => {
    estadoVLibras = estado;
    document.dispatchEvent(new Event('dpt:vlibras'));
  };
  const falha = () => {
    widget.hidden = true;
    script.remove();
    atualizar('indisponivel');
  };
  script.src = 'https://vlibras.gov.br/app/vlibras-plugin.js';
  script.async = true;
  script.onload = () => {
    try {
      widget.hidden = false;
      // eslint-disable-next-line no-new
      new window.VLibras.Widget('https://vlibras.gov.br/app');
      // O widget espera o evento "load" da janela; como foi carregado depois, reenviamos.
      if (document.readyState === 'complete') window.dispatchEvent(new Event('load'));
      atualizar('pronto');
    } catch {
      falha();
    }
  };
  script.onerror = falha;
  atualizar('carregando');
  document.head.append(script);
}

/* ------------------------------ Painel de opções ------------------------------ */

function abrirPainel(acionador) {
  const opcao = (nome, rotulo, ajuda) => html`
    <label class="marcar">
      <input type="checkbox" name="${nome}" ${prefs[nome] ? html`checked` : ''}>
      <span><strong>${rotulo}</strong><br><span class="texto-suave texto-p">${ajuda}</span></span>
    </label>`;

  const textoLibras = {
    inativo: 'O tradutor precisa de internet.',
    pronto: 'Feche estas opções e use o botão azul do VLibras na lateral da tela.',
    carregando: 'Carregando o tradutor VLibras…',
    indisponivel: 'O tradutor está indisponível. Confira a conexão e tente novamente.',
  };
  const eventosPainel = new AbortController();

  const dialogo = abrirDialogo({
    titulo: 'Opções de acessibilidade',
    acionador,
    aoFechar: () => eventosPainel.abort(),
    conteudo: html`
      <form class="dialogo__corpo" id="form-acessibilidade">
        <fieldset>
          <legend>Aparência</legend>
          <div class="segmentos" role="group" aria-label="Tema de cores">
            ${Object.entries(NOMES_TEMA).map(([valor, nome]) => html`
              <button type="button" data-tema-opcao="${valor}" aria-pressed="${temaAtual() === valor ? 'true' : 'false'}">
                ${icone(valor === 'claro' ? 'sun' : valor === 'escuro' ? 'moon' : 'contrast')} ${nome}
              </button>`)}
          </div>
        </fieldset>

        <fieldset>
          <legend>Tamanho do texto</legend>
          <div class="grupo-botoes">
            <button type="button" class="botao botao--secundario botao--p" data-tamanho="-1" aria-label="Diminuir o texto">A−</button>
            <strong data-tamanho-atual aria-live="polite">${NOMES_TAMANHO[tamanhoAtual()]}</strong>
            <button type="button" class="botao botao--secundario botao--p" data-tamanho="1" aria-label="Aumentar o texto">A+</button>
          </div>
        </fieldset>

        <fieldset>
          <legend>Leitura</legend>
          ${opcao('espacamento', 'Espaçamento ampliado', 'Aumenta o espaço entre linhas, letras e palavras.')}
          ${opcao('fonteSimples', 'Títulos em fonte simples', 'Usa a fonte Atkinson Hyperlegible, criada para baixa visão, também nos títulos.')}
          ${opcao('destacarLinks', 'Destacar links', 'Sublinha e engrossa todos os links.')}
          ${opcao('semAnimacao', 'Reduzir animações', 'Desliga transições e movimentos da interface.')}
        </fieldset>

        <fieldset>
          <legend>Libras e leitura em voz alta</legend>
          <p><button class="botao botao--secundario" type="button" data-ativar-vlibras>
            ${icone('hand')} <span>Ativar VLibras</span>
          </button></p>
          <p class="texto-suave" data-status-vlibras role="status"></p>
          <p style="margin:0">${icone('volume-2')} <strong>Ouvir a página.</strong> O botão “Ouvir a página”, na barra superior, lê o conteúdo em voz alta usando a voz do navegador.</p>
        </fieldset>

        <fieldset>
          <legend>Atalhos de teclado</legend>
          <ul style="margin:0">
            <li><kbd>Alt</kbd> + <kbd>1</kbd> — ir para o conteúdo</li>
            <li><kbd>Alt</kbd> + <kbd>2</kbd> — ir para o menu</li>
            <li><kbd>Alt</kbd> + <kbd>3</kbd> — ir para a busca</li>
            <li><kbd>Alt</kbd> + <kbd>4</kbd> — ir para o rodapé</li>
          </ul>
          <p class="texto-suave texto-p" style="margin:.6rem 0 0">No Firefox, use <kbd>Alt</kbd> + <kbd>Shift</kbd> + número. Padrão recomendado pelo eMAG (Modelo de Acessibilidade em Governo Eletrônico).</p>
        </fieldset>
      </form>
      <div class="dialogo__rodape">
        <button type="button" class="botao botao--secundario" data-restaurar>${icone('rotate-ccw')} Restaurar padrão</button>
        <button type="button" class="botao" data-fechar>Concluir</button>
      </div>`,
  });

  const ativarVLibras = dialogo.querySelector('[data-ativar-vlibras]');
  const statusVLibras = dialogo.querySelector('[data-status-vlibras]');
  const atualizarVLibras = () => {
    const ativo = estadoVLibras === 'pronto';
    ativarVLibras.setAttribute('aria-disabled', String(ativo || estadoVLibras === 'carregando'));
    ativarVLibras.querySelector('span').textContent = ativo ? 'VLibras ativado' : 'Ativar VLibras';
    statusVLibras.textContent = textoLibras[estadoVLibras];
  };
  atualizarVLibras();
  ativarVLibras.addEventListener('click', carregarVLibras);
  document.addEventListener('dpt:vlibras', atualizarVLibras, { signal: eventosPainel.signal });

  const atualizarPainel = () => {
    dialogo.querySelectorAll('[data-tema-opcao]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.temaOpcao === temaAtual() ? 'true' : 'false'));
    dialogo.querySelector('[data-tamanho-atual]').textContent = NOMES_TAMANHO[tamanhoAtual()];
    dialogo.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = Boolean(prefs[c.name]); });
  };

  dialogo.addEventListener('click', (evento) => {
    const tema = evento.target.closest('[data-tema-opcao]');
    const tamanho = evento.target.closest('[data-tamanho]');
    if (tema) definir({ tema: tema.dataset.temaOpcao }, `Tema ${NOMES_TEMA[tema.dataset.temaOpcao]} ativado.`);
    else if (tamanho) mudarTamanho(Number(tamanho.dataset.tamanho));
    else if (evento.target.closest('[data-restaurar]')) {
      prefs = {};
      salvar();
      raiz.dataset.tema = 'claro';
      aplicar();
      anunciar('Opções de acessibilidade restauradas para o padrão.');
    } else return;
    atualizarPainel();
  });
  dialogo.addEventListener('change', (evento) => {
    if (evento.target.type === 'checkbox') definir({ [evento.target.name]: evento.target.checked });
  });
}

export function iniciarAcessibilidade() {
  aplicar();
  document.querySelector('.barra-acessibilidade').addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-acao]');
    if (!botao) return;
    const acao = botao.dataset.acao;
    if (acao === 'fonte-menor') mudarTamanho(-1);
    else if (acao === 'fonte-maior') mudarTamanho(1);
    else if (acao === 'contraste') alternarContraste();
    else if (acao === 'ouvir') alternarLeitura();
    else if (acao === 'painel') abrirPainel(botao);
  });
  atualizarBotaoOuvir();
  // Ao trocar de página, a leitura em andamento é interrompida.
  document.addEventListener('dpt:navegou', pararLeitura);
  window.addEventListener('beforeunload', pararLeitura);
}

export { abrirPainel as abrirPainelAcessibilidade };
