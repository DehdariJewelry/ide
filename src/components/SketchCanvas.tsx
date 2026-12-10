import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  CaseUpper,
  Check,
  Circle,
  Diamond,
  Eraser,
  Heart,
  Hexagon,
  Maximize2,
  Minimize2,
  Minus,
  Pentagon,
  PenTool,
  Plus,
  RectangleHorizontal,
  Redo2,
  RotateCcw,
  Shapes,
  Square,
  Star,
  Trash2,
  Triangle,
  Undo2,
} from 'lucide-react';
import { MediaAttachment } from '../types/idea';
import {
  buildHeartCurve,
  buildRegularPolygon,
  buildStarPolygon,
  getArrowSegments,
  Point2D,
  RecognizedShape,
  RecognizedShapeKind,
  recognizeShape,
  resamplePoints,
  sampleShapeAlignedToStroke,
} from '../utils/shapeRecognition';
import {
  getStrokeBounds,
  LetterBounds,
  recognizeEnglishLetter,
} from '../utils/letterRecognition';

interface SketchCanvasProps {
  existingSketch: MediaAttachment | null;
  onSketchSaved: (blob: Blob) => Promise<void>;
  onAppendRecognizedText?: (text: string) => void;
}

interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
}

interface LastSnapFallback {
  kind: 'shape' | 'letter';
  labelFa: string;
  recognizedLetter?: string;
  addedToText?: boolean;
  freehandSnapshot: ImageData;
}

interface ActiveMorph {
  srcPts: Point2D[];
  dstPts: Point2D[];
  shape: RecognizedShape;
  isClosedShape: boolean;
  freehandSnapshot: ImageData;
  strokeColor: string;
  strokeWidth: number;
  startTime: number;
  rafId: number;
}

interface PendingLetterBuffer {
  strokes: Point2D[][];
  bounds: LetterBounds;
  preSnapshot: ImageData;
  strokeColor: string;
  strokeWidth: number;
  timerId: number | null;
}

type ToolMode = 'pen' | 'shape' | 'eraser';
type PenRecognitionMode = 'off' | 'shapes' | 'letters';

const INK_COLORS = [
  { label: 'ذغالی', value: '#0F172A' },
  { label: 'آبی نفتی', value: '#0F5266' },
  { label: 'قرمز', value: '#DC2626' },
  { label: 'سبز زمردی', value: '#059669' },
  { label: 'کهربایی', value: '#D97706' },
  { label: 'نیلی', value: '#4F46E5' },
];

const RightTriangleIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M5 4v15h15L5 4z" />
  </svg>
);

const TrapezoidIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7 6h10l4 12H3L7 6z" />
  </svg>
);

const ParallelogramIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7 6h14l-4 12H3L7 6z" />
  </svg>
);

const GEOMETRIC_TOOLS: Array<{
  id: RecognizedShapeKind;
  label: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'line', label: 'خط صاف', Icon: Minus },
  { id: 'arrow', label: 'فلش', Icon: ArrowUpRight },
  { id: 'circle', label: 'دایره', Icon: Circle },
  { id: 'ellipse', label: 'بیضی', Icon: Circle },
  { id: 'square', label: 'مربع', Icon: Square },
  { id: 'rectangle', label: 'مستطیل', Icon: RectangleHorizontal },
  { id: 'diamond', label: 'لوزی', Icon: Diamond },
  { id: 'triangle', label: 'مثلث', Icon: Triangle },
  { id: 'rightTriangle', label: 'مثلث قائم', Icon: RightTriangleIcon },
  { id: 'trapezoid', label: 'ذوزنقه', Icon: TrapezoidIcon },
  { id: 'parallelogram', label: 'متوازی‌الأضلاع', Icon: ParallelogramIcon },
  { id: 'pentagon', label: 'پنج‌ضلعی', Icon: Pentagon },
  { id: 'hexagon', label: 'شش‌ضلعی', Icon: Hexagon },
  { id: 'star', label: 'ستاره', Icon: Star },
  { id: 'heart', label: 'قلب', Icon: Heart },
];

const CURVED_LETTERS = new Set(['B', 'C', 'D', 'G', 'J', 'O', 'P', 'Q', 'R', 'S', 'U']);

const CANVAS_WIDTH = 1440;
const CANVAS_HEIGHT = 1080;
const MAX_HISTORY = 30;
const MORPH_DURATION_MS = 230;
const LETTER_GROUP_DELAY_MS = 720;
const SMOOTH_TRANSITION = { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const };

/**
 * Applies one Chaikin corner-cutting pass while preserving exact start & end anchors.
 * Combined with Quadratic Bezier midpoint splines, this produces kink-free G1 curves.
 */
function chaikinSmooth(pts: Point2D[]): Point2D[] {
  if (pts.length <= 2) return pts;
  const out: Point2D[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    out.push({
      x: 0.75 * p0.x + 0.25 * p1.x,
      y: 0.75 * p0.y + 0.25 * p1.y,
    });
    out.push({
      x: 0.25 * p0.x + 0.75 * p1.x,
      y: 0.25 * p0.y + 0.75 * p1.y,
    });
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function drawSmoothSpline(
  ctx: CanvasRenderingContext2D,
  rawPts: Point2D[],
  strokeColor: string,
  strokeWidth: number,
  closed = false
) {
  if (rawPts.length === 0) return;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (rawPts.length === 1) {
    ctx.beginPath();
    ctx.arc(rawPts[0].x, rawPts[0].y, strokeWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (rawPts.length === 2) {
    ctx.beginPath();
    ctx.moveTo(rawPts[0].x, rawPts[0].y);
    ctx.lineTo(rawPts[1].x, rawPts[1].y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const pts = closed ? rawPts : chaikinSmooth(rawPts);

  ctx.beginPath();
  if (closed) {
    const startMid = {
      x: (pts[pts.length - 1].x + pts[0].x) / 2,
      y: (pts[pts.length - 1].y + pts[0].y) / 2,
    };
    ctx.moveTo(startMid.x, startMid.y);
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      ctx.quadraticCurveTo(p1.x, p1.y, mid.x, mid.y);
    }
    ctx.closePath();
  } else {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mid = {
        x: (pts[i].x + pts[i + 1].x) / 2,
        y: (pts[i].y + pts[i + 1].y) / 2,
      };
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mid.x, mid.y);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawCleanLetter(
  ctx: CanvasRenderingContext2D,
  letter: string,
  strokes: Point2D[][],
  strokeColor: string,
  strokeWidth: number
) {
  const isCurvedLetter = CURVED_LETTERS.has(letter);
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const stroke of strokes) {
    if (stroke.length === 0) continue;
    if (isCurvedLetter && stroke.length >= 5) {
      drawSmoothSpline(ctx, stroke, strokeColor, strokeWidth, false);
    } else {
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      for (let i = 1; i < stroke.length; i++) {
        ctx.lineTo(stroke[i].x, stroke[i].y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function buildShapeFromDrag(
  kind: RecognizedShapeKind,
  start: Point2D,
  end: Point2D
): RecognizedShape {
  const minX = Math.min(start.x, end.x);
  const maxX = Math.max(start.x, end.x);
  const minY = Math.min(start.y, end.y);
  const maxY = Math.max(start.y, end.y);
  const w = maxX - minX;
  const h = maxY - minY;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  switch (kind) {
    case 'line': {
      let x1 = start.x;
      let y1 = start.y;
      let x2 = end.x;
      let y2 = end.y;
      const angle = Math.abs(Math.atan2(y2 - y1, x2 - x1) * (180 / Math.PI));
      if (angle < 5 || angle > 175) {
        const my = (y1 + y2) / 2;
        y1 = my;
        y2 = my;
      } else if (Math.abs(angle - 90) < 5) {
        const mx = (x1 + x2) / 2;
        x1 = mx;
        x2 = mx;
      }
      return { kind: 'line', labelFa: 'خط صاف', line: { x1, y1, x2, y2 } };
    }
    case 'arrow': {
      const len = Math.hypot(end.x - start.x, end.y - start.y);
      return {
        kind: 'arrow',
        labelFa: 'فلش',
        arrow: {
          x1: start.x,
          y1: start.y,
          x2: end.x,
          y2: end.y,
          headLen: Math.max(18, Math.min(44, len * 0.22)),
        },
      };
    }
    case 'circle': {
      const r = Math.max(w, h) / 2;
      const scx = start.x + (end.x >= start.x ? r : -r);
      const scy = start.y + (end.y >= start.y ? r : -r);
      return { kind: 'circle', labelFa: 'دایره', circle: { cx: scx, cy: scy, r } };
    }
    case 'ellipse':
      return {
        kind: 'ellipse',
        labelFa: 'بیضی',
        ellipse: { cx, cy, rx: Math.max(2, w / 2), ry: Math.max(2, h / 2) },
      };
    case 'square': {
      const side = Math.max(w, h);
      const x1 = start.x;
      const y1 = start.y;
      const x2 = end.x >= start.x ? x1 + side : x1 - side;
      const y2 = end.y >= start.y ? y1 + side : y1 - side;
      return {
        kind: 'square',
        labelFa: 'مربع',
        polygon: [
          { x: Math.min(x1, x2), y: Math.min(y1, y2) },
          { x: Math.max(x1, x2), y: Math.min(y1, y2) },
          { x: Math.max(x1, x2), y: Math.max(y1, y2) },
          { x: Math.min(x1, x2), y: Math.max(y1, y2) },
        ],
      };
    }
    case 'rectangle':
      return {
        kind: 'rectangle',
        labelFa: 'مستطیل',
        polygon: [
          { x: minX, y: minY },
          { x: maxX, y: minY },
          { x: maxX, y: maxY },
          { x: minX, y: maxY },
        ],
      };
    case 'diamond':
      return {
        kind: 'diamond',
        labelFa: 'لوزی',
        polygon: [
          { x: cx, y: minY },
          { x: maxX, y: cy },
          { x: cx, y: maxY },
          { x: minX, y: cy },
        ],
      };
    case 'triangle':
      return {
        kind: 'triangle',
        labelFa: 'مثلث',
        polygon: [
          { x: cx, y: minY },
          { x: maxX, y: maxY },
          { x: minX, y: maxY },
        ],
      };
    case 'rightTriangle':
      return {
        kind: 'rightTriangle',
        labelFa: 'مثلث قائم‌الزاویه',
        polygon: [
          { x: minX, y: minY },
          { x: maxX, y: maxY },
          { x: minX, y: maxY },
        ],
      };
    case 'trapezoid': {
      const inset = w * 0.2;
      return {
        kind: 'trapezoid',
        labelFa: 'ذوزنقه',
        polygon: [
          { x: minX + inset, y: minY },
          { x: maxX - inset, y: minY },
          { x: maxX, y: maxY },
          { x: minX, y: maxY },
        ],
      };
    }
    case 'parallelogram': {
      const skew = w * 0.22;
      return {
        kind: 'parallelogram',
        labelFa: 'متوازی‌الأضلاع',
        polygon: [
          { x: minX + skew, y: minY },
          { x: maxX, y: minY },
          { x: maxX - skew, y: maxY },
          { x: minX, y: maxY },
        ],
      };
    }
    case 'pentagon': {
      const r = Math.max(w, h) / 2;
      const scx = start.x + (end.x >= start.x ? r : -r);
      const scy = start.y + (end.y >= start.y ? r : -r);
      return {
        kind: 'pentagon',
        labelFa: 'پنج‌ضلعی',
        polygon: buildRegularPolygon(scx, scy, r, 5),
      };
    }
    case 'hexagon': {
      const r = Math.max(w, h) / 2;
      const scx = start.x + (end.x >= start.x ? r : -r);
      const scy = start.y + (end.y >= start.y ? r : -r);
      return {
        kind: 'hexagon',
        labelFa: 'شش‌ضلعی',
        polygon: buildRegularPolygon(scx, scy, r, 6),
      };
    }
    case 'star': {
      const r = Math.max(w, h) / 2;
      const scx = start.x + (end.x >= start.x ? r : -r);
      const scy = start.y + (end.y >= start.y ? r : -r);
      return {
        kind: 'star',
        labelFa: 'ستاره',
        polygon: buildStarPolygon(scx, scy, r, r * 0.4),
      };
    }
    case 'heart': {
      const size = Math.max(w, h);
      const hx2 = end.x >= start.x ? start.x + size : start.x - size;
      const hy2 = end.y >= start.y ? start.y + size * 0.92 : start.y - size * 0.92;
      return {
        kind: 'heart',
        labelFa: 'قلب',
        polyline: buildHeartCurve(
          Math.min(start.x, hx2),
          Math.max(start.x, hx2),
          Math.min(start.y, hy2),
          Math.max(start.y, hy2),
          64
        ),
      };
    }
  }
}

function drawRecognizedShape(
  ctx: CanvasRenderingContext2D,
  shape: RecognizedShape,
  strokeColor: string,
  strokeWidth: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (shape.kind === 'line' && shape.line) {
    ctx.moveTo(shape.line.x1, shape.line.y1);
    ctx.lineTo(shape.line.x2, shape.line.y2);
    ctx.stroke();
  } else if (shape.kind === 'arrow' && shape.arrow) {
    const { x1, y1, x2, y2, headLen } = shape.arrow;
    const [leftWing, rightWing] = getArrowSegments(x1, y1, x2, y2, headLen);
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.moveTo(leftWing.x, leftWing.y);
    ctx.lineTo(x2, y2);
    ctx.lineTo(rightWing.x, rightWing.y);
    ctx.stroke();
  } else if (shape.kind === 'circle' && shape.circle) {
    ctx.arc(shape.circle.cx, shape.circle.cy, shape.circle.r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (shape.kind === 'ellipse' && shape.ellipse) {
    ctx.ellipse(
      shape.ellipse.cx,
      shape.ellipse.cy,
      shape.ellipse.rx,
      shape.ellipse.ry,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
  } else if (shape.polyline && shape.polyline.length >= 4) {
    drawSmoothSpline(ctx, shape.polyline, strokeColor, strokeWidth, true);
  } else if (shape.polygon && shape.polygon.length >= 3) {
    ctx.moveTo(shape.polygon[0].x, shape.polygon[0].y);
    for (let i = 1; i < shape.polygon.length; i++) {
      ctx.lineTo(shape.polygon[i].x, shape.polygon[i].y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  ctx.restore();
}

function boundsMerge(a: LetterBounds, b: LetterBounds): LetterBounds {
  const minX = Math.min(a.minX, b.minX);
  const minY = Math.min(a.minY, b.minY);
  const maxX = Math.max(a.maxX, b.maxX);
  const maxY = Math.max(a.maxY, b.maxY);
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function isNearLetterBounds(existing: LetterBounds, incoming: LetterBounds): boolean {
  const padX = Math.max(85, Math.max(existing.width, existing.height) * 0.85);
  const padY = Math.max(70, existing.height * 0.55);
  return !(
    incoming.maxX < existing.minX - padX ||
    incoming.minX > existing.maxX + padX ||
    incoming.maxY < existing.minY - padY ||
    incoming.minY > existing.maxY + padY
  );
}

export const SketchCanvas: React.FC<SketchCanvasProps> = ({
  existingSketch,
  onSketchSaved,
  onAppendRecognizedText,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const isDrawingRef = useRef(false);
  const rawStrokePointsRef = useRef<StrokePoint[]>([]);
  const smoothedPointsRef = useRef<Point2D[]>([]);
  const shapeDragStartRef = useRef<Point2D | null>(null);
  const shapeDragEndRef = useRef<Point2D | null>(null);
  const preStrokeSnapshotRef = useRef<ImageData | null>(null);
  const activeMorphRef = useRef<ActiveMorph | null>(null);
  const letterBufferRef = useRef<PendingLetterBuffer | null>(null);

  const historyRef = useRef<ImageData[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const saveTimeoutRef = useRef<number | null>(null);
  const snapNoticeTimerRef = useRef<number | null>(null);

  const [toolMode, setToolMode] = useState<ToolMode>('pen');
  const [penRecognitionMode, setPenRecognitionMode] = useState<PenRecognitionMode>('shapes');
  const [shapeTool, setShapeTool] = useState<RecognizedShapeKind>('circle');
  const [color, setColor] = useState<string>('#0F172A');
  const [lineWidth, setLineWidth] = useState<number>(5);
  const [lastSnapFallback, setLastSnapFallback] = useState<LastSnapFallback | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyIndexRef.current > 0);
    setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
  }, []);

  const pushHistory = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const trimmed = historyRef.current.slice(0, historyIndexRef.current + 1);
    trimmed.push(snapshot);
    if (trimmed.length > MAX_HISTORY) {
      trimmed.shift();
    }
    historyRef.current = trimmed;
    historyIndexRef.current = trimmed.length - 1;
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  const exportAndSaveBlob = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    await new Promise<void>((resolve) => {
      canvas.toBlob(
        async (blob) => {
          if (blob) {
            await onSketchSaved(blob);
            setSavedFeedback(true);
            window.setTimeout(() => setSavedFeedback(false), 1500);
          }
          resolve();
        },
        'image/png',
        0.95
      );
    });
  }, [onSketchSaved]);

  const scheduleAutoSave = useCallback(() => {
    if (saveTimeoutRef.current) {
      window.clearTimeout(saveTimeoutRef.current);
    }
    saveTimeoutRef.current = window.setTimeout(() => {
      void exportAndSaveBlob();
    }, 450);
  }, [exportAndSaveBlob]);

  const clearOverlay = useCallback(() => {
    const overlay = overlayCanvasRef.current;
    const octx = overlay?.getContext('2d');
    if (overlay && octx) {
      octx.clearRect(0, 0, overlay.width, overlay.height);
    }
  }, []);

  const showSnapNotice = useCallback((notice: LastSnapFallback) => {
    if (snapNoticeTimerRef.current) {
      window.clearTimeout(snapNoticeTimerRef.current);
    }
    setLastSnapFallback(notice);
    snapNoticeTimerRef.current = window.setTimeout(() => {
      setLastSnapFallback(null);
    }, 5500);
  }, []);

  const finalizePendingMorph = useCallback(() => {
    const morph = activeMorphRef.current;
    if (!morph) return;
    window.cancelAnimationFrame(morph.rafId);
    activeMorphRef.current = null;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      drawRecognizedShape(ctx, morph.shape, morph.strokeColor, morph.strokeWidth);
      clearOverlay();
      pushHistory();
      scheduleAutoSave();
    }
  }, [clearOverlay, pushHistory, scheduleAutoSave]);

  const finalizePendingLetter = useCallback(() => {
    const buf = letterBufferRef.current;
    if (!buf) return;
    if (buf.timerId !== null) {
      window.clearTimeout(buf.timerId);
    }
    letterBufferRef.current = null;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const freehandSnapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const recognized = recognizeEnglishLetter(buf.strokes);

    if (recognized) {
      ctx.putImageData(buf.preSnapshot, 0, 0);
      drawCleanLetter(
        ctx,
        recognized.letter,
        recognized.cleanStrokes,
        buf.strokeColor,
        buf.strokeWidth
      );
      pushHistory();
      scheduleAutoSave();
      showSnapNotice({
        kind: 'letter',
        labelFa: recognized.letter,
        recognizedLetter: recognized.letter,
        addedToText: false,
        freehandSnapshot,
      });
    } else {
      pushHistory();
      scheduleAutoSave();
    }
  }, [pushHistory, scheduleAutoSave, showSnapNotice]);

  const flushPendingOperations = useCallback(() => {
    finalizePendingMorph();
    finalizePendingLetter();
  }, [finalizePendingLetter, finalizePendingMorph]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const octx = overlayCanvasRef.current?.getContext('2d');
    if (octx) {
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
    }

    if (existingSketch) {
      const url = URL.createObjectURL(existingSketch.blob);
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        historyRef.current = [];
        historyIndexRef.current = -1;
        pushHistory();
        URL.revokeObjectURL(url);
      };
      img.src = url;
    } else {
      historyRef.current = [];
      historyIndexRef.current = -1;
      pushHistory();
    }

    return () => {
      if (saveTimeoutRef.current) {
        window.clearTimeout(saveTimeoutRef.current);
      }
      if (snapNoticeTimerRef.current) {
        window.clearTimeout(snapNoticeTimerRef.current);
      }
      if (activeMorphRef.current) {
        window.cancelAnimationFrame(activeMorphRef.current.rafId);
      }
      if (letterBufferRef.current?.timerId !== null && letterBufferRef.current?.timerId !== undefined) {
        window.clearTimeout(letterBufferRef.current.timerId);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingSketch?.id]);

  const toCanvasPoint = (clientX: number, clientY: number, pressure: number): StrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
      pressure,
    };
  };

  const getActiveStrokeWidth = () => {
    const base = lineWidth * 1.35;
    return toolMode === 'eraser' ? base * 2.5 : base;
  };

  const getActiveStrokeColor = () => (toolMode === 'eraser' ? '#FFFFFF' : color);

  const renderLiveOverlayStroke = () => {
    const overlay = overlayCanvasRef.current;
    const octx = overlay?.getContext('2d');
    if (!overlay || !octx) return;

    octx.clearRect(0, 0, overlay.width, overlay.height);
    drawSmoothSpline(
      octx,
      smoothedPointsRef.current,
      getActiveStrokeColor(),
      getActiveStrokeWidth(),
      false
    );
  };

  const renderLiveShapePreview = () => {
    const overlay = overlayCanvasRef.current;
    const octx = overlay?.getContext('2d');
    const start = shapeDragStartRef.current;
    const end = shapeDragEndRef.current;
    if (!overlay || !octx || !start || !end) return;

    octx.clearRect(0, 0, overlay.width, overlay.height);
    const previewShape = buildShapeFromDrag(shapeTool, start, end);
    drawRecognizedShape(octx, previewShape, color, lineWidth * 1.35);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    finalizePendingMorph();

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const pt = toCanvasPoint(e.clientX, e.clientY, e.pressure);

    // Pause pending letter timer if user starts drawing another stroke; flush early if far away or switching modes
    const buf = letterBufferRef.current;
    if (buf) {
      if (buf.timerId !== null) {
        window.clearTimeout(buf.timerId);
        buf.timerId = null;
      }
      const ptAsBounds: LetterBounds = {
        minX: pt.x,
        minY: pt.y,
        maxX: pt.x,
        maxY: pt.y,
        width: 1,
        height: 1,
      };
      if (
        toolMode !== 'pen' ||
        penRecognitionMode !== 'letters' ||
        !isNearLetterBounds(buf.bounds, ptAsBounds)
      ) {
        finalizePendingLetter();
      }
    }

    canvas.setPointerCapture(e.pointerId);
    preStrokeSnapshotRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setLastSnapFallback(null);
    if (snapNoticeTimerRef.current) {
      window.clearTimeout(snapNoticeTimerRef.current);
      snapNoticeTimerRef.current = null;
    }

    isDrawingRef.current = true;

    if (toolMode === 'shape') {
      shapeDragStartRef.current = { x: pt.x, y: pt.y };
      shapeDragEndRef.current = { x: pt.x, y: pt.y };
      renderLiveShapePreview();
      return;
    }

    rawStrokePointsRef.current = [pt];
    smoothedPointsRef.current = [{ x: pt.x, y: pt.y }];
    renderLiveOverlayStroke();
  };

  const pushInputPoint = (pt: StrokePoint) => {
    if (toolMode === 'shape') {
      shapeDragEndRef.current = { x: pt.x, y: pt.y };
      return;
    }

    const raw = rawStrokePointsRef.current;
    const prevRaw = raw[raw.length - 1];
    if (prevRaw) {
      const dx = pt.x - prevRaw.x;
      const dy = pt.y - prevRaw.y;
      if (dx * dx + dy * dy < 12.25) {
        return;
      }
      const speed = Math.hypot(dx, dy);
      const alpha = speed > 22 ? 0.72 : 0.44;
      const prevSmooth = smoothedPointsRef.current[smoothedPointsRef.current.length - 1];
      smoothedPointsRef.current.push({
        x: prevSmooth.x + alpha * (pt.x - prevSmooth.x),
        y: prevSmooth.y + alpha * (pt.y - prevSmooth.y),
      });
    }
    raw.push(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();

    const native = e.nativeEvent;
    const coalesced =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : null;

    if (coalesced && coalesced.length > 0) {
      for (const ce of coalesced) {
        pushInputPoint(toCanvasPoint(ce.clientX, ce.clientY, ce.pressure));
      }
    } else {
      pushInputPoint(toCanvasPoint(e.clientX, e.clientY, e.pressure));
    }

    if (toolMode === 'shape') {
      renderLiveShapePreview();
    } else {
      renderLiveOverlayStroke();
    }
  };

  const finishStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const overlay = overlayCanvasRef.current;
    const octx = overlay?.getContext('2d');
    if (!canvas || !ctx || !overlay || !octx) return;

    // 1. Direct Geometric Shape Tool commit
    if (toolMode === 'shape') {
      const start = shapeDragStartRef.current;
      const end = shapeDragEndRef.current;
      shapeDragStartRef.current = null;
      shapeDragEndRef.current = null;
      clearOverlay();

      if (start && end && Math.hypot(end.x - start.x, end.y - start.y) >= 12) {
        const built = buildShapeFromDrag(shapeTool, start, end);
        drawRecognizedShape(ctx, built, color, lineWidth * 1.35);
        pushHistory();
        scheduleAutoSave();
      }
      preStrokeSnapshotRef.current = null;
      return;
    }

    const rawPts = rawStrokePointsRef.current;
    const smoothedPts = smoothedPointsRef.current;
    if (rawPts.length > 1 && smoothedPts.length > 1) {
      const lastRaw = rawPts[rawPts.length - 1];
      const lastSmooth = smoothedPts[smoothedPts.length - 1];
      smoothedPts.push({
        x: lastSmooth.x * 0.35 + lastRaw.x * 0.65,
        y: lastSmooth.y * 0.35 + lastRaw.y * 0.65,
      });
    }

    const strokeColor = getActiveStrokeColor();
    const strokeWidth = getActiveStrokeWidth();

    // 2A. Smart Geometric Shape Recognition (15 shapes) + Smooth 230ms Morph
    if (
      toolMode === 'pen' &&
      penRecognitionMode === 'shapes' &&
      preStrokeSnapshotRef.current
    ) {
      const recognized = recognizeShape(rawPts);
      if (recognized) {
        drawSmoothSpline(ctx, smoothedPts, strokeColor, strokeWidth, false);
        const freehandSnapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
        ctx.putImageData(preStrokeSnapshotRef.current, 0, 0);

        const isClosedShape = recognized.kind !== 'line' && recognized.kind !== 'arrow';
        const sampleCount = 64;
        const srcBase = isClosedShape ? [...smoothedPts, smoothedPts[0]] : smoothedPts;
        const srcPts = resamplePoints(srcBase, sampleCount);
        const dstPts = sampleShapeAlignedToStroke(recognized, rawPts, sampleCount);

        const startTime = performance.now();

        const stepMorph = (now: number) => {
          const morph = activeMorphRef.current;
          if (!morph) return;

          const rawT = Math.min(1, (now - morph.startTime) / MORPH_DURATION_MS);
          const easeT = 1 - Math.pow(1 - rawT, 3);

          octx.clearRect(0, 0, overlay.width, overlay.height);
          const morphedPts: Point2D[] = morph.srcPts.map((sp, idx) => {
            const dp = morph.dstPts[idx] ?? sp;
            return {
              x: sp.x + (dp.x - sp.x) * easeT,
              y: sp.y + (dp.y - sp.y) * easeT,
            };
          });

          if (rawT < 1) {
            drawSmoothSpline(
              octx,
              morphedPts,
              morph.strokeColor,
              morph.strokeWidth,
              morph.isClosedShape
            );
            morph.rafId = window.requestAnimationFrame(stepMorph);
          } else {
            activeMorphRef.current = null;
            octx.clearRect(0, 0, overlay.width, overlay.height);
            drawRecognizedShape(ctx, morph.shape, morph.strokeColor, morph.strokeWidth);
            pushHistory();
            scheduleAutoSave();

            showSnapNotice({
              kind: 'shape',
              labelFa: morph.shape.labelFa,
              freehandSnapshot: morph.freehandSnapshot,
            });
          }
        };

        activeMorphRef.current = {
          srcPts,
          dstPts,
          shape: recognized,
          isClosedShape,
          freehandSnapshot,
          strokeColor,
          strokeWidth,
          startTime,
          rafId: window.requestAnimationFrame(stepMorph),
        };

        rawStrokePointsRef.current = [];
        smoothedPointsRef.current = [];
        preStrokeSnapshotRef.current = null;
        return;
      }
    }

    // 2B. English Letter Recognition (Multi-Stroke A–Z Buffer)
    if (
      toolMode === 'pen' &&
      penRecognitionMode === 'letters' &&
      preStrokeSnapshotRef.current
    ) {
      const plainStroke: Point2D[] = rawPts.map((p) => ({ x: p.x, y: p.y }));
      drawSmoothSpline(ctx, smoothedPts, strokeColor, strokeWidth, false);
      clearOverlay();

      const strokeBounds = getStrokeBounds([plainStroke]);
      if (strokeBounds) {
        const existingBuf = letterBufferRef.current;
        if (existingBuf) {
          existingBuf.strokes.push(plainStroke);
          existingBuf.bounds = boundsMerge(existingBuf.bounds, strokeBounds);
          existingBuf.strokeColor = strokeColor;
          existingBuf.strokeWidth = strokeWidth;
          existingBuf.timerId = window.setTimeout(finalizePendingLetter, LETTER_GROUP_DELAY_MS);
        } else {
          letterBufferRef.current = {
            strokes: [plainStroke],
            bounds: strokeBounds,
            preSnapshot: preStrokeSnapshotRef.current,
            strokeColor,
            strokeWidth,
            timerId: window.setTimeout(finalizePendingLetter, LETTER_GROUP_DELAY_MS),
          };
        }
      } else {
        pushHistory();
        scheduleAutoSave();
      }

      rawStrokePointsRef.current = [];
      smoothedPointsRef.current = [];
      preStrokeSnapshotRef.current = null;
      return;
    }

    // 3. Normal Break-Free Smooth Stroke Commit
    drawSmoothSpline(ctx, smoothedPts, strokeColor, strokeWidth, false);
    clearOverlay();
    rawStrokePointsRef.current = [];
    smoothedPointsRef.current = [];
    preStrokeSnapshotRef.current = null;
    pushHistory();
    scheduleAutoSave();
  };

  const handleRevertToFreehand = () => {
    if (!lastSnapFallback) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    ctx.putImageData(lastSnapFallback.freehandSnapshot, 0, 0);
    if (historyIndexRef.current >= 0) {
      historyRef.current[historyIndexRef.current] = lastSnapFallback.freehandSnapshot;
    }
    setLastSnapFallback(null);
    if (snapNoticeTimerRef.current) {
      window.clearTimeout(snapNoticeTimerRef.current);
      snapNoticeTimerRef.current = null;
    }
    scheduleAutoSave();
  };

  const handleInsertRecognizedLetter = () => {
    if (!lastSnapFallback?.recognizedLetter || !onAppendRecognizedText || lastSnapFallback.addedToText) {
      return;
    }
    onAppendRecognizedText(lastSnapFallback.recognizedLetter);
    setLastSnapFallback((prev) => (prev ? { ...prev, addedToText: true } : null));
  };

  const handleToolModeChange = (nextMode: ToolMode) => {
    flushPendingOperations();
    setToolMode(nextMode);
  };

  const handlePenRecognitionChange = (nextRec: PenRecognitionMode) => {
    flushPendingOperations();
    setPenRecognitionMode(nextRec);
  };

  const handleUndo = () => {
    flushPendingOperations();
    if (historyIndexRef.current <= 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    historyIndexRef.current -= 1;
    ctx.putImageData(historyRef.current[historyIndexRef.current], 0, 0);
    setLastSnapFallback(null);
    syncHistoryFlags();
    scheduleAutoSave();
  };

  const handleRedo = () => {
    flushPendingOperations();
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    historyIndexRef.current += 1;
    ctx.putImageData(historyRef.current[historyIndexRef.current], 0, 0);
    setLastSnapFallback(null);
    syncHistoryFlags();
    scheduleAutoSave();
  };

  const handleClear = () => {
    flushPendingOperations();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    clearOverlay();
    setLastSnapFallback(null);
    pushHistory();
    setConfirmClear(false);
    scheduleAutoSave();
  };

  const handleToggleFullscreen = () => {
    flushPendingOperations();
    setIsFullscreen((f) => !f);
  };

  return (
    <motion.div
      animate={{ opacity: [0.92, 1] }}
      transition={SMOOTH_TRANSITION}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col gap-2.5 bg-[#F7F9FA] p-3 sm:p-4 dark:bg-slate-950'
          : 'space-y-3'
      }
    >
      {/* Calm Animated Drawing Toolbar */}
      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/90 p-3 backdrop-blur-sm transition-colors duration-200 dark:border-slate-700 dark:bg-slate-800/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Primary Mode Segmented Control (Pen / Geometric Shapes / Eraser) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative flex items-center rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              {(
                [
                  { id: 'pen', label: 'قلم', Icon: PenTool },
                  { id: 'shape', label: 'اشکال هندسی', Icon: Shapes },
                  { id: 'eraser', label: 'پاک‌کن', Icon: Eraser },
                ] as Array<{ id: ToolMode; label: string; Icon: React.FC<{ className?: string }> }>
              ).map(({ id, label, Icon }) => {
                const active = toolMode === id;
                return (
                  <motion.button
                    key={id}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => handleToolModeChange(id)}
                    className={`relative z-10 flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sketch-tool-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className={`absolute inset-0 -z-10 rounded-lg shadow-xs ${
                          id === 'shape' ? 'bg-[#0F5266]' : 'bg-emerald-700'
                        }`}
                      />
                    )}
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </motion.button>
                );
              })}
            </div>

            {/* Pen Smart Recognition Mode: Off | Shapes (15) | English Letters (A-Z) */}
            <AnimatePresence initial={false}>
              {toolMode === 'pen' && (
                <motion.div
                  key="pen-recognition-switcher"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={SMOOTH_TRANSITION}
                  className="relative flex items-center rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  {(
                    [
                      { id: 'off', label: 'آزاد', Icon: null },
                      { id: 'shapes', label: 'اشکال', Icon: Shapes },
                      { id: 'letters', label: 'حروف A–Z', Icon: CaseUpper },
                    ] as Array<{
                      id: PenRecognitionMode;
                      label: string;
                      Icon: React.FC<{ className?: string }> | null;
                    }>
                  ).map(({ id, label, Icon }) => {
                    const active = penRecognitionMode === id;
                    return (
                      <motion.button
                        key={id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => handlePenRecognitionChange(id)}
                        className={`relative z-10 flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors sm:text-xs ${
                          active
                            ? id === 'off'
                              ? 'text-slate-900 dark:text-white'
                              : 'text-white'
                            : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="pen-recognition-pill"
                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                            className={`absolute inset-0 -z-10 rounded-lg ${
                              id === 'off'
                                ? 'bg-slate-200/80 dark:bg-slate-700'
                                : 'bg-[#0F5266] shadow-xs'
                            }`}
                          />
                        )}
                        {Icon && <Icon className="h-3.5 w-3.5" />}
                        <span>{label}</span>
                      </motion.button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={handleUndo}
              disabled={!canUndo}
              title="بازگشت"
              aria-label="بازگشت به مرحله قبل"
              className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Undo2 className="h-4 w-4" />
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={handleRedo}
              disabled={!canRedo}
              title="تکرار"
              aria-label="تکرار عملیات"
              className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Redo2 className="h-4 w-4" />
            </motion.button>
          </div>

          {/* Clear, Save & Fullscreen */}
          <div className="flex items-center gap-1.5">
            <AnimatePresence mode="popLayout" initial={false}>
              {!confirmClear ? (
                <motion.button
                  key="clear-init"
                  type="button"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => setConfirmClear(true)}
                  className="flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  پاک کردن
                </motion.button>
              ) : (
                <motion.div
                  key="clear-confirm"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ duration: 0.16 }}
                  className="flex items-center gap-1"
                >
                  <button
                    type="button"
                    onClick={handleClear}
                    className="min-h-[38px] rounded-xl bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    تایید پاک
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[38px] rounded-xl px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                  >
                    لغو
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => void exportAndSaveBlob()}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800"
            >
              <Check className="h-3.5 w-3.5" />
              {savedFeedback ? 'ذخیره شد' : 'ذخیره طرح'}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'خروج از تمام‌صفحه' : 'نمای بزرگ تمام‌صفحه'}
              aria-label={isFullscreen ? 'خروج از تمام‌صفحه' : 'نمای بزرگ تمام‌صفحه'}
              className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </motion.button>
          </div>
        </div>

        {/* Geometric Shape Picker Strip (15 Shapes, Animated Expand/Collapse) */}
        <AnimatePresence initial={false}>
          {toolMode === 'shape' && (
            <motion.div
              key="geometric-picker"
              initial={{ opacity: 0, height: 0, y: -4 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -4 }}
              transition={SMOOTH_TRANSITION}
              className="overflow-hidden"
            >
              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-700">
                <span className="ml-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  انتخاب شکل هندسی:
                </span>
                {GEOMETRIC_TOOLS.map(({ id, label, Icon }) => {
                  const active = shapeTool === id;
                  return (
                    <motion.button
                      key={id}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setShapeTool(id)}
                      className={`relative flex min-h-[32px] items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition-colors sm:text-xs ${
                        active
                          ? 'border-[#0F5266] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="geometric-shape-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 -z-10 rounded-xl bg-[#0F5266]"
                        />
                      )}
                      <Icon className={`h-3.5 w-3.5 ${id === 'ellipse' ? 'scale-x-125' : ''}`} />
                      <span className="relative z-10">{label}</span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Second Row: Ink Colors + Thickness */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-2.5 dark:border-slate-700">
          <div className="flex items-center gap-2">
            {INK_COLORS.map((swatch) => {
              const selected = color === swatch.value && toolMode !== 'eraser';
              return (
                <button
                  key={swatch.value}
                  type="button"
                  title={swatch.label}
                  onClick={() => {
                    setColor(swatch.value);
                    if (toolMode === 'eraser') handleToolModeChange('pen');
                  }}
                  className="relative flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-105"
                  style={{ backgroundColor: swatch.value }}
                  aria-label={`انتخاب رنگ ${swatch.label}`}
                >
                  {selected && (
                    <motion.span
                      layoutId="ink-color-ring"
                      transition={{ type: 'spring', stiffness: 450, damping: 30 }}
                      className="pointer-events-none absolute -inset-1 rounded-full border-2 border-[#0F5266] dark:border-cyan-400"
                    />
                  )}
                </button>
              );
            })}
            <label className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-slate-300 bg-white text-xs font-bold text-slate-600 transition-transform hover:scale-105 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200">
              <input
                type="color"
                value={color}
                onChange={(e) => {
                  setColor(e.target.value);
                  if (toolMode === 'eraser') handleToolModeChange('pen');
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                aria-label="رنگ دلخواه"
              />
              +
            </label>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">ضخامت:</span>
            <input
              type="range"
              min={2}
              max={24}
              value={lineWidth}
              onChange={(e) => setLineWidth(Number(e.target.value))}
              className="w-24 cursor-pointer accent-emerald-700"
              aria-label="تنظیم ضخامت قلم"
            />
            <span className="w-5 text-center font-mono text-xs font-bold text-slate-800 tabular-nums dark:text-slate-100">
              {lineWidth}
            </span>
          </div>
        </div>

        {/* Smart Detection Notice, Quick Freehand Revert & Optional Text Insert */}
        <AnimatePresence mode="wait">
          {lastSnapFallback ? (
            <motion.div
              key="snap-feedback"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={SMOOTH_TRANSITION}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#0F5266]/25 bg-[#0F5266]/10 px-3 py-2 text-xs text-[#0F5266] dark:border-cyan-500/30 dark:bg-cyan-950/50 dark:text-cyan-300"
            >
              <span className="font-semibold">
                {lastSnapFallback.kind === 'letter' ? (
                  <>
                    حرف انگلیسی تشخیص داده شد:{' '}
                    <strong className="mx-1 rounded bg-white/80 px-1.5 py-0.5 font-mono text-sm text-slate-900 dark:bg-slate-900 dark:text-white">
                      {lastSnapFallback.recognizedLetter}
                    </strong>
                  </>
                ) : (
                  <>
                    شکل هندسی تشخیص داده شد: <strong>{lastSnapFallback.labelFa}</strong>
                  </>
                )}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {lastSnapFallback.kind === 'letter' &&
                  lastSnapFallback.recognizedLetter &&
                  onAppendRecognizedText && (
                    <button
                      type="button"
                      disabled={lastSnapFallback.addedToText}
                      onClick={handleInsertRecognizedLetter}
                      className="flex items-center gap-1 rounded-lg bg-[#0F5266] px-2.5 py-1 font-semibold text-white shadow-xs transition-colors hover:bg-[#0B3E4D] disabled:bg-emerald-700"
                    >
                      {lastSnapFallback.addedToText ? (
                        <>
                          <Check className="h-3 w-3" />
                          به متن اضافه شد
                        </>
                      ) : (
                        <>
                          <Plus className="h-3 w-3" />
                          افزودن به متن یادداشت
                        </>
                      )}
                    </button>
                  )}
                <button
                  type="button"
                  onClick={handleRevertToFreehand}
                  className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-800 shadow-xs transition-colors hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  برگشت به دست‌خط اولیه
                </button>
              </div>
            </motion.div>
          ) : toolMode === 'shape' ? (
            <motion.p
              key="shape-hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="text-[11px] text-slate-500 dark:text-slate-400"
            >
              انگشت یا نشانگر را روی بوم بکشید تا شکل انتخاب‌شده با ابعاد دلخواه رسم شود.
            </motion.p>
          ) : toolMode === 'pen' && penRecognitionMode === 'shapes' ? (
            <motion.p
              key="pen-shapes-hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="text-[11px] text-slate-500 dark:text-slate-400"
            >
              تشخیص هوشمند ۱۵ شکل فعال است: دایره، بیضی، مربع، مستطیل، لوزی، مثلث، مثلث قائم، ذوزنقه، متوازی‌الأضلاع، پنج‌ضلعی، شش‌ضلعی، ستاره، قلب، فلش و خط صاف.
            </motion.p>
          ) : (
            toolMode === 'pen' &&
            penRecognitionMode === 'letters' && (
              <motion.p
                key="pen-letters-hint"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="text-[11px] text-slate-500 dark:text-slate-400"
              >
                تشخیص حروف بزرگ انگلیسی (A تا Z) فعال است: حرف را با یک یا چند حرکت بکشید و لحظه‌ای مکث کنید تا مرتب شود.
              </motion.p>
            )
          )}
        </AnimatePresence>
      </div>

      {/* Two-Layer Smooth Drawing Canvas Surface */}
      <motion.div
        animate={{ scale: isFullscreen ? [0.985, 1] : 1 }}
        transition={SMOOTH_TRANSITION}
        className={`flex items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow duration-200 touch-none select-none overscroll-contain dark:border-slate-700 ${
          isFullscreen ? 'flex-1 min-h-0' : ''
        }`}
      >
        <div
          className={
            isFullscreen
              ? 'relative max-h-full max-w-full aspect-[4/3]'
              : 'relative aspect-[4/3] w-full'
          }
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className="block h-full w-full cursor-crosshair touch-none bg-white"
          />
          <canvas
            ref={overlayCanvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className="pointer-events-none absolute inset-0 block h-full w-full touch-none"
          />
        </div>
      </motion.div>
    </motion.div>
  );
};
