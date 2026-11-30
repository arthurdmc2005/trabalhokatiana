import { Router } from 'express';
import { um, executar } from '../db.js';
import { ErroHttp, Validador } from '../util.js';
import {
  gerarHashSenha, conferirSenha, criarSessao, encerrarSessao, exigirLogin, limitarTentativas,
} from '../auth.js';

export const rotasAuth = Router();

const publico = (u) => ({ id: u.id, nome: u.nome, email: u.email, papel: u.papel, criado_em: u.criado_em });

rotasAuth.post('/registrar', limitarTentativas({ maximo: 20 }), (req, res) => {
  const v = new Validador(req.body)
    .texto('nome', { obrigatorio: true, min: 2, max: 80, rotulo: 'o nome' })
    .email('email')
    .texto('senha', { obrigatorio: true, min: 8, max: 200, rotulo: 'a senha' });
  if (!v.erros.email && um('SELECT id FROM usuarios WHERE email = ?', v.dados.email)) {
    v.erro('email', 'Já existe uma conta com este e-mail.');
  }
  // A senha não passa por trim: espaços fazem parte dela.
  const senha = typeof req.body?.senha === 'string' ? req.body.senha : '';
  if (!v.erros.senha && senha.length < 8) v.erro('senha', 'A senha deve ter pelo menos 8 caracteres.');
  const dados = v.concluir();

  const { lastInsertRowid } = executar(
    'INSERT INTO usuarios (nome, email, senha_hash) VALUES (?, ?, ?)',
    dados.nome, dados.email, gerarHashSenha(senha),
  );
  const usuario = um('SELECT * FROM usuarios WHERE id = ?', lastInsertRowid);
  criarSessao(res, usuario.id);
  res.status(201).json({ usuario: publico(usuario) });
});

rotasAuth.post('/entrar', limitarTentativas(), (req, res) => {
  const dados = new Validador(req.body)
    .email('email')
    .texto('senha', { obrigatorio: true, max: 200, rotulo: 'a senha' })
    .concluir();
  const usuario = um('SELECT * FROM usuarios WHERE email = ?', dados.email);
  const senha = typeof req.body.senha === 'string' ? req.body.senha : '';
  if (!usuario || !conferirSenha(senha, usuario.senha_hash)) {
    throw new ErroHttp(401, 'E-mail ou senha incorretos.');
  }
  criarSessao(res, usuario.id);
  res.json({ usuario: publico(usuario) });
});

rotasAuth.post('/sair', (req, res) => {
  encerrarSessao(req, res);
  res.json({ ok: true });
});

rotasAuth.get('/eu', (req, res) => {
  res.json({ usuario: req.usuario });
});

rotasAuth.put('/perfil', exigirLogin, (req, res) => {
  const v = new Validador(req.body).texto('nome', { obrigatorio: true, min: 2, max: 80, rotulo: 'o nome' });
  const novaSenha = typeof req.body?.nova_senha === 'string' ? req.body.nova_senha : '';
  const senhaAtual = typeof req.body?.senha_atual === 'string' ? req.body.senha_atual : '';
  const atual = um('SELECT * FROM usuarios WHERE id = ?', req.usuario.id);
  if (novaSenha) {
    if (novaSenha.length < 8 || novaSenha.length > 200) v.erro('nova_senha', 'A nova senha deve ter pelo menos 8 caracteres.');
    if (!conferirSenha(senhaAtual, atual.senha_hash)) v.erro('senha_atual', 'A senha atual não confere.');
  }
  const dados = v.concluir();
  executar('UPDATE usuarios SET nome = ? WHERE id = ?', dados.nome, atual.id);
  if (novaSenha) {
    executar('UPDATE usuarios SET senha_hash = ? WHERE id = ?', gerarHashSenha(novaSenha), atual.id);
  }
  res.json({ usuario: publico(um('SELECT * FROM usuarios WHERE id = ?', atual.id)) });
});
