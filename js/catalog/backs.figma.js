// Рубашки колоды по макету Figma (файл L9YY2OHqMbFIK7tqx1nuLJ, раздел
// «Рубашки»): 50 рубашек 80×80, радиус 20, обводка 2px #7f7f7f.
// Узел 18036:39909 — рубашки 1–30: в макете кроме «базовой» — растровые
// картинки, здесь каждая перерисована векторами (SVG 100×100), без картинок
// и canvas. Узел 19422:52751 — рубашки 31–50: векторный экспорт из Figma
// (SVG 80×80, draw оборачивает в scale(1.25) до 100×100); обводку и
// скругление в игре рисует CSS (.cb24-fig), из выгрузки обводка удалена.
//
//   BACKS_FIGMA — [{ id, name, node, draw(h) }]; draw возвращает содержимое
//   SVG (можно со своими <defs>), h — помощники ниже (BACK_FIGMA_HELPERS).
//
// Отрисовка и подключение — js/catalog/backs.js. Подробно — docs/catalog.md.

const BACK_FIGMA_HELPERS = (() => {
  const n = (v) => +(+v).toFixed(2);
  const rect = (x, y, w, h, fill, extra = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${extra}/>`;
  const circle = (x, y, r, fill, extra = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${extra}/>`;
  const ring = (x, y, r, stroke, w, extra = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${stroke}" stroke-width="${n(w)}"${extra}/>`;
  const poly = (pts, fill, extra = '') => `<polygon points="${pts.map(([x, y]) => `${n(x)},${n(y)}`).join(' ')}" fill="${fill}"${extra}/>`;
  const line = (d, stroke, w, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
  const bg = (fill) => `<rect width="100" height="100" fill="${fill}"/>`;
  // звезда: k лучей, внешний радиус r, внутренний r * k2, поворот rot°
  const starPts = (x, y, r, k = 5, k2 = 0.45, rot = 0) => Array.from({ length: k * 2 }, (_, i) => {
    const a = (Math.PI / k) * i + (rot * Math.PI) / 180;
    const rr = i % 2 ? r * k2 : r;
    return [x + Math.sin(a) * rr, y - Math.cos(a) * rr];
  });
  const star = (x, y, r, fill, k = 5, k2 = 0.45, rot = 0, extra = '') => poly(starPts(x, y, r, k, k2, rot), fill, extra);
  const diamond = (x, y, hw, hh, fill, extra = '') => poly([[x, y - hh], [x + hw, y], [x, y + hh], [x - hw, y]], fill, extra);
  // детерминированный ГПСЧ
  const rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  // гладкая замкнутая клякса через точки (Catmull-Rom → кривые Безье)
  function blob(cx, cy, r, seed, k = 7, wob = 0.28) {
    const R = rng(seed);
    const pts = Array.from({ length: k }, (_, i) => {
      const a = (Math.PI * 2 * i) / k;
      const rr = r * (1 - wob / 2 + R() * wob);
      return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
    });
    let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
    for (let i = 0; i < k; i++) {
      const p0 = pts[(i - 1 + k) % k];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % k];
      const p3 = pts[(i + 2) % k];
      d += `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])} ${n(p2[1])}`;
    }
    return `${d}Z`;
  }
  // зерно (фактура как на текстурных картинках макета)
  const grain = (tone = 'light', op = 0.18, id = 'g') => {
    const v = tone === 'dark' ? 0 : 1;
    return `<defs><filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="matrix" values="0 0 0 0 ${v} 0 0 0 0 ${v} 0 0 0 0 ${v} 5 0 0 0 -2.6"/></filter></defs><rect width="100" height="100" filter="url(#${id})" opacity="${op}"/>`;
  };

  // червячки без касаний: дуги, S-образные фигуры и колечки; новая фигура
  // ставится, только если все её точки дальше w + gap от уже поставленных.
  // colors — [цвет, доля] (выбирается по доле), w — толщина
  function worms(seed, { colors = [['#454b54', 1]], w = 7, gap = 3.5, tries = 4000, rings = true } = {}) {
    const R = rng(seed);
    const taken = [];
    const free = (pts) => pts.every(([x, y]) => taken.every(([a, b]) => Math.hypot(a - x, b - y) >= w + gap));
    const pickColor = () => { let t = R(); for (const [c, p] of colors) { if ((t -= p) <= 0) return c; } return colors[0][0]; };
    const arc = (cx, cy, r, a0, sweep) => {
      const k = Math.max(3, Math.round((Math.abs(sweep) * r) / 1.5));
      return Array.from({ length: k }, (_, i) => {
        const a = a0 + (sweep * i) / (k - 1);
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
      });
    };
    let out = '';
    for (let t = 0; t < tries; t++) {
      const cx = -8 + R() * 116;
      const cy = -8 + R() * 116;
      const long = t < tries * 0.62;
      const col = pickColor();
      let pts;
      let svg;
      if (rings && !long && R() < 0.5) {
        pts = arc(cx, cy, 4, 0, Math.PI * 2);
        svg = `<circle cx="${n(cx)}" cy="${n(cy)}" r="4" fill="none" stroke="${col}" stroke-width="${n(w * 0.65)}"/>`;
      } else {
        const r = long ? 9 + R() * 9 : 5 + R() * 5;
        const a0 = R() * Math.PI * 2;
        const dir = R() < 0.5 ? -1 : 1;
        const sweep = dir * Math.PI * (long ? 0.8 + R() * 0.7 : 0.6 + R() * 0.6);
        pts = arc(cx, cy, r, a0, sweep);
        if (long && R() < 0.55) {
          const [ex, ey] = pts[pts.length - 1];
          const a1 = a0 + sweep;
          const r2 = r * (0.6 + R() * 0.5);
          pts = pts.concat(arc(ex + Math.cos(a1) * r2, ey + Math.sin(a1) * r2, r2, a1 + Math.PI, -dir * Math.PI * (0.6 + R() * 0.5)).slice(1));
        }
        svg = `<path d="M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      if (!free(pts)) continue;
      taken.push(...pts);
      out += svg;
    }
    return out;
  }

  // равномерный разброс: сетка cols×rows, в каждой клетке точка со сдвигом
  const jitter = (seed, cols, rows, amount = 0.32) => {
    const R = rng(seed);
    const pts = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      pts.push([((i + 0.5 + (R() - 0.5) * 2 * amount) * 100) / cols, ((j + 0.5 + (R() - 0.5) * 2 * amount) * 100) / rows, R()]);
    }
    return pts;
  };

  // изолинии поля высот (marching squares) — линии одного поля не пересекаются
  function contours(field, levels, step = 2) {
    const N = Math.round(100 / step) + 1;
    const v = [];
    for (let j = 0; j < N; j++) { v[j] = []; for (let i = 0; i < N; i++) v[j][i] = field(i * step - 2, j * step - 2); }
    return levels.map((L) => {
      let d = '';
      for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
        const a = v[j][i]; const b = v[j][i + 1]; const c = v[j + 1][i + 1]; const e = v[j + 1][i];
        const x = i * step - 2; const y = j * step - 2;
        const pts = [];
        const cut = (p, q, x0, y0, x1, y1) => { if ((p < L) !== (q < L)) { const t = (L - p) / (q - p); pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]); } };
        cut(a, b, x, y, x + step, y);
        cut(b, c, x + step, y, x + step, y + step);
        cut(e, c, x, y + step, x + step, y + step);
        cut(a, e, x, y, x, y + step);
        for (let k = 0; k + 1 < pts.length; k += 2) d += `M${n(pts[k][0])} ${n(pts[k][1])}L${n(pts[k + 1][0])} ${n(pts[k + 1][1])}`;
      }
      return d;
    });
  }

  return { n, rect, circle, ring, poly, line, bg, star, starPts, diamond, rng, blob, grain, worms, jitter, contours };
})();

const BACKS_FIGMA = [
  // ---------- ряд 1 ----------
  {
    id: 'card-01', name: 'Базовая', node: '18036:78019',
    draw: ({ bg, diamond }) => {
      // шахматка, повёрнутая на 45°: серые ромбы #4f4f4f на #1c1c1e
      let out = bg('#1c1c1e');
      // светлые ромбы по квадратной сетке, скруглённые; тёмные — между ними
      const step = 50;
      for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) {
        out += diamond(25 + i * step, 25 + j * step, 21, 21, '#4f4f4f', ' stroke="#4f4f4f" stroke-width="7" stroke-linejoin="round"');
      }
      return out;
    },
  },
  {
    id: 'card-02', name: 'Червячки', node: '18036:78043',
    draw: ({ bg, worms }) => bg('#050507') + worms(202, { colors: [['#454b54', 1]], w: 7 }),
  },
  {
    id: 'card-03', name: 'Арлекин', node: '18047:78190',
    draw: ({ bg, diamond, star }) => {
      // колонки ромбов через четверть ширины (красные / шалфейные по очереди),
      // звёзды — посередине кремовых промежутков
      let out = bg('#ffe8c6');
      for (let c = 0; c <= 4; c++) {
        const x = c * 25;
        const off = c % 2 ? 12 : 0;
        for (let r = -1; r <= 5; r++) out += diamond(x, r * 24 + off + 3, 6.8, 12, c % 2 ? '#c9d3c0' : '#ec5a32');
      }
      for (let c = 0; c < 4; c++) for (let r = 0; r < 5; r++) out += star(12.5 + c * 25, 15 + r * 24, 5, '#f5a33a');
      return out;
    },
  },
  {
    id: 'card-04', name: 'Посыпка', node: '18047:78192',
    draw: ({ bg, line, jitter, n }) => {
      // крупная посыпка, разбросана равномерно (сетка 4×5 со сдвигом)
      const cols = ['#f29ab8', '#7fb2e5', '#5cc28f', '#f5a35a', '#f2d04a', '#e86a6a'];
      return bg('#fff8e8') + jitter(4, 4, 5, 0.3).map(([x, y, r], i) => {
        const a = r * Math.PI;
        return line(`M${n(x - Math.cos(a) * 4)} ${n(y - Math.sin(a) * 4)}l${n(Math.cos(a) * 8)} ${n(Math.sin(a) * 8)}`, cols[i % cols.length], 2.8);
      }).join('');
    },
  },
  {
    id: 'card-05', name: 'Рельеф', node: '18047:78193',
    draw: ({ bg, contours }) => {
      // изолинии рельефа: несколько холмов, линии одного поля не пересекаются
      const hill = (x, y, cx, cy, h, r) => h * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r));
      const field = (x, y) => hill(x, y, 64, 34, 1, 20) + hill(x, y, 22, 74, 0.8, 26) + hill(x, y, 96, 90, 0.55, 16)
        + 0.06 * Math.sin(x * 0.09) * Math.cos(y * 0.11);
      const levels = [0.08, 0.17, 0.27, 0.38, 0.5, 0.62, 0.75, 0.88];
      const cols = ['#2f6fd6', '#33c3e8', '#4b4bd6', '#2f9fe0', '#33c3e8', '#5b4fd8', '#2f9fe0', '#33c3e8'];
      return bg('#000') + contours(field, levels, 1.6).map((d, i) => `<path d="${d}" fill="none" stroke="${cols[i]}" stroke-width="2.3" stroke-linecap="round"/>`).join('');
    },
  },
  {
    id: 'card-06', name: 'Травы', node: '18047:78194',
    draw: ({ bg, line, n }) => {
      // как в макете: две группы зелёных наклонных волн, жёлтые волны справа
      // сверху, бирюзовые справа снизу; группы не касаются, обрывков у края нет
      const wavyV = (x, y0, y1, slant, amp = 2.6) => { let d = ''; for (let y = y0; y <= y1; y += 2.5) d += `${d ? 'L' : 'M'}${n(x + ((y - y0) / (y1 - y0)) * slant + amp * Math.sin(y * 0.34))} ${n(y)}`; return d; };
      const wavyH = (y, x0, x1, amp = 2.4) => { let d = ''; for (let x = x0; x <= x1; x += 2.5) d += `${d ? 'L' : 'M'}${n(x)} ${n(y + amp * Math.sin(x * 0.34))}`; return d; };
      const W = 3.8;
      let out = bg('#ffffff');
      for (let k = 0; k < 4; k++) out += line(wavyV(6 + k * 9, 24, 98, 10), '#9cb36f', W);
      for (let k = 0; k < 3; k++) out += line(wavyV(46 + k * 9, -4, 58, 6), '#9cb36f', W);
      for (let k = 0; k < 4; k++) out += line(wavyH(20 + k * 8, 82, 106), '#e9c046', W);
      for (let k = 0; k < 4; k++) out += line(wavyH(70 + k * 8, 54, 106), '#9ccac6', W);
      return out;
    },
  },
  {
    id: 'card-07', name: 'Озорная', node: '18047:78195',
    draw: ({ bg, star, circle, line }) => bg('#ffffff')
      + star(42, 8, 19, '#f6a821', 5, 0.48, 0, ' stroke="#f6a821" stroke-width="3" stroke-linejoin="round"')
      + star(92, 34, 13, '#f2643a', 5, 0.46, 18, ' stroke="#f2643a" stroke-width="2.4" stroke-linejoin="round"')
      + circle(0, 32, 9, '#7ccbc2') + circle(100, 84, 8, '#7ccbc2')
      + line('M6 56Q14 44 22 56T38 56T54 56T70 54', '#8cc152', 3.4)
      + line('M18 72l6 6-6 6 6 6', '#f2643a', 3.4)
      + star(62, 86, 12, '#f7c95c', 5, 0.62, 0, ' stroke="#f7c95c" stroke-width="5" stroke-linejoin="round"') + circle(62, 86, 3.4, '#f2a33a'),
  },
  {
    id: 'card-08', name: 'Мемфис', node: '18047:78196',
    draw: ({ bg, line, circle, rect }) => bg('#050404')
      + line('M16 34a5 5 0 1 1 5 5a10 10 0 1 1 10 -10a15 15 0 1 1 -15 -15', '#f05a1e', 5.5)
      + line('M30 2Q45 18 60 4', '#29b2ea', 5)
      + rect(70, 4, 24, 9, '#f27ad6', ' rx="4.5" transform="rotate(20 82 8)"')
      + line('M50 36h16l-16 11h16l-16 11h16l-16 11', '#1fa25a', 5.2)
      + circle(42, 40, 3.2, '#fff') + circle(72, 92, 3, '#fff') + circle(94, 46, 3.6, '#9b5cf2') + circle(30, 54, 3, '#f05a1e')
      + rect(4, 66, 14, 7, '#fff', ' rx="3.5" transform="rotate(-35 11 69)"')
      + line('M90 70Q100 80 92 96', '#f7c21c', 5) + line('M36 80q8 -6 16 0', '#29b2ea', 4),
  },
  {
    id: 'card-09', name: 'Звёзды', node: '18047:78197',
    draw: ({ bg, star, grain }) => {
      let out = bg('#2680c6');
      [[16, 16, 13], [62, 10, 18], [42, 48, 9], [86, 40, 8], [14, 66, 8], [54, 80, 11], [88, 88, 9], [30, 92, 6], [76, 62, 6], [96, 8, 5], [4, 40, 5]]
        .forEach(([x, y, r], i) => { out += star(x, y, r, '#f6c51a', 8, 0.42, i * 7); });
      return out + grain('light', 0.16);
    },
  },
  {
    id: 'card-10', name: 'Синева', node: '18047:78198',
    draw: ({ bg, line, circle }) => bg('#ece4d8')
      + ['M8 -6Q-4 30 20 30Q42 30 40 52Q38 76 62 78Q84 80 86 106', 'M60 -6Q58 20 78 24Q100 28 104 46', 'M-6 72Q10 66 14 86Q16 100 30 106']
        .map((d) => line(d, '#1765b3', 13)).join('')
      + circle(40, 12, 7, '#1765b3') + circle(94, 70, 6, '#1765b3'),
  },

  // ---------- ряд 2 ----------
  {
    id: 'card-11', name: 'Лабиринт', node: '18047:78199',
    draw: ({ bg, worms }) => bg('#050504') + worms(111, { colors: [['#6b6b6b', 0.55], ['#4a4a4a', 0.33], ['#e6c400', 0.12]], w: 6.5 }),
  },
  {
    id: 'card-12', name: 'Камуфляж', node: '18047:78200',
    draw: ({ bg, blob, circle }) => {
      // синяя основа, кремовые извилистые ленты, тёмные пятна внутри синего
      const band = (d, w) => `<path d="${d}" fill="none" stroke="#f2ead6" stroke-width="${w}" stroke-linecap="round"/>`;
      return bg('#3e6288')
        + `<path d="${blob(24, 50, 24, 31, 7, 0.4)}" fill="#203f68"/>`
        + `<path d="${blob(84, 84, 16, 33, 7, 0.4)}" fill="#203f68"/>`
        + `<path d="${blob(70, 14, 13, 35, 6, 0.4)}" fill="#203f68"/>`
        + `<path d="${blob(0, 0, 24, 36, 6, 0.3)}" fill="#f2ead6"/>`
        + band('M46 -6C50 14 62 18 68 30S80 56 106 58', 14)
        + band('M86 -6C90 8 96 18 106 22', 12)
        + band('M-6 84C8 74 24 70 34 78S48 98 56 106', 14)
        + band('M60 106C66 94 78 92 92 98', 9)
        + `<path d="${blob(100, 86, 12, 39, 6, 0.3)}" fill="#f2ead6"/>`
        + `<path d="${blob(28, 46, 11, 37, 6, 0.45)}" fill="#0f1c2d"/>`
        + `<path d="${blob(70, 10, 7, 38, 6, 0.4)}" fill="#0f1c2d"/>`
        + circle(30, 42, 1.6, '#fff') + circle(66, 66, 1.6, '#fff') + circle(16, 92, 1.4, '#fff');
    },
  },
  {
    id: 'card-13', name: 'Смайлы', node: '18047:78201',
    draw: ({ bg, circle }) => bg('#ffffff')
      // цветные круги без лиц, немного «отдалены»: виден край композиции
      + `<g transform="translate(50 50) scale(0.8) translate(-50 -50)">`
      + circle(92, 2, 24, '#f47fc0') + circle(-4, 42, 16, '#ec5b2e') + circle(56, 40, 36, '#8fd3ea')
      + circle(12, 90, 34, '#18a356') + circle(86, 94, 30, '#f6b51e') + circle(-14, 4, 14, '#f6b51e') + circle(110, 50, 12, '#18a356')
      + '</g>',
  },
  {
    id: 'card-14', name: 'Конфетти', node: '18047:78202',
    draw: ({ bg, line, circle, jitter, n }) => {
      // крупные цветные крестики и точки, равномерно (сетка 6×6 со сдвигом)
      const cols = ['#3aa0ff', '#38d39f', '#f5c542', '#ff5a5a', '#ff9a3a'];
      return bg('#000000') + jitter(14, 6, 6, 0.32).map(([x, y, r], i) => {
        const col = cols[i % cols.length];
        return r < 0.3 ? circle(x, y, 1.4, col) : line(`M${n(x - 2.4)} ${n(y - 2.4)}l4.8 4.8M${n(x + 2.4)} ${n(y - 2.4)}l-4.8 4.8`, col, 1.8);
      }).join('');
    },
  },
  {
    id: 'card-15', name: 'Воронка', node: '18047:78203',
    draw: ({ bg, ring, rng, n }) => {
      const R = rng(15);
      let out = bg('#000000');
      for (let k = 1; k <= 12; k++) {
        const len = n(4 + R() * 10);
        out += ring(50, 52, k * 6.4, '#bdbdbd', 1, ` stroke-dasharray="${len} ${n(2 + R() * 5)} ${n(len * 1.6)} ${n(3 + R() * 4)}" stroke-dashoffset="${n(R() * 30)}" opacity="${n(0.95 - k * 0.035)}"`);
      }
      return out;
    },
  },
  {
    id: 'card-16', name: 'Цветочки', node: '18047:78204',
    draw: ({ bg, n }) => {
      const flower = (cx, cy, R0) => {
        let d = '';
        for (let k = 0; k <= 72; k++) {
          const a = (Math.PI * 2 * k) / 72;
          const r = R0 * (0.68 + 0.32 * Math.abs(Math.cos(3 * a)));
          d += `${k ? 'L' : 'M'}${n(cx + Math.cos(a) * r)} ${n(cy + Math.sin(a) * r)}`;
        }
        return `<path d="${d}Z" fill="none" stroke="#f2b631" stroke-width="3.2" stroke-linejoin="round"/>`;
      };
      return bg('#000000') + [[20, 22, 13], [64, 18, 12], [100, 42, 12], [30, 70, 13], [76, 76, 13], [0, 96, 9], [-2, 26, 8]].map(([x, y, r]) => flower(x, y, r)).join('');
    },
  },
  {
    id: 'card-17', name: 'Космос', node: '18047:78205',
    draw: ({ bg, circle, ring, rng, grain }) => {
      const R = rng(17);
      let out = bg('#1a1919');
      for (let i = 0; i < 26; i++) out += circle(R() * 100, R() * 100, 0.6 + R() * 0.9, '#ffffff', ' opacity="0.85"');
      out += circle(78, 62, 11, '#2a7fd8') + circle(12, 32, 5, '#ffffff') + circle(40, 92, 3.2, '#ffffff') + circle(62, 30, 2.6, '#ffffff');
      [[30, 46], [58, 84], [86, 16]].forEach(([x, y]) => { out += ring(x, y, 3, '#e33b3b', 1.6); });
      [[24, 18], [48, 64], [70, 8], [90, 40], [16, 80]].forEach(([x, y]) => { out += circle(x, y, 1.8, '#f5a33a'); });
      out += circle(8, 60, 1.6, '#2a7fd8') + circle(52, 18, 1.4, '#2a7fd8');
      return out + grain('light', 0.12);
    },
  },
  {
    id: 'card-18', name: 'Облака', node: '18047:78206',
    draw: ({ bg, circle }) => {
      const cloud = (x, y, s) => {
        const parts = [[0, 0, 0.42], [-0.42, 0.12, 0.3], [0.42, 0.14, 0.3], [-0.2, -0.22, 0.32], [0.2, -0.18, 0.34], [0, 0.22, 0.3]];
        const layer = (grow, fill) => parts.map(([dx, dy, r]) => circle(x + dx * s, y + dy * s, r * s + grow, fill)).join('');
        return layer(3.2, '#8a8a8a') + layer(1.8, '#000000') + layer(0, '#e3e3e3');
      };
      return bg('#000000') + cloud(54, 10, 26) + cloud(4, 52, 22) + cloud(64, 90, 28) + cloud(100, 54, 20);
    },
  },
  {
    id: 'card-19', name: 'Ромбы', node: '18047:78207',
    draw: ({ bg, diamond, rng }) => {
      // ромбы встык, каждый залит растром (точки по диагональной сетке);
      // яркость плавно гаснет сверху вниз, часть ромбов тёмные
      const R = rng(19);
      const LV = [[0, 0], [0.5, 80], [0.62, 130], [0.75, 185], [0.88, 240]];
      let defs = '<defs>';
      LV.forEach(([size, g], li) => {
        if (!li) return;
        const P = 2.8;
        const d = size * 2.35;
        defs += `<pattern id="ht${li}" width="${P}" height="${P}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${P}" height="${P}" fill="#060606"/><rect x="${(P - d) / 2}" y="${(P - d) / 2}" width="${d}" height="${d}" fill="rgb(${g},${g},${g})"/></pattern>`;
      });
      defs += '</defs>';
      let out = defs + bg('#060606');
      const h = 11.5;
      for (let j = -1; j <= 10; j++) for (let i = -1; i <= 5; i++) {
        const x = i * 2 * h + (j % 2 ? h : 0);
        const y = j * h;
        const fade = Math.max(0.14, 1 - Math.max(0, y + 4) / 100);
        const v = fade * (0.3 + R() * 0.85);
        const lv = R() < 0.28 ? 0 : Math.min(4, Math.round(v * 4.4));
        const fill = lv ? `url(#ht${lv})` : '#060606';
        out += diamond(x, y, h, h, fill, ` stroke="${fill}" stroke-width="0.8"`);
      }
      return out;
    },
  },
  {
    id: 'card-20', name: 'Растр', node: '18047:78208',
    draw: ({ bg, circle }) => {
      let out = bg('#060606');
      for (let y = 2; y < 100; y += 4) for (let x = 2; x < 100; x += 4) {
        const d = Math.abs(x - y + 6) / 46;
        const r = 1.5 * (1 - d) * (0.8 + 0.2 * Math.sin(x * 0.6 + y * 0.4));
        if (r > 0.18) out += circle(x, y, r, '#b0b0b0');
      }
      return out;
    },
  },

  // ---------- ряд 3 ----------
  {
    id: 'card-21', name: 'Кристаллы', node: '18047:78209',
    draw: ({ bg, diamond, n }) => {
      let out = bg('#060606');
      for (let y = 4; y < 100; y += 7) for (let x = 4; x < 100; x += 7) {
        const d = Math.abs(x + y - 104) / 52;
        const s = 3.6 * (1 - d) + 0.6;
        if (s > 1) out += diamond(x, y, s, s, 'none', ` stroke="${s > 2.6 ? '#e6e6e6' : '#8a8a8a'}" stroke-width="${n(0.5 + s * 0.12)}"`);
      }
      return out;
    },
  },
  {
    id: 'card-22', name: 'Пиксели', node: '18047:78210',
    draw: ({ bg, rect, line, rng, n }) => {
      // крупная сетка крестиков и квадратиков; светлые прямоугольные «пятна»
      const R = rng(22);
      const zones = [[10, 2, 78, 18, 0.75], [44, 42, 70, 62, 0.6], [66, 82, 100, 100, 0.9], [0, 68, 12, 82, 0.55], [20, 88, 50, 100, 0.4]];
      let out = bg('#131313');
      const step = 6;
      for (let y = step / 2; y < 100; y += step) for (let x = step / 2; x < 100; x += step) {
        let b = 0.12 + R() * 0.15;
        zones.forEach(([x0, y0, x1, y1, v]) => { if (x >= x0 && x <= x1 && y >= y0 && y <= y1) b = Math.max(b, v * (0.7 + R() * 0.3)); });
        const g = Math.round(50 + b * 170);
        const col = `rgb(${g},${g},${g})`;
        if (b > 0.5) out += rect(x - 2, y - 2, 4, 4, col);
        else if (R() < 0.5) out += line(`M${n(x - 1.4)} ${n(y - 1.4)}l2.8 2.8M${n(x + 1.4)} ${n(y - 1.4)}l-2.8 2.8`, col, 0.9);
        else out += rect(x - 1, y - 1, 2, 2, col);
      }
      return out;
    },
  },
  {
    id: 'card-23', name: 'Пламя', node: '18047:78211',
    draw: ({ bg, grain, n }) => {
      // полосы «зебры» по диагонали: волнистые, сужаются к концам
      let out = bg('#03080d');
      let body = '';
      const band = (x0, x1, base, k, w, col) => {
        const top = [];
        const bot = [];
        for (let x = x0; x <= x1; x += 3) {
          const t = (x - x0) / (x1 - x0);
          const y = base + 5 * Math.sin(x * 0.07 + k);
          const ww = w * Math.sin(Math.PI * Math.min(1, t * 1.15));
          top.push(`${n(x)} ${n(y - ww)}`);
          bot.unshift(`${n(x)} ${n(y + ww)}`);
        }
        return `<path d="M${top.join('L')}L${bot.join('L')}Z" fill="${col}"/>`;
      };
      for (let k = 0; k < 11; k++) {
        const base = -40 + k * 13;
        body += band(-30 + (k % 3) * 12, 60 + (k % 2) * 30, base, k, 3.6, k % 3 ? '#1b6fa0' : '#2a8fcc');
        body += band(70 + (k % 2) * 10, 150, base + 6, k + 2, 3, '#1b6fa0');
      }
      out += `<g transform="rotate(-35 50 50)">${body}</g>`;
      return out + grain('light', 0.14);
    },
  },
  {
    id: 'card-24', name: 'Ацтек', node: '18047:78212',
    draw: ({ bg, rect }) => {
      // пиксельный узор: розовый фон, тёмно-синяя ступенчатая решётка ромбов,
      // в каждом ромбе — синий ступенчатый ромбик с розовой серединой
      let tile = '';
      const u = 3.6;
      const N = 16;
      const C = N / 2;
      for (let cy = 0; cy < N; cy++) for (let cx = 0; cx < N; cx++) {
        const px = cx + 0.5;
        const py = cy + 0.5;
        const dc = Math.abs(px - C) + Math.abs(py - C);
        const dk = Math.min(...[[0, 0], [N, 0], [0, N], [N, N]].map(([ax, ay]) => Math.abs(px - ax) + Math.abs(py - ay)));
        const navy = (dc >= 7 && dc <= 9) || dc === 2 || dc === 3 || dk === 2 || dk === 3;
        if (navy) tile += rect(cx * u, cy * u, u + 0.15, u + 0.15, '#141a53');
      }
      return `<defs><pattern id="az" width="${N * u}" height="${N * u}" patternUnits="userSpaceOnUse" x="-6" y="-14" shape-rendering="crispEdges">${tile}</pattern></defs>${bg('#fbd9d0')}<rect width="100" height="100" fill="url(#az)"/>`;
    },
  },
  {
    id: 'card-25', name: 'Вспышка', node: '18047:78213',
    draw: ({ bg, poly, star }) => {
      let out = bg('#ffffff');
      const k = 32;
      for (let i = 0; i < k; i += 2) {
        const a0 = (Math.PI * 2 * i) / k;
        const a1 = (Math.PI * 2 * (i + 1)) / k;
        const r0 = 15;
        const r1 = 90;
        out += poly([[50 + Math.cos(a0) * r0, 50 + Math.sin(a0) * r0], [50 + Math.cos(a0) * r1, 50 + Math.sin(a0) * r1], [50 + Math.cos(a1) * r1, 50 + Math.sin(a1) * r1], [50 + Math.cos(a1) * r0 * 1.4, 50 + Math.sin(a1) * r0 * 1.4]], '#000000');
      }
      return out + star(50, 50, 12, '#000000', 4, 0.22);
    },
  },
  {
    id: 'card-26', name: 'Вертушка', node: '18047:78214',
    draw: ({ bg, poly }) => {
      let out = bg('#eec2e3');
      const k = 24;
      for (let i = 0; i < k; i += 2) {
        const a0 = (Math.PI * 2 * i) / k;
        const a1 = (Math.PI * 2 * (i + 1)) / k;
        out += poly([[50, 50], [50 + Math.cos(a0) * 90, 50 + Math.sin(a0) * 90], [50 + Math.cos(a1) * 90, 50 + Math.sin(a1) * 90]], '#050505');
      }
      return out;
    },
  },
  {
    id: 'card-27', name: 'Плитка', node: '18047:78215',
    draw: ({ bg, rect }) => {
      // скруглённые розовые квадраты встык — между углами проступают красные звёздочки
      let out = bg('#ea3b3b');
      const s = 33;
      for (let j = -1; j <= 3; j++) for (let i = -1; i <= 3; i++) out += rect(i * s + 2, j * s + 20, s, s, '#f0aeca', ' rx="12"');
      return out;
    },
  },
  {
    id: 'card-28', name: 'Спираль', node: '18047:78216',
    draw: ({ bg, line, grain, n }) => {
      let d = '';
      for (let t = 0; t <= Math.PI * 9; t += 0.15) {
        const r = 2 + t * 2.1;
        d += `${d ? 'L' : 'M'}${n(52 + Math.cos(t) * r)} ${n(52 + Math.sin(t) * r)}`;
      }
      return bg('#000000') + line(d, '#22c02a', 5.6) + grain('dark', 0.35);
    },
  },
  {
    id: 'card-29', name: 'Сетка', node: '18047:78217',
    draw: ({ bg, rect, circle }) => {
      // бордовый фон, тонкая розовая сетка, крупные круги в узлах через один
      let out = bg('#6b1021');
      const s = 30;
      for (let k = 0; k < 4; k++) {
        const v = 6 + k * s;
        out += rect(v - 0.45, 0, 0.9, 100, '#d07ba3') + rect(0, v - 0.45, 100, 0.9, '#d07ba3');
      }
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2 === 0) out += circle(6 + i * s, 6 + j * s, 10, '#ee8cc4');
      return out;
    },
  },
  {
    id: 'card-30', name: 'Карнавал', node: '18047:78218',
    draw: ({ bg, diamond, star }) => {
      let out = bg('#fde3d0');
      const pal = ['#fb9a3c', '#f9a8c8', '#f2643a', '#fde3d0'];
      const w = 33;
      const h = 46;
      // звезда в каждом ромбе; звёзды — вторым проходом, чтобы ромбы их не перекрывали
      let stars = '';
      for (let j = -1; j <= 5; j++) for (let i = -1; i <= 3; i++) {
        const x = i * w + (j % 2 ? w / 2 : 0);
        const y = j * h / 2;
        const col = pal[(((i + j * 2) % 4) + 4) % 4];
        out += diamond(x, y, w / 2, h / 2, col);
        stars += star(x, y, 7, col === '#fb9a3c' || col === '#f2643a' ? '#ffffff' : '#fb9a3c', 4, 0.3);
      }
      return out + stars;
    },
  },

  // ---------- ряд 4 (31–40): выгрузка из Figma, узел 19422:52751 ----------
  {
    id: 'card-31', name: 'Аргайл', node: '19422:56478',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56478)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56478" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56478)"><path d="M80 0H0V80H80V0Z" fill="#1C1C1E"/><path d="M80 0H0V80H80V0Z" fill="#FDE3D0"/><path d="M-1.23978e-05 -18.4L13.2 3.62396e-05L-1.23978e-05 18.4L-13.2 3.62396e-05L-1.23978e-05 -18.4Z" fill="#F4F4F4"/><path d="M26.4 -18.4L39.6 3.62396e-05L26.4 18.4L13.2 3.62396e-05L26.4 -18.4Z" fill="#3F3F3F"/><path d="M52.8 -18.4L66 3.62396e-05L52.8 18.4L39.6 3.62396e-05L52.8 -18.4Z" fill="#242424"/><path d="M79.2 -18.4L92.4 3.62396e-05L79.2 18.4L66 3.62396e-05L79.2 -18.4Z" fill="#F4F4F4"/><path d="M13.2 0L26.4 18.4L13.2 36.8L0 18.4L13.2 0Z" fill="#242424"/><path d="M39.6 0L52.8 18.4L39.6 36.8L26.4 18.4L39.6 0Z" fill="#F4F4F4"/><path d="M66 0L79.2 18.4L66 36.8L52.8 18.4L66 0Z" fill="#696969"/><path d="M92.4 0L105.6 18.4L92.4 36.8L79.2 18.4L92.4 0Z" fill="#F9A8C8"/><path d="M-1.23978e-05 18.4L13.2 36.8L-1.23978e-05 55.2L-13.2 36.8L-1.23978e-05 18.4Z" fill="#F4F4F4"/><path d="M26.4 18.4L39.6 36.8L26.4 55.2L13.2 36.8L26.4 18.4Z" fill="#3F3F3F"/><path d="M52.8 18.4L66 36.8L52.8 55.2L39.6 36.8L52.8 18.4Z" fill="#242424"/><path d="M79.2 18.4L92.4 36.8L79.2 55.2L66 36.8L79.2 18.4Z" fill="#F4F4F4"/><path d="M13.2 36.8L26.4 55.2L13.2 73.6L0 55.2L13.2 36.8Z" fill="#242424"/><path d="M39.6 36.8L52.8 55.2L39.6 73.6L26.4 55.2L39.6 36.8Z" fill="#F4F4F4"/><path d="M66 36.8L79.2 55.2L66 73.6L52.8 55.2L66 36.8Z" fill="#696969"/><path d="M92.4 36.8L105.6 55.2L92.4 73.6L79.2 55.2L92.4 36.8Z" fill="#F9A8C8"/><path d="M-1.23978e-05 55.2L13.2 73.6L-1.23978e-05 92L-13.2 73.6L-1.23978e-05 55.2Z" fill="#F4F4F4"/><path d="M26.4 55.2L39.6 73.6L26.4 92L13.2 73.6L26.4 55.2Z" fill="#3F3F3F"/><path d="M52.8 55.2L66 73.6L52.8 92L39.6 73.6L52.8 55.2Z" fill="#242424"/><path d="M79.2 55.2L92.4 73.6L79.2 92L66 73.6L79.2 55.2Z" fill="#F4F4F4"/><path d="M13.2 73.6L26.4 92L13.2 110.4L0 92L13.2 73.6Z" fill="#242424"/><path d="M39.6 73.6L52.8 92L39.6 110.4L26.4 92L39.6 73.6Z" fill="#F4F4F4"/><path d="M66 73.6L79.2 92L66 110.4L52.8 92L66 73.6Z" fill="#696969"/><path d="M92.4 73.6L105.6 92L92.4 110.4L79.2 92L92.4 73.6Z" fill="#F9A8C8"/><path d="M-6.19888e-06 -5.59998L1.18399 -1.18398L5.59999 2.43187e-05L1.18399 1.18402L-6.19888e-06 5.60002L-1.18401 1.18402L-5.60001 2.43187e-05L-1.18401 -1.18398L-6.19888e-06 -5.59998Z" fill="white"/><path d="M26.4 -5.59998L27.584 -1.18398L32 2.43187e-05L27.584 1.18402L26.4 5.60002L25.216 1.18402L20.8 2.43187e-05L25.216 -1.18398L26.4 -5.59998Z" fill="white"/><path d="M52.8 -5.59998L53.984 -1.18398L58.4 2.43187e-05L53.984 1.18402L52.8 5.60002L51.616 1.18402L47.2 2.43187e-05L51.616 -1.18398L52.8 -5.59998Z" fill="white"/><path d="M79.2 -5.59998L80.384 -1.18398L84.8 2.43187e-05L80.384 1.18402L79.2 5.60002L78.016 1.18402L73.6 2.43187e-05L78.016 -1.18398L79.2 -5.59998Z" fill="#FB9A3C"/><path d="M13.2 12.8L14.384 17.216L18.8 18.4L14.384 19.584L13.2 24L12.016 19.584L7.59998 18.4L12.016 17.216L13.2 12.8Z" fill="white"/><path d="M39.6 12.8L40.784 17.216L45.2 18.4L40.784 19.584L39.6 24L38.416 19.584L34 18.4L38.416 17.216L39.6 12.8Z" fill="#242424"/><path d="M66 12.8L67.184 17.216L71.6 18.4L67.184 19.584L66 24L64.816 19.584L60.4 18.4L64.816 17.216L66 12.8Z" fill="white"/><path d="M-6.19888e-06 31.2L1.18399 35.616L5.59999 36.8L1.18399 37.984L-6.19888e-06 42.4L-1.18401 37.984L-5.60001 36.8L-1.18401 35.616L-6.19888e-06 31.2Z" fill="#242424"/><path d="M26.4 31.2L27.584 35.616L32 36.8L27.584 37.984L26.4 42.4L25.216 37.984L20.8 36.8L25.216 35.616L26.4 31.2Z" fill="white"/><path d="M52.8 31.2L53.984 35.616L58.4 36.8L53.984 37.984L52.8 42.4L51.616 37.984L47.2 36.8L51.616 35.616L52.8 31.2Z" fill="white"/><path d="M79.2 31.2L80.384 35.616L84.8 36.8L80.384 37.984L79.2 42.4L78.016 37.984L73.6 36.8L78.016 35.616L79.2 31.2Z" fill="#242424"/><path d="M13.2 49.6L14.384 54.016L18.8 55.2L14.384 56.384L13.2 60.8L12.016 56.384L7.59998 55.2L12.016 54.016L13.2 49.6Z" fill="white"/><path d="M39.6 49.6L40.784 54.016L45.2 55.2L40.784 56.384L39.6 60.8L38.416 56.384L34 55.2L38.416 54.016L39.6 49.6Z" fill="#242424"/><path d="M66 49.6L67.184 54.016L71.6 55.2L67.184 56.384L66 60.8L64.816 56.384L60.4 55.2L64.816 54.016L66 49.6Z" fill="white"/><path d="M-6.19888e-06 68L1.18399 72.416L5.59999 73.6L1.18399 74.784L-6.19888e-06 79.2L-1.18401 74.784L-5.60001 73.6L-1.18401 72.416L-6.19888e-06 68Z" fill="white"/><path d="M26.4 68L27.584 72.416L32 73.6L27.584 74.784L26.4 79.2L25.216 74.784L20.8 73.6L25.216 72.416L26.4 68Z" fill="white"/><path d="M52.8 68L53.984 72.416L58.4 73.6L53.984 74.784L52.8 79.2L51.616 74.784L47.2 73.6L51.616 72.416L52.8 68Z" fill="white"/><path d="M79.2 68L80.384 72.416L84.8 73.6L80.384 74.784L79.2 79.2L78.016 74.784L73.6 73.6L78.016 72.416L79.2 68Z" fill="#FB9A3C"/></g></g><defs><clipPath id="clip0_19422_56478"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-32', name: 'Лучи', node: '19422:56529',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56529)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56529" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56529)"><path d="M80 0H0V80H80V0Z" fill="#111111"/><path d="M49 40H70" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M47.79 44.5L65.98 55" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M44.5 47.79L55 65.98" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M40 49V70" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M35.5 47.79L25 65.98" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M32.21 44.5L14.02 55" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M31 40H10" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M32.21 35.5L14.02 25" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M35.5 32.21L25 14.02" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M40 31V10" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M44.5 32.21L55 14.02" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M47.79 35.5L65.98 25" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" stroke="#F26A2B"/><path d="M40 45C42.7614 45 45 42.7614 45 40C45 37.2386 42.7614 35 40 35C37.2386 35 35 37.2386 35 40C35 42.7614 37.2386 45 40 45Z" fill="#F26A2B"/></g></g><defs><clipPath id="clip0_19422_56529"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-33', name: 'Плюс', node: '19422:56511',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56511)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56511" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56511)"><path d="M80 0H0V80H80V0Z" fill="#F26A2B"/><path d="M32 16H48V32H64V48H48V64H32V48H16V32H32V16Z" fill="white"/><path d="M48 32H32V48H48V32Z" fill="#2D5BF0"/><path d="M44 36H36V44H44V36Z" fill="#F6B8D6"/></g></g><defs><clipPath id="clip0_19422_56511"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-34', name: 'Круги', node: '19422:56531',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56531)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56531" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56531)"><path d="M80 0H0V80H80V0Z" fill="#16A36A"/><path d="M80 80H18C18 63.5566 24.5321 47.7866 36.1594 36.1594C47.7866 24.5321 63.5566 18 80 18V80Z" fill="#2D5BF0"/><path d="M0 0H34C34 9.01736 30.4179 17.6654 24.0416 24.0416C17.6654 30.4179 9.01736 34 0 34L0 0Z" fill="#F6B8D6"/></g></g><defs><clipPath id="clip0_19422_56531"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-35', name: 'Звезда', node: '19422:56513',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56513)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56513" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56513)"><path d="M80 0H0V80H80V0Z" fill="#F6B8D6"/><path d="M40 8L46.21 16.82L56 12.29L56.97 23.03L67.71 24L63.18 33.79L72 40L63.18 46.21L67.71 56L56.97 56.97L56 67.71L46.21 63.18L40 72L33.79 63.18L24 67.71L23.03 56.97L12.29 56L16.82 46.21L8 40L16.82 33.79L12.29 24L23.03 23.03L24 12.29L33.79 16.82L40 8Z" fill="#F26A2B"/><path d="M40 57C49.3888 57 57 49.3888 57 40C57 30.6112 49.3888 23 40 23C30.6112 23 23 30.6112 23 40C23 49.3888 30.6112 57 40 57Z" fill="#7A3FD6"/><path d="M40 47C43.866 47 47 43.866 47 40C47 36.134 43.866 33 40 33C36.134 33 33 36.134 33 40C33 43.866 36.134 47 40 47Z" fill="#F26A2B"/></g></g><defs><clipPath id="clip0_19422_56513"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-36', name: 'Зигзаг', node: '19422:56533',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56533)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56533" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56533)"><path d="M84.8 -9.79999H-4.79999V79.8H84.8V-9.79999Z" fill="#111111"/><path d="M-4.79999 35L6.40001 5.88L17.6 35H-4.79999Z" fill="#9FD8DC"/><path d="M17.6 35L28.8 5.88L40 35H17.6Z" fill="#9FD8DC"/><path d="M40 35L51.2 5.88L62.4 35H40Z" fill="#9FD8DC"/><path d="M62.4 35L73.6 5.88L84.8 35H62.4Z" fill="#9FD8DC"/><path d="M-16 79.8L-4.8 50.68L6.4 79.8H-16Z" fill="#9FD8DC"/><path d="M6.40002 79.8L17.6 50.68L28.8 79.8H6.40002Z" fill="#9FD8DC"/><path d="M28.8 79.8L40 50.68L51.2 79.8H28.8Z" fill="#9FD8DC"/><path d="M51.2 79.8L62.4 50.68L73.6 79.8H51.2Z" fill="#9FD8DC"/><path d="M88.6 34.68L77.4 63.8L66.2 34.68L88.6 34.68Z" fill="#9FD8DC"/><path d="M66.2001 34.68L55.0001 63.8L43.8001 34.68L66.2001 34.68Z" fill="#9FD8DC"/><path d="M43.8001 34.68L32.6 63.8L21.4001 34.68L43.8001 34.68Z" fill="#9FD8DC"/><path d="M21.4 34.68L10.2 63.8L-0.999973 34.68L21.4 34.68Z" fill="#9FD8DC"/><path d="M93.6 -8.32007L82.4 20.7999L71.2 -8.32008L93.6 -8.32007Z" fill="#9FD8DC"/><path d="M71.2001 -8.32007L60.0001 20.7999L48.8001 -8.32008L71.2001 -8.32007Z" fill="#9FD8DC"/><path d="M48.8001 -8.32007L37.6 20.7999L26.4001 -8.32008L48.8001 -8.32007Z" fill="#9FD8DC"/><path d="M26.4 -8.32007L15.2 20.7999L4.00003 -8.32008L26.4 -8.32007Z" fill="#9FD8DC"/><path d="M73.6 79.8L84.8 50.68L96 79.8H73.6Z" fill="#9FD8DC"/></g></g><defs><clipPath id="clip0_19422_56533"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-37', name: 'Мишень', node: '19422:56515',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56515)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56515" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56515)"><path d="M80 0H0V80H80V0Z" fill="#2D5BF0"/><path d="M40 70C56.5685 70 70 56.5685 70 40C70 23.4315 56.5685 10 40 10C23.4315 10 10 23.4315 10 40C10 56.5685 23.4315 70 40 70Z" fill="#F6B8D6"/><path d="M40 59C50.4934 59 59 50.4934 59 40C59 29.5066 50.4934 21 40 21C29.5066 21 21 29.5066 21 40C21 50.4934 29.5066 59 40 59Z" fill="#F26A2B"/><path d="M40 31L49 40L40 49L31 40L40 31Z" fill="#7A3FD6"/></g></g><defs><clipPath id="clip0_19422_56515"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-38', name: 'Квадраты', node: '19422:56535',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56535)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56535" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56535)"><path d="M80 0H0V80H80V0Z" fill="#111111"/><path d="M16 4H10C6.68629 4 4 6.68629 4 10V16C4 19.3137 6.68629 22 10 22H16C19.3137 22 22 19.3137 22 16V10C22 6.68629 19.3137 4 16 4Z" fill="#B9B9B9"/><path d="M34 22H28C24.6863 22 22 24.6863 22 28V34C22 37.3137 24.6863 40 28 40H34C37.3137 40 40 37.3137 40 34V28C40 24.6863 37.3137 22 34 22Z" fill="#B9B9B9"/><path d="M52 4H46C42.6863 4 40 6.68629 40 10V16C40 19.3137 42.6863 22 46 22H52C55.3137 22 58 19.3137 58 16V10C58 6.68629 55.3137 4 52 4Z" fill="#B9B9B9"/><path d="M52 40H46C42.6863 40 40 42.6863 40 46V52C40 55.3137 42.6863 58 46 58H52C55.3137 58 58 55.3137 58 52V46C58 42.6863 55.3137 40 52 40Z" fill="#B9B9B9"/><path d="M70 22H64C60.6863 22 58 24.6863 58 28V34C58 37.3137 60.6863 40 64 40H70C73.3137 40 76 37.3137 76 34V28C76 24.6863 73.3137 22 70 22Z" fill="#B9B9B9"/><path d="M16 40H10C6.68629 40 4 42.6863 4 46V52C4 55.3137 6.68629 58 10 58H16C19.3137 58 22 55.3137 22 52V46C22 42.6863 19.3137 40 16 40Z" fill="#B9B9B9"/><path d="M34 58H28C24.6863 58 22 60.6863 22 64V70C22 73.3137 24.6863 76 28 76H34C37.3137 76 40 73.3137 40 70V64C40 60.6863 37.3137 58 34 58Z" fill="#B9B9B9"/><path d="M70 58H64C60.6863 58 58 60.6863 58 64V70C58 73.3137 60.6863 76 64 76H70C73.3137 76 76 73.3137 76 70V64C76 60.6863 73.3137 58 70 58Z" fill="#B9B9B9"/><path d="M31 16.5C32.933 16.5 34.5 14.933 34.5 13C34.5 11.067 32.933 9.5 31 9.5C29.067 9.5 27.5 11.067 27.5 13C27.5 14.933 29.067 16.5 31 16.5Z" fill="#B9B9B9"/><path d="M13 34.5C14.933 34.5 16.5 32.933 16.5 31C16.5 29.067 14.933 27.5 13 27.5C11.067 27.5 9.5 29.067 9.5 31C9.5 32.933 11.067 34.5 13 34.5Z" fill="#B9B9B9"/><path d="M49 34.5C50.933 34.5 52.5 32.933 52.5 31C52.5 29.067 50.933 27.5 49 27.5C47.067 27.5 45.5 29.067 45.5 31C45.5 32.933 47.067 34.5 49 34.5Z" fill="#B9B9B9"/><path d="M31 52.5C32.933 52.5 34.5 50.933 34.5 49C34.5 47.067 32.933 45.5 31 45.5C29.067 45.5 27.5 47.067 27.5 49C27.5 50.933 29.067 52.5 31 52.5Z" fill="#B9B9B9"/></g></g><defs><clipPath id="clip0_19422_56535"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-39', name: 'Геометрия', node: '19422:56517',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56517)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56517" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56517)"><path d="M80 0H0V80H80V0Z" fill="#F6B8D6"/><path d="M40 6L74 40L40 74L6 40L40 6Z" fill="#7A3FD6"/><path d="M40 20L60 40L40 60L20 40L40 20Z" fill="#FDE9EF"/><path d="M49.8995 40L40 30.1005L30.1005 40L40 49.8995L49.8995 40Z" fill="#F26A2B"/></g></g><defs><clipPath id="clip0_19422_56517"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-40', name: 'Кольца', node: '19422:56537',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56537)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56537" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56537)"><path d="M80 0H0V80H80V0Z" fill="#F6B8D6"/><path d="M18 28C23.5228 28 28 23.5228 28 18C28 12.4772 23.5228 8 18 8C12.4772 8 8 12.4772 8 18C8 23.5228 12.4772 28 18 28Z" fill="#7A3FD6"/><path d="M18 22.5C20.4853 22.5 22.5 20.4853 22.5 18C22.5 15.5147 20.4853 13.5 18 13.5C15.5147 13.5 13.5 15.5147 13.5 18C13.5 20.4853 15.5147 22.5 18 22.5Z" fill="#F6B8D6"/><path d="M56 25C60.9706 25 65 20.9706 65 16C65 11.0294 60.9706 7 56 7C51.0294 7 47 11.0294 47 16C47 20.9706 51.0294 25 56 25Z" fill="#7A3FD6"/><path d="M56 20.05C58.2368 20.05 60.05 18.2368 60.05 16C60.05 13.7633 58.2368 11.95 56 11.95C53.7633 11.95 51.95 13.7633 51.95 16C51.95 18.2368 53.7633 20.05 56 20.05Z" fill="#F6B8D6"/><path d="M38 55C44.0751 55 49 50.0751 49 44C49 37.9249 44.0751 33 38 33C31.9249 33 27 37.9249 27 44C27 50.0751 31.9249 55 38 55Z" fill="#7A3FD6"/><path d="M38 48.95C40.7338 48.95 42.95 46.7338 42.95 44C42.95 41.2662 40.7338 39.05 38 39.05C35.2662 39.05 33.05 41.2662 33.05 44C33.05 46.7338 35.2662 48.95 38 48.95Z" fill="#F6B8D6"/><path d="M14 73C18.9706 73 23 68.9706 23 64C23 59.0294 18.9706 55 14 55C9.02944 55 5 59.0294 5 64C5 68.9706 9.02944 73 14 73Z" fill="#7A3FD6"/><path d="M14 68.05C16.2368 68.05 18.05 66.2368 18.05 64C18.05 61.7633 16.2368 59.95 14 59.95C11.7633 59.95 9.95001 61.7633 9.95001 64C9.95001 66.2368 11.7633 68.05 14 68.05Z" fill="#F6B8D6"/><path d="M64 68C69.5228 68 74 63.5228 74 58C74 52.4772 69.5228 48 64 48C58.4772 48 54 52.4772 54 58C54 63.5228 58.4772 68 64 68Z" fill="#7A3FD6"/><path d="M64 62.5C66.4853 62.5 68.5 60.4853 68.5 58C68.5 55.5147 66.4853 53.5 64 53.5C61.5147 53.5 59.5 55.5147 59.5 58C59.5 60.4853 61.5147 62.5 64 62.5Z" fill="#F6B8D6"/></g></g><defs><clipPath id="clip0_19422_56537"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  // ---------- ряд 5 (41–50): выгрузка из Figma, узел 19422:52751 ----------
  {
    id: 'card-41', name: 'Пересечение', node: '19422:56519',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56519)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56519" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56519)"><path d="M80 0H0V80H80V0Z" fill="#7A3FD6"/><path d="M30 54C41.0457 54 50 45.0457 50 34C50 22.9543 41.0457 14 30 14C18.9543 14 10 22.9543 10 34C10 45.0457 18.9543 54 30 54Z" fill="#F26A2B"/><path d="M50 54C61.0457 54 70 45.0457 70 34C70 22.9543 61.0457 14 50 14C38.9543 14 30 22.9543 30 34C30 45.0457 38.9543 54 50 54Z" fill="#F6B8D6"/><path d="M40 16.68C43.0401 18.4354 45.5647 20.9602 47.3199 24.0004C49.0751 27.0407 49.9991 30.4894 49.9991 34C49.9991 37.5106 49.0751 40.9593 47.3199 43.9996C45.5647 47.0398 43.0401 49.5646 40 51.32C36.9598 49.5646 34.4353 47.0398 32.6801 43.9996C30.9249 40.9593 30.0009 37.5106 30.0009 34C30.0009 30.4894 30.9249 27.0407 32.6801 24.0004C34.4353 20.9602 36.9598 18.4354 40 16.68Z" fill="#2D5BF0"/><path d="M62 60H18C15.7909 60 14 61.7909 14 64C14 66.2091 15.7909 68 18 68H62C64.2091 68 66 66.2091 66 64C66 61.7909 64.2091 60 62 60Z" fill="#FDE9EF"/></g></g><defs><clipPath id="clip0_19422_56519"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-42', name: 'Диагональ', node: '19422:56539',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56539)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56539" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56539)"><path d="M80 0H0V80H80V0Z" fill="#B48CF2"/><path d="M-51.5723 111.565L-54.9998 105L105.5 -41L135.665 -24.0578L-51.5723 111.565Z" fill="#111111"/><path d="M25.129 68.3604L182.201 -84.2043L212.367 -67.2621L25.129 68.3604Z" fill="#FFC61A"/><path d="M80.4563 -28L-79.5889 121.443L-109.415 103.911L80.4563 -28Z" fill="#FFC61A"/><path d="M105.456 18L-54.5889 167.443L-84.4148 149.911L105.456 18Z" fill="#111111"/><path d="M68.4563 16L-91.5889 165.443L-121.415 147.911L68.4563 16Z" fill="white"/><path d="M0 0H30L0 26V0Z" fill="white"/><path d="M79.9998 80H43.9998L79.9998 48V80Z" fill="white"/></g></g><defs><clipPath id="clip0_19422_56539"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-43', name: 'Треугольники', node: '19422:56521',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56521)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56521" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56521)"><path d="M80 0H0V80H80V0Z" fill="#F6B8D6"/><path d="M0 0L40 40L0 80V0Z" fill="#7A3FD6"/><path d="M80 0L40 40L80 80V0Z" fill="#F26A2B"/><path d="M40 51C46.0751 51 51 46.0751 51 40C51 33.9249 46.0751 29 40 29C33.9249 29 29 33.9249 29 40C29 46.0751 33.9249 51 40 51Z" fill="#2D5BF0"/></g></g><defs><clipPath id="clip0_19422_56521"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-44', name: 'Плетёнка', node: '19422:56541',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56541)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56541" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56541)"><path d="M80 0H0V80H80V0Z" fill="#F6B8D6"/><path d="M0 80V60H20V40H40V20H60V0H80V80H0Z" fill="#F26A2B"/><path d="M2 93.0001V73.0001H22V53.0001H42V33.0001H62V13.0001H82V93.0001H2Z" fill="#F6B8D6"/><path d="M23 103V83.0001H43V63.0001H63V43.0001H83V23.0001H103V103H23Z" fill="#F26A2B"/><path d="M35 110V90H55V70H75V50H95V30H115V110H35Z" fill="#F6B8D6"/><path d="M44 -11L44 9L24 9L24 29L4 29L4 49L-16 49L-16 69L-36 69L-36 -11L44 -11Z" fill="#F26A2B"/><path d="M33 -13L33 7L13 7L13 27L-7 27L-7 47L-27 47L-27 67L-47 67L-47 -13L33 -13Z" fill="#F6B8D6"/></g></g><defs><clipPath id="clip0_19422_56541"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-45', name: 'Звёздочка', node: '19422:56523',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56523)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56523" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56523)"><path d="M80 0H0V80H80V0Z" fill="#F6B8D6"/><path d="M40 8L45.36 27.07L62.63 17.37L52.93 34.64L72 40L52.93 45.36L62.63 62.63L45.36 52.93L40 72L34.64 52.93L17.37 62.63L27.07 45.36L8 40L27.07 34.64L17.37 17.37L34.64 27.07L40 8Z" fill="#F26A2B"/><path d="M40 29L51 40L40 51L29 40L40 29Z" fill="#2D5BF0"/></g></g><defs><clipPath id="clip0_19422_56523"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-46', name: 'Пятна', node: '19422:56543',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56543)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56543" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56543)"><path d="M80 0H0V80H80V0Z" fill="#FFC61A"/><path d="M61.2967 34.3097L41.6378 17.6864C34.6581 11.7845 23.7965 13.1538 17.3776 20.7448C10.9587 28.3358 11.4133 39.274 18.393 45.176L38.0518 61.7992C45.0315 67.7012 55.8932 66.3319 62.3121 58.7408C68.731 51.1498 68.2763 40.2116 61.2967 34.3097Z" fill="#2D5BF0"/><path d="M0 80V52C7.42606 52 14.548 54.95 19.799 60.201C25.05 65.452 28 72.5739 28 80H0Z" fill="#111111"/><path d="M81 0L81 28C73.5739 28 66.452 25.05 61.201 19.799C55.95 14.548 53 7.42606 53 -2.44784e-06L81 0Z" fill="#111111"/></g><path d="M13 19C16.3137 19 19 16.3137 19 13C19 9.68629 16.3137 7 13 7C9.68629 7 7 9.68629 7 13C7 16.3137 9.68629 19 13 19Z" fill="white"/><path d="M68 71C69.6569 71 71 69.6569 71 68C71 66.3431 69.6569 65 68 65C66.3431 65 65 66.3431 65 68C65 69.6569 66.3431 71 68 71Z" fill="white"/></g><defs><clipPath id="clip0_19422_56543"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-47', name: 'Баухаус', node: '19422:56525',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56525)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56525" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56525)"><path d="M80 0H0V80H80V0Z" fill="#7A3FD6"/><path d="M-10 -2.5C1.40431 -2.5 12.3415 1.97767 20.4056 9.94796C28.4697 17.9183 33 28.7283 33 40C33 51.2717 28.4697 62.0817 20.4056 70.052C12.3415 78.0223 1.40431 82.5 -10 82.5V-2.5Z" fill="#FFC61A"/><path d="M90 -2.5C78.8609 -2.5 68.178 1.97767 60.3015 9.94796C52.425 17.9183 48 28.7283 48 40C48 51.2717 52.425 62.0817 60.3015 70.052C68.178 78.0223 78.8609 82.5 90 82.5V-2.5Z" fill="#FFC61A"/><path d="M40 54C47.732 54 54 47.732 54 40C54 32.268 47.732 26 40 26C32.268 26 26 32.268 26 40C26 47.732 32.268 54 40 54Z" fill="#111111"/><path d="M40 18C43.3137 18 46 15.3137 46 12C46 8.68629 43.3137 6 40 6C36.6863 6 34 8.68629 34 12C34 15.3137 36.6863 18 40 18Z" fill="#111111"/><path d="M40 74C43.3137 74 46 71.3137 46 68C46 64.6863 43.3137 62 40 62C36.6863 62 34 64.6863 34 68C34 71.3137 36.6863 74 40 74Z" fill="#111111"/><path d="M68 45C71.3137 45 74 42.3137 74 39C74 35.6863 71.3137 33 68 33C64.6863 33 62 35.6863 62 39C62 42.3137 64.6863 45 68 45Z" fill="white"/><path d="M12 45C15.3137 45 18 42.3137 18 39C18 35.6863 15.3137 33 12 33C8.68629 33 6 35.6863 6 39C6 42.3137 8.68629 45 12 45Z" fill="white"/></g></g><defs><clipPath id="clip0_19422_56525"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-48', name: 'Шевроны', node: '19422:56545',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56545)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56545" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56545)"><path d="M80 0H0V80H80V0Z" fill="#F6B8D6"/><path d="M0 0H20V20L0 0Z" fill="#111111"/><path d="M20 0H40L20 20V0Z" fill="#111111"/><path d="M40 0H60V20L40 0Z" fill="#111111"/><path d="M60 0H80L60 20V0Z" fill="#111111"/><path d="M0 20H20L0 40V20Z" fill="#111111"/><path d="M20 20H40V40L20 20Z" fill="#111111"/><path d="M40 20H60L40 40V20Z" fill="#111111"/><path d="M60 20H80V40L60 20Z" fill="#111111"/><path d="M0 40H20V60L0 40Z" fill="#111111"/><path d="M20 40H40L20 60V40Z" fill="#111111"/><path d="M40 40H60V60L40 40Z" fill="#111111"/><path d="M60 40H80L60 60V40Z" fill="#111111"/><path d="M0 60H20L0 80V60Z" fill="#111111"/><path d="M20 60H40V80L20 60Z" fill="#111111"/><path d="M40 60H60L40 80V60Z" fill="#111111"/><path d="M60 60H80V80L60 60Z" fill="#111111"/></g></g><defs><clipPath id="clip0_19422_56545"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-49', name: 'Шахматка', node: '19422:56527',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56527)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56527" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56527)"><path d="M80 0H0V80H80V0Z" fill="#111111"/><path d="M40 0H20V20H40V0Z" fill="#F26A2B"/><path d="M80 0H60V20H80V0Z" fill="#F26A2B"/><path d="M20 20H0V40H20V20Z" fill="#F26A2B"/><path d="M60 20H40V40H60V20Z" fill="#F26A2B"/><path d="M40 40H20V60H40V40Z" fill="#F26A2B"/><path d="M80 40H60V60H80V40Z" fill="#F26A2B"/><path d="M20 60H0V80H20V60Z" fill="#F26A2B"/><path d="M60 60H40V80H60V60Z" fill="#F26A2B"/></g></g><defs><clipPath id="clip0_19422_56527"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },

  {
    id: 'card-50', name: 'Мороженое', node: '19422:56547',
    // выгружено из Figma вектором (SVG 80×80), без перерисовки; обводку рисует CSS
    draw: () => `<g transform="scale(1.25)"><g clip-path="url(#clip0_19422_56547)"><rect width="80" height="80" rx="16" fill="#060606"/><mask id="mask0_19422_56547" style="mask-type:luminance" maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><path d="M64 0H16C7.16344 0 0 7.16344 0 16V64C0 72.8366 7.16344 80 16 80H64C72.8366 80 80 72.8366 80 64V16C80 7.16344 72.8366 0 64 0Z" fill="white"/></mask><g mask="url(#mask0_19422_56547)"><path d="M80 0H0V80H80V0Z" fill="#2D5BF0"/><path d="M18 36H62L40 74L18 36Z" fill="#F6B8D6"/><path d="M18 36C18 30.1652 20.3179 24.5695 24.4437 20.4437C28.5695 16.3179 34.1652 14 40 14C45.8348 14 51.4305 16.3179 55.5564 20.4437C59.6822 24.5695 62 30.1652 62 36H18Z" fill="#F26A2B"/><path d="M40 27C42.7614 27 45 24.7614 45 22C45 19.2386 42.7614 17 40 17C37.2386 17 35 19.2386 35 22C35 24.7614 37.2386 27 40 27Z" fill="#FDE9EF"/></g></g><defs><clipPath id="clip0_19422_56547"><rect width="80" height="80" rx="16" fill="white"/></clipPath></defs></g>`,
  },
];
