// Estado compartilhado da aplicação: pessoa logada e catálogos (categorias, recursos...).
import { api } from './api.js';

export const estado = {
  usuario: null,
  meta: { categorias_evento: [], categorias_local: [], recursos: [], municipios: [], hoje: null },
};

const ouvintes = new Set();

/** Registra uma função chamada sempre que a sessão muda (login, logout, perfil). */
export function aoMudarSessao(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

export function definirUsuario(usuario) {
  estado.usuario = usuario || null;
  for (const fn of ouvintes) fn(estado.usuario);
}

export async function carregarSessao() {
  try {
    const { usuario } = await api.get('/auth/eu');
    definirUsuario(usuario);
  } catch {
    definirUsuario(null);
  }
}

export async function carregarMeta() {
  estado.meta = await api.get('/meta');
  return estado.meta;
}

export const ehAdmin = () => estado.usuario?.papel === 'admin';
