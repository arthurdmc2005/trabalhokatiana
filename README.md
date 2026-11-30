# Diamantina para Todos

Plataforma acadêmica de acessibilidade, turismo e recursos naturais de Diamantina e região.

**Equipe** Arthur Dias, Dayvid Eduardo e Renan Azevedo.

## Instalação do zero

### 1. Instale o Node.js

Baixe a opção **Node.js 22 LTS**, versão **22.13.0 ou superior**, na [página oficial do Node.js](https://nodejs.org/en/download). O npm vem junto com o Node.js.

- **Windows** — selecione Windows e baixe o instalador `.msi`. Conclua a instalação e abra uma nova janela do Prompt de Comando ou do PowerShell.
- **macOS** — selecione macOS, baixe o instalador `.pkg` para o seu processador e abra o Terminal depois de instalar.
- **Linux** — selecione Linux e siga o método indicado na página para sua distribuição ou para o gerenciador de versões que utilizar. Se instalou o nvm, use `nvm install 22` e `nvm use 22`.

Confira a instalação no terminal:

```console
node --version
npm --version
```

A primeira linha deve mostrar `v22.13.0` ou uma versão mais recente. Se o PowerShell restringir a execução de `npm.ps1`, use `npm.cmd` nos comandos com npm ou execute-os no Prompt de Comando.

### 2. Baixe o projeto

Entre no GitHub com a conta que recebeu acesso ao [repositório privado trabalhokatiana](https://github.com/arthurdmc2005/trabalhokatiana). Se recebeu um convite, aceite-o primeiro.

**Via navegador** — abra **Code → Download ZIP**, extraia o arquivo e encontre a pasta que contém `package.json`. Abra o terminal nessa pasta.

**Via Git** — instale o [Git](https://git-scm.com/install/) e, no terminal, execute:

```bash
git clone https://github.com/arthurdmc2005/trabalhokatiana.git
cd trabalhokatiana
```

Se o Git solicitar autenticação, use um dos [métodos de autenticação do GitHub](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/about-authentication-to-github) com a conta autorizada.

### 3. Instale as dependências e inicie

Na pasta do projeto, execute:

```bash
npm ci
npm start
```

`npm ci` usa a internet para instalar as versões registradas em `package-lock.json`. O servidor cria o banco SQLite e carrega os dados de demonstração na primeira execução. SQLite, fontes, ícones e mapas já estão integrados ao projeto.

Quando o terminal mostrar o endereço, abra [http://127.0.0.1:3000](http://127.0.0.1:3000) no navegador. Deixe o terminal aberto durante o uso. Para encerrar, pressione **Ctrl+C**. Nas próximas execuções na mesma máquina, basta rodar `npm start` na pasta do projeto.

| Conta de demonstração | E-mail | Senha |
| --- | --- | --- |
| Visitante | `visitante@diamantina.local` | `visitante123` |
| Administração | `admin@diamantina.local` | `admin12345` |

### Se a porta 3000 estiver em uso

Use o comando do seu terminal e depois abra [http://127.0.0.1:3001](http://127.0.0.1:3001).

| Terminal | Comando |
| --- | --- |
| Linux, macOS ou Git Bash | `PORT=3001 npm start` |
| PowerShell | `$env:PORT = "3001"; npm.cmd start` |
| Prompt de Comando | `set "PORT=3001" && npm start` |

### Como os dados são salvos

Cada instalação usa seu próprio arquivo `dados/diamantina.db`. Contas, avaliações, favoritos e alterações persistem nessa máquina entre execuções. A base inicial que todos recebem fica em `server/dados/`. A aplicação se conecta pelo navegador ao servidor local. O tradutor VLibras e os links externos usam internet quando acessados.

## Funcionalidades

1. Agenda de próximos eventos, edições passadas e eventos sem data divulgada.
2. Filtros por datas, gratuidade, categoria, município e acessibilidade.
3. Guia de locais turísticos e catálogo de atrativos naturais.
4. Busca por eventos e locais, com ou sem acentos.
5. Mapa interativo com busca, filtros, vista de eventos da cidade e base cartográfica local.
6. Fichas com detalhes, condições de visitação, recursos de acessibilidade e fontes.
7. Cadastro, login, logout e edição de perfil.
8. Favoritos e roteiro pessoal com exportação de calendário `.ics`, também disponível por evento.
9. Avaliações com notas gerais e de acessibilidade e recursos observados.
10. Relatos de barreiras, com acompanhamento de situação e resposta.
11. Sugestão de eventos com divulgação oficial e moderação no painel.
12. Gestão administrativa de eventos, locais, avaliações, relatos e perfis de acesso.
13. Contatos úteis, indicadores municipais e catálogo de referências oficiais.
14. Ajustes de fonte, espaçamento, contraste e tema, com preferências salvas.

## Dados e testes

Os arquivos em `server/dados/` guardam as referências por registro. A seção **Sobre** também lista as fontes consultadas. A base inicial inclui datas anunciadas oficialmente e datas previstas em editais, sinalizadas na interface. Os registros enviados pela comunidade aparecem na área de avaliações ou em relatos. Sugestões de eventos entram na agenda após revisão administrativa.

A fotografia do Centro Histórico na página inicial é de Til Pestana, do [Banco de Imagens do Iphan](https://bancodeimagens.iphan.gov.br/banco-imagens/diamantina/), sob [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.pt-br). A imagem foi convertida para WebP, redimensionada e enquadrada conforme a largura da tela.

O mapa usa recortes locais em `public/dados/`. Os limites municipais e os trechos de ruas e avenidas vêm da [Malha Municipal](https://www.ibge.gov.br/geociencias/todos-os-produtos-geociencias/15774-malhas.html) e da [Base de Faces de Logradouros do Censo 2022](https://www.ibge.gov.br/geociencias/organizacao-do-territorio/malhas-territoriais/28971-base-de-faces-de-logradouros-do-brasil.html) do IBGE. As rodovias, os rios principais, as sedes municipais e as áreas dos parques vêm da [IDE-Sisema](https://geoportal.meioambiente.mg.gov.br/home). A base abre sem internet. A vista **Eventos em Diamantina** aplica um recorte aproximado do núcleo urbano, derivado das [Áreas Urbanizadas 2022](https://www.ibge.gov.br/geociencias/informacoes-ambientais/vegetacao/15789-areas-urbanizadas.html) e da malha distrital. Os próximos eventos da cidade sem coordenadas aparecem na lista com a indicação **Sem ponto no mapa**.

```bash
npm test
```

Os testes usam um banco em memória. `npm run reset` apaga o banco local e recria a base inicial.
