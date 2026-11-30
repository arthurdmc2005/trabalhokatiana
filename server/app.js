import express from 'express';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import './db.js';
import { ErroHttp } from './util.js';
import { carregarUsuario } from './auth.js';
import { montarSprite } from './icones.js';
import { rotasAuth } from './rotas/auth.js';
import { rotasEventos } from './rotas/eventos.js';
import { rotasLocais } from './rotas/locais.js';
import { rotasAvaliacoes, rotasFavoritos, rotasRelatos, rotasMinhas } from './rotas/comunidade.js';
import { rotasGerais } from './rotas/geral.js';
import { rotasAdmin } from './rotas/admin.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const modulos = join(raiz, 'node_modules');

export const app = express();
app.disable('x-powered-by');

// Cabeçalhos básicos de segurança.
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});

/* --------------------------------- API --------------------------------- */

const api = express.Router();
api.use(express.json({ limit: '100kb' }));

// Requisições que enviam dados precisam ser JSON: formulários de outros sites
// não conseguem enviar esse tipo de conteúdo, o que barra ataques CSRF simples.
api.use((req, _res, next) => {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    return next(new ErroHttp(415, 'Envie os dados em formato JSON.'));
  }
  next();
});
api.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
api.use(carregarUsuario);

api.use('/auth', rotasAuth);
api.use('/eventos', rotasEventos);
api.use('/locais', rotasLocais);
api.use('/avaliacoes', rotasAvaliacoes);
api.use('/favoritos', rotasFavoritos);
api.use('/relatos', rotasRelatos);
api.use('/minhas', rotasMinhas);
api.use('/admin', rotasAdmin);
api.use('/', rotasGerais);
api.use((_req, _res, next) => next(new ErroHttp(404, 'Recurso não encontrado.')));

app.use('/api', api);

/* ----------------------------- Arquivos estáticos ----------------------------- */

const sprite = montarSprite(join(modulos, 'lucide-static', 'icons'));
app.get('/icones.svg', (_req, res) => {
  res.type('image/svg+xml').set('Cache-Control', 'public, max-age=3600').send(sprite);
});
app.get('/img/favicon.svg', (_req, res) => {
  res.sendFile(join(modulos, 'lucide-static', 'icons', 'mountain-snow.svg'), { maxAge: '7d' });
});

// Bibliotecas servidas localmente (o sistema funciona sem CDN).
app.use('/vendor/leaflet', express.static(join(modulos, 'leaflet', 'dist'), { maxAge: '7d' }));
app.use('/vendor/fontes/atkinson', express.static(join(modulos, '@fontsource', 'atkinson-hyperlegible', 'files'), { maxAge: '30d' }));
app.use('/vendor/fontes/fraunces', express.static(join(modulos, '@fontsource-variable', 'fraunces', 'files'), { maxAge: '30d' }));

app.use(express.static(join(raiz, 'public'), { extensions: ['html'] }));

// Aplicação de página única: qualquer outra rota de navegação devolve o index.html.
app.use((req, res, next) => {
  if (req.method !== 'GET' || /\.[a-z0-9]+$/i.test(req.path)) return next();
  res.sendFile(join(raiz, 'public', 'index.html'));
});

app.use((_req, res) => {
  res.status(404).type('text/plain').send('Arquivo não encontrado.');
});

/* ------------------------------ Tratamento de erros ------------------------------ */

// eslint-disable-next-line no-unused-vars
app.use((erro, req, res, _next) => {
  let status = erro.status || erro.statusCode || 500;
  let mensagem = erro.message;
  if (erro.type === 'entity.parse.failed') {
    status = 400;
    mensagem = 'Não foi possível ler os dados enviados.';
  } else if (erro.type === 'entity.too.large') {
    status = 413;
    mensagem = 'Os dados enviados são grandes demais.';
  }
  if (status >= 500) {
    console.error(erro);
    mensagem = 'Ocorreu um erro inesperado no servidor. Tente novamente.';
  }
  if (req.originalUrl.startsWith('/api')) {
    res.status(status).json({ erro: mensagem, ...(erro.campos ? { campos: erro.campos } : {}) });
  } else {
    res.status(status).type('text/plain').send(mensagem);
  }
});
