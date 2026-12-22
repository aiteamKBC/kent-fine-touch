import type { Kind } from "./page-loading";

// Grey placeholders shown while the next storefront page loads its data.
// Each one reuses the real page's layout classes, so the content arrives
// in the same places and nothing jumps.

const Bone = ({ className = "", style }: { className?: string; style?: React.CSSProperties }) => (
  <span className={`skeleton ${className}`} style={style} aria-hidden="true" />
);

function CardsGrid({ count }: { count: number }) {
  return (
    <div className="product-grid catalog-grid">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="product-card skeleton-card">
          <div className="product-visual skeleton-visual" />
          <div className="product-meta">
            <Bone className="skeleton-line" style={{ inlineSize: "85%" }} />
            <Bone className="skeleton-line" style={{ inlineSize: "55%" }} />
            <Bone className="skeleton-line skeleton-price" />
          </div>
        </div>
      ))}
    </div>
  );
}

function CatalogSkeleton() {
  return (
    <section className="container section catalog">
      <header className="catalog-hero">
        <Bone className="skeleton-line" style={{ inlineSize: 140 }} />
        <div className="catalog-heading">
          <Bone className="skeleton-title" />
          <Bone className="skeleton-line" style={{ inlineSize: "45%" }} />
        </div>
      </header>
      <div className="catalog-results">
        <div className="skeleton-chips">
          {Array.from({ length: 5 }, (_, i) => (
            <Bone key={i} className="skeleton-chip" />
          ))}
        </div>
        <Bone className="skeleton-field" />
        <CardsGrid count={8} />
      </div>
    </section>
  );
}

function ProductSkeleton() {
  return (
    <section className="container section">
      <Bone className="skeleton-line" style={{ inlineSize: 220 }} />
      <div className="detail-grid skeleton-detail">
        <div className="gallery">
          <div className="gallery-main skeleton-visual" />
          <div className="skeleton-thumbs">
            {Array.from({ length: 4 }, (_, i) => (
              <Bone key={i} className="skeleton-thumb" />
            ))}
          </div>
        </div>
        <div className="detail-copy">
          <Bone className="skeleton-line" style={{ inlineSize: 90 }} />
          <Bone className="skeleton-title" style={{ inlineSize: "80%" }} />
          <Bone className="skeleton-price-lg" />
          <Bone className="skeleton-line" />
          <Bone className="skeleton-line" />
          <Bone className="skeleton-line" style={{ inlineSize: "70%" }} />
          <Bone className="skeleton-button" />
        </div>
      </div>
    </section>
  );
}

function HomeSkeleton() {
  return (
    <>
      <div className="skeleton skeleton-hero" aria-hidden="true" />
      <section className="container section catalog">
        <div className="catalog-results">
          <Bone className="skeleton-title" style={{ inlineSize: 220 }} />
          <CardsGrid count={4} />
        </div>
      </section>
    </>
  );
}

function PageTextSkeleton() {
  return (
    <section className="container section skeleton-page">
      <Bone className="skeleton-line" style={{ inlineSize: 140 }} />
      <Bone className="skeleton-title" />
      {["100%", "95%", "88%", "100%", "60%"].map((w, i) => (
        <Bone key={i} className="skeleton-line" style={{ inlineSize: w }} />
      ))}
    </section>
  );
}

export function PageSkeleton({ kind }: { kind: Kind }) {
  return (
    <div className="page-skeleton" aria-busy="true">
      <p className="sr-only" role="status">
        جارٍ تحميل الصفحة…
      </p>
      {kind === "catalog" ? (
        <CatalogSkeleton />
      ) : kind === "product" ? (
        <ProductSkeleton />
      ) : kind === "home" ? (
        <HomeSkeleton />
      ) : (
        <PageTextSkeleton />
      )}
    </div>
  );
}
