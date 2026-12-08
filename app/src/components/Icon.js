// The same hand-drawn line icons as the old site, as SVG.
import Svg, { Circle, Path, Rect } from 'react-native-svg';

const P = (d) => ({ t: 'p', d });
const ICONS = {
  sun: [{ t: 'c', cx: 12, cy: 12, r: 4 }, P('M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4')],
  spark: [P('M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4z')],
  plus: [P('M12 5v14M5 12h14')],
  book: [P('M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z'), P('M4 19V5M8 7h7')],
  heart: [P('M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z')],
  gear: [{ t: 'c', cx: 12, cy: 12, r: 3 }, P('M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z')],
  play: [{ t: 'p', d: 'M8 5.5v13l11-6.5z', fill: true }],
  pause: [{ t: 'r', x: 7, y: 5, w: 3.5, h: 14, rx: 1, fill: true }, { t: 'r', x: 13.5, y: 5, w: 3.5, h: 14, rx: 1, fill: true }],
  mic: [{ t: 'r', x: 9, y: 3, w: 6, h: 11, rx: 3 }, P('M5 11a7 7 0 0 0 14 0M12 18v3')],
  stop: [{ t: 'r', x: 7, y: 7, w: 10, h: 10, rx: 2, fill: true }],
  x: [P('M6 6l12 12M18 6L6 18')],
  edit: [P('M4 20h4L19 9l-4-4L4 16z')],
  trash: [P('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3')],
  search: [{ t: 'c', cx: 11, cy: 11, r: 6 }, P('M20 20l-4.5-4.5')],
  lock: [{ t: 'r', x: 5, y: 11, w: 14, h: 9, rx: 2 }, P('M8 11V8a4 4 0 0 1 8 0v3')],
  back: [P('M15 6l-6 6 6 6')],
  chevron: [P('M9 6l6 6-6 6')],
  ear: [P('M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0'), P('M10 9a2 2 0 0 1 4 0')],
  cards: [{ t: 'r', x: 3, y: 6, w: 13, h: 15, rx: 2 }, P('M8 3h11a2 2 0 0 1 2 2v12')],
  grid: [{ t: 'r', x: 4, y: 4, w: 7, h: 7, rx: 1.5 }, { t: 'r', x: 13, y: 4, w: 7, h: 7, rx: 1.5 }, { t: 'r', x: 4, y: 13, w: 7, h: 7, rx: 1.5 }, { t: 'r', x: 13, y: 13, w: 7, h: 7, rx: 1.5 }],
  quiz: [{ t: 'c', cx: 12, cy: 12, r: 9 }, P('M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01')],
  blocks: [{ t: 'r', x: 3, y: 14, w: 8, h: 6, rx: 1.5 }, { t: 'r', x: 13, y: 14, w: 8, h: 6, rx: 1.5 }, { t: 'r', x: 8, y: 5, w: 8, h: 6, rx: 1.5 }],
  cloud: [P('M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z')],
  check: [P('M5 12.5l4.5 4.5L19 7')],
  bell: [P('M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z'), P('M10 20a2 2 0 0 0 4 0')],
  face: [P('M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2'), P('M9 9.5v1M15 9.5v1M12 9.5v3.5h-1M9.5 15.5a4 4 0 0 0 5 0')],
  download: [P('M12 4v11M7 10l5 5 5-5M5 20h14')],
  shuffle: [P('M4 7h3l10 10h3M4 17h3l3-3M14 10l3-3h3M17 4l3 3-3 3M17 14l3 3-3 3')],
};

export default function Icon({ name, size = 22, color = '#000', stroke = 1.9 }) {
  const parts = ICONS[name] || [];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {parts.map((p, i) => {
        const paint = p.fill ? { fill: color } : { fill: 'none', stroke: color, strokeWidth: stroke, strokeLinecap: 'round', strokeLinejoin: 'round' };
        if (p.t === 'c') return <Circle key={i} cx={p.cx} cy={p.cy} r={p.r} {...paint} />;
        if (p.t === 'r') return <Rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={p.rx} {...paint} />;
        return <Path key={i} d={p.d} {...paint} />;
      })}
    </Svg>
  );
}
