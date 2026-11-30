// Carga inicial do banco: catálogos fixos, contas de demonstração e os dados
// coletados em fontes oficiais (arquivos JSON em server/dados/).
//
//   npm run seed    -> carrega apenas se o banco estiver vazio
//   npm run reset   -> apaga tudo e carrega de novo
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { db, um, executar, transacao } from './db.js';
import { gerarHashSenha } from './auth.js';
import { NIVEIS_ACESSIBILIDADE } from './util.js';

const pastaDados = join(dirname(fileURLToPath(import.meta.url)), 'dados');

const CATEGORIAS = [
  // tipo, slug, nome, grupo, ícone, cor
  ['evento', 'musica', 'Música', null, 'music', '#1d4a7a'],
  ['evento', 'cultura', 'Cultura e arte', null, 'drama', '#7b3fa0'],
  ['evento', 'religioso', 'Tradição religiosa', null, 'church', '#8a5a00'],
  ['evento', 'festa-popular', 'Festa popular', null, 'party-popper', '#c2255c'],
  ['evento', 'gastronomia', 'Gastronomia', null, 'utensils', '#a8432a'],
  ['evento', 'esporte-natureza', 'Esporte e natureza', null, 'bike', '#2f6b4f'],
  ['evento', 'academico', 'Acadêmico e educativo', null, 'graduation-cap', '#0b6e8a'],
  ['evento', 'feira', 'Feira e artesanato', null, 'store', '#b45309'],

  ['local', 'museu', 'Museu', 'patrimonio', 'landmark', '#7b3fa0'],
  ['local', 'igreja', 'Igreja', 'patrimonio', 'church', '#8a5a00'],
  ['local', 'patrimonio-historico', 'Patrimônio histórico', 'patrimonio', 'castle', '#1d4a7a'],
  ['local', 'espaco-cultural', 'Espaço cultural', 'patrimonio', 'theater', '#c2255c'],
  ['local', 'praca-rua', 'Praça, rua ou largo', 'patrimonio', 'signpost', '#b45309'],
  ['local', 'distrito-povoado', 'Distrito ou povoado', 'distritos', 'house', '#a8432a'],
  ['local', 'servico-turistico', 'Serviço ao visitante', 'servicos', 'info', '#0b6e8a'],
  ['local', 'parque-uc', 'Parque e unidade de conservação', 'natureza', 'trees', '#2f6b4f'],
  ['local', 'cachoeira', 'Cachoeira', 'natureza', 'droplets', '#0b6e8a'],
  ['local', 'trilha', 'Trilha e caminho histórico', 'natureza', 'footprints', '#6b4f2a'],
  ['local', 'gruta', 'Gruta', 'natureza', 'mountain', '#5b5568'],
  ['local', 'mirante-serra', 'Serra e mirante', 'natureza', 'mountain-snow', '#3f5f8a'],
  ['local', 'rio-praia', 'Rio e praia fluvial', 'natureza', 'waves', '#1d6f8a'],
  ['local', 'patrimonio-natural', 'Patrimônio natural', 'natureza', 'flower-2', '#4d7c2f'],
];

const RECURSOS = [
  // slug, nome, descrição, público, ícone
  ['rampa', 'Rampa de acesso', 'Entrada ou circulação com rampa, sem degraus.', 'motora', 'accessibility'],
  ['banheiro-adaptado', 'Banheiro adaptado', 'Sanitário com espaço e barras de apoio para pessoas com deficiência.', 'motora', 'toilet'],
  ['elevador', 'Elevador ou plataforma', 'Elevador ou plataforma elevatória para vencer desníveis.', 'motora', 'move-vertical'],
  ['vaga-reservada', 'Vaga reservada', 'Vaga de estacionamento reservada para pessoa com deficiência ou idosa.', 'motora', 'circle-parking'],
  ['estacionamento', 'Estacionamento', 'Estacionamento no local ou ao lado.', 'geral', 'car'],
  ['cadeira-de-rodas-disponivel', 'Cadeira de rodas disponível', 'O local empresta cadeira de rodas a visitantes.', 'motora', 'hand-helping'],
  ['area-reservada', 'Área reservada para PCD', 'Espaço reservado para pessoas com deficiência e acompanhantes.', 'motora', 'shield-check'],
  ['trilha-adaptada', 'Trilha adaptada', 'Trecho de trilha ou passarela preparado para mobilidade reduzida.', 'motora', 'route'],
  ['cadeira-adaptada-trilha', 'Cadeira adaptada para trilha', 'Cadeira especial (como a Julietti) para percorrer trilhas com condutores.', 'motora', 'mountain'],
  ['piso-tatil', 'Piso tátil', 'Piso com relevo que orienta o deslocamento de pessoas cegas ou com baixa visão.', 'visual', 'waypoints'],
  ['braile', 'Sinalização em braile', 'Placas, legendas ou materiais em braile.', 'visual', 'grip-vertical'],
  ['audiodescricao', 'Audiodescrição', 'Descrição em áudio de imagens, cenas ou obras.', 'visual', 'audio-lines'],
  ['audioguia', 'Audioguia', 'Guia em áudio para a visita.', 'visual', 'headphones'],
  ['maquete-tatil', 'Maquete ou peça tátil', 'Maquetes e réplicas que podem ser tocadas.', 'visual', 'pointer'],
  ['cao-guia', 'Aceita cão-guia', 'Entrada permitida com cão-guia (direito garantido pela Lei nº 11.126/2005).', 'visual', 'dog'],
  ['libras', 'Intérprete de Libras', 'Atendimento ou apresentação com intérprete de Língua Brasileira de Sinais.', 'auditiva', 'hand'],
  ['legendas', 'Legendas ou material escrito', 'Vídeos legendados ou conteúdo disponível por escrito.', 'auditiva', 'captions'],
  ['atendimento-prioritario', 'Atendimento prioritário', 'Atendimento preferencial para pessoas com deficiência, idosas e gestantes.', 'geral', 'heart-handshake'],
];

// Contas de demonstração (para uso local). Troque as senhas se for publicar o sistema.
const USUARIOS = [
  ['Administração', 'admin@diamantina.local', 'admin12345', 'admin'],
  ['Visitante de Demonstração', 'visitante@diamantina.local', 'visitante123', 'usuario'],
];

function lerJson(nome) {
  const arquivo = join(pastaDados, nome);
  if (!existsSync(arquivo)) {
    console.warn(`  (aviso) arquivo de dados não encontrado: server/dados/${nome}`);
    return [];
  }
  return JSON.parse(readFileSync(arquivo, 'utf8'));
}

const nivel = (valor) => (NIVEIS_ACESSIBILIDADE.includes(valor) ? valor : 'nao_informado');
const texto = (valor) => (valor === undefined || valor === null || valor === '' ? null : String(valor));
const numero = (valor) => (typeof valor === 'number' && Number.isFinite(valor) ? valor : null);

function popular() {
  transacao(() => {
    for (const [tipo, slug, nome, grupo, icone, cor] of CATEGORIAS) {
      executar('INSERT INTO categorias (tipo, slug, nome, grupo, icone, cor) VALUES (?, ?, ?, ?, ?, ?)', tipo, slug, nome, grupo, icone, cor);
    }
    for (const [slug, nome, descricao, publico, icone] of RECURSOS) {
      executar('INSERT INTO recursos_acessibilidade (slug, nome, descricao, publico, icone) VALUES (?, ?, ?, ?, ?)', slug, nome, descricao, publico, icone);
    }
    for (const [nome, email, senha, papel] of USUARIOS) {
      executar('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)', nome, email, gerarHashSenha(senha), papel);
    }

    const categoria = (tipo, slug) => {
      const linha = um('SELECT id FROM categorias WHERE tipo = ? AND slug = ?', tipo, slug);
      if (!linha) throw new Error(`Categoria de ${tipo} desconhecida: ${slug}`);
      return linha.id;
    };
    const recurso = (slug) => {
      const linha = um('SELECT id FROM recursos_acessibilidade WHERE slug = ?', slug);
      if (!linha) throw new Error(`Recurso de acessibilidade desconhecido: ${slug}`);
      return linha.id;
    };

    // Localidades
    const idsLocais = new Map();
    for (const l of lerJson('locais.json')) {
      const { lastInsertRowid } = executar(
        `INSERT INTO locais (nome, categoria_id, descricao, endereco, bairro_distrito, municipio, latitude, longitude,
           horario, entrada, telefone, email, site, como_chegar, dificuldade, regras_visitacao, infraestrutura,
           orgao_gestor, tombamento, nivel_acessibilidade, acessibilidade_info, fonte_nome, fonte_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        l.nome, categoria('local', l.categoria), l.descricao, texto(l.endereco), texto(l.bairro_distrito),
        l.municipio || 'Diamantina', numero(l.latitude), numero(l.longitude), texto(l.horario), texto(l.entrada),
        texto(l.telefone), texto(l.email), texto(l.site), texto(l.como_chegar), texto(l.dificuldade),
        texto(l.regras_visitacao), texto(l.infraestrutura), texto(l.orgao_gestor), texto(l.tombamento),
        nivel(l.nivel_acessibilidade), texto(l.acessibilidade_info), texto(l.fonte_nome), texto(l.fonte_url),
      );
      idsLocais.set(l.nome, Number(lastInsertRowid));
      for (const slug of l.recursos || []) {
        executar('INSERT INTO local_recursos (local_id, recurso_id) VALUES (?, ?)', lastInsertRowid, recurso(slug));
      }
    }

    // Eventos
    for (const e of lerJson('eventos.json')) {
      let localId = null;
      if (e.local) {
        localId = idsLocais.get(e.local) ?? null;
        if (!localId) throw new Error(`Evento "${e.titulo}" aponta para um local inexistente: ${e.local}`);
      }
      const { lastInsertRowid } = executar(
        `INSERT INTO eventos (titulo, categoria_id, descricao, local_id, local_nome, endereco, municipio, distrito,
           latitude, longitude, data_inicio, data_fim, horario, data_confirmada, periodicidade, gratuito, preco_texto,
           organizador, contato, site, nivel_acessibilidade, acessibilidade_info, fonte_nome, fonte_url, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'publicado')`,
        e.titulo, categoria('evento', e.categoria), e.descricao, localId, texto(e.local_nome), texto(e.endereco),
        e.municipio || 'Diamantina', texto(e.distrito), numero(e.latitude), numero(e.longitude),
        texto(e.data_inicio), texto(e.data_fim), texto(e.horario), e.data_confirmada === false ? 0 : 1,
        texto(e.periodicidade), e.gratuito === true ? 1 : e.gratuito === false ? 0 : null, texto(e.preco_texto),
        texto(e.organizador), texto(e.contato), texto(e.site), nivel(e.nivel_acessibilidade),
        texto(e.acessibilidade_info), texto(e.fonte_nome), texto(e.fonte_url),
      );
      for (const slug of e.recursos || []) {
        executar('INSERT INTO evento_recursos (evento_id, recurso_id) VALUES (?, ?)', lastInsertRowid, recurso(slug));
      }
    }

    // Contatos úteis
    lerJson('contatos.json').forEach((c, i) => {
      executar(
        `INSERT INTO contatos_uteis (nome, categoria, telefone, endereco, horario, email, site, descricao, fonte_nome, fonte_url, ordem)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        c.nome, c.categoria, texto(c.telefone), texto(c.endereco), texto(c.horario), texto(c.email), texto(c.site),
        texto(c.descricao), texto(c.fonte_nome), texto(c.fonte_url), i,
      );
    });

    // Dados gerais do município
    lerJson('municipio.json').forEach((d, i) => {
      executar(
        'INSERT INTO dados_municipio (chave, rotulo, valor, fonte_nome, fonte_url, ordem) VALUES (?, ?, ?, ?, ?, ?)',
        d.chave, d.rotulo, String(d.valor), texto(d.fonte_nome), texto(d.fonte_url), i,
      );
    });
  });
}

const TABELAS = [
  'avaliacao_recursos', 'avaliacoes', 'favoritos', 'relatos_barreira', 'evento_recursos', 'eventos',
  'local_recursos', 'locais', 'sessoes', 'usuarios', 'categorias', 'recursos_acessibilidade',
  'contatos_uteis', 'dados_municipio',
];

export function limparBanco() {
  transacao(() => {
    for (const tabela of TABELAS) db.exec(`DELETE FROM ${tabela}`);
    db.exec('DELETE FROM sqlite_sequence');
  });
}

/** Carrega os dados iniciais na primeira execução. Devolve true se carregou. */
export function popularSeVazio() {
  if (um('SELECT COUNT(*) AS n FROM categorias').n > 0) return false;
  popular();
  return true;
}

// Execução direta pela linha de comando.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--reset')) {
    limparBanco();
    console.log('Banco apagado.');
  }
  const carregou = popularSeVazio();
  const n = (tabela) => um(`SELECT COUNT(*) AS n FROM ${tabela}`).n;
  console.log(carregou ? 'Dados iniciais carregados:' : 'O banco já tinha dados (use "npm run reset" para recarregar):');
  console.log(`  ${n('eventos')} eventos, ${n('locais')} localidades, ${n('contatos_uteis')} contatos, ${n('usuarios')} contas`);
}
