"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Heart,
  ShoppingBag,
  Search,
  Menu,
  X,
  UserRound,
  Minus,
  Plus,
  Check,
  Package,
  Layers3,
  Sun,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  available,
  categoryLabels,
  localized,
  maxQuantity,
  money,
  type Locale,
  type PublicProduct,
} from "@/lib/model";
import { homepageSections } from "@/lib/cms";
import { clearInvalid, localizedInvalid } from "@/lib/form-validation";
type CartLine = {
  key: string;
  productId: string;
  variantId: string;
  quantity: number;
  personalization: Record<string, string>;
};
type Props = { locale: Locale; path: string[]; products: PublicProduct[] };
const text = {
  ar: {
    home: "الرئيسية",
    products: "المنتجات",
    sets: "أطقم المكتب",
    accessories: "إكسسوارات المكتب",
    crystal: "ستاندات كريستال",
    story: "حكاية كِنت",
    search: "ابحث عن لمستك المميزة",
    cart: "حقيبة التسوق",
    wishlist: "المفضلة",
    account: "حسابي",
    shop: "اكتشف المنتجات",
    all: "عرض كل المنتجات",
    category: "تسوّق حسب الفئة",
    categoryIntro: "تفاصيل متناسقة. مساحة تعكس شخصيتك.",
    selection: "تفاصيل تصنع الفارق",
    selectionIntro: "أطقم وإكسسوارات تختارها لمساحتك، كل يوم.",
    from: "يبدأ من",
    add: "أضف إلى الحقيبة",
    out: "نفد المخزون",
    review: "غير متاح للشراء",
    stock: "متوفر",
    details: "تفاصيل المنتج",
    quantity: "الكمية",
    options: "الخيارات",
    empty: "لا توجد منتجات هنا بعد",
    continue: "متابعة التسوق",
    remove: "إزالة",
    total: "المجموع",
    checkout: "إتمام الطلب",
    local: "معاينة محلية — إتمام الشراء والدفع غير متاحين بعد.",
    added: "تمت الإضافة إلى الحقيبة",
    saved: "تم تحديث المفضلة",
    filter: "تصفية المنتجات",
    allCategories: "كل الفئات",
    allMaterials: "كل الخامات",
    allColors: "كل الألوان",
    sort: "الترتيب",
    default: "الافتراضي",
    low: "السعر: من الأقل",
    high: "السعر: من الأعلى",
    count: "منتج",
    noResults: "لم نعثر على منتجات مطابقة. جرّب تغيير البحث أو الفلاتر.",
    why: "لماذا كِنت؟",
    more: "عن كِنت",
    related: "من نفس الفئة",
    name: "الاسم",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    send: "إرسال",
    preview: "واجهة تجريبية",
    required: "يرجى استكمال الحقول المطلوبة بشكل صحيح.",
    custom: "إضافة لمستك",
    customName: "الاسم للنقش",
    customText: "نص مخصص",
    instructions: "تعليمات خاصة",
    logo: "شعار الشركة",
    charge: "رسوم التخصيص",
    clear: "مسح الفلاتر",
    availability: "التوفر",
    availableOnly: "المتاح للشراء فقط",
  },
  en: {
    home: "Home",
    products: "Products",
    sets: "Office Sets",
    accessories: "Office Accessories",
    crystal: "Crystal Stands",
    story: "Our Story",
    search: "Find your finishing touch",
    cart: "Shopping Bag",
    wishlist: "Wishlist",
    account: "My Account",
    shop: "Explore the collection",
    all: "View all products",
    category: "Shop by category",
    categoryIntro: "Considered details. A space that feels like you.",
    selection: "Details that make a difference",
    selectionIntro: "Desk sets and accessories chosen for your everyday space.",
    from: "From",
    add: "Add to bag",
    out: "Out of stock",
    review: "Unavailable to purchase",
    stock: "Available",
    details: "Product details",
    quantity: "Quantity",
    options: "Options",
    empty: "Nothing here yet",
    continue: "Continue shopping",
    remove: "Remove",
    total: "Subtotal",
    checkout: "Proceed to checkout",
    local: "Local preview — checkout and payments are not connected yet.",
    added: "Added to your bag",
    saved: "Wishlist updated",
    filter: "Filter products",
    allCategories: "All categories",
    allMaterials: "All materials",
    allColors: "All colors",
    sort: "Sort",
    default: "Default",
    low: "Price: low to high",
    high: "Price: high to low",
    count: "products",
    noResults: "No matching products. Try another search or filter.",
    why: "Why Kent?",
    more: "About Kent",
    related: "In the same category",
    name: "Name",
    email: "Email address",
    password: "Password",
    send: "Submit",
    preview: "Layout preview",
    required: "Please complete the required fields correctly.",
    custom: "Make it personal",
    customName: "Engraved name",
    customText: "Custom text",
    instructions: "Special instructions",
    logo: "Company logo",
    charge: "Customization charge",
    clear: "Clear filters",
    availability: "Availability",
    availableOnly: "Available to purchase only",
  },
};
export default function Store({ locale, path, products }: Props) {
  const t = text[locale];
  const router = useRouter();
  const base = `/${locale}`;
  const page = path[0] || "home";
  const [cart, setCart] = useState<CartLine[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(page === "category" ? path[1] : "");
  const [material, setMaterial] = useState("");
  const [color, setColor] = useState("");
  const [sort, setSort] = useState("");
  const [stockOnly, setStockOnly] = useState(false);
  useEffect(() => {
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = locale;
    document.cookie = `kent-locale=${locale}; path=/; max-age=31536000; SameSite=Lax`;
  }, [locale]);
  useEffect(() => {
    queueMicrotask(() => {
      try {
        setCart(JSON.parse(localStorage.getItem("kent-cart") || "[]"));
        setWishlist(JSON.parse(localStorage.getItem("kent-wishlist") || "[]"));
      } catch {}
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem("kent-cart", JSON.stringify(cart));
        localStorage.setItem("kent-wishlist", JSON.stringify(wishlist));
      } catch {
        queueMicrotask(() =>
          setToast(
            locale === "ar"
              ? "تعذر الحفظ في المتصفح. قد تكون مساحة التخزين ممتلئة."
              : "Browser storage could not be updated. Storage may be full.",
          ),
        );
      }
    }
  }, [cart, wishlist, ready, locale]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(timer);
  }, [toast]);
  const name = (p: PublicProduct) => localized(p.title, locale);
  const price = (p: PublicProduct) =>
    Math.min(...p.variants.filter((v) => v.price > 0).map((v) => v.price));
  function saveWish(id: string) {
    setWishlist((w) =>
      w.includes(id) ? w.filter((x) => x !== id) : [...w, id],
    );
    setToast(t.saved);
  }
  function add(
    p: PublicProduct,
    variantId: string,
    quantity: number,
    personalization: Record<string, string> = {},
  ) {
    const v = p.variants.find((v) => v.id === variantId);
    if (!v || !available(v)) return;
    const key = JSON.stringify([
      p.id,
      v.id,
      Object.entries(personalization).sort(),
    ]);
    setCart((lines) => {
      const old = lines.find((l) => l.key === key);
      const next = Math.min(maxQuantity(v), (old?.quantity || 0) + quantity);
      return old
        ? lines.map((l) => (l.key === key ? { ...l, quantity: next } : l))
        : [
            ...lines,
            {
              key,
              productId: p.id,
              variantId: v.id,
              quantity: next,
              personalization,
            },
          ];
    });
    setToast(t.added);
  }
  const img = (p?: PublicProduct) => p?.images[0]?.url;
  const primaryCategories = ["office-sets", "accessories", "crystal"] as const;
  function productCard(p: PublicProduct) {
    const v = p.variants.find(available);
    return (
      <article className="product-card" key={p.id}>
        <div className="product-visual">
          <Link href={`${base}/product/${p.handle}`} aria-label={name(p)}>
            {img(p) ? (
              <img
                src={img(p)}
                alt={p.images[0].alt || name(p)}
                loading="lazy"
              />
            ) : (
              <div className="image-placeholder">
                <Package size={40} />
              </div>
            )}
          </Link>
          <button
            className={`wish-button ${wishlist.includes(p.id) ? "selected" : ""}`}
            onClick={() => saveWish(p.id)}
            aria-label={t.wishlist}
            aria-pressed={wishlist.includes(p.id)}
          >
            <Heart
              size={19}
              fill={wishlist.includes(p.id) ? "currentColor" : "none"}
            />
          </button>
          {!p.variants.some(available) && (
            <span className="stock-badge">
              {p.variants.every((v) => v.price <= 0 || v.incomplete)
                ? t.review
                : t.out}
            </span>
          )}
        </div>
        <div className="product-meta">
          <span className="eyebrow">{categoryLabels[p.category][locale]}</span>
          <h3>
            <Link href={`${base}/product/${p.handle}`}>{name(p)}</Link>
          </h3>
          <div className="product-bottom">
            <span className="price">
              {Number.isFinite(price(p)) ? money(price(p), locale) : t.review}
            </span>
            <button
              className="bag-button"
              aria-label={t.add}
              onClick={() =>
                p.variants.length === 1 && v
                  ? add(p, v.id, 1)
                  : router.push(`${base}/product/${p.handle}`)
              }
              disabled={!p.variants.some(available)}
            >
              <Plus size={20} />
            </button>
          </div>
        </div>
      </article>
    );
  }
  const filtered = products
    .filter(
      (p) =>
        (!category || p.category === category) &&
        (!query ||
          `${p.title.ar} ${p.title.en} ${Object.values(p.attributes).join(" ")}`
            .toLocaleLowerCase()
            .includes(query.toLocaleLowerCase())) &&
        (!material || p.attributes.Material?.includes(material)) &&
        (!color || p.attributes.Color?.includes(color)) &&
        (!stockOnly || p.variants.some(available)),
    )
    .sort((a, b) =>
      sort === "low"
        ? price(a) - price(b)
        : sort === "high"
          ? price(b) - price(a)
          : 0,
    );
  const nav = (
    <>
      <Link href={`${base}/products`}>{t.products}</Link>
      <Link href={`${base}/category/office-sets`}>{t.sets}</Link>
      <Link href={`${base}/category/accessories`}>{t.accessories}</Link>
      <Link href={`${base}/category/crystal`}>{t.crystal}</Link>
      <Link href={`${base}/about`}>{t.story}</Link>
    </>
  );
  const total = cart.reduce((sum, l) => {
    const p = products.find((p) => p.id === l.productId);
    const v = p?.variants.find((v) => v.id === l.variantId);
    return (
      sum +
      (p && v
        ? (v.price +
            (Object.values(l.personalization).some(Boolean)
              ? p.customization.charge
              : 0)) *
          l.quantity
        : 0)
    );
  }, 0);
  const validCart =
    cart.length > 0 &&
    cart.every((l) => {
      const v = products
        .find((p) => p.id === l.productId)
        ?.variants.find((v) => v.id === l.variantId);
      return !!v && available(v) && l.quantity <= maxQuantity(v);
    });
  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"} lang={locale}>
      <a href="#main" className="skip-link">
        {locale === "ar" ? "انتقل إلى المحتوى" : "Skip to content"}
      </a>
      <div className="announcement">
        <span>
          {locale === "ar"
            ? "كِنت فاين تاتش · تفاصيل تليق بمساحتك"
            : "KENT FINE TOUCH · A considered space, a personal touch"}
        </span>
        <Link href="/admin">
          {locale === "ar" ? "الإدارة المحلية" : "Local administration"}
        </Link>
      </div>
      <header className="site-header">
        <div className="header-main container">
          <button
            className="icon-button mobile-menu"
            onClick={() => setMenu(!menu)}
            aria-label={locale === "ar" ? "???????" : "Menu"}
            aria-expanded={menu}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <Link href={base} className="brand" aria-label="Kent Fine Touch">
            <img src="/brand/logo-dark.png" alt="Kent Fine Touch" />
          </Link>
          <nav className="desktop-nav" aria-label={t.home}>
            {nav}
          </nav>
          <div className="header-actions">
            <Link
              href={`${base}/search`}
              className="icon-button"
              aria-label={t.search}
            >
              <Search size={21} />
            </Link>
            <Link
              href={`${base}/account`}
              className="icon-button account-link"
              aria-label={t.account}
            >
              <UserRound size={21} />
            </Link>
            <Link
              href={`${base}/wishlist`}
              className="icon-button"
              aria-label={t.wishlist}
            >
              <Heart size={21} />
              {ready && wishlist.length > 0 && (
                <span className="counter">{wishlist.length}</span>
              )}
            </Link>
            <Link
              href={`${base}/cart`}
              className="icon-button"
              aria-label={t.cart}
            >
              <ShoppingBag size={21} />
              {ready && cart.length > 0 && (
                <span className="counter">
                  {cart.reduce((s, l) => s + l.quantity, 0)}
                </span>
              )}
            </Link>
            <Link
              className="language"
              href={`/${locale === "ar" ? "en" : "ar"}/${path.join("/")}`}
            >
              {locale === "ar" ? "EN" : "عربي"}
            </Link>
          </div>
        </div>
        {menu && <nav className="mobile-nav container">{nav}</nav>}
      </header>
      <main id="main">
        {page === "home" &&
          homepageSections
            .filter((s) => s.enabled)
            .map((section) => {
              if (section.type === "hero")
                return (
                  <section className="hero" key="hero">
                    <div className="container hero-grid">
                      <div className="hero-copy">
                        <span className="eyebrow orange">KENT FINE TOUCH</span>
                        <h1>
                          {locale === "ar" ? (
                            <>
                              لمسة تليق
                              <br />
                              بـ<span>مكتبك.</span>
                            </>
                          ) : (
                            <>
                              A fine touch.
                              <br />A space of <span>your own.</span>
                            </>
                          )}
                        </h1>
                        <p>
                          {locale === "ar"
                            ? "أطقم مكتب وإكسسوارات بتفاصيل مدروسة. اختر ما يعبّر عنك، واجعل لكل تفصيلة مكانها."
                            : "Thoughtful desk sets and office accessories. Choose the pieces that express your style and give every detail its place."}
                        </p>
                        <Link className="button" href={`${base}/products`}>
                          {t.shop}
                        </Link>
                        <div className="hero-caption">
                          <span />
                          {locale === "ar"
                            ? "أطقم مكتب · إكسسوارات · كريستال"
                            : "DESK SETS · ACCESSORIES · CRYSTAL"}
                        </div>
                      </div>
                      <div className="hero-image">
                        {img(products[0]) && (
                          <img
                            src={img(products[0])}
                            alt={name(products[0])}
                            fetchPriority="high"
                          />
                        )}
                        <div className="hero-label">
                          <span>Kent Fine Touch</span>
                          <small>
                            {locale === "ar"
                              ? "تفاصيل متناسقة، كل يوم"
                              : "Considered details, every day"}
                          </small>
                        </div>
                      </div>
                    </div>
                  </section>
                );
              if (section.type === "categories")
                return (
                  <section className="section container" key="categories">
                    <div className="section-heading">
                      <div>
                        <span className="eyebrow">
                          {locale === "ar"
                            ? "لكل تفصيلة مكان"
                            : "A PLACE FOR EVERY DETAIL"}
                        </span>
                        <h2>{t.category}</h2>
                      </div>
                      <p>{t.categoryIntro}</p>
                    </div>
                    <div className="category-grid">
                      {primaryCategories.map((c) => {
                        const p = products.find((p) => p.category === c);
                        return (
                          <Link
                            href={`${base}/category/${c}`}
                            className="category-card"
                            key={c}
                          >
                            <div>
                              {img(p) ? (
                                <img
                                  src={img(p)}
                                  alt={categoryLabels[c][locale]}
                                  loading="lazy"
                                />
                              ) : (
                                <Layers3 size={50} />
                              )}
                            </div>
                            <h3>{categoryLabels[c][locale]}</h3>
                            <span>
                              {products.filter((p) => p.category === c).length}{" "}
                              {t.count}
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
                    className="section collection-section"
                    key="products"
                  >
                    <div className="container">
                      <div className="section-heading">
                        <div>
                          <span className="eyebrow orange">
                            {locale === "ar"
                              ? "مساحتك، على ذوقك"
                              : "MAKE IT YOUR SPACE"}
                          </span>
                          <h2>{t.selection}</h2>
                          <p>{t.selectionIntro}</p>
                        </div>
                        <Link className="text-link" href={`${base}/products`}>
                          {t.all}
                        </Link>
                      </div>
                      <div className="product-grid">
                        {products.slice(0, 8).map(productCard)}
                      </div>
                    </div>
                  </section>
                );
              if (section.type === "story")
                return (
                  <section
                    className="story-section container section"
                    key="story"
                  >
                    <div className="story-image">
                      {img(
                        products.find((p) => p.category === "office-sets"),
                      ) && (
                        <img
                          src={img(
                            products.find((p) => p.category === "office-sets"),
                          )}
                          alt={t.sets}
                          loading="lazy"
                        />
                      )}
                    </div>
                    <div className="story-copy">
                      <span className="eyebrow orange">{t.story}</span>
                      <h2>
                        {locale === "ar"
                          ? "للتفاصيل الصغيرة،\nأثر يدوم."
                          : "Small details.\nA lasting impression."}
                      </h2>
                      <p>
                        {locale === "ar"
                          ? "نؤمن أن مساحة العمل امتداد لشخصيتك. تجمع كِنت فاين تاتش أطقم المكتب والإكسسوارات والكريستال في اختيارات تمنح يومك مزيدًا من الترتيب والأناقة."
                          : "Your workspace is an expression of who you are. Kent Fine Touch brings desk sets, accessories and crystal together in a considered collection for a more organized, elegant day."}
                      </p>
                      <Link className="text-link" href={`${base}/about`}>
                        {t.more}
                      </Link>
                    </div>
                  </section>
                );
              if (section.type === "why")
                return (
                  <section className="why-section" key="why">
                    <div className="container">
                      <h2>{t.why}</h2>
                      <div className="why-grid">
                        {[
                          {
                            icon: <Layers3 />,
                            ar: "تفاصيل متناسقة",
                            en: "A coordinated space",
                            descAr: "أطقم وقطع فردية لتختار ما يناسب مكتبك.",
                            descEn:
                              "Desk sets and individual pieces to suit your workspace.",
                          },
                          {
                            icon: <Sun />,
                            ar: "اختيارات متنوعة",
                            en: "Room for your style",
                            descAr: "تصفّح الخامات والألوان المتاحة لكل منتج.",
                            descEn:
                              "Explore the materials and colors available for each product.",
                          },
                          {
                            icon: <Package />,
                            ar: "كل التفاصيل أمامك",
                            en: "Know your pieces",
                            descAr: "صور ومواصفات من كتالوج المنتجات الفعلي.",
                            descEn:
                              "Photography and details from our actual product catalog.",
                          },
                        ].map((x) => (
                          <div key={x.en}>
                            {x.icon}
                            <h3>{locale === "ar" ? x.ar : x.en}</h3>
                            <p>{locale === "ar" ? x.descAr : x.descEn}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                );
              return null;
            })}
        {["products", "category", "search"].includes(page) && (
          <section className="container section catalog">
            <div className="breadcrumb">
              <Link href={base}>{t.home}</Link>
              <span>/</span>
              <span>
                {page === "search"
                  ? t.search
                  : category
                    ? categoryLabels[category as keyof typeof categoryLabels][
                        locale
                      ]
                    : t.products}
              </span>
            </div>
            <div className="catalog-heading">
              <span className="eyebrow orange">KENT COLLECTION</span>
              <h1>
                {page === "search"
                  ? t.search
                  : category
                    ? categoryLabels[category as keyof typeof categoryLabels][
                        locale
                      ]
                    : t.products}
              </h1>
              <p>{t.selectionIntro}</p>
            </div>
            <form
              className="search-field"
              onSubmit={(e) => e.preventDefault()}
              role="search"
            >
              <Search size={20} />
              <input
                aria-label={t.search}
                placeholder={t.search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t.clear}
                >
                  <X size={18} />
                </button>
              )}
            </form>
            <div className="catalog-layout">
              <aside className="filters">
                <h3>
                  <SlidersHorizontal size={18} />
                  {t.filter}
                </h3>
                <label>
                  {t.category}
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="">{t.allCategories}</option>
                    {Object.entries(categoryLabels).map(([key, value]) => (
                      <option key={key} value={key}>
                        {value[locale]}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {locale === "ar" ? "الخامة" : "Material"}
                  <select
                    value={material}
                    onChange={(e) => setMaterial(e.target.value)}
                  >
                    <option value="">{t.allMaterials}</option>
                    {[
                      ...new Set(
                        products.flatMap(
                          (p) =>
                            p.attributes.Material?.split(";").map((x) =>
                              x.trim(),
                            ) || [],
                        ),
                      ),
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {locale === "ar" ? "اللون" : "Color"}
                  <select
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                  >
                    <option value="">{t.allColors}</option>
                    {[
                      ...new Set(
                        products.flatMap(
                          (p) =>
                            p.attributes.Color?.split(";").map((x) =>
                              x.trim(),
                            ) || [],
                        ),
                      ),
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={stockOnly}
                    onChange={(e) => setStockOnly(e.target.checked)}
                  />
                  {t.availableOnly}
                </label>
                <button
                  className="text-link"
                  onClick={() => {
                    setCategory("");
                    setColor("");
                    setMaterial("");
                    setQuery("");
                    setStockOnly(false);
                  }}
                >
                  {t.clear}
                </button>
              </aside>
              <div>
                <div className="results-bar">
                  <span>
                    {filtered.length} {t.count}
                  </span>
                  <label className="sr-only" htmlFor="sort">
                    {t.sort}
                  </label>
                  <select
                    id="sort"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="">{t.sort}</option>
                    <option value="low">{t.low}</option>
                    <option value="high">{t.high}</option>
                  </select>
                </div>
                {filtered.length ? (
                  <div className="product-grid catalog-grid">
                    {filtered.map(productCard)}
                  </div>
                ) : (
                  <div className="empty-state">
                    <Search size={40} />
                    <p>{t.noResults}</p>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}
        {page === "product" &&
          (() => {
            const p = products.find(
              (p) => p.handle === decodeURIComponent(path[1]),
            );
            return p ? (
              <>
                <ProductDetails
                  key={p.id}
                  product={p}
                  locale={locale}
                  add={add}
                  wish={() => saveWish(p.id)}
                  wished={wishlist.includes(p.id)}
                />
                {p.category !== "review" && (
                  <section className="container section">
                    <div className="section-heading">
                      <h2>{t.related}</h2>
                    </div>
                    <div className="product-grid">
                      {products
                        .filter(
                          (x) => x.category === p.category && x.id !== p.id,
                        )
                        .slice(0, 4)
                        .map(productCard)}
                    </div>
                  </section>
                )}
              </>
            ) : null;
          })()}
        {page === "wishlist" && (
          <section className="container section">
            <h1>{t.wishlist}</h1>
            {products.some((p) => wishlist.includes(p.id)) ? (
              <div className="product-grid">
                {products
                  .filter((p) => wishlist.includes(p.id))
                  .map(productCard)}
              </div>
            ) : (
              <Empty
                icon={<Heart size={44} />}
                title={t.empty}
                href={`${base}/products`}
                label={t.continue}
              />
            )}
          </section>
        )}
        {page === "cart" && (
          <section className="container section">
            <h1>{t.cart}</h1>
            {ready && cart.length ? (
              <div className="cart-layout">
                <div>
                  {cart.map((line) => {
                    const p = products.find((p) => p.id === line.productId);
                    const v = p?.variants.find((v) => v.id === line.variantId);
                    return (
                      <article className="cart-line" key={line.key}>
                        {p && img(p) && <img src={img(p)} alt={name(p)} />}
                        <div>
                          <h3>
                            {p ? (
                              <Link href={`${base}/product/${p.handle}`}>
                                {name(p)}
                              </Link>
                            ) : locale === "ar" ? (
                              "المنتج لم يعد متاحًا"
                            ) : (
                              "Product no longer available"
                            )}
                          </h3>
                          <p>
                            {v?.options
                              .filter((o) => o.value !== "Default Title")
                              .map((o) => `${o.name}: ${o.value}`)
                              .join(" · ")}
                          </p>
                          {Object.entries(line.personalization)
                            .filter(([, v]) => v)
                            .map(([k, value]) => (
                              <p className="personalization-value" key={k}>
                                {k === "logo" ? t.logo : value}
                              </p>
                            ))}
                          {v && (
                            <p>
                              {money(
                                v.price +
                                  (Object.values(line.personalization).some(
                                    Boolean,
                                  )
                                    ? p!.customization.charge
                                    : 0),
                                locale,
                              )}
                            </p>
                          )}
                          {(!v ||
                            !available(v) ||
                            line.quantity > maxQuantity(v)) && (
                            <p className="error">{t.review}</p>
                          )}
                          <div className="quantity-control">
                            <button
                              aria-label="−"
                              onClick={() =>
                                setCart(
                                  cart.map((l) =>
                                    l.key === line.key
                                      ? {
                                          ...l,
                                          quantity: Math.max(1, l.quantity - 1),
                                        }
                                      : l,
                                  ),
                                )
                              }
                            >
                              <Minus size={15} />
                            </button>
                            <span>{line.quantity}</span>
                            <button
                              aria-label="+"
                              disabled={!v || line.quantity >= maxQuantity(v)}
                              onClick={() =>
                                setCart(
                                  cart.map((l) =>
                                    l.key === line.key
                                      ? { ...l, quantity: l.quantity + 1 }
                                      : l,
                                  ),
                                )
                              }
                            >
                              <Plus size={15} />
                            </button>
                          </div>
                        </div>
                        <button
                          className="icon-button"
                          aria-label={t.remove}
                          onClick={() =>
                            setCart(cart.filter((l) => l.key !== line.key))
                          }
                        >
                          <Trash2 size={19} />
                        </button>
                      </article>
                    );
                  })}
                </div>
                <aside className="summary">
                  <h2>{locale === "ar" ? "ملخص الحقيبة" : "Bag summary"}</h2>
                  <div>
                    <span>{t.total}</span>
                    <strong>{money(total, locale)}</strong>
                  </div>
                  <p>
                    {locale === "ar"
                      ? "الشحن وأي رسوم إضافية لم تُحسب بعد."
                      : "Shipping and any additional fees have not been calculated."}
                  </p>
                  <Link
                    aria-disabled={!validCart}
                    className={`button ${!validCart ? "disabled" : ""}`}
                    href={validCart ? `${base}/checkout` : "#"}
                  >
                    {t.checkout}
                  </Link>
                  <small>{t.local}</small>
                </aside>
              </div>
            ) : (
              <Empty
                icon={<ShoppingBag size={44} />}
                title={t.empty}
                href={`${base}/products`}
                label={t.continue}
              />
            )}
          </section>
        )}
        {![
          "home",
          "products",
          "category",
          "search",
          "product",
          "wishlist",
          "cart",
        ].includes(page) && <SupportingPage locale={locale} path={path} />}
      </main>
      <footer className="site-footer">
        <div className="container footer-grid">
          <div>
            <Link href={base} className="brand footer-brand">
              <img src="/brand/logo-light.png" alt="Kent Fine Touch" />
            </Link>
            <p>
              {locale === "ar"
                ? "لمسة من الأناقة. مساحة تشبهك."
                : "A touch of elegance. A space that feels like you."}
            </p>
          </div>
          <div>
            <h3>{locale === "ar" ? "اكتشف كِنت" : "Explore Kent"}</h3>
            {nav}
          </div>
          <div>
            <h3>{locale === "ar" ? "نحن هنا لمساعدتك" : "Here to help"}</h3>
            {["contact", "faq", "tracking", "returns"].map((p, i) => (
              <Link key={p} href={`${base}/${p}`}>
                {
                  (locale === "ar"
                    ? [
                        "تواصل معنا",
                        "أسئلة شائعة",
                        "تتبع الطلب",
                        "الاستبدال والاسترجاع",
                      ]
                    : [
                        "Contact",
                        "FAQ",
                        "Track an order",
                        "Returns & exchanges",
                      ])[i]
                }
              </Link>
            ))}
          </div>
          <div>
            <h3>{locale === "ar" ? "معلومات المتجر" : "Store information"}</h3>
            {["privacy", "terms", "shipping", "returns"].map((p, i) => (
              <Link key={p} href={`${base}/policies/${p}`}>
                {
                  (locale === "ar"
                    ? [
                        "الخصوصية",
                        "الشروط والأحكام",
                        "الشحن والتوصيل",
                        "سياسة الاسترجاع",
                      ]
                    : [
                        "Privacy",
                        "Terms & conditions",
                        "Shipping",
                        "Returns policy",
                      ])[i]
                }
              </Link>
            ))}
            <Link href="/admin">
              {locale === "ar" ? "إدارة المنتجات" : "Product administration"}
            </Link>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} Kent Fine Touch</span>
          <span>{locale === "ar" ? "مصر · الجنيه المصري" : "Egypt · EGP"}</span>
          <span>{locale === "ar" ? "معاينة محلية" : "Local preview"}</span>
        </div>
      </footer>
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
    </div>
  );
}
function Empty({
  icon,
  title,
  href,
  label,
}: {
  icon: React.ReactNode;
  title: string;
  href: string;
  label: string;
}) {
  return (
    <div className="empty-state">
      {icon}
      <h2>{title}</h2>
      <Link className="button" href={href}>
        {label}
      </Link>
    </div>
  );
}
function ProductDetails({
  product: p,
  locale,
  add,
  wish,
  wished,
}: {
  product: PublicProduct;
  locale: Locale;
  add: (
    p: PublicProduct,
    id: string,
    q: number,
    custom: Record<string, string>,
  ) => void;
  wish: () => void;
  wished: boolean;
}) {
  const t = text[locale];
  const [variantId, setVariant] = useState(p.variants[0]?.id);
  const v = p.variants.find((v) => v.id === variantId) || p.variants[0];
  const [photo, setPhoto] = useState(p.images[0]?.url);
  const [quantity, setQuantity] = useState(1);
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  return (
    <section className="container section">
      <div className="breadcrumb">
        <Link href={`/${locale}/products`}>{t.products}</Link>
        <span>/</span>
        <span>{localized(p.title, locale)}</span>
      </div>
      <div className="detail-grid">
        <div className="gallery">
          <div className="gallery-main">
            {photo ? (
              <img
                src={photo}
                alt={
                  p.images.find((i) => i.url === photo)?.alt ||
                  localized(p.title, locale)
                }
              />
            ) : (
              <Package size={60} />
            )}
          </div>
          <div className="thumbnails">
            {p.images.map((i, index) => (
              <button
                className={i.url === photo ? "selected" : ""}
                key={i.url}
                onClick={() => setPhoto(i.url)}
                aria-label={`${t.details} ${index + 1}`}
              >
                <img
                  src={i.url}
                  alt={i.alt || `${localized(p.title, locale)} ${index + 1}`}
                  loading="lazy"
                />
              </button>
            ))}
          </div>
        </div>
        <div className="detail-copy">
          <span className="eyebrow orange">
            {categoryLabels[p.category][locale]}
          </span>
          <h1>{localized(p.title, locale)}</h1>
          <p className="detail-price">
            {v?.price > 0
              ? money(
                  v.price +
                    (Object.values(custom).some(Boolean)
                      ? p.customization.charge
                      : 0),
                  locale,
                )
              : t.review}
          </p>
          <span
            className={`stock-status ${v && available(v) ? "in-stock" : ""}`}
          >
            {v && available(v)
              ? t.stock
              : v?.price <= 0 || v?.incomplete
                ? t.review
                : t.out}
          </span>
          {p.variants.length > 1 && (
            <label>
              {t.options}
              <select
                value={variantId}
                onChange={(e) => {
                  setVariant(e.target.value);
                  setQuantity(1);
                  const image = p.variants.find(
                    (v) => v.id === e.target.value,
                  )?.image;
                  if (image) setPhoto(image);
                }}
              >
                {p.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.options.map((o) => `${o.name}: ${o.value}`).join(" / ")}{" "}
                    · {money(v.price, locale)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {p.customization.enabled && (
            <fieldset className="customization">
              <legend>{t.custom}</legend>
              {(["name", "text", "instructions"] as const)
                .filter((k) => p.customization[k])
                .map((k) => (
                  <label key={k}>
                    {k === "name"
                      ? t.customName
                      : k === "text"
                        ? t.customText
                        : t.instructions}
                    <input
                      maxLength={p.customization.limit}
                      value={custom[k] || ""}
                      onChange={(e) =>
                        setCustom({ ...custom, [k]: e.target.value })
                      }
                    />
                    <small>
                      {(custom[k] || "").length} / {p.customization.limit}
                    </small>
                  </label>
                ))}
              {p.customization.logo && (
                <label>
                  {t.logo}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (
                        f.size > 1024 * 1024 ||
                        !["image/png", "image/jpeg", "image/webp"].includes(
                          f.type,
                        )
                      ) {
                        setError(
                          locale === "ar"
                            ? "اختر صورة PNG أو JPG أو WebP أصغر من 1 ميجابايت."
                            : "Choose a PNG, JPG or WebP under 1MB.",
                        );
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () =>
                        setCustom({ ...custom, logo: String(reader.result) });
                      reader.readAsDataURL(f);
                    }}
                  />
                </label>
              )}
              <small>
                {t.charge}: {money(p.customization.charge, locale)}
              </small>
              <p>{localized(p.customization.preparation, locale)}</p>
            </fieldset>
          )}
          <div className="purchase-row">
            <label className="sr-only" htmlFor="quantity">
              {t.quantity}
            </label>
            <input
              id="quantity"
              type="number"
              min="1"
              max={v ? maxQuantity(v) : 1}
              value={quantity}
              onChange={(e) =>
                setQuantity(
                  Math.max(
                    1,
                    Math.min(
                      v ? maxQuantity(v) : 1,
                      Number(e.target.value) || 1,
                    ),
                  ),
                )
              }
            />
            <button
              className="button"
              disabled={!v || !available(v)}
              onClick={() => {
                if (v) {
                  add(p, v.id, quantity, custom);
                  setError("");
                }
              }}
            >
              <ShoppingBag size={19} />
              {t.add}
            </button>
            <button
              className={`icon-button border ${wished ? "selected" : ""}`}
              aria-pressed={wished}
              aria-label={t.wishlist}
              onClick={wish}
            >
              <Heart size={21} fill={wished ? "currentColor" : "none"} />
            </button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <p className="muted small">{t.local}</p>
          <div className="product-description">
            <h2>{t.details}</h2>
            {localized(p.description, locale) ? (
              <div
                className="prose"
                dangerouslySetInnerHTML={{
                  __html: localized(p.description, locale),
                }}
              />
            ) : (
              <p className="muted">
                {locale === "ar"
                  ? "لم تُضف تفاصيل إضافية لهذا المنتج بعد."
                  : "No additional details have been provided yet."}
              </p>
            )}
            {Object.entries(p.attributes).length > 0 && (
              <dl>
                {Object.entries(p.attributes).map(([key, value]) => (
                  <div key={key}>
                    <dt>
                      {key === "Material"
                        ? locale === "ar"
                          ? "الخامة"
                          : "Material"
                        : key === "Color"
                          ? locale === "ar"
                            ? "اللون"
                            : "Color"
                          : key}
                    </dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
function SupportingPage({ locale, path }: { locale: Locale; path: string[] }) {
  const t = text[locale];
  const base = `/${locale}`;
  const page = path[0];
  const [feedback, setFeedback] = useState("");
  const titles: Record<string, [string, string]> = {
    login: ["تسجيل الدخول", "Sign in"],
    register: ["إنشاء حساب", "Create an account"],
    "forgot-password": ["نسيت كلمة المرور", "Forgot password"],
    "reset-password": ["تعيين كلمة المرور", "Reset password"],
    checkout: ["إتمام الطلب", "Checkout"],
    "order-confirmation": ["تأكيد الطلب", "Order confirmation"],
    account: ["حسابي", "My account"],
    tracking: ["تتبع الطلب", "Track an order"],
    returns: ["الاستبدال والاسترجاع", "Returns & exchanges"],
    about: ["حكاية كِنت", "Our story"],
    contact: ["تواصل معنا", "Contact us"],
    faq: ["أسئلة شائعة", "Frequently asked questions"],
    policies: ["سياسات المتجر", "Store policies"],
  };
  const title = titles[page]?.[locale === "ar" ? 0 : 1] || t.account;
  const previewNote =
    locale === "ar"
      ? "هذه واجهة معاينة محلية. خدمة الحسابات والطلبات غير متصلة بعد."
      : "This is a local layout preview. Account and order services are not connected yet.";
  const form = (
    fields: { label: string; type: string; auto?: string }[],
    button = t.send,
  ) => (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        setFeedback(previewNote);
      }}
      onInvalid={(e) => {
        localizedInvalid(e, locale);
        setFeedback(t.required);
      }}
      onInput={clearInvalid}
    >
      {fields.map((f) => (
        <label key={f.label}>
          {f.label}
          <input
            required
            type={f.type}
            autoComplete={f.auto}
            minLength={f.type === "password" ? 8 : undefined}
          />
        </label>
      ))}
      <button className="button">{button}</button>
    </form>
  );
  let content: React.ReactNode;
  if (["login", "register", "forgot-password", "reset-password"].includes(page))
    content = (
      <div className="auth-panel">
        <span className="notice">{t.preview}</span>
        <p>{previewNote}</p>
        {form(
          [
            ...(page === "register"
              ? [{ label: t.name, type: "text", auto: "name" }]
              : []),
            ...(page !== "reset-password"
              ? [{ label: t.email, type: "email", auto: "email" }]
              : []),
            ...(["register", "login", "reset-password"].includes(page)
              ? [
                  {
                    label: t.password,
                    type: "password",
                    auto:
                      page === "login" ? "current-password" : "new-password",
                  },
                ]
              : []),
          ],
          title,
        )}
        {["login", "register"].includes(page) && (
          <>
            <button className="button secondary" disabled>
              Google · {locale === "ar" ? "غير مهيأ" : "Not configured"}
            </button>
            <p className="muted">
              {locale === "ar"
                ? "التحقق من الحساب واستعادة كلمة المرور ينتظران ربط خدمة المصادقة."
                : "Account verification and recovery require the authentication service."}
            </p>
          </>
        )}
        <div className="auth-links">
          <Link href={`${base}/login`}>
            {titles.login[locale === "ar" ? 0 : 1]}
          </Link>
          <Link href={`${base}/register`}>
            {titles.register[locale === "ar" ? 0 : 1]}
          </Link>
          <Link href={`${base}/forgot-password`}>
            {titles["forgot-password"][locale === "ar" ? 0 : 1]}
          </Link>
        </div>
      </div>
    );
  else if (page === "checkout")
    content = (
      <div className="auth-panel">
        <span className="notice">{t.preview}</span>
        <h2>
          {locale === "ar"
            ? "حساب العميل مطلوب لإتمام الشراء"
            : "A customer account is required to purchase"}
        </h2>
        <p>{previewNote}</p>
        <div className="checkout-steps">
          <span>1 · {t.account}</span>
          <span>2 · {locale === "ar" ? "التوصيل" : "Delivery"}</span>
          <span>3 · {locale === "ar" ? "الدفع" : "Payment"}</span>
        </div>
        <p>
          {locale === "ar"
            ? "الشحن ووسائل الدفع لم تُهيأ بعد. لا يمكن إنشاء طلب أو تحصيل أموال في هذه المعاينة."
            : "Shipping and payment providers are not configured. Orders and payments cannot be submitted in this preview."}
        </p>
        <Link href={`${base}/login`} className="button">
          {titles.login[locale === "ar" ? 0 : 1]}
        </Link>
        <button className="button secondary" disabled>
          {locale === "ar" ? "تأكيد الطلب غير متاح" : "Place order unavailable"}
        </button>
      </div>
    );
  else if (page === "account") {
    const tab = path[1] || "profile";
    content = (
      <div className="account-layout">
        <nav className="account-nav">
          {["profile", "addresses", "orders"].map((x, i) => (
            <Link
              className={tab === x ? "active" : ""}
              key={x}
              href={`${base}/account/${x}`}
            >
              {
                (locale === "ar"
                  ? ["الملف الشخصي", "العناوين المحفوظة", "طلباتي"]
                  : ["Profile", "Saved addresses", "My orders"])[i]
              }
            </Link>
          ))}
        </nav>
        <div>
          <p className="notice">{previewNote}</p>
          {tab === "profile" ? (
            <>
              <h2>{locale === "ar" ? "الملف الشخصي" : "Profile"}</h2>
              {form(
                [
                  { label: t.name, type: "text", auto: "name" },
                  { label: t.email, type: "email", auto: "email" },
                ],
                locale === "ar" ? "حفظ التغييرات" : "Save changes",
              )}
            </>
          ) : (
            <Empty
              icon={<Package size={40} />}
              title={
                locale === "ar"
                  ? "لا توجد بيانات حساب أو طلبات متصلة"
                  : "No connected account or order data"
              }
              href={`${base}/login`}
              label={titles.login[locale === "ar" ? 0 : 1]}
            />
          )}
        </div>
      </div>
    );
  } else if (page === "tracking" || page === "returns")
    content = (
      <div className="auth-panel">
        <p className="notice">{previewNote}</p>
        {form(
          [
            {
              label: locale === "ar" ? "رقم الطلب" : "Order reference",
              type: "text",
            },
            { label: t.email, type: "email" },
          ],
          title,
        )}
      </div>
    );
  else if (page === "order-confirmation")
    content = (
      <Empty
        icon={<Package size={44} />}
        title={
          locale === "ar"
            ? "لا يوجد طلب مؤكد لعرضه"
            : "No confirmed order to display"
        }
        href={`${base}/products`}
        label={t.continue}
      />
    );
  else if (page === "policies")
    content = (
      <div className="prose narrow">
        <div className="policy-nav">
          {["privacy", "terms", "shipping", "returns"].map((x, i) => (
            <Link
              className={path[1] === x ? "active" : ""}
              key={x}
              href={`${base}/policies/${x}`}
            >
              {
                (locale === "ar"
                  ? ["الخصوصية", "الشروط", "الشحن", "الاسترجاع"]
                  : ["Privacy", "Terms", "Shipping", "Returns"])[i]
              }
            </Link>
          ))}
        </div>
        <p className="notice">
          {locale === "ar"
            ? "السياسات المعتمدة لم تُضف بعد. هذه الصفحة مخصصة لعرض النص المعتمد قبل الإطلاق."
            : "Approved store policies have not been supplied. This page is reserved for approved text before launch."}
        </p>
        <Link className="text-link" href={`${base}/contact`}>
          {locale === "ar"
            ? "تواصل معنا للاستفسار"
            : "Contact us with a question"}
        </Link>
      </div>
    );
  else if (page === "contact")
    content = (
      <div className="contact-grid">
        <div>
          <h2>Kent Fine Touch</h2>
          <p>
            {locale === "ar"
              ? "يسعدنا مساعدتك في اختيار تفاصيل مكتبك."
              : "We are here to help you choose the details of your workspace."}
          </p>
          <p dir="ltr">
            <a href="tel:01021990707">01021990707</a>
            <br />
            <a href="tel:01276478888">01276478888</a>
          </p>
          <p className="muted">
            {locale === "ar"
              ? "أرقام التواصل من الموقع المرجعي kentwnl.com."
              : "Contact numbers from the reference store, kentwnl.com."}
          </p>
        </div>
        <div>
          <span className="notice">{t.preview}</span>
          {form([
            { label: t.name, type: "text" },
            { label: t.email, type: "email" },
            {
              label: locale === "ar" ? "رسالتك" : "Your message",
              type: "text",
            },
          ])}
          <small>
            {locale === "ar"
              ? "نموذج الرسائل غير متصل بالإرسال بعد."
              : "The message form is not connected to delivery yet."}
          </small>
        </div>
      </div>
    );
  else if (page === "faq")
    content = (
      <div className="narrow faq">
        {(locale === "ar"
          ? [
              [
                "كيف أختار طقم المكتب؟",
                "ابدأ بفئة أطقم المكتب، وراجع الصور والخامات والمكونات المذكورة في تفاصيل كل منتج.",
              ],
              [
                "هل كل المنتجات قابلة للتخصيص؟",
                "يظهر نموذج التخصيص فقط في المنتجات التي فُعّلت لها هذه الخدمة.",
              ],
              [
                "هل يمكنني الشراء الآن؟",
                "هذه معاينة محلية. سيتم تفعيل الشراء بعد ربط الحسابات والشحن والدفع.",
              ],
            ]
          : [
              [
                "How do I choose a desk set?",
                "Start with Office Sets and review the photographs, materials and components provided on each product page.",
              ],
              [
                "Can every product be customized?",
                "Customization fields appear only on products where the service has been explicitly enabled.",
              ],
              [
                "Can I place an order now?",
                "This is a local preview. Purchasing will be enabled after accounts, shipping and payments are connected.",
              ],
            ]
        ).map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    );
  else
    content = (
      <div className="prose narrow">
        <span className="eyebrow orange">KENT FINE TOUCH</span>
        <h2>
          {locale === "ar"
            ? "مساحة تحمل شخصيتك."
            : "A space that reflects you."}
        </h2>
        <p>
          {locale === "ar"
            ? "كِنت فاين تاتش لأطقم المكتب والإكسسوارات وستاندات وساعات الكريستال. نختار تفاصيل تساعدك على تنظيم مساحة عملك وتمنحها طابعك الخاص."
            : "Kent Fine Touch brings together executive desk sets, individual office accessories, crystal stands and clocks. Find the details that help organize your workspace and give it a personal character."}
        </p>
        <Link className="button" href={`${base}/products`}>
          {t.shop}
        </Link>
      </div>
    );
  return (
    <section className="container section supporting-page">
      <div className="catalog-heading">
        <span className="eyebrow orange">KENT FINE TOUCH</span>
        <h1>{title}</h1>
      </div>
      {content}
      {feedback && (
        <p className="notice" role="status">
          {feedback}
        </p>
      )}
    </section>
  );
}
