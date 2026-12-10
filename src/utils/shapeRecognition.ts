export interface Point2D {
  x: number;
  y: number;
}

export type RecognizedShapeKind =
  | 'line'
  | 'arrow'
  | 'circle'
  | 'ellipse'
  | 'square'
  | 'rectangle'
  | 'diamond'
  | 'triangle'
  | 'rightTriangle'
  | 'trapezoid'
  | 'parallelogram'
  | 'pentagon'
  | 'hexagon'
  | 'star'
  | 'heart';

export interface RecognizedShape {
  kind: RecognizedShapeKind;
  labelFa: string;
  line?: { x1: number; y1: number; x2: number; y2: number };
  arrow?: { x1: number; y1: number; x2: number; y2: number; headLen: number };
  circle?: { cx: number; cy: number; r: number };
  ellipse?: { cx: number; cy: number; rx: number; ry: number };
  polygon?: Point2D[];
  polyline?: Point2D[]; // smooth closed curve (e.g. heart)
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pathLength(pts: Point2D[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += dist(pts[i - 1], pts[i]);
  }
  return len;
}

function distPointToSegment(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function distPointToPolygon(p: Point2D, poly: Point2D[]): number {
  let minD = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d = distPointToSegment(p, a, b);
    if (d < minD) minD = d;
  }
  return minD;
}

function distPointToPolyline(p: Point2D, poly: Point2D[]): number {
  let minD = Infinity;
  for (let i = 0; i < poly.length - 1; i++) {
    const d = distPointToSegment(p, poly[i], poly[i + 1]);
    if (d < minD) minD = d;
  }
  return minD;
}

export function resamplePoints(pts: Point2D[], count: number): Point2D[] {
  if (pts.length === 0) return [];
  if (pts.length === 1) return Array.from({ length: count }, () => ({ ...pts[0] }));

  const total = pathLength(pts);
  if (total < 1e-6) return Array.from({ length: count }, () => ({ ...pts[0] }));

  const step = total / (count - 1);
  const out: Point2D[] = [{ ...pts[0] }];
  let accumulated = 0;
  let prev = { ...pts[0] };

  for (let i = 1; i < pts.length; i++) {
    const curr = pts[i];
    let d = dist(prev, curr);
    while (accumulated + d >= step && out.length < count) {
      const ratio = (step - accumulated) / d;
      const nx = prev.x + ratio * (curr.x - prev.x);
      const ny = prev.y + ratio * (curr.y - prev.y);
      const np = { x: nx, y: ny };
      out.push(np);
      prev = np;
      d = dist(prev, curr);
      accumulated = 0;
    }
    accumulated += d;
    prev = curr;
  }

  while (out.length < count) {
    out.push({ ...pts[pts.length - 1] });
  }
  return out;
}

function signedPolygonArea(pts: Point2D[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function polygonArea(pts: Point2D[]): number {
  return Math.abs(signedPolygonArea(pts));
}

function triangleArea(a: Point2D, b: Point2D, c: Point2D): number {
  return Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
}

function rdpSimplify(pts: Point2D[], epsilon: number): Point2D[] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let index = 0;
  const start = pts[0];
  const end = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distPointToSegment(pts[i], start, end);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdpSimplify(pts.slice(0, index + 1), epsilon);
    const right = rdpSimplify(pts.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [start, end];
}

function extractClosedCorners(pts: Point2D[], centroid: Point2D, diag: number): Point2D[] {
  if (pts.length < 8) return [];
  // Rotate so index 0 is the point farthest from centroid (likely a true corner)
  let farIdx = 0;
  let maxD = -1;
  for (let i = 0; i < pts.length; i++) {
    const d = dist(pts[i], centroid);
    if (d > maxD) {
      maxD = d;
      farIdx = i;
    }
  }
  const rotated = [...pts.slice(farIdx), ...pts.slice(0, farIdx), pts[farIdx]];
  const simplified = rdpSimplify(rotated, diag * 0.052).slice(0, -1);

  // Merge vertices that are too close
  const merged: Point2D[] = [];
  for (const p of simplified) {
    if (merged.length === 0 || dist(p, merged[merged.length - 1]) > diag * 0.12) {
      merged.push(p);
    }
  }
  if (merged.length > 2 && dist(merged[0], merged[merged.length - 1]) <= diag * 0.12) {
    merged.pop();
  }

  // Filter out near-collinear points (turning angle < 24 deg)
  const sharp: Point2D[] = [];
  for (let i = 0; i < merged.length; i++) {
    const prev = merged[(i - 1 + merged.length) % merged.length];
    const curr = merged[i];
    const next = merged[(i + 1) % merged.length];
    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const m1 = Math.hypot(v1x, v1y);
    const m2 = Math.hypot(v2x, v2y);
    if (m1 < 1e-4 || m2 < 1e-4) continue;
    const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
    const turnDeg = (Math.acos(cos) * 180) / Math.PI;
    if (turnDeg >= 24) {
      sharp.push(curr);
    }
  }
  return sharp;
}

function findBestTriangleVertices(pts: Point2D[], center: Point2D): [Point2D, Point2D, Point2D] {
  let v0 = pts[0];
  let maxD0 = -1;
  for (const p of pts) {
    const d = dist(p, center);
    if (d > maxD0) {
      maxD0 = d;
      v0 = p;
    }
  }

  let v1 = pts[0];
  let maxD1 = -1;
  for (const p of pts) {
    const d = dist(p, v0);
    if (d > maxD1) {
      maxD1 = d;
      v1 = p;
    }
  }

  let v2 = pts[0];
  let maxArea = -1;
  for (const p of pts) {
    const a = triangleArea(v0, v1, p);
    if (a > maxArea) {
      maxArea = a;
      v2 = p;
    }
  }

  let bestArea = maxArea;
  for (const p of pts) {
    const a = triangleArea(p, v1, v2);
    if (a > bestArea) {
      bestArea = a;
      v0 = p;
    }
  }
  bestArea = triangleArea(v0, v1, v2);
  for (const p of pts) {
    const a = triangleArea(v0, p, v2);
    if (a > bestArea) {
      bestArea = a;
      v1 = p;
    }
  }

  return [v0, v1, v2];
}

export function buildRegularPolygon(
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  startAngleRad = -Math.PI / 2
): Point2D[] {
  return Array.from({ length: sides }, (_, i) => {
    const angle = startAngleRad + (i / sides) * Math.PI * 2;
    return {
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    };
  });
}

export function buildStarPolygon(
  cx: number,
  cy: number,
  outerR: number,
  innerR = outerR * 0.4
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push({
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    });
  }
  return pts;
}

export function buildCrossingStarEdges(cx: number, cy: number, r: number): Point2D[] {
  const tips = buildRegularPolygon(cx, cy, r, 5, -Math.PI / 2);
  // Standard 5-stroke star order: 0 -> 2 -> 4 -> 1 -> 3 -> 0
  return [tips[0], tips[2], tips[4], tips[1], tips[3]];
}

export function buildHeartCurve(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  steps = 64
): Point2D[] {
  const raw: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = -(
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t)
    );
    raw.push({ x, y });
  }
  let hMinX = Infinity,
    hMaxX = -Infinity,
    hMinY = Infinity,
    hMaxY = -Infinity;
  for (const p of raw) {
    if (p.x < hMinX) hMinX = p.x;
    if (p.x > hMaxX) hMaxX = p.x;
    if (p.y < hMinY) hMinY = p.y;
    if (p.y > hMaxY) hMaxY = p.y;
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  return raw.map((p) => ({
    x: minX + ((p.x - hMinX) / (hMaxX - hMinX)) * w,
    y: minY + ((p.y - hMinY) / (hMaxY - hMinY)) * h,
  }));
}

export function getArrowSegments(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  headLen: number
): [Point2D, Point2D] {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const wingAngle = Math.PI / 6; // 30 deg
  const leftWing = {
    x: x2 - headLen * Math.cos(angle - wingAngle),
    y: y2 - headLen * Math.sin(angle - wingAngle),
  };
  const rightWing = {
    x: x2 - headLen * Math.cos(angle + wingAngle),
    y: y2 - headLen * Math.sin(angle + wingAngle),
  };
  return [leftWing, rightWing];
}

export function sampleShapeAlignedToStroke(
  shape: RecognizedShape,
  strokePts: Point2D[],
  count = 64
): Point2D[] {
  if (shape.kind === 'line' && shape.line) {
    const { x1, y1, x2, y2 } = shape.line;
    return Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1);
      return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t };
    });
  }

  if (shape.kind === 'arrow' && shape.arrow) {
    const { x1, y1, x2, y2, headLen } = shape.arrow;
    const [lw, rw] = getArrowSegments(x1, y1, x2, y2, headLen);
    const poly = [{ x: x1, y: y1 }, { x: x2, y: y2 }, lw, { x: x2, y: y2 }, rw];
    return resamplePoints(poly, count);
  }

  let perimeter: Point2D[] = [];
  if (shape.kind === 'circle' && shape.circle) {
    const { cx, cy, r } = shape.circle;
    for (let i = 0; i < count - 1; i++) {
      const a = (i / (count - 1)) * Math.PI * 2;
      perimeter.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
  } else if (shape.kind === 'ellipse' && shape.ellipse) {
    const { cx, cy, rx, ry } = shape.ellipse;
    for (let i = 0; i < count - 1; i++) {
      const a = (i / (count - 1)) * Math.PI * 2;
      perimeter.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
    }
  } else if (shape.polyline && shape.polyline.length >= 4) {
    const sampled = resamplePoints(shape.polyline, count);
    perimeter = sampled.slice(0, count - 1);
  } else if (shape.polygon && shape.polygon.length >= 3) {
    const closedPoly = [...shape.polygon, shape.polygon[0]];
    const sampled = resamplePoints(closedPoly, count);
    perimeter = sampled.slice(0, count - 1);
  }

  if (perimeter.length === 0) return [];

  const strokeSign = signedPolygonArea(strokePts);
  const shapeSign = signedPolygonArea(perimeter);
  if (strokeSign * shapeSign < 0) {
    perimeter.reverse();
  }

  const startPt = strokePts[0];
  let bestIdx = 0;
  let bestD = Infinity;
  for (let i = 0; i < perimeter.length; i++) {
    const d = dist(perimeter[i], startPt);
    if (d < bestD) {
      bestD = d;
      bestIdx = i;
    }
  }

  const rotated = [...perimeter.slice(bestIdx), ...perimeter.slice(0, bestIdx)];
  rotated.push({ ...rotated[0] });
  return rotated;
}

function tryRecognizeArrow(rawPoints: Point2D[], diag: number): RecognizedShape | null {
  if (rawPoints.length < 10 || diag < 45) return null;
  const start = rawPoints[0];

  // Tip is typically near the farthest point from start in the second half of the stroke
  let tipIdx = 0;
  let maxDistFromStart = 0;
  for (let i = Math.floor(rawPoints.length * 0.4); i < rawPoints.length; i++) {
    const d = dist(start, rawPoints[i]);
    if (d > maxDistFromStart) {
      maxDistFromStart = d;
      tipIdx = i;
    }
  }

  if (tipIdx < 4 || tipIdx >= rawPoints.length - 3) return null;
  const tip = rawPoints[tipIdx];
  const end = rawPoints[rawPoints.length - 1];
  const shaftLen = dist(start, tip);
  if (shaftLen < 42) return null;

  const tailPts = rawPoints.slice(tipIdx);
  const tailLen = pathLength(tailPts);
  if (tailLen < shaftLen * 0.10 || tailLen > shaftLen * 0.85) return null;
  if (dist(end, tip) > shaftLen * 0.45) return null;

  // Verify shaft from start -> tip is straight
  let maxShaftDev = 0;
  for (let i = 0; i <= tipIdx; i++) {
    const d = distPointToSegment(rawPoints[i], start, tip);
    if (d > maxShaftDev) maxShaftDev = d;
  }
  if (maxShaftDev > Math.max(16, shaftLen * 0.085)) return null;

  // Verify tail goes backward/sideways relative to shaft direction (arrowhead angle > 95 deg)
  const sx = (tip.x - start.x) / shaftLen;
  const sy = (tip.y - start.y) / shaftLen;
  const firstWing = tailPts[Math.min(tailPts.length - 1, Math.max(1, Math.floor(tailPts.length * 0.45)))];
  const wx = firstWing.x - tip.x;
  const wy = firstWing.y - tip.y;
  const wLen = Math.hypot(wx, wy);
  if (wLen < 6) return null;
  const dot = (sx * wx + sy * wy) / wLen;
  if (dot > -0.15) return null; // must fold backward

  let x1 = start.x;
  let y1 = start.y;
  let x2 = tip.x;
  let y2 = tip.y;
  const angle = Math.abs(Math.atan2(y2 - y1, x2 - x1) * (180 / Math.PI));
  if (angle < 5 || angle > 175) {
    const midY = (y1 + y2) / 2;
    y1 = midY;
    y2 = midY;
  } else if (Math.abs(angle - 90) < 5) {
    const midX = (x1 + x2) / 2;
    x1 = midX;
    x2 = midX;
  }

  return {
    kind: 'arrow',
    labelFa: 'فلش',
    arrow: {
      x1,
      y1,
      x2,
      y2,
      headLen: Math.max(18, Math.min(44, shaftLen * 0.22)),
    },
  };
}

export function recognizeShape(rawPoints: Point2D[]): RecognizedShape | null {
  if (rawPoints.length < 6) return null;

  const totalLen = pathLength(rawPoints);
  if (totalLen < 45) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of rawPoints) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const diag = Math.hypot(width, height);
  if (diag < 28) return null;

  const start = rawPoints[0];
  const end = rawPoints[rawPoints.length - 1];
  const endGap = dist(start, end);

  // 1. Check Open Arrow first, then Open Straight Line
  if (endGap > Math.max(32, diag * 0.40)) {
    const arrow = tryRecognizeArrow(rawPoints, diag);
    if (arrow) return arrow;

    if (totalLen <= endGap * 1.18) {
      let maxDev = 0;
      for (const p of rawPoints) {
        const d = distPointToSegment(p, start, end);
        if (d > maxDev) maxDev = d;
      }
      if (maxDev <= Math.max(14, endGap * 0.065)) {
        let x1 = start.x;
        let y1 = start.y;
        let x2 = end.x;
        let y2 = end.y;

        const dx = x2 - x1;
        const dy = y2 - y1;
        const angle = Math.abs(Math.atan2(dy, dx) * (180 / Math.PI));
        if (angle < 5 || angle > 175) {
          const midY = (y1 + y2) / 2;
          y1 = midY;
          y2 = midY;
        } else if (Math.abs(angle - 90) < 5) {
          const midX = (x1 + x2) / 2;
          x1 = midX;
          x2 = midX;
        }

        return {
          kind: 'line',
          labelFa: 'خط صاف',
          line: { x1, y1, x2, y2 },
        };
      }
    }
    return null;
  }

  // 2. Closed Shape Check
  const isClosed = endGap <= Math.max(52, diag * 0.34) && totalLen >= diag * 1.5;
  if (!isClosed) return null;

  const closedRaw = [...rawPoints, rawPoints[0]];
  const pts = resamplePoints(closedRaw, 64);

  let sumX = 0;
  let sumY = 0;
  for (const p of pts) {
    sumX += p.x;
    sumY += p.y;
  }
  const centroid = { x: sumX / pts.length, y: sumY / pts.length };

  const radii = pts.map((p) => dist(p, centroid));
  const meanR = radii.reduce((acc, r) => acc + r, 0) / radii.length;
  if (meanR < 14) return null;

  const boxCx = (minX + maxX) / 2;
  const boxCy = (minY + maxY) / 2;
  const boxRatio = Math.min(width, height) / Math.max(width, height);
  const area = polygonArea(pts);
  const boxArea = Math.max(1, width * height);
  const fillRatio = area / boxArea;

  // Special Case: 5-pointed Star (crossing 5-stroke OR 10-vertex outline)
  if (totalLen >= diag * 2.75 && totalLen <= diag * 5.2 && boxRatio >= 0.65) {
    const starR = (width + height) / 4;
    const outlineStar = buildStarPolygon(boxCx, boxCy, starR, starR * 0.4);
    const crossingStar = buildCrossingStarEdges(boxCx, boxCy, starR);

    const outlineErr =
      pts.reduce((acc, p) => acc + distPointToPolygon(p, outlineStar), 0) / pts.length / meanR;
    const crossingErr =
      pts.reduce((acc, p) => acc + distPointToPolygon(p, crossingStar), 0) / pts.length / meanR;

    if (Math.min(outlineErr, crossingErr) < 0.145) {
      return {
        kind: 'star',
        labelFa: 'ستاره',
        polygon: outlineStar,
      };
    }
  }

  if (totalLen > diag * 4.2) return null;

  const corners = extractClosedCorners(pts, centroid, diag);

  // Heart test (unique top cleft + bottom tip)
  const heartCurve = buildHeartCurve(minX, maxX, minY, maxY, 64);
  const heartErr =
    pts.reduce((acc, p) => acc + distPointToPolyline(p, heartCurve), 0) / pts.length / meanR;

  // Circle & Ellipse tests
  const circleRadius = (width + height) / 4;
  const circleMeanErr =
    pts.reduce((acc, p) => acc + Math.abs(dist(p, { x: boxCx, y: boxCy }) - circleRadius), 0) /
    pts.length /
    meanR;
  const circleMaxErr =
    Math.max(...pts.map((p) => Math.abs(dist(p, { x: boxCx, y: boxCy }) - circleRadius))) /
    meanR;

  const rx = Math.max(1, width / 2);
  const ry = Math.max(1, height / 2);
  const ellipseMeanErr =
    pts.reduce((acc, p) => {
      const nx = (p.x - boxCx) / rx;
      const ny = (p.y - boxCy) / ry;
      const k = Math.hypot(nx, ny);
      const approxDist =
        k > 1e-4 ? Math.abs(1 - 1 / k) * Math.hypot(p.x - boxCx, p.y - boxCy) : meanR;
      return acc + approxDist;
    }, 0) /
    pts.length /
    meanR;

  // Square & Rectangle tests
  const rectPoly: Point2D[] = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
  const rectMeanErr =
    pts.reduce((acc, p) => acc + distPointToPolygon(p, rectPoly), 0) / pts.length / meanR;

  // Diamond / Rhombus test
  const diamondPoly: Point2D[] = [
    { x: boxCx, y: minY },
    { x: maxX, y: boxCy },
    { x: boxCx, y: maxY },
    { x: minX, y: boxCy },
  ];
  const diamondMeanErr =
    pts.reduce((acc, p) => acc + distPointToPolygon(p, diamondPoly), 0) / pts.length / meanR;

  // Triangle test
  const triVerts = findBestTriangleVertices(pts, centroid);
  const triMeanErr =
    pts.reduce((acc, p) => acc + distPointToPolygon(p, triVerts), 0) / pts.length / meanR;

  // Trapezoid & Parallelogram tests (when 4 corners are present, or via bounding fit)
  let bestTrapPoly: Point2D[] | null = null;
  let trapMeanErr = Infinity;
  let bestParaPoly: Point2D[] | null = null;
  let paraMeanErr = Infinity;

  if (corners.length === 4) {
    const sortedY = [...corners].sort((a, b) => a.y - b.y);
    const topTwo = sortedY.slice(0, 2).sort((a, b) => a.x - b.x);
    const botTwo = sortedY.slice(2, 4).sort((a, b) => a.x - b.x);
    const topY = (topTwo[0].y + topTwo[1].y) / 2;
    const botY = (botTwo[0].y + botTwo[1].y) / 2;
    const topW = topTwo[1].x - topTwo[0].x;
    const botW = botTwo[1].x - botTwo[0].x;

    // Roughly horizontal top & bottom bases
    if (
      Math.abs(topTwo[1].y - topTwo[0].y) < height * 0.25 &&
      Math.abs(botTwo[1].y - botTwo[0].y) < height * 0.25 &&
      topW > width * 0.2 &&
      botW > width * 0.2
    ) {
      const widthDiffRatio = Math.abs(topW - botW) / Math.max(topW, botW);
      if (widthDiffRatio >= 0.20) {
        // Symmetric clean trapezoid
        const halfTop = topW / 2;
        const halfBot = botW / 2;
        const cleanTrap: Point2D[] = [
          { x: boxCx - halfTop, y: minY },
          { x: boxCx + halfTop, y: minY },
          { x: boxCx + halfBot, y: maxY },
          { x: boxCx - halfBot, y: maxY },
        ];
        trapMeanErr =
          pts.reduce((acc, p) => acc + distPointToPolygon(p, cleanTrap), 0) / pts.length / meanR;
        bestTrapPoly = cleanTrap;
      } else {
        // Slanted parallel sides -> Parallelogram
        const shiftLeft = topTwo[0].x - botTwo[0].x;
        const shiftRight = topTwo[1].x - botTwo[1].x;
        if (
          shiftLeft * shiftRight > 0 &&
          Math.abs(shiftLeft) > width * 0.12 &&
          Math.abs(shiftRight) > width * 0.12
        ) {
          const avgShift = (shiftLeft + shiftRight) / 2;
          const cleanPara: Point2D[] =
            avgShift > 0
              ? [
                  { x: minX + avgShift, y: minY },
                  { x: maxX, y: minY },
                  { x: maxX - avgShift, y: maxY },
                  { x: minX, y: maxY },
                ]
              : [
                  { x: minX, y: minY },
                  { x: maxX + avgShift, y: minY },
                  { x: maxX, y: maxY },
                  { x: minX - avgShift, y: maxY },
                ];
          paraMeanErr =
            pts.reduce((acc, p) => acc + distPointToPolygon(p, cleanPara), 0) /
            pts.length /
            meanR;
          bestParaPoly = cleanPara;
        }
      }
    }
  }

  // Pentagon (5 corners) & Hexagon (6 corners) tests
  const polyRadius = (width + height) / 4;
  let pentagonPoly: Point2D[] | null = null;
  let pentagonMeanErr = Infinity;
  if (corners.length === 5 && boxRatio >= 0.7) {
    // Check orientation: point-up vs point-down
    const topMost = [...corners].sort((a, b) => a.y - b.y)[0];
    const startAngle =
      Math.abs(topMost.x - boxCx) < width * 0.22 ? -Math.PI / 2 : Math.PI / 2;
    pentagonPoly = buildRegularPolygon(boxCx, boxCy, polyRadius, 5, startAngle);
    pentagonMeanErr =
      pts.reduce((acc, p) => acc + distPointToPolygon(p, pentagonPoly!), 0) /
      pts.length /
      meanR;
  }

  let hexagonPoly: Point2D[] | null = null;
  let hexagonMeanErr = Infinity;
  if (corners.length === 6 && boxRatio >= 0.7) {
    // Pointy-top (-90 deg) vs flat-top (0 deg)
    const topMost = [...corners].sort((a, b) => a.y - b.y)[0];
    const startAngle = Math.abs(topMost.x - boxCx) < width * 0.18 ? -Math.PI / 2 : 0;
    hexagonPoly = buildRegularPolygon(boxCx, boxCy, polyRadius, 6, startAngle);
    hexagonMeanErr =
      pts.reduce((acc, p) => acc + distPointToPolygon(p, hexagonPoly!), 0) /
      pts.length /
      meanR;
  }

  type Candidate = {
    kind: RecognizedShapeKind;
    score: number;
  };
  const candidates: Candidate[] = [];

  // Heart candidate
  if (heartErr < 0.115 && boxRatio >= 0.65 && fillRatio >= 0.45 && fillRatio <= 0.78) {
    candidates.push({ kind: 'heart', score: heartErr - 0.01 });
  }

  // Circle vs Ellipse
  if (boxRatio >= 0.78) {
    let penalty = 0;
    if (fillRatio > 0.87) penalty += 0.06;
    if (fillRatio < 0.62) penalty += 0.08;
    // If sharp 5 or 6 corners were clearly detected, slight penalty on circle
    if (corners.length === 5 || corners.length === 6) penalty += 0.02;
    if (circleMeanErr < 0.14 && circleMaxErr < 0.34) {
      candidates.push({ kind: 'circle', score: circleMeanErr + penalty });
    }
  } else if (boxRatio >= 0.28) {
    let penalty = 0;
    if (fillRatio > 0.87) penalty += 0.06;
    if (fillRatio < 0.60) penalty += 0.08;
    if (ellipseMeanErr < 0.14) {
      candidates.push({ kind: 'ellipse', score: ellipseMeanErr + penalty });
    }
  }

  // Pentagon & Hexagon (only when 5 or 6 crisp corners exist)
  if (pentagonPoly && pentagonMeanErr < 0.125) {
    candidates.push({ kind: 'pentagon', score: pentagonMeanErr });
  }
  if (hexagonPoly && hexagonMeanErr < 0.12) {
    candidates.push({ kind: 'hexagon', score: hexagonMeanErr });
  }

  // Square vs Rectangle
  if (rectMeanErr < 0.14 && fillRatio >= 0.72) {
    const penalty = fillRatio < 0.82 ? 0.04 : 0;
    candidates.push({
      kind: boxRatio >= 0.80 ? 'square' : 'rectangle',
      score: rectMeanErr + penalty,
    });
  }

  // Trapezoid & Parallelogram
  if (bestTrapPoly && trapMeanErr < 0.125) {
    candidates.push({ kind: 'trapezoid', score: trapMeanErr });
  }
  if (bestParaPoly && paraMeanErr < 0.125) {
    candidates.push({ kind: 'parallelogram', score: paraMeanErr });
  }

  // Diamond (Rhombus)
  if (diamondMeanErr < 0.14 && fillRatio >= 0.36 && fillRatio <= 0.66) {
    candidates.push({
      kind: 'diamond',
      score: diamondMeanErr,
    });
  }

  // Triangle
  if (triMeanErr < 0.14 && fillRatio >= 0.30 && fillRatio <= 0.68) {
    candidates.push({
      kind: 'triangle',
      score: triMeanErr + 0.008,
    });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => a.score - b.score);
  const best = candidates[0];
  if (best.score > 0.145) return null;

  switch (best.kind) {
    case 'circle':
      return {
        kind: 'circle',
        labelFa: 'دایره',
        circle: { cx: boxCx, cy: boxCy, r: circleRadius },
      };
    case 'ellipse':
      return {
        kind: 'ellipse',
        labelFa: 'بیضی',
        ellipse: { cx: boxCx, cy: boxCy, rx: width / 2, ry: height / 2 },
      };
    case 'square': {
      const side = (width + height) / 2;
      const half = side / 2;
      return {
        kind: 'square',
        labelFa: 'مربع',
        polygon: [
          { x: boxCx - half, y: boxCy - half },
          { x: boxCx + half, y: boxCy - half },
          { x: boxCx + half, y: boxCy + half },
          { x: boxCx - half, y: boxCy + half },
        ],
      };
    }
    case 'rectangle':
      return {
        kind: 'rectangle',
        labelFa: 'مستطیل',
        polygon: rectPoly,
      };
    case 'diamond':
      return {
        kind: 'diamond',
        labelFa: 'لوزی',
        polygon: diamondPoly,
      };
    case 'trapezoid':
      return {
        kind: 'trapezoid',
        labelFa: 'ذوزنقه',
        polygon: bestTrapPoly!,
      };
    case 'parallelogram':
      return {
        kind: 'parallelogram',
        labelFa: 'متوازی‌الأضلاع',
        polygon: bestParaPoly!,
      };
    case 'pentagon':
      return {
        kind: 'pentagon',
        labelFa: 'پنج‌ضلعی',
        polygon: pentagonPoly!,
      };
    case 'hexagon':
      return {
        kind: 'hexagon',
        labelFa: 'شش‌ضلعی',
        polygon: hexagonPoly!,
      };
    case 'star': {
      const starR = (width + height) / 4;
      return {
        kind: 'star',
        labelFa: 'ستاره',
        polygon: buildStarPolygon(boxCx, boxCy, starR, starR * 0.4),
      };
    }
    case 'heart':
      return {
        kind: 'heart',
        labelFa: 'قلب',
        polyline: heartCurve,
      };
    case 'triangle': {
      // Detect right triangle if one angle is ~78..102 deg
      const v = triVerts;
      const lens = [dist(v[1], v[2]), dist(v[0], v[2]), dist(v[0], v[1])];
      const sortedLens = [...lens].sort((a, b) => a - b);
      const pythRatio =
        (sortedLens[0] * sortedLens[0] + sortedLens[1] * sortedLens[1]) /
        Math.max(1, sortedLens[2] * sortedLens[2]);
      const isRight = Math.abs(pythRatio - 1) < 0.16;
      return {
        kind: isRight ? 'rightTriangle' : 'triangle',
        labelFa: isRight ? 'مثلث قائم‌الزاویه' : 'مثلث',
        polygon: triVerts,
      };
    }
    default:
      return null;
  }
}
