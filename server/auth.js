import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { um, executar } from './db.js';
import { ErroHttp } from './util.js';

const NOME_COOKIE = 'dpt_sessao';
const DURACAO_SESSAO_DIAS = 7;

export function gerarHashSenha(senha) {
  const sal = randomBytes(16);
  const hash = scryptSync(senha, sal, 64);
  return `${sal.toString('hex')}:${hash.toString('hex')}`;
}

export function conferirSenha(senha, armazenado) {
  const [salHex, hashHex] = String(armazenado).split(':');
  if (!salHex || !hashHex) return false;
  const esperado = Buffer.from(hashHex, 'hex');
  const obtido = scryptSync(senha, Buffer.from(salHex, 'hex'), esperado.length);
  return timingSafeEqual(esperado, obtido);
}

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

function lerCookie(req, nome) {
  const cabecalho = req.headers.cookie;
  if (!cabecalho) return null;
  for (const parte of cabecalho.split(';')) {
    const i = parte.indexOf('=');
    if (i > -1 && parte.slice(0, i).trim() === nome) return decodeURIComponent(parte.slice(i + 1).trim());
  }
  return null;
}

export function criarSessao(res, usuarioId) {
  const token = randomBytes(32).toString('hex');
  executar(
    `INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES (?, ?, datetime('now', ?))`,
    hashToken(token),
    usuarioId,
    `+${DURACAO_SESSAO_DIAS} days`,
  );
  res.cookie(NOME_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: DURACAO_SESSAO_DIAS * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function encerrarSessao(req, res) {
  const token = lerCookie(req, NOME_COOKIE);
  if (token) executar('DELETE FROM sessoes WHERE token_hash = ?', hashToken(token));
  res.clearCookie(NOME_COOKIE, { path: '/' });
}

/** Middleware: identifica a pessoa logada (se houver) e a coloca em req.usuario. */
export function carregarUsuario(req, _res, next) {
  req.usuario = null;
  const token = lerCookie(req, NOME_COOKIE);
  if (token) {
    const usuario = um(
      `SELECT u.id, u.nome, u.email, u.papel, u.criado_em
         FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.token_hash = ? AND s.expira_em > datetime('now')`,
      hashToken(token),
    );
    if (usuario) req.usuario = { ...usuario };
  }
  next();
}

export function exigirLogin(req, _res, next) {
  if (!req.usuario) return next(new ErroHttp(401, 'Entre na sua conta para continuar.'));
  next();
}

export function exigirAdmin(req, _res, next) {
  if (!req.usuario) return next(new ErroHttp(401, 'Entre na sua conta para continuar.'));
  if (req.usuario.papel !== 'admin') return next(new ErroHttp(403, 'Área restrita à administração.'));
  next();
}

/** Limitador simples de tentativas (em memória) para proteger o login. */
const tentativas = new Map();
export function limitarTentativas({ maximo = 10, janelaMs = 10 * 60 * 1000 } = {}) {
  return (req, _res, next) => {
    const chave = `${req.ip}|${String(req.body?.email || '').toLowerCase()}`;
    const agora = Date.now();
    const registro = tentativas.get(chave);
    if (!registro || agora - registro.inicio > janelaMs) {
      tentativas.set(chave, { inicio: agora, total: 1 });
      return next();
    }
    registro.total += 1;
    if (registro.total > maximo) {
      return next(new ErroHttp(429, 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'));
    }
    next();
  };
}
export const zerarTentativas = () => tentativas.clear();
