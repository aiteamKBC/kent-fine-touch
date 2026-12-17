import { useRef, useState, ViewTransition, type KeyboardEvent } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { officeDetails } from "@/lib/localization/office-details";
import { accessoryDetails } from "@/lib/localization/accessory-details";
import type { Locale } from "@/lib/model";
import type { DetailGallery, DetailImage } from "@/lib/product-detail/types";
import { FittedPhoto } from "./card-photo";
import styles from "./office-set-details.module.css";

type Group = keyof DetailGallery;

export function OfficePhotoArrow({
  next,
  locale,
  action,
}: {
  next?: boolean;
  locale: Locale;
  action: () => void;
}) {
  const Icon = Boolean(next) === (locale === "en") ? ChevronRight : ChevronLeft;
  const t = officeDetails[locale];
  return (
    <button
      type="button"
      className={styles.arrow}
      onClick={action}
      aria-label={next ? t.next : t.previous}
    >
      <Icon size={21} aria-hidden />
    </button>
  );
}

export function OfficeGalleryView({
  gallery,
  title,
  locale,
  selectedUrl,
  selectPhoto,
  information,
  compact = false,
  transitionName,
}: {
  gallery: DetailGallery;
  title: string;
  locale: Locale;
  selectedUrl?: string;
  selectPhoto: (url: string) => void;
  information: React.ReactNode;
  compact?: boolean;
  // Shared with the product card, so the photo grows into this page.
  transitionName?: string;
}) {
  const t = officeDetails[locale];
  const [viewer, setViewer] = useState<{ group: Group; index: number }>();
  const [zoom, setZoom] = useState(1);
  const dialog = useRef<HTMLDialogElement>(null);
  const pan = useRef<HTMLDivElement>(null);
  const dimensions = useRef<HTMLDivElement>(null);
  const thumbnails = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement>(null);
  const photo = Math.max(
    0,
    gallery.product.findIndex((image) => image.url === selectedUrl),
  );
  const primary = gallery.product[photo];
  const direction = locale === "ar" ? -1 : 1;
  const imageName = (group: Group, index: number) =>
    `${group === "product" ? t.gallery : t.dimensions} · ${index + 1} · ${title}`;
  const imageElement = (image: DetailImage, alt: string, eager = false) => (
    <img
      src={image.url}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      draggable={false}
    />
  );
  const preview = (image: DetailImage, alt: string) => {
    const frame = image.frame;
    if (!compact || !frame)
      // Clear of the arrows on both sides.
      return <FittedPhoto src={image.url} alt={alt} eager clear={58} whole />;
    const width = frame.right - frame.left;
    const height = frame.bottom - frame.top;
    return (
      <span className={styles.opticalViewport}>
        <span
          className={styles.opticalFrame}
          style={{
            width: `min(100cqw, ${(100 * width) / height}cqh)`,
            aspectRatio: `${width} / ${height}`,
          }}
        >
          <img
            src={image.url}
            alt={alt}
            draggable={false}
            style={{
              width: `${(frame.width / width) * 100}%`,
              height: `${(frame.height / height) * 100}%`,
              left: `${(-frame.left / width) * 100}%`,
              top: `${(-frame.top / height) * 100}%`,
            }}
          />
        </span>
      </span>
    );
  };
  const open = (group: Group, index: number, trigger: HTMLElement) => {
    opener.current = trigger;
    setViewer({ group, index });
    setZoom(1);
    dialog.current?.showModal();
  };
  const browse = (step: number) => {
    const count = gallery.product.length;
    if (!count) return;
    const index = (photo + step + count) % count;
    selectPhoto(gallery.product[index].url);
    const thumb = thumbnails.current?.children[index];
    if (thumb)
      thumb.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "smooth",
      });
  };
  const changeSlide = (step: number) => {
    if (!viewer) return;
    const count = gallery[viewer.group].length;
    setViewer({
      group: viewer.group,
      index: (viewer.index + step + count) % count,
    });
    setZoom(1);
    pan.current?.scrollTo(0, 0);
  };
  const changeZoom = (delta: number) => {
    setZoom((current) => Math.max(1, Math.min(current + delta, 3)));
  };
  const handleKeys = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      changeSlide((event.key === "ArrowRight" ? 1 : -1) * direction);
    } else if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault();
      changeZoom(event.key === "-" ? -0.5 : 0.5);
    }
  };
  const scrollDimensions = (step: number) => {
    const track = dimensions.current;
    if (!track) return;
    const max = track.scrollWidth - track.clientWidth;
    const x = track.scrollLeft * direction;
    const card = track.firstElementChild?.getBoundingClientRect().width ?? 0;
    const next =
      step > 0 && x >= max - 2
        ? 0
        : step < 0 && x <= 2
          ? max
          : x + step * (card + 12);
    track.scrollTo({ left: next * direction, behavior: "smooth" });
  };
  const current = viewer && gallery[viewer.group][viewer.index];

  return (
    <>
      <div className={styles.gallery} aria-label={t.gallery}>
        <ViewTransition name={transitionName} share="morph" default="none">
          <div className={styles.mainPhoto}>
            {primary ? (
              <>
                <button
                  type="button"
                  className={styles.openPhoto}
                  aria-label={t.view}
                  onClick={(event) =>
                    open("product", photo, event.currentTarget)
                  }
                >
                  {preview(primary, imageName("product", photo))}
                  <span className={styles.expand}>
                    <Maximize size={19} aria-hidden />
                  </span>
                </button>
                {gallery.product.length > 1 && (
                  <div className={styles.photoArrows}>
                    <OfficePhotoArrow
                      locale={locale}
                      action={() => browse(-1)}
                    />
                    <OfficePhotoArrow
                      next
                      locale={locale}
                      action={() => browse(1)}
                    />
                  </div>
                )}
              </>
            ) : (
              <p className={styles.empty}>
                {compact ? accessoryDetails[locale].noPhotos : t.noPhotos}
              </p>
            )}
          </div>
        </ViewTransition>
        {gallery.product.length > 1 && (
          <div className={styles.thumbnails} ref={thumbnails}>
            {gallery.product.map((item, index) => (
              <button
                type="button"
                key={item.url}
                aria-label={imageName("product", index)}
                aria-pressed={index === photo}
                onClick={() => selectPhoto(item.url)}
              >
                <FittedPhoto src={item.url} alt="" whole />
              </button>
            ))}
          </div>
        )}
        {information}
      </div>
      {gallery.dimensions.length > 0 && (
        <section className={styles.dimensions} aria-label={t.dimensions}>
          <h2>{t.dimensions}</h2>
          <div className={styles.carousel}>
            {(!compact || gallery.dimensions.length > 1) && (
              <OfficePhotoArrow
                locale={locale}
                action={() => scrollDimensions(-1)}
              />
            )}
            <div className={styles.dimensionTrack} ref={dimensions}>
              {gallery.dimensions.map((item, index) => (
                <button
                  type="button"
                  key={item.url}
                  aria-label={imageName("dimensions", index)}
                  onClick={(event) =>
                    open("dimensions", index, event.currentTarget)
                  }
                >
                  {imageElement(item, imageName("dimensions", index))}
                </button>
              ))}
            </div>
            {(!compact || gallery.dimensions.length > 1) && (
              <OfficePhotoArrow
                next
                locale={locale}
                action={() => scrollDimensions(1)}
              />
            )}
          </div>
        </section>
      )}
      <dialog
        ref={dialog}
        className={styles.viewer}
        aria-label={t.view}
        onKeyDown={handleKeys}
        onClose={() => {
          setViewer(undefined);
          opener.current?.focus();
        }}
      >
        <div className={styles.viewerBar}>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label={t.close}
          >
            <X size={22} aria-hidden />
          </button>
          <div className={styles.zoom}>
            <button
              type="button"
              onClick={() => changeZoom(-0.5)}
              aria-label={t.zoomOut}
              disabled={zoom <= 1}
            >
              <Minus size={19} aria-hidden />
            </button>
            <output>{Math.round(zoom * 100)}%</output>
            <button
              type="button"
              onClick={() => changeZoom(0.5)}
              aria-label={t.zoomIn}
              disabled={zoom >= 3}
            >
              <Plus size={19} aria-hidden />
            </button>
          </div>
          {viewer && (
            <span className={styles.counter} aria-live="polite">
              {viewer.index + 1} / {gallery[viewer.group].length}
            </span>
          )}
        </div>
        {viewer && current && (
          <div className={styles.viewerBody}>
            <div
              ref={pan}
              className={styles.pan}
              aria-label={imageName(viewer.group, viewer.index)}
            >
              <div
                style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}
              >
                {imageElement(
                  current,
                  imageName(viewer.group, viewer.index),
                  true,
                )}
              </div>
            </div>
            {gallery[viewer.group].length > 1 && (
              <div className={styles.photoArrows}>
                <OfficePhotoArrow
                  locale={locale}
                  action={() => changeSlide(-1)}
                />
                <OfficePhotoArrow
                  next
                  locale={locale}
                  action={() => changeSlide(1)}
                />
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
