// Comunicação com a API do servidor.

export class ErroApi extends Error {
  constructor(mensagem, status, campos = null) {
    super(mensagem);
    this.status = status;
    this.campos = campos;
  }
}

async function requisitar(metodo, caminho, corpo) {
  const opcoes = { method: metodo, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
  if (corpo !== undefined) {
    opcoes.headers['Content-Type'] = 'application/json';
    opcoes.body = JSON.stringify(corpo);
  }
  let resposta;
  try {
    resposta = await fetch(`/api${caminho}`, opcoes);
  } catch {
    throw new ErroApi('Não foi possível falar com o servidor. Verifique se o sistema está em execução.', 0);
  }
  let dados = null;
  try {
    dados = await resposta.json();
  } catch { /* resposta sem corpo JSON */ }
  if (!resposta.ok) {
    throw new ErroApi(dados?.erro || 'Ocorreu um erro inesperado.', resposta.status, dados?.campos || null);
  }
  return dados;
}

/** Monta "?a=1&b=2" ignorando valores vazios. */
export function consulta(parametros = {}) {
  const busca = new URLSearchParams();
  for (const [chave, valor] of Object.entries(parametros)) {
    if (valor === undefined || valor === null || valor === '' || valor === false) continue;
    if (Array.isArray(valor)) {
      if (valor.length) busca.set(chave, valor.join(','));
    } else {
      busca.set(chave, valor === true ? '1' : String(valor));
    }
  }
  const texto = busca.toString();
  return texto ? `?${texto}` : '';
}

export const api = {
  get: (caminho, parametros) => requisitar('GET', caminho + consulta(parametros)),
  post: (caminho, corpo = {}) => requisitar('POST', caminho, corpo),
  put: (caminho, corpo = {}) => requisitar('PUT', caminho, corpo),
  delete: (caminho) => requisitar('DELETE', caminho),
};
