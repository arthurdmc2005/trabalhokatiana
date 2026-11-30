// Entrada e saída da conta, mantendo os favoritos em dia.
import { api } from './api.js';
import { definirUsuario, carregarSessao } from './estado.js';
import { carregarFavoritos } from './favoritos.js';

export async function restaurarSessao() {
  await carregarSessao();
  await carregarFavoritos();
}

export async function iniciarSessao(usuario) {
  definirUsuario(usuario);
  await carregarFavoritos();
}

export async function encerrarSessao() {
  await api.post('/auth/sair');
  definirUsuario(null);
  await carregarFavoritos();
}
