// How a product photo fills its card. Photos carry blank space around the
// product, different in each one: the photo is enlarged until the product
// itself fills the card, and only blank space falls outside.

/** Where the product is in the photo (0–1) and the photo's plain background. */
export type PhotoShape = {
  ratio: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** Null for a real scene rather than a product on a plain backdrop. */
  background: string | null;
  /** The average colour along the photo's outer edge. */
  edge?: string;
};
/** The photo's box, in percent of the card's photo area. */
export type PhotoFit = {
  left: number;
  top: number;
  width: number;
  height: number;
  background?: string;
};

const CONTRAST = 14;
/** The share of the card the product may take, leaving a little air. */
const FILL = 0.93;
/** Small photos would blur beyond this. */
const MAX_ZOOM = 2;

/** Reads RGBA pixels of a (scaled-down) photo. */
export function photoShape(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
  ratio = width / height,
): PhotoShape {
  const at = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
  };
  const far = (a: number[], b: number[]) =>
    a.some((value, i) => Math.abs(value - b[i]) > CONTRAST);
  const sum = [0, 0, 0];
  let count = 0;
  for (let x = 0; x < width; x++)
    for (const y of [0, height - 1]) {
      at(x, y)
        .slice(0, 3)
        .forEach((v, i) => (sum[i] += v));
      count++;
    }
  for (let y = 1; y < height - 1; y++)
    for (const x of [0, width - 1]) {
      at(x, y)
        .slice(0, 3)
        .forEach((v, i) => (sum[i] += v));
      count++;
    }
  const edge = `rgb(${sum.map((v) => Math.round(v / count)).join(" ")})`;
  const full = { ratio, top: 0, bottom: 1, left: 0, right: 1, edge };
  const corner = at(0, 0);
  const plain = ![
    at(width - 1, 0),
    at(0, height - 1),
    at(width - 1, height - 1),
  ].some((other) => far(corner, other));
  if (!plain) return { ...full, background: null };
  let first = height;
  let last = -1;
  let left = width;
  let right = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (far(corner, at(x, y))) {
        first = Math.min(first, y);
        last = y;
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
  // Something reaches all four edges: a scene whose corners happen to match.
  if (first <= 1 && left <= 1 && last >= height - 2 && right >= width - 2)
    return { ...full, background: null };
  // A transparent photo shows the card's own white.
  const background =
    corner[3] < 255 ? "#fff" : `rgb(${corner.slice(0, 3).join(" ")})`;
  if (last < 0) return { ...full, background };
  return {
    ratio,
    edge,
    top: first / height,
    bottom: (last + 1) / height,
    left: left / width,
    right: (right + 1) / width,
    background,
  };
}

/** A tone curve, as feComponentTransfer table values, that turns a light grey
    backdrop (`white`, 0–1) and anything lighter white, leaves darker tones
    as they are, and joins the two smoothly. */
export function whitenCurve(white: number, steps = 32) {
  // Only tones near the backdrop change, so light products (silver, crystal)
  // keep their shading.
  const knee = Math.max(0.4, white - 0.15);
  const values = [];
  for (let i = 0; i <= steps; i++) {
    const x = i / steps;
    const y =
      x <= knee
        ? x
        : x >= white
          ? 1
          : knee + ((x - knee) * (1 - knee)) / (white - knee);
    values.push(+y.toFixed(4));
  }
  return values.join(" ");
}

/** Centres the product, without opening a gap where the photo is larger. */
function offset(start: number, end: number, size: number) {
  const centred = 0.5 - ((start + end) / 2) * size;
  const edge = 1 - size;
  return (
    Math.min(Math.max(centred, Math.min(0, edge)), Math.max(0, edge)) * 100
  );
}

/** `frame` is the photo area, width over height. `across` is the share of its
    width the product may take; a scene is trimmed to fill unless `whole`. */
export function photoFit(
  shape: PhotoShape,
  frame: number,
  { across = FILL, whole = false } = {},
): PhotoFit {
  // Photo height in card heights, when it is as wide as the card.
  const tall = frame / shape.ratio;
  const width = shape.background
    ? Math.min(
        across / (shape.right - shape.left),
        FILL / ((shape.bottom - shape.top) * tall),
        MAX_ZOOM,
      )
    : whole
      ? Math.min(1, 1 / tall)
      : Math.max(1, 1 / tall);
  const height = width * tall;
  return {
    left: offset(shape.left, shape.right, width),
    top: offset(shape.top, shape.bottom, height),
    width: width * 100,
    height: height * 100,
    background: shape.background ?? undefined,
  };
}
