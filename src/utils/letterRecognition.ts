import { Point2D } from './shapeRecognition';

export interface LetterBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface RecognizedLetter {
  letter: string;
  confidence: number;
  bounds: LetterBounds;
  cleanStrokes: Point2D[][];
}

const LETTER_CANONICAL_STROKES: Record<string, Point2D[][]> = {
  A: [
    [{ x: 0.1, y: 1 }, { x: 0.5, y: 0 }, { x: 0.9, y: 1 }],
    [{ x: 0.25, y: 0.65 }, { x: 0.75, y: 0.65 }],
  ],
  B: [
    [{ x: 0.15, y: 0 }, { x: 0.15, y: 1 }],
    [
      { x: 0.15, y: 0 },
      { x: 0.65, y: 0 },
      { x: 0.85, y: 0.14 },
      { x: 0.85, y: 0.34 },
      { x: 0.65, y: 0.48 },
      { x: 0.15, y: 0.48 },
    ],
    [
      { x: 0.15, y: 0.48 },
      { x: 0.7, y: 0.48 },
      { x: 0.9, y: 0.64 },
      { x: 0.9, y: 0.86 },
      { x: 0.7, y: 1 },
      { x: 0.15, y: 1 },
    ],
  ],
  C: [
    [
      { x: 0.88, y: 0.2 },
      { x: 0.68, y: 0.02 },
      { x: 0.35, y: 0.02 },
      { x: 0.12, y: 0.25 },
      { x: 0.12, y: 0.75 },
      { x: 0.35, y: 0.98 },
      { x: 0.68, y: 0.98 },
      { x: 0.88, y: 0.8 },
    ],
  ],
  D: [
    [{ x: 0.15, y: 0 }, { x: 0.15, y: 1 }],
    [
      { x: 0.15, y: 0 },
      { x: 0.58, y: 0 },
      { x: 0.86, y: 0.22 },
      { x: 0.86, y: 0.78 },
      { x: 0.58, y: 1 },
      { x: 0.15, y: 1 },
    ],
  ],
  E: [
    [{ x: 0.85, y: 0 }, { x: 0.15, y: 0 }, { x: 0.15, y: 1 }, { x: 0.85, y: 1 }],
    [{ x: 0.15, y: 0.5 }, { x: 0.72, y: 0.5 }],
  ],
  F: [
    [{ x: 0.85, y: 0 }, { x: 0.15, y: 0 }, { x: 0.15, y: 1 }],
    [{ x: 0.15, y: 0.5 }, { x: 0.72, y: 0.5 }],
  ],
  G: [
    [
      { x: 0.86, y: 0.2 },
      { x: 0.66, y: 0.02 },
      { x: 0.34, y: 0.02 },
      { x: 0.12, y: 0.25 },
      { x: 0.12, y: 0.75 },
      { x: 0.34, y: 0.98 },
      { x: 0.7, y: 0.98 },
      { x: 0.88, y: 0.76 },
      { x: 0.88, y: 0.54 },
      { x: 0.54, y: 0.54 },
    ],
  ],
  H: [
    [{ x: 0.15, y: 0 }, { x: 0.15, y: 1 }],
    [{ x: 0.85, y: 0 }, { x: 0.85, y: 1 }],
    [{ x: 0.15, y: 0.5 }, { x: 0.85, y: 0.5 }],
  ],
  I: [
    [{ x: 0.5, y: 0 }, { x: 0.5, y: 1 }],
    [{ x: 0.22, y: 0 }, { x: 0.78, y: 0 }],
    [{ x: 0.22, y: 1 }, { x: 0.78, y: 1 }],
  ],
  J: [
    [
      { x: 0.78, y: 0 },
      { x: 0.78, y: 0.74 },
      { x: 0.62, y: 0.98 },
      { x: 0.34, y: 0.98 },
      { x: 0.16, y: 0.78 },
    ],
  ],
  K: [
    [{ x: 0.18, y: 0 }, { x: 0.18, y: 1 }],
    [{ x: 0.84, y: 0 }, { x: 0.18, y: 0.52 }, { x: 0.86, y: 1 }],
  ],
  L: [[{ x: 0.18, y: 0 }, { x: 0.18, y: 1 }, { x: 0.86, y: 1 }]],
  M: [
    [
      { x: 0.1, y: 1 },
      { x: 0.1, y: 0 },
      { x: 0.5, y: 0.62 },
      { x: 0.9, y: 0 },
      { x: 0.9, y: 1 },
    ],
  ],
  N: [
    [
      { x: 0.14, y: 1 },
      { x: 0.14, y: 0 },
      { x: 0.86, y: 1 },
      { x: 0.86, y: 0 },
    ],
  ],
  O: [
    [
      { x: 0.5, y: 0.02 },
      { x: 0.82, y: 0.16 },
      { x: 0.9, y: 0.5 },
      { x: 0.82, y: 0.84 },
      { x: 0.5, y: 0.98 },
      { x: 0.18, y: 0.84 },
      { x: 0.1, y: 0.5 },
      { x: 0.18, y: 0.16 },
      { x: 0.5, y: 0.02 },
    ],
  ],
  P: [
    [{ x: 0.18, y: 0 }, { x: 0.18, y: 1 }],
    [
      { x: 0.18, y: 0 },
      { x: 0.68, y: 0 },
      { x: 0.88, y: 0.14 },
      { x: 0.88, y: 0.38 },
      { x: 0.68, y: 0.52 },
      { x: 0.18, y: 0.52 },
    ],
  ],
  Q: [
    [
      { x: 0.5, y: 0.02 },
      { x: 0.82, y: 0.16 },
      { x: 0.9, y: 0.5 },
      { x: 0.82, y: 0.84 },
      { x: 0.5, y: 0.98 },
      { x: 0.18, y: 0.84 },
      { x: 0.1, y: 0.5 },
      { x: 0.18, y: 0.16 },
      { x: 0.5, y: 0.02 },
    ],
    [{ x: 0.56, y: 0.66 }, { x: 0.94, y: 1 }],
  ],
  R: [
    [{ x: 0.18, y: 0 }, { x: 0.18, y: 1 }],
    [
      { x: 0.18, y: 0 },
      { x: 0.68, y: 0 },
      { x: 0.88, y: 0.14 },
      { x: 0.88, y: 0.36 },
      { x: 0.68, y: 0.5 },
      { x: 0.18, y: 0.5 },
    ],
    [{ x: 0.54, y: 0.5 }, { x: 0.88, y: 1 }],
  ],
  S: [
    [
      { x: 0.84, y: 0.16 },
      { x: 0.64, y: 0.02 },
      { x: 0.32, y: 0.02 },
      { x: 0.14, y: 0.18 },
      { x: 0.16, y: 0.38 },
      { x: 0.5, y: 0.5 },
      { x: 0.84, y: 0.62 },
      { x: 0.86, y: 0.82 },
      { x: 0.68, y: 0.98 },
      { x: 0.32, y: 0.98 },
      { x: 0.14, y: 0.84 },
    ],
  ],
  T: [
    [{ x: 0.1, y: 0 }, { x: 0.9, y: 0 }],
    [{ x: 0.5, y: 0 }, { x: 0.5, y: 1 }],
  ],
  U: [
    [
      { x: 0.15, y: 0 },
      { x: 0.15, y: 0.74 },
      { x: 0.32, y: 0.98 },
      { x: 0.68, y: 0.98 },
      { x: 0.85, y: 0.74 },
      { x: 0.85, y: 0 },
    ],
  ],
  V: [[{ x: 0.12, y: 0 }, { x: 0.5, y: 1 }, { x: 0.88, y: 0 }]],
  W: [
    [
      { x: 0.06, y: 0 },
      { x: 0.28, y: 1 },
      { x: 0.5, y: 0.38 },
      { x: 0.72, y: 1 },
      { x: 0.94, y: 0 },
    ],
  ],
  X: [
    [{ x: 0.14, y: 0 }, { x: 0.86, y: 1 }],
    [{ x: 0.86, y: 0 }, { x: 0.14, y: 1 }],
  ],
  Y: [
    [{ x: 0.14, y: 0 }, { x: 0.5, y: 0.52 }, { x: 0.86, y: 0 }],
    [{ x: 0.5, y: 0.52 }, { x: 0.5, y: 1 }],
  ],
  Z: [
    [
      { x: 0.14, y: 0 },
      { x: 0.86, y: 0 },
      { x: 0.14, y: 1 },
      { x: 0.86, y: 1 },
    ],
  ],
};

const LETTER_EXTRA_VARIANTS: Array<{ letter: string; strokes: Point2D[][]; aspectHint?: number }> = [
  { letter: 'I', strokes: [[{ x: 0.5, y: 0 }, { x: 0.5, y: 1 }]], aspectHint: 0.18 },
  {
    letter: 'J',
    strokes: [
      [{ x: 0.26, y: 0 }, { x: 0.84, y: 0 }],
      [
        { x: 0.68, y: 0 },
        { x: 0.68, y: 0.74 },
        { x: 0.54, y: 0.98 },
        { x: 0.28, y: 0.98 },
        { x: 0.14, y: 0.78 },
      ],
    ],
  },
  {
    letter: 'Z',
    strokes: [
      [{ x: 0.14, y: 0 }, { x: 0.86, y: 0 }, { x: 0.14, y: 1 }, { x: 0.86, y: 1 }],
      [{ x: 0.3, y: 0.5 }, { x: 0.7, y: 0.5 }],
    ],
  },
  {
    letter: 'G',
    strokes: [
      [
        { x: 0.84, y: 0.18 },
        { x: 0.6, y: 0.02 },
        { x: 0.28, y: 0.08 },
        { x: 0.12, y: 0.42 },
        { x: 0.14, y: 0.78 },
        { x: 0.36, y: 0.98 },
        { x: 0.72, y: 0.95 },
        { x: 0.86, y: 0.7 },
        { x: 0.86, y: 0.55 },
        { x: 0.48, y: 0.55 },
      ],
    ],
  },
  {
    letter: 'M',
    strokes: [
      [
        { x: 0.1, y: 1 },
        { x: 0.1, y: 0 },
        { x: 0.5, y: 0.92 },
        { x: 0.9, y: 0 },
        { x: 0.9, y: 1 },
      ],
    ],
  },
  {
    letter: 'A',
    strokes: [
      [{ x: 0.12, y: 1 }, { x: 0.45, y: 0.04 }, { x: 0.55, y: 0.04 }, { x: 0.88, y: 1 }],
      [{ x: 0.24, y: 0.62 }, { x: 0.76, y: 0.62 }],
    ],
  },
];

const GRID_SIZE = 28;
const DIR_GRID = 14;
const SIGMA_SQ_2 = 2 * 1.25 * 1.25;
const DIR_SIGMA_SQ_2 = 2 * 1.0 * 1.0;

function distSqPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

export function getStrokeBounds(strokes: Point2D[][]): LetterBounds | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let count = 0;

  for (const stroke of strokes) {
    for (const p of stroke) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      count++;
    }
  }
  if (count < 2) return null;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function normalizeStrokesToUnitBox(strokes: Point2D[][]): Point2D[][] {
  const bounds = getStrokeBounds(strokes);
  if (!bounds) return strokes;
  const aspect = bounds.width / Math.max(1, bounds.height);
  const effectiveW = aspect < 0.32 ? bounds.height * 0.32 : bounds.width;
  const cx = (bounds.minX + bounds.maxX) / 2;
  const originX = cx - effectiveW / 2;
  const effectiveH = Math.max(1e-4, bounds.height);

  return strokes.map((s) =>
    s.map((p) => ({
      x: (p.x - originX) / Math.max(1e-4, effectiveW),
      y: (p.y - bounds.minY) / effectiveH,
    }))
  );
}

interface FeatureDescriptor {
  spatial: Float32Array;
  spatialNorm: number;
  dir: Float32Array; // 4 orientations x 14x14
  dirNorm: number;
}

function extractDescriptor(normalizedStrokes: Point2D[][]): FeatureDescriptor {
  // 1. 28x28 spatial Gaussian field
  const pad = 2.0;
  const span = GRID_SIZE - 1 - pad * 2;
  const spatial = new Float32Array(GRID_SIZE * GRID_SIZE);

  const mapped = normalizedStrokes.map((s) =>
    s.map((p) => ({
      x: pad + p.x * span,
      y: pad + p.y * span,
    }))
  );

  let sumSq = 0;
  for (let gy = 0; gy < GRID_SIZE; gy++) {
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      let minD2 = Infinity;
      for (const stroke of mapped) {
        if (stroke.length === 1) {
          const d2 = (gx - stroke[0].x) ** 2 + (gy - stroke[0].y) ** 2;
          if (d2 < minD2) minD2 = d2;
          continue;
        }
        for (let i = 0; i < stroke.length - 1; i++) {
          const d2 = distSqPointToSegment(
            gx,
            gy,
            stroke[i].x,
            stroke[i].y,
            stroke[i + 1].x,
            stroke[i + 1].y
          );
          if (d2 < minD2) minD2 = d2;
        }
      }
      const val = Math.exp(-minD2 / SIGMA_SQ_2);
      spatial[gy * GRID_SIZE + gx] = val;
      sumSq += val * val;
    }
  }

  // 2. 4-Orientation Directional Segment Fields (0 deg H, 45 deg \, 90 deg V, 135 deg /) on 14x14
  const dPad = 1.0;
  const dSpan = DIR_GRID - 1 - dPad * 2;
  const dirPlaneSize = DIR_GRID * DIR_GRID;
  const dir = new Float32Array(4 * dirPlaneSize);

  const dirSegments: Array<{
    ax: number;
    ay: number;
    bx: number;
    by: number;
    weights: [number, number, number, number];
  }> = [];

  for (const stroke of normalizedStrokes) {
    for (let i = 0; i < stroke.length - 1; i++) {
      const a = stroke[i];
      const b = stroke[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-4) continue;
      // Undirected angle in [0, PI)
      let ang = Math.atan2(dy, dx);
      if (ang < 0) ang += Math.PI;
      if (ang >= Math.PI) ang -= Math.PI;

      // Soft assignment across 4 orientation bins: 0, PI/4, PI/2, 3*PI/4
      const bins = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4];
      const w: [number, number, number, number] = [0, 0, 0, 0];
      for (let k = 0; k < 4; k++) {
        let diff = Math.abs(ang - bins[k]);
        if (diff > Math.PI / 2) diff = Math.PI - diff;
        w[k] = Math.max(0, Math.cos(diff * 2));
      }
      dirSegments.push({
        ax: dPad + a.x * dSpan,
        ay: dPad + a.y * dSpan,
        bx: dPad + b.x * dSpan,
        by: dPad + b.y * dSpan,
        weights: w,
      });
    }
  }

  let dirSumSq = 0;
  for (let gy = 0; gy < DIR_GRID; gy++) {
    for (let gx = 0; gx < DIR_GRID; gx++) {
      const idxBase = gy * DIR_GRID + gx;
      for (const seg of dirSegments) {
        const d2 = distSqPointToSegment(gx, gy, seg.ax, seg.ay, seg.bx, seg.by);
        if (d2 > 9) continue;
        const g = Math.exp(-d2 / DIR_SIGMA_SQ_2);
        for (let k = 0; k < 4; k++) {
          const contrib = g * seg.weights[k];
          const idx = k * dirPlaneSize + idxBase;
          if (contrib > dir[idx]) {
            dir[idx] = contrib;
          }
        }
      }
      for (let k = 0; k < 4; k++) {
        const v = dir[k * dirPlaneSize + idxBase];
        dirSumSq += v * v;
      }
    }
  }

  return {
    spatial,
    spatialNorm: Math.sqrt(sumSq) || 1,
    dir,
    dirNorm: Math.sqrt(dirSumSq) || 1,
  };
}

interface CompiledTemplate {
  letter: string;
  desc: FeatureDescriptor;
  aspectHint?: number;
}

let cachedTemplates: CompiledTemplate[] | null = null;

function getTemplates(): CompiledTemplate[] {
  if (cachedTemplates) return cachedTemplates;
  const list: CompiledTemplate[] = [];

  for (const [letter, strokes] of Object.entries(LETTER_CANONICAL_STROKES)) {
    const desc = extractDescriptor(normalizeStrokesToUnitBox(strokes));
    list.push({ letter, desc });
  }
  for (const variant of LETTER_EXTRA_VARIANTS) {
    const desc = extractDescriptor(normalizeStrokesToUnitBox(variant.strokes));
    list.push({
      letter: variant.letter,
      desc,
      aspectHint: variant.aspectHint,
    });
  }

  cachedTemplates = list;
  return list;
}

export function getCleanLetterStrokes(letter: string, bounds: LetterBounds): Point2D[][] {
  const template = LETTER_CANONICAL_STROKES[letter.toUpperCase()];
  if (!template) return [];

  const minRenderW = Math.max(bounds.width, bounds.height * 0.42);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const left = cx - minRenderW / 2;
  const h = Math.max(24, bounds.height);

  return template.map((stroke) =>
    stroke.map((p) => ({
      x: left + p.x * minRenderW,
      y: bounds.minY + p.y * h,
    }))
  );
}

export function recognizeEnglishLetter(strokes: Point2D[][]): RecognizedLetter | null {
  const bounds = getStrokeBounds(strokes);
  if (!bounds) return null;

  const diag = Math.hypot(bounds.width, bounds.height);
  if (diag < 28 || bounds.height < 20) return null;

  const aspect = bounds.width / Math.max(1, bounds.height);

  if (strokes.length === 1 && aspect < 0.24 && bounds.height > 32) {
    return {
      letter: 'I',
      confidence: 0.94,
      bounds,
      cleanStrokes: getCleanLetterStrokes('I', bounds),
    };
  }

  const normalized = normalizeStrokesToUnitBox(strokes);
  const userDesc = extractDescriptor(normalized);
  const templates = getTemplates();

  // Structural presence clues on normalized [0..1] x [0..1]
  let hasRightMid = false;
  let hasLeftLowerStem = false;
  let hasLeftUpperStem = false;
  let hasRightUpperLoop = false;
  for (const s of normalized) {
    for (const p of s) {
      if (p.x > 0.76 && p.y > 0.36 && p.y < 0.64) hasRightMid = true;
      if (p.x < 0.28 && p.y > 0.56 && p.y < 0.78) hasLeftLowerStem = true;
      if (p.x < 0.28 && p.y > 0.16 && p.y < 0.52) hasLeftUpperStem = true;
      if (p.x > 0.74 && p.y > 0.14 && p.y < 0.42) hasRightUpperLoop = true;
    }
  }

  const bestByLetter = new Map<string, number>();

  for (const tpl of templates) {
    let sDot = 0;
    for (let i = 0; i < userDesc.spatial.length; i++) {
      sDot += userDesc.spatial[i] * tpl.desc.spatial[i];
    }
    const spatialSim = sDot / (userDesc.spatialNorm * tpl.desc.spatialNorm);

    let dDot = 0;
    for (let i = 0; i < userDesc.dir.length; i++) {
      dDot += userDesc.dir[i] * tpl.desc.dir[i];
    }
    const dirSim = dDot / (userDesc.dirNorm * tpl.desc.dirNorm);

    // 55% Spatial Field + 45% Orientation Field
    let sim = spatialSim * 0.55 + dirSim * 0.45;

    if (tpl.aspectHint !== undefined) {
      const diff = Math.abs(aspect - tpl.aspectHint);
      if (diff > 0.25) sim -= 0.12;
    }

    if ((tpl.letter === 'I' || tpl.letter === 'J') && aspect > 0.85) {
      sim -= 0.08;
    }
    if ((tpl.letter === 'M' || tpl.letter === 'W') && aspect < 0.45) {
      sim -= 0.08;
    }

    // Targeted disambiguation for common lookalikes
    if (tpl.letter === 'C' && hasRightMid) sim -= 0.09;
    if (tpl.letter === 'O' && !hasRightMid) sim -= 0.09;
    if (tpl.letter === 'U' && !hasLeftUpperStem) sim -= 0.1;
    if (tpl.letter === 'J' && hasLeftUpperStem) sim -= 0.12;
    if (tpl.letter === 'F' && hasRightUpperLoop) sim -= 0.08;
    if (tpl.letter === 'P' && !hasRightUpperLoop) sim -= 0.08;
    if (tpl.letter === 'B' && !hasLeftLowerStem) sim -= 0.1;
    if (tpl.letter === 'S' && hasLeftLowerStem) sim -= 0.09;

    const prev = bestByLetter.get(tpl.letter) ?? -Infinity;
    if (sim > prev) {
      bestByLetter.set(tpl.letter, sim);
    }
  }

  let bestLetter = '';
  let bestScore = -Infinity;
  for (const [letter, score] of bestByLetter.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestLetter = letter;
    }
  }

  if (!bestLetter || bestScore < 0.54) {
    return null;
  }

  return {
    letter: bestLetter,
    confidence: Math.min(1, bestScore),
    bounds,
    cleanStrokes: getCleanLetterStrokes(bestLetter, bounds),
  };
}
