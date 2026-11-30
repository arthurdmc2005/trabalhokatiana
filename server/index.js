import { app } from './app.js';
import { um } from './db.js';
import { popularSeVazio } from './seed.js';

const PORTA = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

// Primeira execução: cria as tabelas (db.js) e carrega os dados iniciais.
popularSeVazio();

const servidor = app.listen(PORTA, HOST, () => {
  const eventos = um('SELECT COUNT(*) AS n FROM eventos').n;
  const locais = um('SELECT COUNT(*) AS n FROM locais').n;
  console.log('');
  console.log('  Diamantina para Todos');
  console.log('  Plataforma de acessibilidade e informação sobre eventos e localidades');
  console.log('');
  console.log(`  Acesse:  http://${HOST}:${PORTA}`);
  console.log(`  Banco:   ${eventos} eventos e ${locais} localidades cadastrados`);
  console.log('');
});

servidor.on('error', (erro) => {
  if (erro.code === 'EADDRINUSE') {
    console.error(`A porta ${PORTA} já está em uso. Feche o outro programa ou rode com outra porta: PORT=3001 npm start`);
    process.exit(1);
  }
  throw erro;
});
