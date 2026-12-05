"use client";
import { useRef, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Plus,
  Package,
  X,
  Pencil,
  Eye,
  EyeOff,
  Trash2,
  ImagePlus,
  Save,
  Globe2,
  PanelLeftClose,
  ShieldCheck,
  LogOut,
  Check,
} from "lucide-react";
import {
  categoryLabels,
  defaultCustomization,
  localized,
  money,
  type Locale,
  type Product,
  type Role,
} from "@/lib/model";
import { can } from "@/lib/permissions";
import { clearInvalid, localizedInvalid } from "@/lib/form-validation";
const labels = {
  ar: {
    products: "المنتجات",
    search: "ابحث بالاسم أو الرابط أو SKU",
    add: "إضافة منتج",
    all: "كل الحالات",
    active: "نشط",
    hidden: "مخفي",
    categories: "كل الفئات",
    product: "المنتج",
    price: "السعر",
    inventory: "المخزون",
    status: "الحالة",
    actions: "الإجراءات",
    edit: "تعديل",
    save: "حفظ التغييرات",
    cancel: "إلغاء",
    delete: "حذف المنتج",
    deleteConfirm:
      "سيُحذف المنتج من المتجر والإدارة مع الاحتفاظ بسجله الداخلي. هل تريد المتابعة؟",
    empty: "لا توجد منتجات مطابقة",
    preview: "معاينة أدوار محلية · للتطوير فقط",
    previewDesc:
      "هذه ليست مصادقة إنتاجية. اختر دورًا لتجربة صلاحيات إدارة المنتجات محليًا.",
    role: "الدور",
    start: "فتح إدارة المنتجات",
    store: "عرض المتجر",
    saved: "تم حفظ التغييرات",
    error: "تعذّر الحفظ. راجع البيانات وحاول مجددًا.",
    titleAr: "اسم المنتج بالعربية *",
    titleEn: "اسم المنتج بالإنجليزية",
    descAr: "الوصف بالعربية (HTML)",
    descEn: "الوصف بالإنجليزية (HTML)",
    handle: "رابط المنتج *",
    category: "الفئة",
    images: "صور المنتج",
    imageUrl: "رابط صورة HTTPS",
    alt: "النص البديل",
    variants: "المتغيرات",
    addVariant: "إضافة متغير",
    options: "الخيارات",
    optionName: "اسم الخيار",
    optionValue: "قيمة الخيار",
    tracking: "تتبع المخزون",
    quantity: "كمية المخزون",
    oversell: "السماح بالطلب بعد نفاد المخزون",
    incomplete: "بيانات غير مكتملة؛ تعطيل الشراء",
    custom: "التخصيص",
    enableCustom: "تفعيل التخصيص لهذا المنتج",
    name: "الاسم للنقش",
    text: "نص مخصص",
    logo: "رفع شعار",
    instructions: "تعليمات خاصة",
    limit: "الحد الأقصى للأحرف",
    charge: "رسوم إضافية (جنيه)",
    preparationAr: "معلومات التجهيز بالعربية",
    preparationEn: "معلومات التجهيز بالإنجليزية",
    attributes: "الخامات والسمات",
    translation: "الترجمة الإنجليزية غير مكتملة",
    source: "بيانات مستوردة من Shopify",
    technical: "التكاملات التقنية",
    orders: "الطلبات",
    customers: "العملاء",
    payments: "المدفوعات",
    reports: "التقارير التشغيلية",
    design: "التصميم والمحتوى",
    staff: "إدارة الموظفين",
    pending: "هذا القسم ينتظر ربط الخادم. لا توجد بيانات متصلة.",
    logout: "إنهاء المعاينة",
    tracked: "متتبع",
    untracked: "غير متتبع",
  },
  en: {
    products: "Products",
    search: "Search name, handle or SKU",
    add: "Add product",
    all: "All statuses",
    active: "Active",
    hidden: "Hidden",
    categories: "All categories",
    product: "Product",
    price: "Price",
    inventory: "Inventory",
    status: "Status",
    actions: "Actions",
    edit: "Edit",
    save: "Save changes",
    cancel: "Cancel",
    delete: "Delete product",
    deleteConfirm:
      "Remove this product from the store and administration while preserving its internal history. Continue?",
    empty: "No matching products",
    preview: "Local role preview · development only",
    previewDesc:
      "This is not production authentication. Select a role to preview local product administration permissions.",
    role: "Role",
    start: "Open product administration",
    store: "View storefront",
    saved: "Changes saved",
    error: "Could not save. Check the information and try again.",
    titleAr: "Arabic product name *",
    titleEn: "English product name",
    descAr: "Arabic description (HTML)",
    descEn: "English description (HTML)",
    handle: "Product handle *",
    category: "Category",
    images: "Product images",
    imageUrl: "HTTPS image URL",
    alt: "Alternative text",
    variants: "Variants",
    addVariant: "Add variant",
    options: "Options",
    optionName: "Option name",
    optionValue: "Option value",
    tracking: "Track inventory",
    quantity: "Inventory quantity",
    oversell: "Continue selling when stock is exhausted",
    incomplete: "Incomplete data; disable purchasing",
    custom: "Customization",
    enableCustom: "Enable customization for this product",
    name: "Engraved name",
    text: "Custom text",
    logo: "Logo upload",
    instructions: "Special instructions",
    limit: "Character limit",
    charge: "Additional charge (EGP)",
    preparationAr: "Arabic preparation information",
    preparationEn: "English preparation information",
    attributes: "Materials & attributes",
    translation: "English translation incomplete",
    source: "Imported from Shopify",
    technical: "Technical integrations",
    orders: "Orders",
    customers: "Customers",
    payments: "Payments",
    reports: "Operational reports",
    design: "Design & content",
    staff: "Staff management",
    pending:
      "This section requires the backend integration. No data is connected.",
    logout: "End preview",
    tracked: "Tracked",
    untracked: "Untracked",
  },
};
const roleNames: Record<Role, { ar: string; en: string }> = {
  SUPER_ADMIN: { ar: "مدير عام", en: "Super Admin" },
  ADMIN: { ar: "مدير", en: "Admin" },
  EDITOR: { ar: "محرر", en: "Editor" },
};
export default function Admin({
  role,
  development,
  products,
}: {
  role: Role | null;
  development: boolean;
  products: Product[];
}) {
  const [locale, setLocale] = useState<Locale>("ar");
  const t = labels[locale];
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<Role>("EDITOR");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState("products");
  const [sidebar, setSidebar] = useState(false);
  useEffect(() => {
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = locale;
  }, [locale]);
  async function session(value: Role) {
    setBusy(true);
    try {
      const r = await fetch("/api/preview-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: value }),
      });
      if (!r.ok) throw new Error();
      router.refresh();
    } catch {
      setFeedback(t.error);
    } finally {
      setBusy(false);
    }
  }
  async function persist(p: Product, action?: string) {
    setBusy(true);
    setFeedback("");
    try {
      const r = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...p, action }),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || t.error);
      setEditing(null);
      setFeedback(t.saved);
      router.refresh();
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : t.error);
    } finally {
      setBusy(false);
    }
  }
  const visible = products.filter(
    (p) =>
      (!status || p.status === status) &&
      (!category || p.category === category) &&
      (!query ||
        `${p.title.ar} ${p.title.en} ${p.handle} ${p.variants.map((v) => v.sku).join(" ")}`
          .toLowerCase()
          .includes(query.toLowerCase())),
  );
  function create() {
    const id = crypto.randomUUID();
    setEditing({
      id: "",
      handle: "",
      title: { ar: "", en: "" },
      description: { ar: "", en: "" },
      status: "Active",
      category: "office-sets",
      type: "",
      images: [],
      variants: [
        {
          id: `local_${id}`,
          sku: "",
          price: 0,
          inventory: 0,
          tracker: "local",
          policy: "deny",
          options: [],
          image: "",
          incomplete: false,
        },
      ],
      attributes: {},
      tags: [],
      translation: "missing",
      deletedAt: null,
      customization: defaultCustomization(),
    });
  }
  const operations = [
    { key: "orders", permission: "orders:read" },
    { key: "customers", permission: "customers:read" },
    { key: "payments", permission: "payments:write" },
    { key: "reports", permission: "reports:read" },
    { key: "design", permission: "design:write" },
    {
      key: "staff",
      permission: role === "ADMIN" ? "staff:limited" : "staff:write",
    },
    { key: "technical", permission: "technical:write" },
  ] as const;
  return (
    <div className="admin-app" dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="admin-preview-bar">
        <ShieldCheck size={16} />
        {t.preview}
        <button onClick={() => setLocale(locale === "ar" ? "en" : "ar")}>
          {locale === "ar" ? "English" : "العربية"}
        </button>
      </div>
      {!role ? (
        <main className="preview-login">
          <img src="/brand/logo-dark.png" alt="Kent Fine Touch" />
          <h1>{t.products}</h1>
          {development ? (
            <>
              <p>{t.previewDesc}</p>
              <label>
                {t.role}
                <select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value as Role)}
                >
                  {Object.entries(roleNames).map(([key, name]) => (
                    <option value={key} key={key}>
                      {name[locale]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="button"
                disabled={busy}
                onClick={() => session(selectedRole)}
              >
                {t.start}
              </button>
            </>
          ) : (
            <p className="notice">
              {locale === "ar"
                ? "معاينة الإدارة معطلة خارج وضع التطوير. يلزم ربط مصادقة الموظفين قبل الإنتاج."
                : "Administration preview is disabled outside development. Production staff authentication must be connected before launch."}
            </p>
          )}
          <Link className="text-link" href={`/${locale}`}>
            {t.store}
          </Link>
          {feedback && (
            <p role="alert" className="error">
              {feedback}
            </p>
          )}
        </main>
      ) : (
        <>
          <aside className={`admin-sidebar ${sidebar ? "open" : ""}`}>
            <Link href="/admin" className="brand">
              <img src="/brand/logo-dark.png" alt="Kent Fine Touch" />
            </Link>
            <span className="eyebrow">
              {locale === "ar" ? "مساحة الإدارة" : "MANAGEMENT"}
            </span>
            <nav>
              <button
                className={section === "products" ? "active" : ""}
                onClick={() => {
                  setSection("products");
                  setSidebar(false);
                }}
              >
                <Package size={20} />
                {t.products}
              </button>
              {operations.map((op) => (
                <button
                  key={op.key}
                  disabled={!can(role, op.permission)}
                  className={section === op.key ? "active" : ""}
                  onClick={() => {
                    setSection(op.key);
                    setSidebar(false);
                  }}
                >
                  {t[op.key]}
                  {!can(role, op.permission) && (
                    <span className="small">
                      {locale === "ar" ? "مقيّد" : "Restricted"}
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <div className="sidebar-bottom">
              <Link href={`/${locale}`}>
                <Globe2 size={17} />
                {t.store}
              </Link>
              <button
                onClick={async () => {
                  await fetch("/api/preview-session", { method: "DELETE" });
                  router.refresh();
                }}
              >
                <LogOut size={17} />
                {t.logout}
              </button>
            </div>
          </aside>
          <main className="admin-main">
            <header className="admin-topbar">
              <button
                className="icon-button admin-menu"
                onClick={() => setSidebar(!sidebar)}
                aria-label="Menu"
              >
                <PanelLeftClose />
              </button>
              <div>
                <span className="muted">Kent Fine Touch</span>
                <strong>
                  {section === "products"
                    ? t.products
                    : t[section as keyof typeof t]}
                </strong>
              </div>
              <label className="role-picker">
                <span>{t.role}</span>
                <select
                  value={role}
                  onChange={(e) => session(e.target.value as Role)}
                  disabled={busy}
                >
                  {Object.entries(roleNames).map(([key, name]) => (
                    <option key={key} value={key}>
                      {name[locale]}
                    </option>
                  ))}
                </select>
              </label>
            </header>
            {section === "products" ? (
              <div className="admin-content">
                <div className="admin-title">
                  <div>
                    <span className="eyebrow orange">
                      {locale === "ar" ? "كتالوج كِنت" : "KENT CATALOG"}
                    </span>
                    <h1>
                      {t.products}
                      <span>{products.length}</span>
                    </h1>
                    <p>
                      {locale === "ar"
                        ? "أدر تفاصيل المنتجات وظهورها في المتجر."
                        : "Manage your product details and storefront visibility."}
                    </p>
                  </div>
                  <button className="button" onClick={create}>
                    <Plus size={18} />
                    {t.add}
                  </button>
                </div>
                <div className="status-tabs">
                  <button
                    className={!status ? "active" : ""}
                    onClick={() => setStatus("")}
                  >
                    {t.all}
                    <span>{products.length}</span>
                  </button>
                  <button
                    className={status === "Active" ? "active" : ""}
                    onClick={() => setStatus("Active")}
                  >
                    {t.active}
                    <span>
                      {products.filter((p) => p.status === "Active").length}
                    </span>
                  </button>
                  <button
                    className={status === "Hidden" ? "active" : ""}
                    onClick={() => setStatus("Hidden")}
                  >
                    {t.hidden}
                    <span>
                      {products.filter((p) => p.status === "Hidden").length}
                    </span>
                  </button>
                </div>
                <div className="admin-toolbar">
                  <div className="search-field">
                    <Search size={18} />
                    <input
                      aria-label={t.search}
                      placeholder={t.search}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                  <label className="sr-only" htmlFor="admin-category">
                    {t.category}
                  </label>
                  <select
                    id="admin-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="">{t.categories}</option>
                    {Object.entries(categoryLabels).map(([key, name]) => (
                      <option value={key} key={key}>
                        {name[locale]}
                      </option>
                    ))}
                  </select>
                  <span className="muted small">
                    {visible.length} / {products.length}
                  </span>
                </div>
                <div className="table-container">
                  <table className="product-table">
                    <thead>
                      <tr>
                        {[
                          t.product,
                          t.category,
                          t.price,
                          t.inventory,
                          t.status,
                          t.actions,
                        ].map((x) => (
                          <th key={x}>{x}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((p) => {
                        const prices = p.variants.map((v) => v.price);
                        return (
                          <tr key={p.id}>
                            <td>
                              <div className="admin-product">
                                {p.images[0] ? (
                                  <img
                                    src={p.images[0].url}
                                    alt=""
                                    loading="lazy"
                                  />
                                ) : (
                                  <span className="admin-placeholder">
                                    <Package size={24} />
                                  </span>
                                )}
                                <div>
                                  <button
                                    className="product-name"
                                    onClick={() =>
                                      setEditing(structuredClone(p))
                                    }
                                  >
                                    {localized(p.title, locale)}
                                  </button>
                                  {!p.title.en && (
                                    <small>{t.translation}</small>
                                  )}
                                  <span className="muted small">
                                    {p.variants.length}{" "}
                                    {locale === "ar" ? "متغير" : "variant(s)"}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td>{categoryLabels[p.category][locale]}</td>
                            <td className="nowrap">
                              {money(Math.min(...prices), locale)}
                              {Math.max(...prices) !== Math.min(...prices) && (
                                <> – {money(Math.max(...prices), locale)}</>
                              )}
                            </td>
                            <td>
                              {p.variants.some((v) => v.tracker) ? (
                                <>
                                  <strong>
                                    {p.variants
                                      .filter((v) => v.tracker)
                                      .reduce((n, v) => n + v.inventory, 0)}
                                  </strong>
                                  <small className="block muted">
                                    {t.tracked}
                                  </small>
                                </>
                              ) : (
                                <span className="muted">{t.untracked}</span>
                              )}
                            </td>
                            <td>
                              <span
                                className={`status-pill ${p.status === "Active" ? "active" : "hidden"}`}
                              >
                                {p.status === "Active" ? t.active : t.hidden}
                              </span>
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  className="icon-button"
                                  aria-label={`${t.edit}: ${localized(p.title, locale)}`}
                                  onClick={() => setEditing(structuredClone(p))}
                                >
                                  <Pencil size={17} />
                                </button>
                                <button
                                  className="icon-button"
                                  aria-label={
                                    p.status === "Active" ? t.hidden : t.active
                                  }
                                  onClick={() =>
                                    persist({
                                      ...p,
                                      status:
                                        p.status === "Active"
                                          ? "Hidden"
                                          : "Active",
                                    })
                                  }
                                  disabled={busy}
                                >
                                  {p.status === "Active" ? (
                                    <Eye size={18} />
                                  ) : (
                                    <EyeOff size={18} />
                                  )}
                                </button>
                                <button
                                  className="icon-button danger"
                                  aria-label={t.delete}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `${localized(p.title, locale)}\n\n${t.deleteConfirm}`,
                                      )
                                    )
                                      persist(p, "delete");
                                  }}
                                  disabled={busy}
                                >
                                  <Trash2 size={17} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!visible.length && (
                    <div className="empty-state">{t.empty}</div>
                  )}
                </div>
              </div>
            ) : (
              <div className="admin-content">
                <h1>{t[section as keyof typeof t]}</h1>
                <div className="notice">{t.pending}</div>
              </div>
            )}
          </main>
        </>
      )}
      {feedback && (
        <div className="toast" role="status">
          <Check size={17} />
          {feedback}
          <button aria-label="Close" onClick={() => setFeedback("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {editing && (
        <ProductEditor
          key={editing.id || "new"}
          product={editing}
          locale={locale}
          busy={busy}
          feedback={feedback}
          close={() => {
            setEditing(null);
            setFeedback("");
          }}
          save={persist}
        />
      )}
    </div>
  );
}
function ProductEditor({
  product,
  locale,
  busy,
  feedback,
  close,
  save,
}: {
  product: Product;
  locale: Locale;
  busy: boolean;
  feedback: string;
  close: () => void;
  save: (p: Product) => Promise<void>;
}) {
  const [p, setP] = useState(product);
  const ref = useRef<HTMLDialogElement>(null);
  const t = labels[locale];
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    dialog?.querySelector("input")?.focus();
    return () => dialog?.close();
  }, []);
  const variant = (
    index: number,
    values: Partial<Product["variants"][number]>,
  ) =>
    setP({
      ...p,
      variants: p.variants.map((v, i) =>
        i === index ? { ...v, ...values } : v,
      ),
    });
  const custom = (values: Partial<Product["customization"]>) =>
    setP({ ...p, customization: { ...p.customization, ...values } });
  return (
    <dialog
      ref={ref}
      className="editor-dialog"
      dir={locale === "ar" ? "rtl" : "ltr"}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onInvalid={(e) => localizedInvalid(e, locale)}
        onInput={clearInvalid}
        onSubmit={(e) => {
          e.preventDefault();
          save(p);
        }}
      >
        <header className="editor-header">
          <div>
            <span className="eyebrow orange">KENT FINE TOUCH</span>
            <h2>{p.id ? t.edit : t.add}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t.cancel}
            onClick={close}
            disabled={busy}
          >
            <X />
          </button>
        </header>
        <div className="editor-body">
          <section>
            <div className="form-grid">
              <label>
                {t.titleAr}
                <input
                  required
                  dir="rtl"
                  value={p.title.ar}
                  onChange={(e) =>
                    setP({ ...p, title: { ...p.title, ar: e.target.value } })
                  }
                />
              </label>
              <label>
                {t.titleEn}
                <input
                  dir="ltr"
                  value={p.title.en}
                  onChange={(e) =>
                    setP({ ...p, title: { ...p.title, en: e.target.value } })
                  }
                />
              </label>
              <label>
                {t.handle}
                <input
                  required
                  dir="ltr"
                  value={p.handle}
                  onChange={(e) => setP({ ...p, handle: e.target.value })}
                />
              </label>
              <label>
                {t.status}
                <select
                  value={p.status}
                  onChange={(e) =>
                    setP({ ...p, status: e.target.value as Product["status"] })
                  }
                >
                  <option value="Active">{t.active}</option>
                  <option value="Hidden">{t.hidden}</option>
                </select>
              </label>
              <label>
                {t.category}
                <select
                  value={p.category}
                  onChange={(e) =>
                    setP({
                      ...p,
                      category: e.target.value as Product["category"],
                    })
                  }
                >
                  {Object.entries(categoryLabels).map(([key, name]) => (
                    <option key={key} value={key}>
                      {name[locale]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-grid">
              <label>
                {t.descAr}
                <textarea
                  rows={7}
                  dir="rtl"
                  value={p.description.ar}
                  onChange={(e) =>
                    setP({
                      ...p,
                      description: { ...p.description, ar: e.target.value },
                    })
                  }
                />
              </label>
              <label>
                {t.descEn}
                <textarea
                  rows={7}
                  dir="ltr"
                  value={p.description.en}
                  onChange={(e) =>
                    setP({
                      ...p,
                      description: { ...p.description, en: e.target.value },
                    })
                  }
                />
              </label>
            </div>
          </section>
          <section>
            <h3>{t.images}</h3>
            <p className="muted small">
              {locale === "ar"
                ? "الترتيب من الأعلى للأسفل. الروابط الخارجية تعتمد على مصدرها حتى تنزيل الصور."
                : "Ordered from top to bottom. External image URLs depend on their host until downloaded."}
            </p>
            <div className="image-editor">
              {p.images.map((image, i) => (
                <div key={i}>
                  <img src={image.url} alt="" />
                  <label>
                    {t.imageUrl}
                    <input
                      type="url"
                      required
                      dir="ltr"
                      value={image.url}
                      onChange={(e) =>
                        setP({
                          ...p,
                          images: p.images.map((x, n) =>
                            n === i ? { ...x, url: e.target.value } : x,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    {t.alt}
                    <input
                      value={image.alt}
                      onChange={(e) =>
                        setP({
                          ...p,
                          images: p.images.map((x, n) =>
                            n === i ? { ...x, alt: e.target.value } : x,
                          ),
                        })
                      }
                    />
                  </label>
                  <div className="row-actions">
                    <button
                      className="icon-button"
                      type="button"
                      disabled={i === 0}
                      aria-label={locale === "ar" ? "??? ?????" : "Move up"}
                      onClick={() => {
                        const images = [...p.images];
                        [images[i], images[i - 1]] = [images[i - 1], images[i]];
                        setP({
                          ...p,
                          images: images.map((x, n) => ({
                            ...x,
                            position: n + 1,
                          })),
                        });
                      }}
                    >
                      ↑
                    </button>
                    <button
                      className="icon-button danger"
                      type="button"
                      aria-label={t.delete}
                      onClick={() =>
                        setP({
                          ...p,
                          images: p.images.filter((_, n) => n !== i),
                        })
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="button secondary"
              onClick={() =>
                setP({
                  ...p,
                  images: [
                    ...p.images,
                    { url: "", alt: "", position: p.images.length + 1 },
                  ],
                })
              }
            >
              <ImagePlus size={17} />
              {t.images} +
            </button>
          </section>
          <section>
            <h3>{t.attributes}</h3>
            <div className="form-grid">
              {[
                ...new Set(["Material", "Color", ...Object.keys(p.attributes)]),
              ].map((key) => (
                <label key={key}>
                  {key === "Material"
                    ? locale === "ar"
                      ? "الخامة"
                      : "Material"
                    : key === "Color"
                      ? locale === "ar"
                        ? "اللون"
                        : "Color"
                      : key}
                  <input
                    value={p.attributes[key] || ""}
                    onChange={(e) =>
                      setP({
                        ...p,
                        attributes: { ...p.attributes, [key]: e.target.value },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </section>
          <section>
            <h3>{t.variants}</h3>
            {p.variants.map((v, i) => (
              <fieldset className="variant-editor" key={v.id}>
                <legend>
                  {locale === "ar" ? "متغير" : "Variant"} {i + 1}
                </legend>
                <div className="form-grid">
                  <label>
                    SKU
                    <input
                      value={v.sku}
                      onChange={(e) => variant(i, { sku: e.target.value })}
                    />
                  </label>
                  <label>
                    {t.price} (EGP)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={v.price}
                      onChange={(e) =>
                        variant(i, { price: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    {t.quantity}
                    <input
                      type="number"
                      step="1"
                      required
                      value={v.inventory}
                      onChange={(e) =>
                        variant(i, { inventory: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={!!v.tracker}
                      onChange={(e) =>
                        variant(i, { tracker: e.target.checked ? "local" : "" })
                      }
                    />
                    {t.tracking}
                  </label>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={v.policy === "continue"}
                      onChange={(e) =>
                        variant(i, {
                          policy: e.target.checked ? "continue" : "deny",
                        })
                      }
                    />
                    {t.oversell}
                  </label>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={v.incomplete}
                      onChange={(e) =>
                        variant(i, { incomplete: e.target.checked })
                      }
                    />
                    {t.incomplete}
                  </label>
                  <label>
                    {locale === "ar" ? "صورة المتغير" : "Variant image URL"}
                    <input
                      value={v.image}
                      onChange={(e) => variant(i, { image: e.target.value })}
                    />
                  </label>
                </div>
                <h4>{t.options}</h4>
                {v.options.map((o, n) => (
                  <div className="option-row" key={n}>
                    <label>
                      {t.optionName}
                      <input
                        required
                        value={o.name}
                        onChange={(e) =>
                          variant(i, {
                            options: v.options.map((x, j) =>
                              j === n ? { ...x, name: e.target.value } : x,
                            ),
                          })
                        }
                      />
                    </label>
                    <label>
                      {t.optionValue}
                      <input
                        required
                        value={o.value}
                        onChange={(e) =>
                          variant(i, {
                            options: v.options.map((x, j) =>
                              j === n ? { ...x, value: e.target.value } : x,
                            ),
                          })
                        }
                      />
                    </label>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={t.delete}
                      onClick={() =>
                        variant(i, {
                          options: v.options.filter((_, j) => j !== n),
                        })
                      }
                    >
                      <X size={17} />
                    </button>
                  </div>
                ))}
                <div className="row-actions">
                  <button
                    type="button"
                    className="text-link"
                    disabled={v.options.length >= 3}
                    onClick={() =>
                      variant(i, {
                        options: [...v.options, { name: "", value: "" }],
                      })
                    }
                  >
                    {t.options} +
                  </button>
                  {p.variants.length > 1 && (
                    <button
                      type="button"
                      className="text-link danger"
                      onClick={() =>
                        setP({
                          ...p,
                          variants: p.variants.filter((_, n) => n !== i),
                        })
                      }
                    >
                      {t.delete}
                    </button>
                  )}
                </div>
              </fieldset>
            ))}
            <button
              type="button"
              className="button secondary"
              onClick={() =>
                setP({
                  ...p,
                  variants: [
                    ...p.variants,
                    {
                      id: `local_${crypto.randomUUID()}`,
                      sku: "",
                      price: 0,
                      inventory: 0,
                      tracker: "local",
                      policy: "deny",
                      options: [],
                      image: "",
                      incomplete: false,
                    },
                  ],
                })
              }
            >
              <Plus size={17} />
              {t.addVariant}
            </button>
          </section>
          <section>
            <h3>{t.custom}</h3>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={p.customization.enabled}
                onChange={(e) => custom({ enabled: e.target.checked })}
              />
              {t.enableCustom}
            </label>
            {p.customization.enabled && (
              <>
                <div className="form-grid">
                  {(["name", "text", "logo", "instructions"] as const).map(
                    (key) => (
                      <label className="checkbox" key={key}>
                        <input
                          type="checkbox"
                          checked={p.customization[key]}
                          onChange={(e) => custom({ [key]: e.target.checked })}
                        />
                        {t[key]}
                      </label>
                    ),
                  )}
                  <label>
                    {t.limit}
                    <input
                      required
                      type="number"
                      min="1"
                      max="500"
                      value={p.customization.limit}
                      onChange={(e) =>
                        custom({ limit: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    {t.charge}
                    <input
                      required
                      type="number"
                      min="0"
                      step="0.01"
                      value={p.customization.charge}
                      onChange={(e) =>
                        custom({ charge: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    {t.preparationAr}
                    <textarea
                      value={p.customization.preparation.ar}
                      onChange={(e) =>
                        custom({
                          preparation: {
                            ...p.customization.preparation,
                            ar: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                  <label>
                    {t.preparationEn}
                    <textarea
                      value={p.customization.preparation.en}
                      onChange={(e) =>
                        custom({
                          preparation: {
                            ...p.customization.preparation,
                            en: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                </div>
              </>
            )}
          </section>
          {p.source && (
            <p className="muted small">
              {t.source} · {p.source.status}
            </p>
          )}
          {feedback && (
            <p className="notice" role="alert">
              {feedback}
            </p>
          )}
        </div>
        <footer className="editor-footer">
          <button
            type="button"
            className="button secondary"
            onClick={close}
            disabled={busy}
          >
            {t.cancel}
          </button>
          <button type="submit" className="button" disabled={busy}>
            <Save size={17} />
            {busy ? "…" : t.save}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
