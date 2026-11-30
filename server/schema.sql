-- Diamantina para Todos — esquema do banco de dados (SQLite)

CREATE TABLE IF NOT EXISTS usuarios (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nome        TEXT NOT NULL,
  email       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  senha_hash  TEXT NOT NULL,
  papel       TEXT NOT NULL DEFAULT 'usuario' CHECK (papel IN ('usuario', 'admin')),
  criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessoes (
  token_hash  TEXT PRIMARY KEY,
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  expira_em   TEXT NOT NULL,
  criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Categorias de eventos e de localidades
CREATE TABLE IF NOT EXISTS categorias (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  slug   TEXT NOT NULL,
  nome   TEXT NOT NULL,
  tipo   TEXT NOT NULL CHECK (tipo IN ('evento', 'local')),
  grupo  TEXT,            -- só para locais: patrimonio | natureza | distritos | servicos
  icone  TEXT NOT NULL,
  cor    TEXT NOT NULL,
  UNIQUE (tipo, slug)
);

-- Catálogo de recursos de acessibilidade (rampa, Libras, piso tátil...)
CREATE TABLE IF NOT EXISTS recursos_acessibilidade (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL UNIQUE,
  nome       TEXT NOT NULL,
  descricao  TEXT NOT NULL,
  publico    TEXT NOT NULL CHECK (publico IN ('motora', 'visual', 'auditiva', 'geral')),
  icone      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS locais (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  nome                  TEXT NOT NULL,
  categoria_id          INTEGER NOT NULL REFERENCES categorias(id),
  descricao             TEXT NOT NULL,
  endereco              TEXT,
  bairro_distrito       TEXT,
  municipio             TEXT NOT NULL DEFAULT 'Diamantina',
  latitude              REAL,
  longitude             REAL,
  horario               TEXT,
  entrada               TEXT,
  telefone              TEXT,
  email                 TEXT,
  site                  TEXT,
  como_chegar           TEXT,
  dificuldade           TEXT,
  regras_visitacao      TEXT,
  infraestrutura        TEXT,
  orgao_gestor          TEXT,
  tombamento            TEXT,
  nivel_acessibilidade  TEXT NOT NULL DEFAULT 'nao_informado'
                        CHECK (nivel_acessibilidade IN ('acessivel', 'parcial', 'nao_acessivel', 'nao_informado')),
  acessibilidade_info   TEXT,
  fonte_nome            TEXT,
  fonte_url             TEXT,
  criado_em             TEXT NOT NULL DEFAULT (datetime('now')),
  atualizado_em         TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Recursos de acessibilidade informados por fonte oficial / administração
CREATE TABLE IF NOT EXISTS local_recursos (
  local_id    INTEGER NOT NULL REFERENCES locais(id) ON DELETE CASCADE,
  recurso_id  INTEGER NOT NULL REFERENCES recursos_acessibilidade(id) ON DELETE CASCADE,
  PRIMARY KEY (local_id, recurso_id)
);

CREATE TABLE IF NOT EXISTS eventos (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo                TEXT NOT NULL,
  categoria_id          INTEGER NOT NULL REFERENCES categorias(id),
  descricao             TEXT NOT NULL,
  local_id              INTEGER REFERENCES locais(id) ON DELETE SET NULL,
  local_nome            TEXT,
  endereco              TEXT,
  municipio             TEXT NOT NULL DEFAULT 'Diamantina',
  distrito              TEXT,
  latitude              REAL,
  longitude             REAL,
  data_inicio           TEXT,              -- AAAA-MM-DD (nulo = data ainda não divulgada)
  data_fim              TEXT,
  horario               TEXT,
  data_confirmada       INTEGER NOT NULL DEFAULT 1,
  periodicidade         TEXT,
  gratuito              INTEGER,           -- 1 = sim, 0 = não, nulo = não informado
  preco_texto           TEXT,
  organizador           TEXT,
  contato               TEXT,
  site                  TEXT,
  nivel_acessibilidade  TEXT NOT NULL DEFAULT 'nao_informado'
                        CHECK (nivel_acessibilidade IN ('acessivel', 'parcial', 'nao_acessivel', 'nao_informado')),
  acessibilidade_info   TEXT,
  fonte_nome            TEXT,
  fonte_url             TEXT,
  status                TEXT NOT NULL DEFAULT 'publicado'
                        CHECK (status IN ('publicado', 'pendente', 'rejeitado')),
  motivo_rejeicao       TEXT,
  criado_por            INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  criado_em             TEXT NOT NULL DEFAULT (datetime('now')),
  atualizado_em         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS evento_recursos (
  evento_id   INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  recurso_id  INTEGER NOT NULL REFERENCES recursos_acessibilidade(id) ON DELETE CASCADE,
  PRIMARY KEY (evento_id, recurso_id)
);

-- Avaliações da comunidade (uma por pessoa para cada evento/local)
CREATE TABLE IF NOT EXISTS avaliacoes (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id           INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  alvo_tipo            TEXT NOT NULL CHECK (alvo_tipo IN ('evento', 'local')),
  alvo_id              INTEGER NOT NULL,
  nota                 INTEGER NOT NULL CHECK (nota BETWEEN 1 AND 5),
  nota_acessibilidade  INTEGER NOT NULL CHECK (nota_acessibilidade BETWEEN 1 AND 5),
  comentario           TEXT,
  criado_em            TEXT NOT NULL DEFAULT (datetime('now')),
  atualizado_em        TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (usuario_id, alvo_tipo, alvo_id)
);

-- Recursos de acessibilidade que o visitante observou no local/evento
CREATE TABLE IF NOT EXISTS avaliacao_recursos (
  avaliacao_id  INTEGER NOT NULL REFERENCES avaliacoes(id) ON DELETE CASCADE,
  recurso_id    INTEGER NOT NULL REFERENCES recursos_acessibilidade(id) ON DELETE CASCADE,
  PRIMARY KEY (avaliacao_id, recurso_id)
);

CREATE TABLE IF NOT EXISTS favoritos (
  usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  alvo_tipo   TEXT NOT NULL CHECK (alvo_tipo IN ('evento', 'local')),
  alvo_id     INTEGER NOT NULL,
  criado_em   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (usuario_id, alvo_tipo, alvo_id)
);

-- Relatos de barreiras de acessibilidade enviados pela comunidade
CREATE TABLE IF NOT EXISTS relatos_barreira (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id      INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  local_id        INTEGER REFERENCES locais(id) ON DELETE SET NULL,
  local_texto     TEXT,
  tipo            TEXT NOT NULL CHECK (tipo IN ('fisica', 'comunicacao', 'sinalizacao', 'atendimento', 'transporte', 'digital', 'outra')),
  descricao       TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'em_analise', 'resolvido', 'arquivado')),
  resposta        TEXT,
  criado_em       TEXT NOT NULL DEFAULT (datetime('now')),
  atualizado_em   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contatos_uteis (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  nome       TEXT NOT NULL,
  categoria  TEXT NOT NULL,
  telefone   TEXT,
  endereco   TEXT,
  horario    TEXT,
  email      TEXT,
  site       TEXT,
  descricao  TEXT,
  fonte_nome TEXT,
  fonte_url  TEXT,
  ordem      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS dados_municipio (
  chave      TEXT PRIMARY KEY,
  rotulo     TEXT NOT NULL,
  valor      TEXT NOT NULL,
  fonte_nome TEXT,
  fonte_url  TEXT,
  ordem      INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_eventos_data      ON eventos (data_inicio, data_fim);
CREATE INDEX IF NOT EXISTS idx_eventos_status    ON eventos (status);
CREATE INDEX IF NOT EXISTS idx_eventos_categoria ON eventos (categoria_id);
CREATE INDEX IF NOT EXISTS idx_locais_categoria  ON locais (categoria_id);
CREATE INDEX IF NOT EXISTS idx_avaliacoes_alvo   ON avaliacoes (alvo_tipo, alvo_id);
CREATE INDEX IF NOT EXISTS idx_relatos_local     ON relatos_barreira (local_id);
CREATE INDEX IF NOT EXISTS idx_sessoes_usuario   ON sessoes (usuario_id);
