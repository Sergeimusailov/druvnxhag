// Выгрузка рубашек в SVG: node build/export-backs-svg.cjs
//
// Берёт рубашки из каталога (js/catalog/backs.figma.js) и пишет:
//   export/backs-svg/card-NN.svg — каждая рубашка отдельно, 80×80 как в игре:
//                                  фон #1c1c1e, узор, обводка 2px #7f7f7f, скругление 16;
//   export/backs-svg/all-backs.svg — все рубашки одним листом (10 в ряд, шаг 104),
//                                  id внутри каждой рубашки с префиксом, чтобы не пересекались.
// Файлы можно перетащить в Figma (File → Import или drag-and-drop).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'export/backs-svg');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(`${fs.readFileSync(path.join(ROOT, 'js/catalog/backs.figma.js'), 'utf8')}
;this.BACKS_FIGMA = BACKS_FIGMA; this.H = BACK_FIGMA_HELPERS;`, ctx);

const S = 80; // сторона рубашки
const R = 16; // скругление
const RIM = 2; // обводка

// id внутри SVG — с префиксом, чтобы в общем листе не было совпадений
const prefixIds = (svg, p) => svg
  .replace(/\bid="([^"]+)"/g, `id="${p}-$1"`)
  .replace(/url\(#([^)]+)\)/g, `url(#${p}-$1)`)
  .replace(/href="#([^"]+)"/g, `href="#${p}-$1"`);

// Figma не поддерживает заливку <pattern>: разворачиваем узор в обычные фигуры.
// Узоры каталога — плитка из <rect> (userSpaceOnUse, x/y, patternTransform rotate);
// заливаемые ими фигуры — <rect> или <polygon>. Клетка узора остаётся, если её
// центр внутри фигуры.
const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const inPoly = (pts, x, y) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
function flattenPatterns(svg) {
  const pats = {};
  svg = svg.replace(/<pattern ([^>]*)>([\s\S]*?)<\/pattern>/g, (m, a, content) => {
    const A = attrs(a);
    const rot = /rotate\(([-\d.]+)\)/.exec(A.patternTransform || '');
    pats[A.id] = {
      w: +A.width, h: +A.height, x: +(A.x || 0), y: +(A.y || 0), rot: rot ? +rot[1] : 0,
      rects: [...content.matchAll(/<rect ([^>]*)\/>/g)].map((r) => attrs(r[1])),
    };
    return '';
  });
  const r2 = (v) => +v.toFixed(2);
  svg = svg.replace(/<(rect|polygon) ([^>]*?)fill="url\(#([^)]+)\)"([^>]*)\/>/g, (m, tag, a1, pid, a2) => {
    const P = pats[pid];
    if (!P) return m;
    const A = attrs(a1 + a2);
    const pts = tag === 'polygon'
      ? A.points.trim().split(/\s+/).map((q) => q.split(',').map(Number))
      : (() => { const x = +(A.x || 0); const y = +(A.y || 0); return [[x, y], [x + +A.width, y], [x + +A.width, y + +A.height], [x, y + +A.height]]; })();
    const a = (P.rot * Math.PI) / 180;
    const toPat = ([x, y]) => [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
    const toUser = ([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
    const pp = pts.map(toPat);
    const xs = pp.map((q) => q[0]);
    const ys = pp.map((q) => q[1]);
    // фон клетки (прямоугольник на всю плитку) — одной фигурой, а не в каждой клетке
    const full = P.rects.find((R) => +R.width >= P.w && +R.height >= P.h);
    let out = full ? `<${tag} ${a1}fill="${full.fill}"${a2}/>`.replace(/ stroke="url\(#[^)]+\)"/, '') : '';
    const cells = P.rects.filter((R) => R !== full);
    for (let i = Math.floor((Math.min(...xs) - P.x) / P.w) - 1; i <= Math.ceil((Math.max(...xs) - P.x) / P.w); i++) {
      for (let j = Math.floor((Math.min(...ys) - P.y) / P.h) - 1; j <= Math.ceil((Math.max(...ys) - P.y) / P.h); j++) {
        const ox = P.x + i * P.w;
        const oy = P.y + j * P.h;
        cells.forEach((R) => {
          const rx = ox + +(R.x || 0);
          const ry = oy + +(R.y || 0);
          const [cx, cy] = toUser([rx + +R.width / 2, ry + +R.height / 2]);
          if (!inPoly(pts, cx, cy)) return;
          out += `<rect x="${r2(rx)}" y="${r2(ry)}" width="${r2(+R.width)}" height="${r2(+R.height)}" fill="${R.fill}"/>`;
        });
      }
    }
    return P.rot ? out.replace(/(<rect x=)/, `<g transform="rotate(${P.rot})">$1`) + (out.includes('<rect x=') ? '</g>' : '') : out;
  });
  // обводка узором (швы между ромбами) — не нужна
  return svg.replace(/ stroke="url\(#[^)]+\)" stroke-width="[^"]*"/g, '');
}

// одна рубашка как <g> в координатах 0..80
function backGroup(b) {
  const p = b.id;
  const body = prefixIds(flattenPatterns(b.draw(ctx.H)), p);
  return `<g id="${b.id}">`
    + `<defs><clipPath id="${p}-clip"><rect width="${S}" height="${S}" rx="${R}"/></clipPath></defs>`
    + `<g clip-path="url(#${p}-clip)"><rect width="${S}" height="${S}" fill="#1c1c1e"/>`
    + `<g transform="scale(${S / 100})">${body}</g></g>`
    + `<rect x="${RIM / 2}" y="${RIM / 2}" width="${S - RIM}" height="${S - RIM}" rx="${R - RIM / 2}" fill="none" stroke="#7f7f7f" stroke-width="${RIM}"/>`
    + '</g>';
}

const NS = 'xmlns="http://www.w3.org/2000/svg"';
fs.mkdirSync(OUT, { recursive: true });
const backs = ctx.BACKS_FIGMA;
backs.forEach((b) => {
  fs.writeFileSync(path.join(OUT, `${b.id}.svg`), `<svg ${NS} width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${backGroup(b)}</svg>\n`);
});

const COLS = 10;
const STEP = 104;
const rows = Math.ceil(backs.length / COLS);
const W = (COLS - 1) * STEP + S;
const Hh = (rows - 1) * STEP + S;
const sheet = backs.map((b, i) => `<g transform="translate(${(i % COLS) * STEP} ${Math.floor(i / COLS) * STEP})">${backGroup(b)}</g>`).join('');
fs.writeFileSync(path.join(OUT, 'all-backs.svg'), `<svg ${NS} width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}">${sheet}</svg>\n`);
console.log(`SVG: ${backs.length} рубашек + all-backs.svg → export/backs-svg/`);
