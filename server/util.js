/** Erro com código HTTP, convertido em resposta JSON pelo tratador central. */
export class ErroHttp extends Error {
  constructor(status, mensagem, campos = null) {
    super(mensagem);
    this.status = status;
    this.campos = campos;
  }
}

export const NIVEIS_ACESSIBILIDADE = ['acessivel', 'parcial', 'nao_acessivel', 'nao_informado'];
export const TIPOS_BARREIRA = ['fisica', 'comunicacao', 'sinalizacao', 'atendimento', 'transporte', 'digital', 'outra'];
export const STATUS_RELATO = ['aberto', 'em_analise', 'resolvido', 'arquivado'];

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

export function dataValida(texto) {
  if (typeof texto !== 'string' || !RE_DATA.test(texto)) return false;
  const [a, m, d] = texto.split('-').map(Number);
  const data = new Date(Date.UTC(a, m - 1, d));
  return data.getUTCFullYear() === a && data.getUTCMonth() === m - 1 && data.getUTCDate() === d;
}

/**
 * Validador de corpo de requisição. Acumula erros por campo e lança ErroHttp 400
 * com todos eles de uma vez, para o formulário poder apontar cada problema.
 */
export class Validador {
  constructor(corpo) {
    this.corpo = corpo && typeof corpo === 'object' ? corpo : {};
    this.erros = {};
    this.dados = {};
  }

  #bruto(campo) {
    const valor = this.corpo[campo];
    if (valor === undefined || valor === null) return null;
    if (typeof valor === 'string') {
      const limpo = valor.trim();
      return limpo === '' ? null : limpo;
    }
    return valor;
  }

  texto(campo, { obrigatorio = false, min = 0, max = 500, rotulo = campo } = {}) {
    const valor = this.#bruto(campo);
    if (valor === null) {
      if (obrigatorio) this.erros[campo] = `Informe ${rotulo}.`;
      this.dados[campo] = null;
      return this;
    }
    const texto = String(valor);
    if (texto.length < min) this.erros[campo] = `${maiuscula(rotulo)} deve ter pelo menos ${min} caracteres.`;
    else if (texto.length > max) this.erros[campo] = `${maiuscula(rotulo)} deve ter no máximo ${max} caracteres.`;
    this.dados[campo] = texto;
    return this;
  }

  email(campo, { rotulo = 'o e-mail' } = {}) {
    const valor = this.#bruto(campo);
    if (valor === null) this.erros[campo] = `Informe ${rotulo}.`;
    else if (!RE_EMAIL.test(String(valor)) || String(valor).length > 200) this.erros[campo] = 'Informe um e-mail válido.';
    this.dados[campo] = valor === null ? null : String(valor).toLowerCase();
    return this;
  }

  url(campo, { rotulo = 'o endereço do site' } = {}) {
    const valor = this.#bruto(campo);
    this.dados[campo] = valor;
    if (valor === null) return this;
    try {
      const u = new URL(String(valor));
      if (!['http:', 'https:'].includes(u.protocol)) throw new Error('protocolo');
      if (String(valor).length > 500) throw new Error('tamanho');
    } catch {
      this.erros[campo] = `Informe ${rotulo} completo, começando com http:// ou https://.`;
    }
    return this;
  }

  data(campo, { obrigatorio = false, rotulo = 'a data' } = {}) {
    const valor = this.#bruto(campo);
    this.dados[campo] = valor;
    if (valor === null) {
      if (obrigatorio) this.erros[campo] = `Informe ${rotulo}.`;
    } else if (!dataValida(valor)) {
      this.erros[campo] = `${maiuscula(rotulo)} não é válida.`;
    }
    return this;
  }

  inteiro(campo, { obrigatorio = false, min = -Infinity, max = Infinity, rotulo = campo } = {}) {
    const valor = this.#bruto(campo);
    if (valor === null) {
      if (obrigatorio) this.erros[campo] = `Informe ${rotulo}.`;
      this.dados[campo] = null;
      return this;
    }
    const numero = Number(valor);
    if (!Number.isInteger(numero) || numero < min || numero > max) {
      this.erros[campo] = Number.isFinite(min) && Number.isFinite(max)
        ? `${maiuscula(rotulo)} deve ser um número inteiro entre ${min} e ${max}.`
        : `${maiuscula(rotulo)} é inválido.`;
    }
    this.dados[campo] = numero;
    return this;
  }

  numero(campo, { min = -Infinity, max = Infinity, rotulo = campo } = {}) {
    const valor = this.#bruto(campo);
    if (valor === null) {
      this.dados[campo] = null;
      return this;
    }
    const numero = typeof valor === 'string' ? Number(valor.replace(',', '.')) : Number(valor);
    if (!Number.isFinite(numero) || numero < min || numero > max) {
      this.erros[campo] = `${maiuscula(rotulo)} deve ser um número entre ${min} e ${max}.`;
    }
    this.dados[campo] = numero;
    return this;
  }

  opcao(campo, opcoes, { obrigatorio = false, padrao = null, rotulo = campo } = {}) {
    const valor = this.#bruto(campo);
    if (valor === null) {
      if (obrigatorio && padrao === null) this.erros[campo] = `Selecione ${rotulo}.`;
      this.dados[campo] = padrao;
      return this;
    }
    if (!opcoes.includes(valor)) this.erros[campo] = `Opção inválida para ${rotulo}.`;
    this.dados[campo] = valor;
    return this;
  }

  /** Booleano de três estados: true, false ou null (não informado). */
  booleano(campo, { permiteNulo = false, padrao = false } = {}) {
    const valor = this.corpo[campo];
    if (valor === undefined || valor === null || valor === '') {
      this.dados[campo] = permiteNulo ? null : padrao;
    } else {
      this.dados[campo] = valor === true || valor === 1 || valor === '1' || valor === 'true' || valor === 'sim';
    }
    return this;
  }

  /** Lista de identificadores inteiros (ex.: recursos de acessibilidade marcados). */
  listaInteiros(campo, { max = 50 } = {}) {
    const valor = this.corpo[campo];
    if (valor === undefined || valor === null) {
      this.dados[campo] = [];
      return this;
    }
    if (!Array.isArray(valor) || valor.length > max || valor.some((v) => !Number.isInteger(Number(v)))) {
      this.erros[campo] = 'Lista inválida.';
      this.dados[campo] = [];
      return this;
    }
    this.dados[campo] = [...new Set(valor.map(Number))];
    return this;
  }

  erro(campo, mensagem) {
    this.erros[campo] = mensagem;
    return this;
  }

  concluir() {
    const campos = Object.keys(this.erros);
    if (campos.length) {
      throw new ErroHttp(400, campos.length === 1 ? this.erros[campos[0]] : 'Revise os campos destacados.', this.erros);
    }
    return this.dados;
  }
}

const maiuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Converte parâmetro de rota em inteiro positivo ou lança 404. */
export function idDaRota(valor) {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw new ErroHttp(404, 'Registro não encontrado.');
  return id;
}

/** Remove acentos e caixa para buscas tolerantes ("vesperata" encontra "Vésperata"). */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}
