import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  ViewTransition,
} from "react";
import {
  photoFit,
  photoShape,
  whitenCurve,
  type PhotoShape,
} from "@/lib/photo-fit";

// Photos already measured, so returning to a list shows them at once.
const measured = new Map<string, PhotoShape | null>();

function measure(image: HTMLImageElement): PhotoShape | null {
  try {
    const ratio = image.naturalWidth / image.naturalHeight;
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = Math.max(1, Math.round(128 / ratio));
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    return photoShape(data, canvas.width, canvas.height, ratio);
  } catch {
    // A host that does not allow reading its photos: show the photo whole.
    return null;
  }
}

/** A product photo enlarged until the product fills its box. */
export function FittedPhoto({
  src,
  alt,
  className = "",
  eager,
  clear = 0,
  whole,
  blend,
}: {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
  /** Pixels at each side the product stays out of (arrows on top). */
  clear?: number;
  /** Never trim a photo that has no plain background. */
  whole?: boolean;
  /** The photo blends into a shaded card itself, so no backdrop is painted. */
  blend?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [, loaded] = useState("");
  const [blocked, setBlocked] = useState("");
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const read = () =>
      setSize((old) =>
        old.width === box.clientWidth && old.height === box.clientHeight
          ? old
          : { width: box.clientWidth, height: box.clientHeight },
      );
    read();
    const observer = new ResizeObserver(read);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const shape = measured.get(src);
  const fit =
    shape && size.width && size.height
      ? photoFit(shape, size.width / size.height, {
          across: clear
            ? Math.max(0.5, 1 - (clear * 2) / size.width)
            : undefined,
          whole,
        })
      : null;
  const filterId = useId();
  // A light grey studio backdrop is lifted to white like the other photos;
  // only the lightest tones change, so the product keeps its colours.
  const channels = (colour?: string) =>
    (colour?.match(/\d+/g) ?? []).map(Number);
  const greyest = shape?.background
    ? Math.min(...channels(shape.background), ...channels(shape.edge))
    : 255;
  const whiten = !blend && fit && greyest < 253 && greyest > 170;
  // A real scene shown whole: the space around takes the colour of its edge,
  // and its edges fade into it, so no box shows.
  const soft = Boolean(
    !blend &&
    fit &&
    shape &&
    (whiten || !shape.background) &&
    (fit.left > 0.5 ||
      fit.top > 0.5 ||
      fit.left + fit.width < 99.5 ||
      fit.top + fit.height < 99.5),
  );
  const backdrop = blend
    ? undefined
    : whiten
      ? "#fff"
      : soft
        ? shape?.edge
        : fit?.background;
  return (
    <span
      ref={ref}
      className={`card-photo ${className}`.trim()}
      style={{ backgroundColor: backdrop }}
    >
      {whiten && (
        <svg width="0" height="0" aria-hidden="true" className="photo-filter">
          <filter id={filterId} colorInterpolationFilters="sRGB">
            <feComponentTransfer>
              {["R", "G", "B"].map((c) => {
                const Func = `feFunc${c}` as "feFuncR";
                return (
                  <Func
                    key={c}
                    type="table"
                    tableValues={whitenCurve((greyest - 4) / 255)}
                  />
                );
              })}
            </feComponentTransfer>
          </filter>
        </svg>
      )}
      <img
        src={src}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        draggable={false}
        // Needed to read the photo; dropped if its host refuses.
        crossOrigin={blocked === src ? undefined : "anonymous"}
        data-fitted={fit ? "" : undefined}
        data-soft={soft ? "" : undefined}
        style={
          fit
            ? {
                position: "absolute",
                filter: whiten ? `url(#${CSS.escape(filterId)})` : undefined,
                maxWidth: "none",
                padding: 0,
                left: `${fit.left}%`,
                top: `${fit.top}%`,
                width: `${fit.width}%`,
                height: `${fit.height}%`,
              }
            : undefined
        }
        onLoad={(e) => {
          if (!measured.has(src)) measured.set(src, measure(e.currentTarget));
          loaded(src);
        }}
        onError={() => setBlocked(src)}
      />
    </span>
  );
}

/** The photo on a product card; it grows into the product page. */
export function CardPhoto({
  src,
  alt,
  transition,
}: {
  src: string;
  alt: string;
  transition: string;
}) {
  return (
    <ViewTransition name={transition} share="morph" default="none">
      <FittedPhoto src={src} alt={alt} />
    </ViewTransition>
  );
}
