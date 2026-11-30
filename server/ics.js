// Geração de arquivos iCalendar (.ics), aceitos por Google Agenda, Outlook, Apple Calendar etc.

const escapar = (texto) =>
  String(texto ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

/** Linhas de conteúdo não podem passar de 75 octetos (RFC 5545): quebra com continuação. */
function dobrar(linha) {
  const partes = [];
  let atual = '';
  let tamanho = 0;
  for (const caractere of linha) {
    const octetos = Buffer.byteLength(caractere);
    if (tamanho + octetos > 74) {
      partes.push(atual);
      atual = ' ';
      tamanho = 1;
    }
    atual += caractere;
    tamanho += octetos;
  }
  partes.push(atual);
  return partes.join('\r\n');
}

const compacta = (data) => data.replaceAll('-', '');

function diaSeguinte(data) {
  const [a, m, d] = data.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

function blocoEvento(evento, urlBase) {
  const fim = evento.data_fim && evento.data_fim >= evento.data_inicio ? evento.data_fim : evento.data_inicio;
  const local = [evento.local_nome || evento.local_vinculado_nome, evento.endereco, evento.distrito, `${evento.municipio} - MG`].filter(Boolean).join(', ');
  const descricao = [
    evento.descricao,
    evento.horario ? `Horário: ${evento.horario}` : null,
    evento.data_confirmada ? null : 'Atenção: data prevista, ainda não confirmada pela organização.',
    evento.acessibilidade_info ? `Acessibilidade: ${evento.acessibilidade_info}` : null,
    evento.fonte_url ? `Fonte oficial: ${evento.fonte_url}` : null,
    `Mais informações: ${urlBase}/eventos/${evento.id}`,
  ].filter(Boolean).join('\n\n');
  const carimbo = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  return [
    'BEGIN:VEVENT',
    `UID:evento-${evento.id}@diamantina-para-todos`,
    `DTSTAMP:${carimbo}`,
    `DTSTART;VALUE=DATE:${compacta(evento.data_inicio)}`,
    `DTEND;VALUE=DATE:${compacta(diaSeguinte(fim))}`,
    `SUMMARY:${escapar(evento.titulo)}`,
    `LOCATION:${escapar(local)}`,
    `DESCRIPTION:${escapar(descricao)}`,
    `URL:${urlBase}/eventos/${evento.id}`,
    evento.data_confirmada ? 'STATUS:CONFIRMED' : 'STATUS:TENTATIVE',
    'END:VEVENT',
  ];
}

/** Monta um calendário com um ou mais eventos (somente os que têm data definida). */
export function gerarIcs(eventos, urlBase) {
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Diamantina para Todos//Agenda de Eventos//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Diamantina para Todos',
    ...eventos.filter((e) => e.data_inicio).flatMap((e) => blocoEvento(e, urlBase)),
    'END:VCALENDAR',
  ];
  return linhas.map(dobrar).join('\r\n') + '\r\n';
}
