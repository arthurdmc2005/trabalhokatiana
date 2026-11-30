// Monta um único arquivo SVG (sprite) só com os ícones usados pela interface,
// a partir do pacote lucide-static (licença ISC). Uso no HTML:
//   <svg class="icone"><use href="/icones.svg#calendar"/></svg>
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export const ICONES = [
  'accessibility', 'ambulance', 'archive', 'arrow-left', 'arrow-right', 'arrow-up-right', 'audio-lines',
  'a-large-small', 'badge-check', 'ban', 'bell', 'bike', 'binoculars', 'bird', 'book-open', 'building-2', 'bus',
  'calendar', 'calendar-check', 'calendar-days', 'calendar-plus', 'camera', 'captions', 'car', 'castle',
  'chart-column', 'check', 'chevron-down', 'chevron-left', 'chevron-right', 'chevron-up', 'church',
  'circle-alert', 'circle-check', 'circle-dashed', 'circle-help', 'circle-minus', 'circle-parking', 'circle-x',
  'clipboard-list', 'clock', 'coins', 'compass', 'contrast', 'copy', 'cross', 'dog', 'door-open', 'download',
  'drama', 'droplets', 'ear', 'external-link', 'eye', 'eye-off', 'filter', 'flag', 'flower-2', 'footprints',
  'gem', 'globe', 'graduation-cap', 'grip-vertical', 'hand', 'hand-heart', 'hand-helping', 'headphones', 'heart',
  'heart-handshake', 'history', 'hospital', 'house', 'info', 'keyboard', 'landmark', 'languages', 'layers',
  'layout-grid', 'leaf', 'library', 'life-buoy', 'link', 'list', 'locate-fixed', 'log-in', 'log-out', 'mail',
  'map', 'map-pin', 'map-pinned', 'megaphone', 'menu', 'message-square', 'mic', 'milestone', 'moon', 'mountain',
  'mountain-snow', 'move-vertical', 'music', 'navigation', 'palette', 'party-popper', 'pause', 'pencil',
  'person-standing', 'phone', 'play', 'plus', 'pointer', 'printer', 'refresh-cw', 'rotate-ccw', 'route',
  'save', 'search', 'send', 'settings', 'share-2', 'shield', 'shield-alert', 'shield-check', 'shrub',
  'signpost', 'siren', 'sliders-horizontal', 'sparkles', 'speech', 'sprout', 'square', 'star', 'store', 'sun',
  'tent', 'theater', 'thumbs-up', 'ticket', 'toilet', 'trash-2', 'tree-pine', 'trees', 'triangle-alert',
  'trophy', 'type', 'underline', 'user', 'user-plus', 'users', 'utensils', 'volume-2', 'waves', 'waypoints',
  'x', 'zap-off',
];

export function montarSprite(pastaIcones) {
  const simbolos = [];
  const faltando = [];
  for (const nome of ICONES) {
    const arquivo = join(pastaIcones, `${nome}.svg`);
    if (!existsSync(arquivo)) {
      faltando.push(nome);
      continue;
    }
    const svg = readFileSync(arquivo, 'utf8');
    const miolo = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>')).trim();
    simbolos.push(`<symbol id="${nome}" viewBox="0 0 24 24">${miolo.replace(/\s*\n\s*/g, '')}</symbol>`);
  }
  if (faltando.length) console.warn(`Ícones não encontrados: ${faltando.join(', ')}`);
  return `<svg xmlns="http://www.w3.org/2000/svg">${simbolos.join('')}</svg>`;
}
