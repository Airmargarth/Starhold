// Pixel-art sprite assets (public/sprites/*.png), loaded lazily and cached.
// Every draw falls back to the procedural art until its image arrives, so a
// missing or slow asset never breaks the scene.
const cache = new Map<string, HTMLImageElement | null>();
/** In-game object ids that share another character's sprite. */
const ALIAS: Record<string, string> = { trader: 'ibo', kol_v: 'kol', kol_u: 'kol', kol_z: 'kol', vexa_v: 'vexa', vexa_z: 'vexa' };
export function sprite(id: string): HTMLImageElement | null {
  const key = ALIAS[id] ?? id;
  let img = cache.get(key);
  if (img === undefined) {
    img = new Image();
    img.src = `sprites/${key}.png`;
    img.onerror = () => cache.set(key, null);
    cache.set(key, img);
  }
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}
export interface SpriteOpts {
  /** Drawn height in px (width follows the image's aspect). */
  h: number;
  flip?: boolean;
  /** Vertical bob offset in px (negative is up). */
  bob?: number;
  /** Squash/stretch: 1 is normal; >1 stretches tall, <1 squashes. */
  squash?: number;
  /** Lean in radians, pivoting at the feet. */
  lean?: number;
  /** CSS filter applied while drawing (tints for pilot customisation). */
  filter?: string;
  alpha?: number;
  /** Draw the sprite's dark silhouette instead (an outline pass), cached once per sprite: far cheaper than a filter every frame. */
  silhouette?: boolean;
}
const sils = new Map<string, HTMLCanvasElement>();
function silhouetteOf(id: string, img: HTMLImageElement) {
  let c = sils.get(id); if (c) return c;
  c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d')!; g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#050308'; g.fillRect(0, 0, c.width, c.height);
  sils.set(id, c); return c;
}
/** Draw a sprite standing on (cx, cy): feet at cy + 14, centred on cx. Returns false if not loaded yet. */
export function drawSprite(ctx: CanvasRenderingContext2D, id: string, cx: number, cy: number, o: SpriteOpts): boolean {
  const img = sprite(id);
  if (!img) return false;
  const sq = o.squash ?? 1, h = o.h * sq, w = o.h * (img.naturalWidth / img.naturalHeight) / Math.sqrt(sq);
  ctx.save();
  ctx.translate(cx, cy + 14 + (o.bob ?? 0));
  if (o.lean) ctx.rotate(o.lean);
  if (o.flip) ctx.scale(-1, 1);
  if (o.filter) ctx.filter = o.filter;
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(o.silhouette ? silhouetteOf(id, img) : img, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}
