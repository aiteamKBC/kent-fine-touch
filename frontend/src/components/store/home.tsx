import Link from "@/lib/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Gem,
  Images,
  Layers3,
  PenTool,
} from "lucide-react";
import { categoryLabels, type CardProduct, type Locale } from "@/lib/model";
import { homepageSections } from "@/lib/cms";
import { ProductCard } from "./product-card";
import { FittedPhoto } from "./card-photo";
import { ProductStrip } from "./product-strip";
import { HomeViewport } from "./home-viewport";
import { HomeReviews, type StoreReview } from "./home-reviews";
import videoStyles from "./home-video.module.css";
import { HomeVideoPlayer } from "./home-video-player";
import { storeCategories, type StoreCategory } from "./routing";
import { text } from "./text";
import { arabicCount } from "@/lib/localization/counts";

export type HomeData = {
  categories: Record<StoreCategory, { image: string | null; count: number }>;
  featured: CardProduct[];
  reviews?: StoreReview[];
  video?: {
    src: string;
    title: string;
    eyebrow?: string;
    subtitle?: string;
  } | null;
};

// Homepage copy from the approved design. Claims that are not currently
// verifiable (material quality, gifting, delivery promises) are deliberately
// not used; see documentation/IMPLEMENTATION_STATUS.md.
const copy = {
  ar: {
    eyebrow: "كنت فاين تاتش",
    title: "أناقة تكتمل على مكتبك",
    body: "أطقم مكتبية وإكسسوارات راقية تضيف لمسة من التميز والرقي إلى مساحة عملك.",
    shop: "تسوق الآن",
    explore: "اكتشف المجموعة",
    heroAlt: "طقم مكتب بني مع حامل اسم ذهبي وملحقات مكتبية",
    categories: {
      "office-sets": "مجموعة متكاملة لمكتب أكثر رقيًا",
      accessories: "تفاصيل راقية تصنع فرقًا كبيرًا",
      crystal: "قطع كريستالية تجمع بين الجمال والأناقة",
    },
    more: "عرض المزيد",
    storyEyebrow: "قصتنا",
    storyTitle: "كنت فاين تاتش .. حيث تلتقي الحرفية بالأناقة",
    storyBody:
      "نؤمن أن مساحة العمل امتداد لشخصيتك. تجمع كِنت فاين تاتش أطقم المكتب والإكسسوارات والكريستال في اختيارات تمنح يومك مزيدًا من الترتيب والأناقة.",
    storyLink: "اكتشف المزيد عنا",
    why: "لماذا نحن؟",
    videoLabel: "فيديو كنت فاين تاتش",
    reasons: [
      ["تصميم راقٍ", "تفاصيل مدروسة وأناقة معاصرة لمساحة عملك"],
      ["تفاصيل متناسقة", "أطقم كاملة وقطع فردية لتختار ما يناسب مكتبك"],
      ["اختيارات متنوعة", "خامات وألوان متاحة لكل منتج"],
      ["كل التفاصيل أمامك", "صور ومواصفات من كتالوج المنتجات الفعلي"],
    ],
  },
  en: {
    eyebrow: "Kent Fine Touch",
    title: "Elegance that completes your desk",
    body: "Refined desk sets and office accessories that add a distinctive touch to your workspace.",
    shop: "Shop now",
    explore: "Explore the collection",
    heroAlt: "Brown desk set with a gold nameplate and matching accessories",
    categories: {
      "office-sets": "A complete set for a more refined desk",
      accessories: "Refined details that make a real difference",
      crystal: "Crystal pieces that bring beauty and elegance together",
    },
    more: "View more",
    storyEyebrow: "Our story",
    storyTitle: "Kent Fine Touch, where craft meets elegance",
    storyBody:
      "Your workspace is an expression of who you are. Kent Fine Touch brings desk sets, accessories and crystal together in a considered collection for a more organized, elegant day.",
    storyLink: "Learn more about us",
    why: "Why Kent?",
    videoLabel: "Kent Fine Touch video",
    reasons: [
      [
        "Refined design",
        "Considered details and contemporary elegance for your workspace",
      ],
      [
        "A coordinated space",
        "Complete sets and individual pieces to suit your desk",
      ],
      [
        "Room for your style",
        "Materials and colors available for each product",
      ],
      ["Know your pieces", "Photography and details from our actual catalog"],
    ],
  },
} as const;
const reasonIcons = [Gem, PenTool, Layers3, Images];

// "قطعة قطعة.. تكتمل أناقة مكتبك": the words after ".." take the accent colour.
function VideoTitle({ text }: { text: string }) {
  const at = text.indexOf("..");
  if (at < 1 || at + 2 >= text.trim().length) return <>{text}</>;
  return (
    <>
      {text.slice(0, at + 2)}{" "}
      <span className={videoStyles.accent}>{text.slice(at + 2).trim()}</span>
    </>
  );
}

function SectionTitle({
  children,
  id,
}: {
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <h2 className="home-title" id={id}>
      <span>{children}</span>
    </h2>
  );
}

// Sections remain server-rendered inside the viewport-sizing wrapper.
export function Home({
  locale,
  categories,
  featured,
  reviews = [],
  video = null,
}: HomeData & { locale: Locale }) {
  const t = text[locale];
  const c = copy[locale];
  const base = `/${locale}`;
  // In RTL the "forward" arrow points left.
  const Forward = locale === "ar" ? ChevronLeft : ChevronRight;
  const renderSection = (section: (typeof homepageSections)[number]) => {
    if (section.type === "hero")
      return (
        <section
          className="home-hero"
          key="hero"
          aria-labelledby="home-hero-title"
        >
          <div className="hero-image home-hero-photo">
            <img
              src="/home/hero-office-set.webp"
              alt={c.heroAlt}
              width={2560}
              height={640}
              fetchPriority="high"
            />
          </div>
          <div className="container home-hero-grid">
            <div className="home-hero-copy">
              <span className="home-eyebrow">{c.eyebrow}</span>
              <h1 id="home-hero-title">{c.title}</h1>
              <p>{c.body}</p>
              <div className="home-hero-actions">
                <Link className="home-button primary" href={`${base}/products`}>
                  {c.shop}
                  <Forward size={18} aria-hidden="true" />
                </Link>
                <Link
                  className="home-button ghost"
                  href={`${base}/category/office-sets`}
                >
                  {c.explore}
                </Link>
              </div>
            </div>
          </div>
        </section>
      );
    if (section.type === "categories")
      return (
        <section
          className="home-section container"
          key="categories"
          aria-labelledby="home-categories"
        >
          <SectionTitle id="home-categories">{t.category}</SectionTitle>
          <div className="home-category-grid">
            {storeCategories.map((key) => {
              const info = categories[key];
              return (
                <Link
                  href={`${base}/category/${key}`}
                  className="home-category-card"
                  key={key}
                >
                  <div className="home-category-text">
                    <h3>{categoryLabels[key][locale]}</h3>
                    <p>{c.categories[key]}</p>
                    <span className="home-link">
                      {c.shop}
                      <Forward size={15} aria-hidden="true" />
                    </span>
                  </div>
                  <div className="home-category-image">
                    {info.image ? (
                      <FittedPhoto src={info.image} alt="" blend />
                    ) : (
                      <Layers3 size={44} aria-hidden="true" />
                    )}
                  </div>
                  <span className="sr-only">
                    {locale === "ar"
                      ? arabicCount(info.count, "product")
                      : `${info.count} ${t.count}`}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      );
    if (section.type === "products")
      return (
        <section
          className="home-section container"
          key="products"
          aria-labelledby="home-products"
        >
          <SectionTitle id="home-products">
            {categoryLabels["office-sets"][locale]}
          </SectionTitle>
          <ProductStrip
            locale={locale}
            label={categoryLabels["office-sets"][locale]}
          >
            {featured.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                locale={locale}
                addLabel={locale === "ar" ? "أضف إلى السلة" : t.add}
              />
            ))}
            {/* Last item of the strip: opens the full office-sets page. */}
            <Link className="strip-more" href={`${base}/category/office-sets`}>
              <span className="strip-more-icon">
                <Forward size={26} aria-hidden="true" />
              </span>
              {c.more}
            </Link>
          </ProductStrip>
          <div className="home-more">
            <Link
              className="home-button outline"
              href={`${base}/category/office-sets`}
            >
              {c.more}
              <Forward size={18} aria-hidden="true" />
            </Link>
          </div>
        </section>
      );
    if (section.type === "story")
      return (
        <section
          className="home-story"
          key="story"
          aria-labelledby="home-story"
        >
          <div className="home-story-copy" data-brand-watermarks="story">
            <span className="home-eyebrow small">{c.storyEyebrow}</span>
            <h2 id="home-story">{c.storyTitle}</h2>
            <p>{c.storyBody}</p>
            <Link className="home-button outline" href={`${base}/about`}>
              {c.storyLink}
              <Forward size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className="home-story-visual" aria-hidden="true">
            <img src="/brand/logo-light.png" alt="" />
          </div>
        </section>
      );
    if (section.type === "video")
      return video ? (
        <section
          id="home-video"
          key="video"
          className={`home-section container ${videoStyles.section}`}
          aria-labelledby={video.title ? "home-video-title" : undefined}
          aria-label={video.title ? undefined : c.videoLabel}
        >
          {(video.eyebrow || video.title || video.subtitle) && (
            <header className={videoStyles.head}>
              {video.eyebrow && (
                <span className={videoStyles.eyebrow}>{video.eyebrow}</span>
              )}
              {video.title && (
                <h2 id="home-video-title" className={videoStyles.title}>
                  <VideoTitle text={video.title} />
                </h2>
              )}
              {video.subtitle && (
                <p className={videoStyles.subtitle}>{video.subtitle}</p>
              )}
            </header>
          )}
          <HomeVideoPlayer
            src={video.src}
            label={video.title || c.videoLabel}
            locale={locale}
          />
        </section>
      ) : null;
    if (section.type === "reviews")
      return reviews.length ? (
        <HomeReviews key="reviews" locale={locale} reviews={reviews} />
      ) : null;
    if (section.type === "why")
      return (
        <section
          className="home-section container home-why"
          key="why"
          aria-labelledby="home-why"
        >
          <SectionTitle id="home-why">{c.why}</SectionTitle>
          <ul className="home-why-grid">
            {c.reasons.map(([title, body], i) => {
              const Icon = reasonIcons[i];
              return (
                <li key={title}>
                  <span className="home-why-icon" aria-hidden="true">
                    <Icon size={26} strokeWidth={1.6} />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      );
    return null;
  };
  // Consecutive ivory sections own ONE pair together, even if CMS order or
  // visibility changes. Hero photography and the story split the surfaces.
  const areas: {
    ivory: boolean;
    sections: (typeof homepageSections)[number][];
  }[] = [];
  for (const section of homepageSections.filter((item) => item.enabled)) {
    const ivory = section.type !== "hero" && section.type !== "story";
    const previous = areas.at(-1);
    if (ivory && previous?.ivory) previous.sections.push(section);
    else areas.push({ ivory, sections: [section] });
  }
  return (
    <HomeViewport>
      {areas.map((area) =>
        area.ivory ? (
          <div key={area.sections[0].type} data-brand-watermarks="home-ivory">
            {area.sections.map(renderSection)}
          </div>
        ) : (
          area.sections.map(renderSection)
        ),
      )}
    </HomeViewport>
  );
}
