import {
  useCallback,
  useRef,
  useState,
  useEffect,
  useTransition,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import Link from "@/lib/navigation";
import { useRouter } from "@/lib/navigation";
import {
  Search,
  Plus,
  Package,
  X,
  Pencil,
  Eye,
  EyeOff,
  Trash2,
  Save,
  Globe,
  PanelLeftClose,
  ShieldCheck,
  LogOut,
  Check,
  ChevronDown,
  Layers,
  ShoppingBag,
  CreditCard,
  Users,
  ChartNoAxesColumn,
  House,
  Palette,
  UserCog,
  Lock,
  Mail,
} from "lucide-react";
import {
  categoryLabels,
  defaultCustomization,
  localized,
  money,
  type AdminProduct,
  type Locale,
  type OfficeSetCopy,
  type Role,
} from "@/lib/model";
import {
  isOperation,
  operationScope,
  operations as operationRules,
  type Access,
  type Operation,
} from "@/lib/permissions";
import { clearInvalid, localizedInvalid } from "@/lib/form-validation";
import { can } from "@/lib/permissions";
import { inLocale } from "@/lib/api";
import { MediaManager } from "./admin-media";
import { mainImage, thumbnailUrl } from "@/lib/media/images";
import { AdminAccountMenu } from "./admin-account-menu";
import { AdminCustomers, AdminOrders, useOrderAlerts } from "./admin-orders";
import {
  NewOrderToast,
  OrderAlertsButton,
  playChime,
  soundEnabled,
  systemNotification,
  notifySystem,
  unlockChime,
} from "./admin-order-alerts";
import { AdminHome, lowStockLimit, lowStockProducts } from "./admin-home";
import {
  AdminStaff,
  OwnPasswordDialog,
  OwnProfileDialog,
  StaffPopup,
} from "./admin-staff";
import { AdminSignIn } from "./admin-sign-in";
import { AdminHistory } from "./admin-history";
import { AdminPayments, usePaymentAlerts } from "./admin-payments";
import { AdminMessages, useUnreadMessages } from "./admin-messages";
import { AdminHomeVideo } from "./admin-home-video";
import { AdminReviews } from "./admin-reviews";
import { AdminWhatsApp } from "./admin-whatsapp";
import { AdminCustomerService } from "./admin-customer-service";
import { AdminSocialLinks } from "./admin-social-links";
import { AdminContactLayout } from "./admin-contact-settings";
import { AdminCollections, type CollectionData } from "./admin-collections";
import collectionStyles from "./admin-collections.module.css";
import shell from "./admin-shell.module.css";
import historyStyles from "./admin-history.module.css";
import orderStyles from "./admin-orders.module.css";
import productStyles from "./admin-products.module.css";
import { arabicCount } from "@/lib/localization/counts";

type ProductEdit = AdminProduct & {
  officeSetCopy?: OfficeSetCopy;
  discardedUploads?: string[];
};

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
    role: "الدور",
    store: "عرض المتجر",
    saved: "تم حفظ التغييرات",
    error: "تعذّر الحفظ. راجع البيانات وحاول مجددًا.",
    titleAr: "اسم المنتج بالعربية *",
    descAr: "الوصف بالعربية (HTML)",
    officeDescription: "الوصف الظاهر للعميل",
    setContents: "محتويات الطقم",
    addPiece: "إضافة قطعة",
    pieceName: "اسم القطعة",
    removePiece: "حذف القطعة",
    handle: "رابط المنتج *",
    category: "الفئة",
    images: "صور المنتج",
    imageUrl: "رابط صورة HTTPS",
    alt: "النص البديل",
    tracking: "تتبع المخزون",
    oversell: "السماح بالطلب بعد نفاد المخزون",
    quantity: "كمية المخزون",
    custom: "التخصيص",
    enableCustom: "تفعيل التخصيص لهذا المنتج",
    name: "الاسم للنقش",
    text: "نص مخصص",
    logo: "رفع شعار",
    instructions: "تعليمات خاصة",
    limit: "الحد الأقصى للأحرف",
    charge: "رسوم إضافية (جنيه)",
    attributes: "الخامات والسمات",
    translation: "الترجمة الإنجليزية غير مكتملة",
    orders: "الطلبات",
    payments: "المدفوعات",
    customers: "العملاء",
    messages: "الرسائل",
    history: "سجل المبيعات",
    design: "التصميم والمحتوى",
    staff: "إدارة الموظفين",
    pending: "هذا القسم ينتظر ربط الخادم. لا توجد بيانات متصلة.",
    logout: "إنهاء المعاينة",
    tracked: "متتبع",
    lowStock: "مخزون منخفض",
    outOfStock: "نفد المخزون",
    untracked: "غير متتبع",
    menu: "القائمة",
    close: "إغلاق",
    moveUp: "تحريك الصورة لأعلى",
    removeImage: "حذف الصورة",
    hideProduct: "إخفاء المنتج",
    showProduct: "إظهار المنتج",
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
    role: "Role",
    store: "View storefront",
    saved: "Changes saved",
    error: "Could not save. Check the information and try again.",
    titleAr: "Arabic product name *",
    descAr: "Arabic description (HTML)",
    officeDescription: "Storefront description (Arabic)",
    setContents: "Set Contents",
    addPiece: "Add a piece",
    pieceName: "Piece name",
    removePiece: "Remove piece",
    handle: "Product handle *",
    category: "Category",
    images: "Product images",
    imageUrl: "HTTPS image URL",
    alt: "Alternative text",
    tracking: "Track inventory",
    oversell: "Continue selling when stock is exhausted",
    quantity: "Inventory quantity",
    custom: "Customization",
    enableCustom: "Enable customization for this product",
    name: "Engraved name",
    text: "Custom text",
    logo: "Logo upload",
    instructions: "Special instructions",
    limit: "Character limit",
    charge: "Additional charge (EGP)",
    attributes: "Materials & attributes",
    translation: "English translation incomplete",
    orders: "Orders",
    payments: "Payments",
    customers: "Customers",
    messages: "Messages",
    history: "Sales history",
    design: "Design & content",
    staff: "Staff management",
    pending:
      "This section requires the backend integration. No data is connected.",
    logout: "End preview",
    tracked: "Tracked",
    lowStock: "Low stock",
    outOfStock: "Out of stock",
    untracked: "Untracked",
    menu: "Menu",
    close: "Close",
    moveUp: "Move image up",
    removeImage: "Remove image",
    hideProduct: "Hide product",
    showProduct: "Show product",
  },
};
const roleNames: Record<Role, { ar: string; en: string }> = {
  SUPER_ADMIN: { ar: "مدير عام", en: "Super Admin" },
  ADMIN: { ar: "مدير", en: "Admin" },
};
export default function Admin({
  role,
  permissions = [],
  staff = null,
  products,
  collections = [],
  initialSection,
}: {
  role: Role | null;
  // Exactly what this staff member may do (role plus granted sections).
  permissions?: string[];
  // ?section= in the address, e.g. /kent_admin?section=products.
  initialSection?: string;
  // The signed-in staff account; null in the development role preview.
  staff?: {
    name: string;
    firstName?: string;
    lastName?: string;
    username: string;
    email: string;
  } | null;
  products: AdminProduct[];
  collections?: CollectionData[];
}) {
  const [locale, setLocale] = useState<Locale>("ar");
  const t = labels[locale];
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [feedback, setFeedback] = useState("");
  const [sessionEnded, setSessionEnded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submittingStaff, setSubmittingStaff] = useState(false);
  const [refreshingStaff, refreshStaff] = useTransition();
  const staffRequestInFlight = useRef(false);
  const signingIn = submittingStaff || refreshingStaff;
  // Every check below uses the same permissions as the API, so an Admin sees
  // exactly the sections a Super Admin granted, and nothing else.
  const access: Access | null = role ? { role, permissions } : null;
  // Staff land on Home (the store at a glance) when they can read orders and
  // reports; otherwise on the first section they may open.
  const hasHome = can(access, "orders:read") && can(access, "reports:read");
  const canProducts = can(access, "products:read");
  const mayOpen = (key: string) =>
    key === "home"
      ? hasHome
      : key === "products" || key === "collections"
        ? canProducts
        : isOperation(key) && Boolean(operationScope(access, key));
  const startSection = () =>
    initialSection &&
    [
      "home",
      "products",
      "collections",
      "orders",
      "payments",
      "customers",
      "messages",
      "history",
      "design",
      "staff",
    ].includes(initialSection) &&
    mayOpen(initialSection)
      ? initialSection
      : (["home", "products", "orders", "customers", "history", "design"].find(
          mayOpen,
        ) ?? "none");
  const [section, setSectionState] = useState(startSection);
  // Signing in happens on this same page: start where a fresh visit would.
  const [signedInRole, setSignedInRole] = useState(role);
  if (role !== signedInRole) {
    setSignedInRole(role);
    if (!signedInRole) setSectionState(startSection());
  }
  // Where Home sent the Orders section: a status filter or an order to open.
  const [orderStart, setOrderStart] = useState<{
    status?: string;
    open?: number;
    key: number;
  }>({ key: 0 });
  // Clicking a sidebar item always shows that section afresh, even when it is
  // already open (e.g. back to the Customers list).
  const [sectionVisit, setSectionVisit] = useState(0);
  // New-order alert: badge on Orders, a message, and the tab title.
  const [sidebar, setSidebar] = useState(false);
  // The signed-in staff member changing their own password.
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  // The narrow-screen menu closes with Escape, as well as by tapping outside.
  useEffect(() => {
    if (!sidebar) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSidebar(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sidebar]);
  // The Products group starts closed; it is open while Collections is shown.
  const [productsOpen, setProductsOpen] = useState(false);
  // Unsaved collection ordering must not be lost by switching sections.
  const collectionsDirty = useRef(false);
  const setCollectionsDirty = useCallback((dirty: boolean) => {
    collectionsDirty.current = dirty;
  }, []);
  const setSection = (next: string) => {
    if (
      next !== section &&
      collectionsDirty.current &&
      !window.confirm(
        locale === "ar"
          ? "لديك تغييرات غير محفوظة في ترتيب المجموعة. هل تريد تجاهلها؟"
          : "You have unsaved changes to this collection's order. Discard them?",
      )
    )
      return;
    collectionsDirty.current = false;
    setAttentionOnly(false);
    setSectionState(next);
    setSectionVisit((n) => n + 1);
  };
  const [newOrder, setNewOrder] = useState<number | null>(null);
  const openNewOrder = (number: number) => {
    setNewOrder(null);
    setOrderStart({ open: number, key: Date.now() });
    setSection("orders");
  };
  const orderAlerts = useOrderAlerts(
    can(access, "orders:read"),
    (number, lead) => {
      setNewOrder(number);
      if (!lead) return;
      if (soundEnabled()) playChime();
      systemNotification(number, locale, () => openNewOrder(number));
    },
  );
  const paymentAlerts = usePaymentAlerts(can(access, "payments:write"));
  // Unread Contact us messages; reloaded after staff mark or delete one.
  const [messagesSeen, setMessagesSeen] = useState(0);
  const [newMessage, setNewMessage] = useState<string | null>(null);
  const openMessages = () => {
    setNewMessage(null);
    setSection("messages");
  };
  const unreadMessages = useUnreadMessages(
    can(access, "customers:read"),
    messagesSeen,
    (sender) => {
      setNewMessage(sender);
      if (soundEnabled()) playChime();
      notifySystem(
        locale === "ar" ? "رسالة جديدة" : "New message",
        locale === "ar"
          ? `من ${sender} · Kent Fine Touch`
          : `From ${sender} · Kent Fine Touch`,
        "kft-message",
        openMessages,
      );
      // An open Messages screen shows it straight away.
      setMessagesSeen((n) => n + 1);
    },
  );
  const paidAlert = paymentAlerts.next;
  // A signed-in staff member stays signed in while they use the dashboard:
  // activity renews the session (at most every 5 minutes), so the 8 hours
  // count from the last use rather than from sign-in.
  const signedIn = Boolean(staff);
  useEffect(() => {
    if (!signedIn) return;
    let last = 0;
    const renew = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - last < 5 * 60 * 1000) return;
      last = Date.now();
      fetch("/api/staff/session", { method: "POST" }).catch(() => {});
    };
    renew();
    const events = ["pointerdown", "keydown", "visibilitychange"] as const;
    for (const name of events)
      document.addEventListener(name, renew, { passive: true });
    // A dashboard left open (for example overnight as an order monitor)
    // outlives the session: the order and message alerts then stop, so say so
    // plainly instead of looking signed in.
    const check = async () => {
      const r = await fetch("/api/staff/me", {
        cache: "no-store",
        headers: { "X-Kent-Guest-Ok": "1" },
      }).catch(() => null);
      if (!r?.ok) return; // offline or a server error: try again later
      const data = (await r.json().catch(() => null)) as {
        staff?: unknown;
      } | null;
      if (data && !data.staff) setSessionEnded(true);
    };
    const timer = window.setInterval(check, 60 * 1000);
    return () => {
      window.clearInterval(timer);
      for (const name of events) document.removeEventListener(name, renew);
    };
  }, [signedIn]);
  // Browsers keep sound off until the page is clicked once.
  useEffect(() => {
    document.addEventListener("pointerdown", unlockChime, { once: true });
    return () => document.removeEventListener("pointerdown", unlockChime);
  }, []);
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
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || signingIn || staffRequestInFlight.current) return;

    staffRequestInFlight.current = true;
    setSubmittingStaff(true);
    setFeedback("");
    const unavailable =
      locale === "ar"
        ? "تعذّر تسجيل الدخول. حاول مرة أخرى."
        : "Unable to sign in. Please try again.";
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/staff/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form)),
      });
      if (response.ok) {
        refreshStaff(() => router.refresh());
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (data.code === "locked") {
        setFeedback(
          locale === "ar"
            ? "محاولات كثيرة. حاول مرة أخرى بعد 15 دقيقة."
            : "Too many attempts. Try again in 15 minutes.",
        );
      } else if (response.status >= 500) {
        setFeedback(unavailable);
      } else {
        setFeedback(
          locale === "ar"
            ? "اسم المستخدم أو كلمة المرور غير صحيحة."
            : "Incorrect username or password.",
        );
      }
    } catch {
      setFeedback(unavailable);
    } finally {
      staffRequestInFlight.current = false;
      setSubmittingStaff(false);
    }
  }
  async function persist(p: ProductEdit, action?: "delete") {
    setBusy(true);
    setFeedback("");
    try {
      const r = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Delete requests carry only the product ID and the action. A new
        // product is sent without an ID; the server assigns one.
        body: JSON.stringify(
          action ? { id: p.id, action } : { ...p, id: p.id || undefined },
        ),
      });
      // A proxy error page or a dropped connection is not JSON: the general
      // message is shown then, never the browser's English error text.
      const result = (await r.json().catch(() => ({}))) as { error?: unknown };
      if (!r.ok) {
        setFeedback(
          typeof result.error === "string" ? inLocale(result.error, locale) : t.error,
        );
        return;
      }
      setEditing(null);
      setFeedback(t.saved);
      router.refresh();
    } catch {
      setFeedback(t.error);
    } finally {
      setBusy(false);
    }
  }
  const attentionIds = attentionOnly
    ? new Set(lowStockProducts(products).map(({ product }) => product.id))
    : null;
  const visible = products.filter(
    (p) =>
      (!attentionIds || attentionIds.has(p.id)) &&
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
      origin: null,
    });
  }
  // Same section rule as the API (lib/permissions.ts operationScope).
  const operations = (Object.keys(operationRules) as Operation[]).map(
    (key) => ({ key, scope: operationScope(access, key) }),
  );
  return (
    <div
      className={`admin-app ${shell.workspace} ${role && section === "home" && hasHome ? shell.homeWorkspace : ""}`}
      dir={locale === "ar" ? "rtl" : "ltr"}
      lang={locale}
    >
      {role && (
        <header className={shell.topbar}>
          <div className={shell.headerBrand}>
            {role && (
              <button
                type="button"
                className="icon-button admin-menu"
                onClick={() => setSidebar(!sidebar)}
                aria-label={t.menu}
                aria-expanded={sidebar}
                aria-controls="admin-navigation"
              >
                <PanelLeftClose aria-hidden="true" />
              </button>
            )}
            <span className={shell.mastheadTitle}>
              <ShieldCheck size={20} aria-hidden="true" />
              {role && !staff
                ? t.preview
                : locale === "ar"
                  ? "لوحة إدارة المتجر"
                  : "Store administration"}
            </span>
            {role && (
              <span className={shell.wordmark} lang="en">
                Kent Fine Touch
              </span>
            )}
          </div>
          <div className={shell.headerControls}>
            <div className={shell.languageGroup}>
              <button
                type="button"
                className={shell.language}
                dir="ltr"
                lang={locale === "ar" ? "en" : "ar"}
                onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
              >
                <Globe size={17} strokeWidth={1.65} aria-hidden="true" />
                {locale === "ar" ? "English" : "العربية"}
              </button>
            </div>
            {role && can(access, "orders:read") && (
              <OrderAlertsButton locale={locale} />
            )}
            {staff && role ? (
              <div className={shell.staffAccount}>
                <AdminAccountMenu
                  name={staff.name}
                  email={staff.email}
                  role={roleNames[role][locale]}
                  locale={locale}
                  onPassword={() => setChangingPassword(true)}
                  onProfile={() => setEditingProfile(true)}
                  onSignOut={async () => {
                    await fetch("/api/staff/logout", { method: "POST" });
                    router.refresh();
                  }}
                />
              </div>
            ) : (
              role && (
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
              )
            )}
          </div>
        </header>
      )}
      {!role ? (
        <AdminSignIn
          locale={locale}
          onLocaleChange={() => setLocale(locale === "ar" ? "en" : "ar")}
          onSubmit={signIn}
          busy={busy || signingIn}
          signingIn={signingIn}
          feedback={feedback}
          storeLabel={t.store}
        />
      ) : (
        <>
          {sidebar && (
            <div
              className="admin-backdrop"
              aria-hidden="true"
              onClick={() => setSidebar(false)}
            />
          )}
          <aside
            id="admin-navigation"
            className={`admin-sidebar ${sidebar ? "open" : ""}`}
          >
            <button
              type="button"
              className="icon-button admin-sidebar-close"
              aria-label={locale === "ar" ? "إغلاق القائمة" : "Close menu"}
              onClick={() => setSidebar(false)}
            >
              <X size={20} />
            </button>
            <Link href="/kent_admin" className="brand">
              <img src="/brand/logo-dark.png" alt="Kent Fine Touch" />
            </Link>
            <span className="eyebrow">
              {locale === "ar" ? "مساحة الإدارة" : "MANAGEMENT"}
            </span>
            <nav aria-label={locale === "ar" ? "مساحة الإدارة" : "Management"}>
              {hasHome && (
                <button
                  className={section === "home" ? "active" : ""}
                  aria-current={section === "home" ? "page" : undefined}
                  onClick={() => {
                    setSection("home");
                    setSidebar(false);
                  }}
                >
                  <House size={20} />
                  {locale === "ar" ? "الرئيسية" : "Home"}
                </button>
              )}
              {/* Products group: the arrow shows or hides its sub-items. */}
              {canProducts && (
                <div className={collectionStyles.group}>
                  <div className={collectionStyles.groupRow}>
                    <button
                      className={`${collectionStyles.item} ${shell.navItem} ${section === "products" ? collectionStyles.itemActive : ""}`}
                      aria-current={section === "products" ? "page" : undefined}
                      onClick={() => {
                        setSection("products");
                        setSidebar(false);
                      }}
                    >
                      <Package size={20} />
                      {t.products}
                    </button>
                    <button
                      className={`${collectionStyles.toggle} ${shell.navToggle} ${productsOpen ? collectionStyles.toggleOpen : ""}`}
                      aria-expanded={productsOpen}
                      aria-controls="products-submenu"
                      aria-label={
                        locale === "ar"
                          ? "إظهار أقسام المنتجات"
                          : "Show product sections"
                      }
                      onClick={() => setProductsOpen(!productsOpen)}
                    >
                      <ChevronDown size={17} aria-hidden="true" />
                    </button>
                  </div>
                  {productsOpen && (
                    <div
                      id="products-submenu"
                      className={collectionStyles.submenu}
                    >
                      <button
                        className={`${collectionStyles.item} ${collectionStyles.subitem} ${shell.navItem} ${section === "collections" ? collectionStyles.itemActive : ""}`}
                        aria-current={
                          section === "collections" ? "page" : undefined
                        }
                        onClick={() => {
                          setSection("collections");
                          setSidebar(false);
                        }}
                      >
                        <Layers size={18} />
                        {locale === "ar" ? "المجموعات" : "Collections"}
                      </button>
                    </div>
                  )}
                </div>
              )}
              {/* Sections this person was not granted (and staff management
                  for Admins) are hidden, not locked. */}
              {operations
                .filter((op) => op.scope)
                .map((op) => (
                  <button
                    key={op.key}
                    disabled={!op.scope}
                    className={section === op.key ? "active" : ""}
                    aria-current={section === op.key ? "page" : undefined}
                    onClick={() => {
                      setSection(op.key);
                      setSidebar(false);
                    }}
                  >
                    {navIcons[op.key]}
                    {t[op.key]}
                    {op.key === "orders" && orderAlerts.pending > 0 && (
                      <span
                        className="nav-badge"
                        aria-label={
                          locale === "ar"
                            ? `${arabicCount(orderAlerts.pending, "order")} بانتظار المراجعة`
                            : `${orderAlerts.pending} orders awaiting review`
                        }
                      >
                        {orderAlerts.pending}
                      </span>
                    )}
                    {op.key === "messages" && unreadMessages > 0 && (
                      <span
                        className="nav-badge"
                        aria-label={
                          locale === "ar"
                            ? `رسائل غير مقروءة: ${unreadMessages}`
                            : `${unreadMessages} unread messages`
                        }
                      >
                        {unreadMessages}
                      </span>
                    )}
                    {/* A lock instead of a word keeps the item on one line. */}
                    {!op.scope && (
                      <span
                        className="nav-locked"
                        title={locale === "ar" ? "مقيّد" : "Restricted"}
                      >
                        <Lock size={14} aria-hidden="true" />
                        <span className="sr-only">
                          {locale === "ar" ? "مقيّد" : "Restricted"}
                        </span>
                      </span>
                    )}
                  </button>
                ))}
            </nav>
            <div className="sidebar-bottom">
              <Link href={`/${locale}`}>
                <Eye size={19} aria-hidden="true" />
                {t.store}
              </Link>
              <button
                onClick={async () => {
                  await fetch("/api/staff/logout", { method: "POST" });
                  router.refresh();
                }}
              >
                <LogOut size={17} />
                {staff
                  ? locale === "ar"
                    ? "تسجيل الخروج"
                    : "Sign out"
                  : t.logout}
              </button>
            </div>
          </aside>
          <main
            className={`admin-main ${section === "products" && canProducts ? productStyles.surface : section === "orders" || section === "customers" || section === "messages" ? orderStyles.surface : section === "history" ? historyStyles.surface : ""}`}
            data-brand-watermarks="admin-page"
          >
            {section === "home" && hasHome ? (
              <AdminHome
                locale={locale}
                name={staff ? staff.firstName || staff.name : null}
                products={products}
                go={(next, options) => {
                  if (next === "orders")
                    setOrderStart({ ...options, key: Date.now() });
                  setSection(next);
                }}
                edit={(p) => setEditing(structuredClone(p))}
                openLowStock={
                  canProducts
                    ? () => {
                        setSection("products");
                        setQuery("");
                        setCategory("");
                        setStatus("Active");
                        setAttentionOnly(true);
                      }
                    : undefined
                }
              />
            ) : section === "products" && canProducts ? (
              <div className={`admin-content ${productStyles.page}`}>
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
                    aria-pressed={!status}
                    onClick={() => {
                      setStatus("");
                      setAttentionOnly(false);
                    }}
                  >
                    {t.all}
                    <span>{products.length}</span>
                  </button>
                  <button
                    className={status === "Active" ? "active" : ""}
                    aria-pressed={status === "Active"}
                    onClick={() => {
                      setStatus("Active");
                      setAttentionOnly(false);
                    }}
                  >
                    {t.active}
                    <span>
                      {products.filter((p) => p.status === "Active").length}
                    </span>
                  </button>
                  <button
                    className={status === "Hidden" ? "active" : ""}
                    aria-pressed={status === "Hidden"}
                    onClick={() => {
                      setStatus("Hidden");
                      setAttentionOnly(false);
                    }}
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
                  <span className="muted small" role="status">
                    {visible.length} {locale === "ar" ? "من" : "of"}{" "}
                    {products.length}
                  </span>
                </div>
                {attentionOnly && (
                  <div className={productStyles.stockFilter}>
                    <span>
                      {locale === "ar"
                        ? `مخزون منخفض أو نافد — أقل من ${lowStockLimit} قطع`
                        : `Low or out of stock — fewer than ${lowStockLimit} left`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAttentionOnly(false);
                        setStatus("");
                      }}
                    >
                      <X size={15} aria-hidden="true" />
                      {locale === "ar"
                        ? "إلغاء فلتر المخزون"
                        : "Clear stock filter"}
                    </button>
                  </div>
                )}
                <div
                  className={`table-container products-table-wrap ${productStyles.tableWrap}`}
                >
                  <table className="product-table" aria-label={t.products}>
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
                          <th key={x} scope="col">
                            {x}
                          </th>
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
                                {mainImage(p.images) ? (
                                  <img
                                    src={thumbnailUrl(
                                      mainImage(p.images)!.url,
                                      p.previews,
                                    )}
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
                                </div>
                              </div>
                            </td>
                            <td data-label={t.category}>
                              {categoryLabels[p.category][locale]}
                            </td>
                            <td className="nowrap" data-label={t.price}>
                              {money(Math.min(...prices), locale)}
                              {Math.max(...prices) !== Math.min(...prices) && (
                                <> – {money(Math.max(...prices), locale)}</>
                              )}
                            </td>
                            <td data-label={t.inventory}>
                              {p.variants.some((v) => v.tracker) ? (
                                (() => {
                                  const stock = p.variants
                                    .filter((v) => v.tracker)
                                    .reduce((n, v) => n + v.inventory, 0);
                                  // Fewer than 5 left: shown in red for staff.
                                  const low = stock < lowStock;
                                  return (
                                    <span
                                      className={low ? "stock-low" : undefined}
                                    >
                                      <strong>{stock}</strong>
                                      {low && (
                                        <small className="block">
                                          {stock <= 0
                                            ? t.outOfStock
                                            : t.lowStock}
                                        </small>
                                      )}
                                    </span>
                                  );
                                })()
                              ) : (
                                <span className="muted">{t.untracked}</span>
                              )}
                            </td>
                            <td data-label={t.status}>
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
                                  aria-label={`${
                                    p.status === "Active"
                                      ? t.hideProduct
                                      : t.showProduct
                                  }: ${localized(p.title, locale)}`}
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
                                  aria-label={`${t.delete}: ${localized(p.title, locale)}`}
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
            ) : section === "orders" &&
              operations.find((op) => op.key === "orders")?.scope ? (
              <AdminOrders
                key={`${orderStart.key}-${sectionVisit}`}
                initialStatus={orderStart.status}
                openNumber={orderStart.open}
                openProduct={(id) => {
                  const p = products.find((x) => x.id === id);
                  if (p) setEditing(structuredClone(p));
                  return Boolean(p);
                }}
                productPhoto={(id) => {
                  const photo = mainImage(
                    products.find((x) => x.id === id)?.images ?? [],
                  );
                  return photo ? thumbnailUrl(photo.url) : null;
                }}
                refreshKey={`${orderAlerts.latest}:${paymentAlerts.latest}`}
                locale={locale}
                canWrite={can(access, "orders:write")}
                canPay={can(access, "payments:write")}
                canDelete={can(access, "orders:delete")}
                canReadCustomers={can(access, "customers:read")}
              />
            ) : section === "payments" && mayOpen("payments") ? (
              <AdminPayments
                locale={locale}
                refreshKey={paymentAlerts.latest}
                openOrder={openNewOrder}
              />
            ) : section === "customers" &&
              operations.find((op) => op.key === "customers")?.scope ? (
              <AdminCustomers
                key={sectionVisit}
                locale={locale}
                canDelete={can(access, "customers:delete")}
                canSetPassword={can(access, "customers:password")}
              />
            ) : section === "messages" && mayOpen("messages") ? (
              <AdminMessages
                key={sectionVisit}
                locale={locale}
                refreshKey={messagesSeen}
                onChange={() => setMessagesSeen((n) => n + 1)}
              />
            ) : section === "history" &&
              operations.find((op) => op.key === "history")?.scope ? (
              <AdminHistory
                key={sectionVisit}
                locale={locale}
                canSeeCustomers={can(access, "customers:read")}
              />
            ) : section === "collections" && canProducts ? (
              <AdminCollections
                locale={locale}
                collections={collections}
                canEdit={can(access, "products:write")}
                setDirty={setCollectionsDirty}
                notify={setFeedback}
              />
            ) : section === "staff" && can(access, "staff:write") ? (
              <AdminStaff key={sectionVisit} locale={locale} />
            ) : section === "design" && can(access, "design:write") ? (
              <AdminContactLayout locale={locale} title={t.design}>
                <AdminCustomerService locale={locale} />
                <AdminWhatsApp locale={locale} />
                <AdminSocialLinks locale={locale} />
                <AdminHomeVideo locale={locale} />
                <AdminReviews locale={locale} />
              </AdminContactLayout>
            ) : section === "none" || !mayOpen(section) ? (
              <div className="admin-content">
                <div className="notice">
                  {locale === "ar"
                    ? "لا توجد أقسام متاحة لحسابك هنا. تواصل مع المدير العام لمنحك الصلاحية."
                    : "No sections are available to your account here. Ask a Super Admin for access."}
                </div>
              </div>
            ) : (
              <div className="admin-content">
                <h1>{t[section as keyof typeof t]}</h1>
                <div className="notice">{t.pending}</div>
                {operations.find((op) => op.key === section)?.scope ===
                  "limited" && (
                  <p className="muted small">
                    {locale === "ar"
                      ? "صلاحية محدودة: لا يمكن منح دور المدير العام أو إدارة الأسرار التقنية."
                      : "Limited access: cannot grant Super Admin or manage technical secrets."}
                  </p>
                )}
              </div>
            )}
          </main>
        </>
      )}
      {editingProfile && staff && (
        <OwnProfileDialog
          ar={locale === "ar"}
          firstName={staff.firstName ?? staff.name}
          lastName={staff.lastName ?? ""}
          onClose={() => setEditingProfile(false)}
          onPassword={() => {
            setEditingProfile(false);
            setChangingPassword(true);
          }}
          onDone={() => {
            setEditingProfile(false);
            setProfileSaved(true);
            router.refresh();
          }}
        />
      )}
      {profileSaved && (
        <StaffPopup
          text={locale === "ar" ? "حُفظ اسمك." : "Your name was saved."}
          onDone={() => setProfileSaved(false)}
        />
      )}
      {changingPassword && (
        <OwnPasswordDialog
          ar={locale === "ar"}
          onClose={() => setChangingPassword(false)}
          onDone={() => {
            setChangingPassword(false);
            setPasswordChanged(true);
          }}
        />
      )}
      {passwordChanged && (
        <StaffPopup
          text={
            locale === "ar"
              ? "تم تغيير كلمة المرور."
              : "Your password was changed."
          }
          onDone={() => setPasswordChanged(false)}
        />
      )}
      {paidAlert && role ? (
        <NewOrderToast
          key={paidAlert.id}
          locale={locale}
          number={paidAlert.number}
          payment={paidAlert.review ? "review" : "paid"}
          raised={Boolean(feedback)}
          onOpen={() => {
            paymentAlerts.dismiss();
            openNewOrder(paidAlert.number);
          }}
          onClose={paymentAlerts.dismiss}
        />
      ) : (
        newOrder !== null &&
        role && (
          <NewOrderToast
            locale={locale}
            number={newOrder}
            raised={Boolean(feedback)}
            onOpen={() => openNewOrder(newOrder)}
            onClose={() => setNewOrder(null)}
          />
        )
      )}
      {!paidAlert && newOrder === null && newMessage !== null && role && (
        <NewOrderToast
          locale={locale}
          number={0}
          message={newMessage}
          raised={Boolean(feedback)}
          onOpen={openMessages}
          onClose={() => setNewMessage(null)}
        />
      )}
      {sessionEnded && (
        <div className="toast" role="alert">
          {locale === "ar"
            ? "انتهت الجلسة، فتوقفت تنبيهات الطلبات والرسائل الجديدة. سجّل الدخول مجددًا."
            : "Your session ended, so new order and message alerts stopped. Sign in again."}
          <button
            type="button"
            className="button small"
            onClick={() => window.location.reload()}
          >
            {locale === "ar" ? "تسجيل الدخول" : "Sign in"}
          </button>
        </div>
      )}
      {feedback && role && (
        <div className="toast" role="status">
          <Check size={17} />
          {feedback}
          <button aria-label={t.close} onClick={() => setFeedback("")}>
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
  product: AdminProduct;
  locale: Locale;
  busy: boolean;
  feedback: string;
  close: () => void;
  save: (p: ProductEdit) => Promise<void>;
}) {
  const [p, setP] = useState(product);
  // New products get their handle from the Arabic name until staff edit it
  // themselves; existing handles never change on their own (links stay valid).
  const [handleEdited, setHandleEdited] = useState(Boolean(product.id));
  const originalDescription = product.officeSetFields?.descriptionAr ?? "";
  const originalContents = product.officeSetFields?.contentsAr ?? [];
  const [description, setDescription] = useState(originalDescription);
  const [pieces, setPieces] = useState(() =>
    originalContents.map((name, id) => ({ id, name })),
  );
  const nextPiece = useRef(originalContents.length);
  const office = p.category === "office-sets";
  // Files uploaded in this editor session; those not kept are cleaned up.
  const uploaded = useRef(new Set<string>());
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
    values: Partial<AdminProduct["variants"][number]>,
  ) =>
    setP({
      ...p,
      variants: p.variants.map((v, i) =>
        i === index ? { ...v, ...values } : v,
      ),
    });
  const custom = (values: Partial<AdminProduct["customization"]>) =>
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
          const kept = new Set([
            ...p.images.map((i) => i.url),
            ...p.variants.map((v) => v.image),
          ]);
          const officeSetCopy: OfficeSetCopy = {};
          if (office) {
            const names = pieces
              .map((piece) => piece.name.trim())
              .filter(Boolean);
            if (description.trim() !== originalDescription)
              officeSetCopy.descriptionAr = description.trim();
            if (JSON.stringify(names) !== JSON.stringify(originalContents))
              officeSetCopy.contentsAr = names;
          }
          save({
            ...p,
            ...(Object.keys(officeSetCopy).length ? { officeSetCopy } : {}),
            discardedUploads: [...uploaded.current].filter(
              (url) => !kept.has(url),
            ),
          });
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
                    setP({
                      ...p,
                      title: { ...p.title, ar: e.target.value },
                      ...(handleEdited
                        ? {}
                        : { handle: handleFrom(e.target.value) }),
                    })
                  }
                />
              </label>
              <label>
                {t.handle}
                <input
                  required
                  dir="auto"
                  value={p.handle}
                  onChange={(e) => {
                    setHandleEdited(true);
                    setP({ ...p, handle: e.target.value.replace(/\s+/g, "-") });
                  }}
                  onBlur={() => {
                    // Only a handle the store would reject is tidied up.
                    if (!/^[\p{L}\p{N}_-]+$/u.test(p.handle))
                      setP({ ...p, handle: handleFrom(p.handle) });
                  }}
                />
                <small>
                  {locale === "ar"
                    ? "يظهر في عنوان صفحة المنتج في المتجر، ويُكتب تلقائيًا من اسم المنتج."
                    : "Shown in the product page address; filled in from the product name."}
                  <bdi dir="ltr" className="block">
                    /{locale}/product/{p.handle || "…"}
                  </bdi>
                </small>
              </label>
              <label>
                {t.status}
                <select
                  value={p.status}
                  onChange={(e) =>
                    setP({
                      ...p,
                      status: e.target.value as AdminProduct["status"],
                    })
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
                      category: e.target.value as AdminProduct["category"],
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
            <div className="form-grid product-editor-description">
              <label>
                {office ? t.officeDescription : t.descAr}
                <textarea
                  rows={office ? 4 : 7}
                  dir="rtl"
                  maxLength={office ? 6000 : 60000}
                  value={office ? description : p.description.ar}
                  onChange={(e) => {
                    if (office) setDescription(e.target.value);
                    else
                      setP({
                        ...p,
                        description: { ...p.description, ar: e.target.value },
                      });
                  }}
                />
              </label>
            </div>
          </section>
          {office && (
            <section aria-labelledby="editor-set-contents">
              <div className="product-editor-contents-head">
                <h3 id="editor-set-contents">{t.setContents}</h3>
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy || pieces.length >= 100}
                  onClick={() => {
                    const id = nextPiece.current++;
                    setPieces((previous) => [...previous, { id, name: "" }]);
                  }}
                >
                  <Plus size={13} /> {t.addPiece}
                </button>
              </div>
              <div className="form-grid product-editor-pieces">
                {pieces.map((piece, index) => (
                  <div key={piece.id} className="product-editor-piece">
                    <input
                      dir="auto"
                      aria-label={`${t.pieceName} ${index + 1}`}
                      placeholder={t.pieceName}
                      maxLength={200}
                      value={piece.name}
                      onChange={(e) => {
                        const name = e.target.value;
                        setPieces((previous) =>
                          previous.map((item) =>
                            item.id === piece.id ? { ...item, name } : item,
                          ),
                        );
                      }}
                    />
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`${t.removePiece} ${index + 1}`}
                      disabled={busy}
                      onClick={() =>
                        setPieces((previous) =>
                          previous.filter((item) => item.id !== piece.id),
                        )
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
          <section>
            <h3>{locale === "ar" ? "وسائط المنتج" : "Product media"}</h3>
            <MediaManager
              locale={locale}
              images={p.images}
              previews={p.previews}
              compact={office}
              disabled={busy}
              onUploaded={(url) => uploaded.current.add(url)}
              onChange={(update, renamed) =>
                setP((prev) => ({
                  ...prev,
                  images: update(prev.images),
                  // A replaced image keeps its variant links.
                  variants: renamed
                    ? prev.variants.map((v) =>
                        v.image === renamed.from
                          ? { ...v, image: renamed.to }
                          : v,
                      )
                    : prev.variants,
                }))
              }
            />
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
          {/* One product, one price: the editor shows a single price and
              stock. Extra Shopify variants of older products are kept as
              they are (they are not edited here). */}
          <section>
            <h3>{locale === "ar" ? "السعر والمخزون" : "Price and stock"}</h3>
            <div className="form-grid">
              <label>
                {t.price} (EGP)
                <NumberField
                  min="0"
                  step="0.01"
                  value={p.variants[0].price}
                  onValue={(price) => variant(0, { price })}
                />
              </label>
              <label>
                {t.quantity}
                <NumberField
                  step="1"
                  value={p.variants[0].inventory}
                  onValue={(inventory) => variant(0, { inventory })}
                />
              </label>
              <label>
                SKU
                <input
                  value={p.variants[0].sku}
                  onChange={(e) => variant(0, { sku: e.target.value })}
                />
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={!!p.variants[0].tracker}
                  onChange={(e) =>
                    variant(0, { tracker: e.target.checked ? "local" : "" })
                  }
                />
                {t.tracking}
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={p.variants[0].policy === "continue"}
                  onChange={(e) =>
                    variant(0, {
                      policy: e.target.checked ? "continue" : "deny",
                    })
                  }
                />
                {t.oversell}
              </label>
            </div>
            {p.variants.length > 1 && (
              <p className="muted small">
                {locale === "ar"
                  ? `عدد اختيارات هذا المنتج: ${p.variants.length}. السعر والمخزون هنا للاختيار الأول، وباقي الاختيارات محفوظة كما هي.`
                  : `This product has ${p.variants.length} options. Price and stock here are for the first; the others are kept as they are.`}
              </p>
            )}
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
                  <p className="muted small">
                    {locale === "ar"
                      ? "التخصيص مجاني لكل المنتجات."
                      : "Personalization is free on every product."}
                  </p>
                </div>
              </>
            )}
          </section>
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

/* A number field where zero is a placeholder: the box is empty instead of
   holding a "0" that must be deleted before typing. Empty means 0. */
function NumberField({
  value,
  onValue,
  ...props
}: {
  value: number;
  onValue: (value: number) => void;
} & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
>) {
  const shown = (n: number) => (n ? String(n) : "");
  const [draft, setDraft] = useState(() => shown(value));
  const [seen, setSeen] = useState(value);
  // Follow changes made elsewhere (for example a different product).
  if (value !== seen) {
    setSeen(value);
    setDraft(shown(value));
  }
  return (
    <input
      {...props}
      type="number"
      inputMode="decimal"
      placeholder="0"
      value={draft}
      onChange={(e) => {
        const next = e.target.value === "" ? 0 : Number(e.target.value);
        setDraft(e.target.value);
        setSeen(next);
        onValue(next);
      }}
    />
  );
}

/* A product handle (the page address) from a name: letters and digits in
   any language, words joined by "-", Arabic diacritics removed. */
function handleFrom(name: string) {
  return name
    .normalize("NFC")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

// Tracked products with fewer units than this are flagged in the list.
const lowStock = 5;
const navIcons: Record<Operation, ReactNode> = {
  orders: <ShoppingBag size={20} />,
  payments: <CreditCard size={20} />,
  customers: <Users size={20} />,
  messages: <Mail size={20} />,
  history: <ChartNoAxesColumn size={20} />,
  design: <Palette size={20} />,
  staff: <UserCog size={20} />,
};
