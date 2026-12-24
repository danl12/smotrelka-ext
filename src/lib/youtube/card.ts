import { LOGO_PATHS, LOGO_VIEW_BOX } from '../logo';
import type { SmotrelkaVideo } from '../smotrelka';
import { formatAge } from './relative-date';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VERIFIED_PATH =
  'M12 1C5.925 1 1 5.925 1 12s4.925 11 11 11 11-4.925 11-11S18.075 1 12 1Zm5.707 7.293a1 1 0 010 1.414L10 17.414l-3.707-3.707a1 1 0 111.414-1.414L10 14.586l6.293-6.293a1 1 0 011.414 0Z';

/**
 * Builds a card that looks like a native one. Plain elements with own classes
 * are used on purpose: YouTube's custom elements render nothing without its
 * internal data.
 */
export function createCard(video: SmotrelkaVideo): HTMLElement {
  const { channel } = video;
  const lang = document.documentElement.lang;

  const card = el('div', 'smotrelka-card', [
    el('div', 'smotrelka-card__thumb', [
      video.thumbnailUrl && image(video.thumbnailUrl, video.thumbnailLargeUrl),
      video.duration && el('span', 'smotrelka-card__duration', [video.duration]),
    ]),
    el('div', 'smotrelka-card__details', [
      channel.avatarUrl &&
        link(channel.url, 'smotrelka-card__avatar', [image(channel.avatarUrl)], channel.name),
      el('div', 'smotrelka-card__text', [
        el('h3', 'smotrelka-card__heading', [
          link(video.url, 'smotrelka-card__title', [video.title], video.title),
        ]),
        el('div', 'smotrelka-card__meta', [
          link(channel.url, 'smotrelka-card__channel', [channel.name], channel.name),
          channel.verified && icon('0 0 24 24', [{ d: VERIFIED_PATH, fill: 'currentColor' }]),
          el('span', 'smotrelka-card__source', [icon(LOGO_VIEW_BOX, LOGO_PATHS), 'Смотрелка']),
        ]),
        el('div', 'smotrelka-card__meta', [
          video.views && el('span', '', [video.views]),
          el('span', 'smotrelka-card__date', [formatAge(video.publishedAt, Date.now(), lang)]),
        ]),
      ]),
    ]),
  ]);

  // Keeps the click away from YouTube's own handlers; the link still works.
  card.addEventListener('click', (event) => event.stopPropagation());
  return card;
}

type Child = Node | string | false | null;

function el(tag: string, className: string, children: Child[] = []): HTMLElement {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children.filter((child): child is Node | string => Boolean(child)));
  return element;
}

function link(href: string | null, className: string, children: Child[], title: string) {
  const element = el(href ? 'a' : 'span', className, children);
  element.title = title;
  if (element instanceof HTMLAnchorElement && href) {
    element.href = href;
    element.target = '_blank';
    element.rel = 'noopener';
  }
  return element;
}

function image(src: string, largeSrc: string | null = null): HTMLImageElement {
  const element = document.createElement('img');
  element.loading = 'lazy';
  element.decoding = 'async';
  element.alt = '';
  if (largeSrc && largeSrc !== src) element.srcset = `${src} 1x, ${largeSrc} 2x`;
  element.src = src;
  return element;
}

function icon(viewBox: string, paths: readonly { d: string; fill: string }[]): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'smotrelka-card__icon');
  for (const { d, fill } of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    svg.append(path);
  }
  return svg;
}
