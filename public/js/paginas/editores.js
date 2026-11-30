import { estado } from '../estado.js';
import { html, NIVEIS } from '../ui.js';
import { entrada } from './estrutura.js';
import { recursosFormulario } from './detalhe.js';

const comuns = [
  ['municipio', 'Município', { exigido: true, limite: 80 }],
  ['endereco', 'Endereço', { limite: 200 }],
  ['latitude', 'Latitude', { tipo: 'number', passo: 'any' }],
  ['longitude', 'Longitude', { tipo: 'number', passo: 'any' }],
  ['site', 'Site', { tipo: 'url' }],
  ['nivel_acessibilidade', 'Nível de acessibilidade', { escolhas: Object.entries(NIVEIS).map(([id, n]) => [id, n.rotulo]) }],
  ['acessibilidade_info', 'Condições de acessibilidade', { texto: true, limite: 1500 }],
  ['fonte_nome', 'Nome da fonte oficial', { limite: 160 }],
  ['fonte_url', 'Link da fonte oficial', { tipo: 'url', exigido: true }],
  ['descricao', 'Descrição', { texto: true, exigido: true }],
];

export function camposCatalogo(tipo, locais, item = {}, { admin = false } = {}) {
  const evento = tipo === 'evento';
  const categorias = estado.meta[evento ? 'categorias_evento' : 'categorias_local'];
  const padroes = { municipio: 'Diamantina', nivel_acessibilidade: 'nao_informado', data_confirmada: true };
  const controle = ([nome, rotulo, opcoes]) => {
    let valor = item[nome] ?? padroes[nome];
    if (evento && nome === 'latitude') valor = item.latitude_propria;
    if (evento && nome === 'longitude') valor = item.longitude_propria;
    return entrada(nome, rotulo, { valor, ...opcoes });
  };
  const especificos = evento ? [
    ['local_id', 'Local cadastrado', { escolhas: [['', 'Informar outro local'], ...locais.map((l) => [l.id, l.nome])] }],
    ['local_nome', 'Nome do local (se não cadastrado)', { limite: 160 }],
    ['distrito', 'Distrito', { limite: 80 }],
    ['data_inicio', 'Data de início', { tipo: 'date', exigido: !admin }],
    ['data_fim', 'Data de término', { tipo: 'date' }],
    ['horario', 'Horário', { limite: 120 }],
    ['data_confirmada', 'Data confirmada', { escolhas: [['true', 'Sim'], ['false', 'Ainda prevista']] }],
    ['periodicidade', 'Periodicidade', { limite: 120 }],
    ['gratuito', 'Entrada gratuita', { escolhas: [['', 'A consultar'], ['true', 'Sim'], ['false', 'Não']] }],
    ['preco_texto', 'Preço ou condições de entrada', { limite: 160 }],
    ['organizador', 'Organizador', { limite: 160 }],
    ['contato', 'Contato', { limite: 160 }],
  ] : [
    ['bairro_distrito', 'Bairro ou distrito', { limite: 80 }],
    ['horario', 'Horário', { limite: 400 }],
    ['entrada', 'Entrada', { limite: 300 }],
    ['telefone', 'Telefone', { tipo: 'tel', limite: 80 }],
    ['email', 'E-mail', { tipo: 'email', limite: 160 }],
    ['orgao_gestor', 'Órgão gestor', { limite: 160 }],
    ['tombamento', 'Proteção patrimonial', { limite: 300 }],
    ['dificuldade', 'Dificuldade da visita', { limite: 300 }],
    ['como_chegar', 'Como chegar', { texto: true, limite: 1500 }],
    ['regras_visitacao', 'Regras de visitação', { texto: true, limite: 2000 }],
    ['infraestrutura', 'Infraestrutura', { texto: true, limite: 1000 }],
  ];
  return html`
    ${controle([evento ? 'titulo' : 'nome', evento ? 'Título' : 'Nome', { exigido: true, minimo: 3, limite: 140 }])}
    ${controle(['categoria_id', 'Categoria', { exigido: true, escolhas: [['', 'Selecione'], ...categorias.map((c) => [c.id, c.nome])] }])}
    ${especificos.map(controle)}
    ${comuns.map(controle)}
    ${recursosFormulario(item.recursos)}`;
}

export function dadosCatalogo(dados, tipo) {
  if (tipo === 'evento') {
    dados.gratuito = dados.gratuito === null ? null : dados.gratuito === 'true';
    dados.data_confirmada = dados.data_confirmada === 'true';
  }
  return dados;
}
