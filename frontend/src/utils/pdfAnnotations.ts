/** Coordinates are normalized to the unrotated page, independent of zoom. */
export type Point = [number, number];
export type ReaderTool = 'select' | 'highlight' | 'pen' | 'eraser';
export interface AnnotationGeometry {
  version: 1;
  kind: 'ink' | 'rects';
  paths: Point[][];
  width?: number;
}
export function toPagePoint([x, y]: Point, rotation: number): Point {
  switch ((rotation % 360 + 360) % 360) {
    case 90: return [y, 1 - x];
    case 180: return [1 - x, 1 - y];
    case 270: return [1 - y, x];
    default: return [x, y];
  }
}
export function toViewPoint(point: Point, rotation: number): Point {
  return toPagePoint(point, -rotation);
}
export function isGeometry(value: unknown): value is AnnotationGeometry {
  if (!value || typeof value !== 'object') return false;
  const data = value as AnnotationGeometry;
  return data.version === 1 && ['ink', 'rects'].includes(data.kind)
    && Array.isArray(data.paths) && data.paths.length > 0
    && data.paths.every(path => Array.isArray(path) && path.length > 0 && path.every(point =>
      Array.isArray(point) && point.length === 2 && point.every(n => Number.isFinite(n) && n >= 0 && n <= 1)))
    && (data.kind !== 'ink' || (typeof data.width === 'number' && Number.isFinite(data.width) && data.width > 0));
}
export const ANNOTATIONS_CHANGED = 'smartpdf:annotations-changed';
export function notifyAnnotationsChanged(documentId: string) {
  window.dispatchEvent(new CustomEvent(ANNOTATIONS_CHANGED, { detail: documentId }));
}
