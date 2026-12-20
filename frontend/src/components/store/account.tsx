import { useEffect, useId, useRef, useState } from "react";
import Link from "@/lib/navigation";
import { useRouter, useSearchParams } from "@/lib/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Eye,
  EyeOff,
  Info,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  LockKeyhole,
  Pencil,
  Plus,
  ShoppingBag,
  Star,
  Trash2,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import {
  available,
  localized,
  maxQuantity,
  money,
  type CardProduct,
  type Locale,
} from "@/lib/model";
import { egyptianMobileIssue } from "@/lib/customer-contact";
import { Empty } from "./empty";
import {
  orderDraft,
  OrderItemsEditor,
  type OrderDraftLine,
} from "./order-items-editor";
import { useStore } from "./store-context";
import { GoogleButton, GoogleCompletion } from "./google-sign-in";
import { VerifyEmail } from "./email-code";
import { useCatalogItems } from "./use-catalog-items";
import styles from "./account.module.css";
import { arabicCount } from "@/lib/localization/counts";

// A small message at the top of the page that closes itself.
function Popup({
  message,
  tone = "success",
  onDone,
}: {
  message: React.ReactNode;
  tone?: "success" | "error";
  onDone: () => void;
}) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const timer = window.setTimeout(
      () => done.current(),
      tone === "error" ? 5000 : 2500,
    );
    return () => window.clearTimeout(timer);
  }, [message, tone]);
  const error = tone === "error";
  return (
    <div
      className={`${styles.popup} ${error ? styles.popupError : ""}`}
      role={error ? "alert" : "status"}
    >
      {error ? (
        <AlertCircle size={18} aria-hidden="true" />
      ) : (
        <CheckCircle2 size={18} aria-hidden="true" />
      )}
      <span>{message}</span>
    </div>
  );
}

// ---------- Shared types (mirror the backend API) ----------
export type Customer = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
};
export type Address = {
  id: number;
  name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  governorate: string;
  isDefault: boolean;
};
export type OrderItem = {
  id: number;
  productId: string | null;
  variantId?: string | null;
  title: { ar: string; en: string };
  options: { name: string; value: string }[];
  quantity: number;
  unitPrice: number;
  customization: Record<string, string> | null;
  customizationCharge: number;
  lineTotal: number;
  // The product's price today; units added to the order cost this.
  currentPrice?: number | null;
};
export type Order = {
  number: number;
  version: string;
  selfService: { edit: boolean; cancel: boolean };
  // Who cancelled a cancelled order: the store (e.g. it deleted the order) or the customer.
  cancelledBy?: "store" | "customer" | null;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  paymobState?: "pending" | "failed" | "expired";
  subtotal: number;
  customizationTotal: number;
  total: number;
  shippingAddress: Omit<Address, "id" | "isDefault">;
  notes: string;
  placedAt: string;
  items: OrderItem[];
};

const governorates = [
  ["القاهرة", "Cairo"],
  ["الجيزة", "Giza"],
  ["الإسكندرية", "Alexandria"],
  ["القليوبية", "Qalyubia"],
  ["الشرقية", "Sharqia"],
  ["الدقهلية", "Dakahlia"],
  ["الغربية", "Gharbia"],
  ["المنوفية", "Monufia"],
  ["البحيرة", "Beheira"],
  ["كفر الشيخ", "Kafr El Sheikh"],
  ["دمياط", "Damietta"],
  ["بورسعيد", "Port Said"],
  ["الإسماعيلية", "Ismailia"],
  ["السويس", "Suez"],
  ["الفيوم", "Faiyum"],
  ["بني سويف", "Beni Suef"],
  ["المنيا", "Minya"],
  ["أسيوط", "Asyut"],
  ["سوهاج", "Sohag"],
  ["قنا", "Qena"],
  ["الأقصر", "Luxor"],
  ["أسوان", "Aswan"],
  ["البحر الأحمر", "Red Sea"],
  ["الوادي الجديد", "New Valley"],
  ["مطروح", "Matrouh"],
  ["شمال سيناء", "North Sinai"],
  ["جنوب سيناء", "South Sinai"],
] as const;

const copy = {
  ar: {
    login: "تسجيل الدخول",
    register: "إنشاء حساب",
    signingIn: "جارٍ تسجيل الدخول…",
    registering: "جارٍ إنشاء الحساب…",
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    email: "البريد الإلكتروني",
    emailHint: "استخدم بريد Gmail أو Yahoo أو Hotmail أو Outlook أو iCloud.",
    emailProvider:
      "نقبل البريد من Gmail أو Yahoo أو Hotmail أو Outlook أو iCloud فقط.",
    emailInvalid: "اكتب بريدًا إلكترونيًا بصيغة صحيحة، مثل name@example.com.",
    password: "كلمة المرور",
    passwordHint: "8 أحرف على الأقل، وليست أرقامًا فقط أو كلمة شائعة.",
    currentPasswordIncorrect: "كلمة المرور الحالية غير صحيحة.",
    firstName: "الاسم الأول",
    lastName: "اسم العائلة",
    phone: "رقم الموبايل (للتوصيل)",
    phoneInvalid: "اكتب رقم موبايل مصري كامل يبدأ بـ 010 أو 011 أو 012 أو 015.",
    phoneRequired: "اكتب رقم موبايل المستلم للتوصيل.",
    savedPhoneInvalid: "رقم الموبايل في هذا العنوان يحتاج تحديث.",
    editAddresses: "تعديل العناوين المحفوظة",
    noAccount: "ليس لديك حساب؟",
    haveAccount: "لديك حساب بالفعل؟",
    forgot: "نسيت كلمة المرور؟",
    loginToBuy: "سجّل الدخول لإتمام الشراء",
    registerToBuy: "أنشئ حسابًا لإتمام الشراء",
    profile: "الملف الشخصي",
    addresses: "العناوين المحفوظة",
    orders: "طلباتي",
    save: "حفظ التغييرات",
    saved: "تم الحفظ",
    logout: "تسجيل الخروج",
    changePassword: "تغيير كلمة المرور",
    current: "كلمة المرور الحالية",
    newPassword: "كلمة المرور الجديدة",
    passwordChanged: "تم تغيير كلمة المرور",
    addAddress: "إضافة عنوان",
    newAddress: "عنوان جديد",
    addressAdded: "تمت إضافة العنوان",
    addressUpdated: "تم تحديث العنوان",
    addressDefaultSet: "تم تعيين العنوان الافتراضي",
    addressRemoved: "تم حذف العنوان",
    recipient: "اسم المستلم",
    line1: "العنوان (الشارع ورقم المبنى)",
    line2: "تفاصيل إضافية (الدور، الشقة، علامة مميزة)",
    city: "المدينة / المنطقة",
    governorate: "المحافظة",
    choose: "اختر",
    makeDefault: "اجعله الافتراضي",
    default: "العنوان الافتراضي",
    remove: "حذف",
    edit: "تعديل",
    cancel: "إلغاء",
    noAddresses: "لا توجد عناوين محفوظة بعد.",
    noOrders: "لم تقم بأي طلب بعد.",
    ordersLead: "تابع حالة طلباتك واستعرض تفاصيلها.",
    profileLead: "إدارة بياناتك الشخصية وإعدادات الأمان",
    addressesLead: "عناوين التوصيل التي تختار منها عند إتمام الطلب.",
    yourDetails: "بياناتك الشخصية",
    factAddress: "العنوان",
    factArea: "المدينة / المحافظة",
    factPhone: "رقم الموبايل",
    yourDetailsHint: "حدّث بيانات التواصل الخاصة بك",
    personalAccount: "حسابك الشخصي",
    accountSecurity: "أمان الحساب",
    passwordCardHint: "يمكنك تغيير كلمة المرور لحماية حسابك",
    savePassword: "حفظ كلمة المرور",
    orderTotal: "إجمالي الطلب",
    showDetails: "عرض التفاصيل",
    shop: "تسوق الآن",
    order: "طلب",
    placedAt: "تاريخ الطلب",
    status: "الحالة",
    payment: "الدفع",
    total: "الإجمالي",
    subtotal: "المنتجات",
    customization: "التخصيص",
    deliverTo: "التوصيل إلى",
    notes: "ملاحظات",
    quantity: "الكمية",
    logo: "شعار مرفق",
    summary: "ملخص الطلب",
    delivery: "عنوان التوصيل",
    saveAddress: "احفظ هذا العنوان لطلباتي القادمة",
    paymentMethod: "طريقة الدفع",
    noPayment: "لا توجد طريقة دفع متاحة حاليًا.",
    orderNotes: "ملاحظات للطلب (اختياري)",
    change: "تغيير",
    done: "تم",
    primaryAddress: "العنوان الأساسي",
    anotherAddress: "عنوان آخر",
    useSaved: "استخدام عنوان محفوظ",
    codHint: "تسدّد قيمة الطلب نقدًا عند استلامه.",
    addNote: "إضافة ملاحظة",
    notesHint: "اختياري، مثل موعد مناسب للتوصيل",
    assurePay: "لا تدفع شيئًا قبل استلام طلبك",
    followOrder: "يمكنك متابعة حالة طلبك في أي وقت من صفحة «طلباتي».",
    orderNumber: "رقم الطلب",
    whatNext: "ماذا يحدث الآن؟",
    stepReceived: "تم استلام الطلب",
    stepPreparing: "التجهيز",
    stepPreparingHint: "نجهّز طلبك بعناية",
    stepDelivery: "التوصيل",
    stepDeliveryHint: "يصلك الطلب على العنوان المحدد",
    stepDeliveryCod: "تسدّد قيمة الطلب نقدًا عند الاستلام",
    products: "المنتجات",
    yourNotes: "ملاحظاتك",
    keepShopping: "متابعة التسوق",
    place: "تأكيد الطلب",
    placing: "جارٍ تأكيد الطلب…",
    review: "راجع حقيبتك: بعض المنتجات لم تعد متاحة بالكمية المطلوبة.",
    backToBag: "العودة إلى السلة",
    emptyBag: "حقيبتك فارغة",
    thanks: "شكرًا لك! تم استلام طلبك",
    viewOrders: "عرض طلباتي",
    notFound: "لم نعثر على هذا الطلب في حسابك.",
    errors: {
      credentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
      locked: "محاولات كثيرة. حاول مرة أخرى بعد 15 دقيقة.",
      too_many_orders: "طلبات كثيرة من هذا الاتصال. حاول بعد ساعة، أو سجّل الدخول لإتمام الطلب.",
      order_limit: "طلبات كثيرة من هذا الاتصال. حاول مرة أخرى بعد ساعة.",
      open_orders: "لديك 3 طلبات قيد المراجعة بالفعل. سنتواصل معك لتأكيدها، ويمكنك الطلب مجددًا بعد ذلك أو التواصل معنا عبر واتساب.",
      exists: "يوجد حساب بهذا البريد بالفعل. سجّل الدخول.",
      invalid: "راجع الحقول المحددة.",
      stock: "الكمية المطلوبة غير متوفرة حاليًا لأحد المنتجات.",
      unavailable: "أحد المنتجات لم يعد متاحًا. راجع حقيبتك.",
      personalization: "بيانات التخصيص غير صالحة لأحد المنتجات.",
      address: "أكمل عنوان التوصيل.",
      payment: "طريقة الدفع هذه غير متاحة.",
      signed_out: "انتهت الجلسة. سجّل الدخول مرة أخرى.",
      send_failed: "تعذّر إرسال رمز التأكيد. حاول مرة أخرى بعد قليل.",
      generic: "تعذر إتمام العملية. حاول مرة أخرى.",
    } as Record<string, string>,
  },
  en: {
    login: "Sign in",
    register: "Create an account",
    signingIn: "Signing in…",
    registering: "Creating your account…",
    showPassword: "Show password",
    hidePassword: "Hide password",
    email: "Email",
    emailHint: "Use a Gmail, Yahoo, Hotmail, Outlook or iCloud email.",
    emailProvider:
      "We accept email from Gmail, Yahoo, Hotmail, Outlook or iCloud only.",
    emailInvalid:
      "Enter an email address in the correct format, such as name@example.com.",
    password: "Password",
    passwordHint:
      "At least 8 characters; not only numbers or a common password.",
    currentPasswordIncorrect: "Your current password is incorrect.",
    firstName: "First name",
    lastName: "Last name",
    phone: "Mobile number (for delivery)",
    phoneInvalid:
      "Enter a complete Egyptian mobile number starting with 010, 011, 012 or 015.",
    phoneRequired: "Enter the recipient's mobile number for delivery.",
    savedPhoneInvalid:
      "The mobile number for this address needs to be updated.",
    editAddresses: "Edit saved addresses",
    noAccount: "No account yet?",
    haveAccount: "Already have an account?",
    forgot: "Forgot your password?",
    loginToBuy: "Sign in to complete your purchase",
    registerToBuy: "Create an account to complete your purchase",
    profile: "Profile",
    addresses: "Saved addresses",
    orders: "My orders",
    save: "Save changes",
    saved: "Saved",
    logout: "Sign out",
    changePassword: "Change password",
    current: "Current password",
    newPassword: "New password",
    passwordChanged: "Password changed",
    addAddress: "Add address",
    newAddress: "New address",
    addressAdded: "Address added",
    addressUpdated: "Address updated",
    addressDefaultSet: "Default address updated",
    addressRemoved: "Address removed",
    recipient: "Recipient name",
    line1: "Address (street and building)",
    line2: "Details (floor, apartment, landmark)",
    city: "City / area",
    governorate: "Governorate",
    choose: "Choose",
    makeDefault: "Make default",
    default: "Default address",
    remove: "Remove",
    edit: "Edit",
    cancel: "Cancel",
    noAddresses: "No saved addresses yet.",
    noOrders: "You have not placed any orders yet.",
    ordersLead: "Follow your orders and review their details.",
    profileLead: "Manage your personal details and security settings",
    addressesLead: "The delivery addresses you choose from at checkout.",
    yourDetails: "Personal details",
    factAddress: "Address",
    factArea: "City / governorate",
    factPhone: "Mobile",
    yourDetailsHint: "Update your contact information",
    personalAccount: "Your personal account",
    accountSecurity: "Account security",
    passwordCardHint: "Change your password to protect your account",
    savePassword: "Save password",
    orderTotal: "Order total",
    showDetails: "View details",
    shop: "Shop now",
    order: "Order",
    placedAt: "Placed",
    status: "Status",
    payment: "Payment",
    total: "Total",
    subtotal: "Products",
    customization: "Personalization",
    deliverTo: "Deliver to",
    notes: "Notes",
    quantity: "Qty",
    logo: "Logo attached",
    summary: "Order summary",
    delivery: "Delivery address",
    saveAddress: "Save this address for next time",
    paymentMethod: "Payment method",
    noPayment: "No payment method is currently available.",
    orderNotes: "Order notes (optional)",
    change: "Change",
    done: "Done",
    primaryAddress: "Default address",
    anotherAddress: "Another address",
    useSaved: "Use a saved address",
    codHint: "You pay for your order in cash when it is delivered.",
    addNote: "Add a note",
    notesHint: "Optional, such as a convenient delivery time",
    assurePay: "You pay nothing before you receive your order",
    followOrder: "You can follow your order at any time from My orders.",
    orderNumber: "Order number",
    whatNext: "What happens next?",
    stepReceived: "Order received",
    stepPreparing: "Preparing",
    stepPreparingHint: "We prepare your order with care",
    stepDelivery: "Delivery",
    stepDeliveryHint: "Your order arrives at the chosen address",
    stepDeliveryCod: "You pay in cash on delivery",
    products: "Products",
    yourNotes: "Your notes",
    keepShopping: "Continue shopping",
    place: "Place order",
    placing: "Placing order…",
    review:
      "Review your bag: some items are no longer available in the requested quantity.",
    backToBag: "Back to bag",
    emptyBag: "Your bag is empty",
    thanks: "Thank you! Your order was received",
    viewOrders: "View my orders",
    notFound: "We could not find this order in your account.",
    errors: {
      credentials: "Incorrect email or password.",
      locked: "Too many attempts. Try again in 15 minutes.",
      too_many_orders: "Too many orders from this connection. Try again in an hour, or sign in to order.",
      order_limit: "Too many orders from this connection. Try again in an hour.",
      open_orders: "You already have 3 orders waiting for review. We will contact you to confirm them; you can order again after that or reach us on WhatsApp.",
      exists: "An account with this email already exists. Sign in instead.",
      invalid: "Check the highlighted fields.",
      stock: "The requested quantity of an item is not in stock.",
      unavailable: "An item is no longer available. Review your bag.",
      personalization: "The personalization of an item is not valid.",
      address: "Complete the delivery address.",
      payment: "This payment method is not available.",
      signed_out: "Your session ended. Sign in again.",
      send_failed:
        "We could not send the confirmation code. Try again shortly.",
      generic: "Something went wrong. Please try again.",
    } as Record<string, string>,
  },
};
type Copy = (typeof copy)["ar"];

export const statusLabels: Record<string, [string, string]> = {
  awaiting_payment: ["بانتظار الدفع", "Awaiting payment"],
  pending: ["قيد المراجعة", "Under review"],
  confirmed: ["تم التأكيد", "Confirmed"],
  preparing: ["قيد التجهيز", "Preparing"],
  shipped: ["تم الشحن", "Shipped"],
  delivered: ["تم التسليم", "Delivered"],
  cancelled: ["ملغي", "Cancelled"],
  returned: ["مرتجع", "Returned"],
};
export const paymentLabels: Record<string, [string, string]> = {
  cod: ["الدفع عند الاستلام", "Cash on delivery"],
  paymob_card: ["فيزا / ماستركارد عبر Paymob", "Visa / Mastercard via Paymob"],
  paid: ["مدفوع", "Paid"],
  refunded: ["مسترد", "Refunded"],
  partially_refunded: ["مسترد جزئيًا", "Partially refunded"],
};
const label = (
  map: Record<string, [string, string]>,
  key: string,
  locale: Locale,
) => map[key]?.[locale === "ar" ? 0 : 1] ?? key;

async function send(url: string, method: string, body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  if (!response) return { ok: false, status: 0, data: {} };
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}
const message = (t: Copy, data: { code?: string; fields?: FieldErrors }) =>
  data.fields?.phone
    ? phoneMessage(t, data.fields.phone)
    : t.errors[data.code || ""] || t.errors.generic;

function accountError(
  t: Copy,
  response: { status: number; data: { code?: string; fields?: FieldErrors } },
) {
  if (response.status === 401 || response.data.code === "signed_out")
    return t.errors.signed_out;
  if (
    response.status === 0 ||
    response.status === 403 ||
    response.status >= 500
  )
    return t.errors.generic;
  return message(t, response.data);
}

type FieldErrors = Record<string, unknown>;

function clearField(fields: FieldErrors, key: string): FieldErrors {
  if (!(key in fields)) return fields;
  const next = { ...fields };
  delete next[key];
  return next;
}

function focusField(form: HTMLFormElement, key: string | undefined) {
  if (!key) return;
  const field = form.elements.namedItem(key);
  if (field instanceof HTMLElement) field.focus();
}

function phoneMessage(t: Copy, issue: unknown) {
  return issue === "required" ? t.phoneRequired : t.phoneInvalid;
}

function AccessInput({
  icon: Icon,
  endAction,
  ...input
}: React.ComponentProps<"input"> & {
  icon?: LucideIcon;
  endAction?: React.ReactNode;
}) {
  if (!Icon) return <input {...input} />;
  return (
    <span className={styles.accessInput}>
      <Icon size={17} aria-hidden="true" />
      <input {...input} />
      {endAction}
    </span>
  );
}

function PhoneInput({
  t,
  icon,
  initial = "",
  required = false,
  disabled = false,
  error,
  onEdit,
}: {
  t: Copy;
  icon?: LucideIcon;
  initial?: string;
  required?: boolean;
  disabled?: boolean;
  error?: unknown;
  onEdit?: () => void;
}) {
  const id = useId();
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(Boolean(initial));
  const issue = error || (touched && egyptianMobileIssue(value, required));
  // No standing hint under the number; only a problem is shown.
  const hint = issue ? phoneMessage(t, issue) : null;
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{t.phone}</label>
      <AccessInput
        icon={icon}
        id={id}
        name="phone"
        type="tel"
        inputMode="tel"
        dir="ltr"
        autoComplete="tel"
        required={required}
        disabled={disabled}
        value={value}
        aria-invalid={issue ? true : undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onBlur={() => setTouched(true)}
        onInvalid={() => setTouched(true)}
        onChange={(event) => {
          setValue(event.target.value);
          onEdit?.();
        }}
      />
      {hint && (
        <small
          id={`${id}-hint`}
          className={issue ? styles.fieldError : styles.hint}
        >
          {hint}
        </small>
      )}
    </div>
  );
}

// ---------- Sign in / create account ----------
export function AuthForm({
  locale,
  mode,
  next,
}: {
  locale: Locale;
  mode: "login" | "register";
  next: string;
}) {
  const t = copy[locale];
  const base = `/${locale}`;
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<FieldErrors>({});
  // A new (or not yet confirmed) email: the emailed-code step.
  const [pending, setPending] = useState<{
    email: string;
    password: string;
    wait: number;
  } | null>(null);
  const emailId = useId();
  const passwordId = useId();
  const [showPassword, setShowPassword] = useState(false);
  const registration = mode === "register";
  const { syncAccount } = useStore();
  const query = next ? `?next=${encodeURIComponent(next)}` : "";
  // Sign in with Google: ?google=complete is the password step after Google;
  // any other value is a problem to report.
  const google = useSearchParams().get("google");
  if (registration && google === "complete")
    return (
      <GoogleCompletion
        locale={locale}
        next={next}
        done={async () => {
          await syncAccount();
          router.replace(`${base}/${next || "account"}`);
          router.refresh();
        }}
      />
    );
  if (pending)
    return (
      <div className={`auth-panel ${styles.auth}`}>
        <VerifyEmail
          locale={locale}
          email={pending.email}
          password={pending.password}
          wait={pending.wait}
          onBack={() => setPending(null)}
          onDone={async () => {
            await syncAccount();
            router.replace(`${base}/${next || "account"}`);
            router.refresh();
          }}
        />
      </div>
    );
  return (
    <div className={`auth-panel ${styles.auth}`}>
      {next === "checkout" && (
        <p className={styles.checkoutPrompt}>
          <ShoppingBag size={16} aria-hidden="true" />
          {registration ? t.registerToBuy : t.loginToBuy}
        </p>
      )}
      <form
        className={styles.authForm}
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const form = e.currentTarget;
          const values = Object.fromEntries(new FormData(form));
          const email = String(values.email).trim();
          const emailInput = form.elements.namedItem(
            "email",
          ) as HTMLInputElement;
          const [local, domain] = email.split("@");
          const problems: FieldErrors = {};
          if (registration && !String(values.firstName).trim())
            problems.firstName = "required";
          if (
            !email ||
            emailInput.validity.typeMismatch ||
            (registration &&
              (email.length > 254 ||
                local.length > 64 ||
                !domain?.includes(".") ||
                local.startsWith(".") ||
                local.endsWith(".") ||
                local.includes("..")))
          )
            problems.email = "invalid";
          const password = String(values.password);
          if (!password || (registration && password.length < 8))
            problems.password = "invalid";
          if (registration && egyptianMobileIssue(String(values.phone)))
            problems.phone = "invalid";
          setError("");
          setFields(problems);
          const firstProblem = Object.keys(problems)[0];
          if (firstProblem) {
            setError(t.errors.invalid);
            focusField(form, firstProblem);
            return;
          }
          setBusy(true);
          const result = await send(`/api/account/${mode}`, "POST", {
            ...values,
            locale,
          });
          if (
            result.data.verification &&
            (result.status === 202 || result.data.code === "unverified")
          ) {
            setShowPassword(false);
            setBusy(false);
            setPending({ ...result.data.verification, password });
            return;
          }
          if (!result.ok) {
            setBusy(false);
            setError(message(t, result.data));
            const rejected: FieldErrors = result.data.fields || {};
            setFields(rejected);
            focusField(form, Object.keys(rejected)[0]);
            return;
          }
          await syncAccount();
          router.replace(`${base}/${next || "account"}`);
          router.refresh();
        }}
      >
        {registration && (
          <div className={styles.row}>
            <label>
              {t.firstName}
              <AccessInput
                icon={UserRound}
                name="firstName"
                required
                autoComplete="given-name"
                aria-invalid={"firstName" in fields}
                onChange={() =>
                  setFields((previous) => clearField(previous, "firstName"))
                }
              />
            </label>
            <label>
              {t.lastName}
              <AccessInput
                icon={UserRound}
                name="lastName"
                autoComplete="family-name"
              />
            </label>
          </div>
        )}
        <div className={styles.field}>
          <label htmlFor={emailId}>{t.email}</label>
          <AccessInput
            icon={Mail}
            id={emailId}
            name="email"
            type="email"
            required
            autoComplete="email"
            dir="ltr"
            placeholder="name@example.com"
            aria-invalid={"email" in fields}
            aria-describedby={
              registration || "email" in fields ? `${emailId}-hint` : undefined
            }
            onChange={() =>
              setFields((previous) => clearField(previous, "email"))
            }
          />
          {(registration || "email" in fields) && (
            <small
              id={`${emailId}-hint`}
              className={"email" in fields ? styles.fieldError : styles.hint}
            >
              {fields.email === "provider"
                ? t.emailProvider
                : "email" in fields
                  ? t.emailInvalid
                  : t.emailHint}
            </small>
          )}
        </div>
        <div className={styles.field}>
          <div className={styles.passwordLabel}>
            <label htmlFor={passwordId}>{t.password}</label>
            {!registration && (
              <Link href={`${base}/forgot-password`}>{t.forgot}</Link>
            )}
          </div>
          <AccessInput
            icon={LockKeyhole}
            id={passwordId}
            name="password"
            type={showPassword ? "text" : "password"}
            required
            minLength={registration ? 8 : undefined}
            autoComplete={registration ? "new-password" : "current-password"}
            aria-invalid={"password" in fields}
            aria-describedby={registration ? "password-hint" : undefined}
            onChange={() =>
              setFields((previous) => clearField(previous, "password"))
            }
            endAction={
              <button
                type="button"
                className={styles.reveal}
                aria-controls={passwordId}
                onClick={() => setShowPassword((visible) => !visible)}
              >
                <span className="sr-only">
                  {showPassword ? t.hidePassword : t.showPassword}
                </span>
                {showPassword ? (
                  <EyeOff size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )}
              </button>
            }
          />
          {registration && (
            <small
              id="password-hint"
              className={"password" in fields ? styles.fieldError : styles.hint}
            >
              {t.passwordHint}
            </small>
          )}
        </div>
        {registration && (
          <PhoneInput
            t={t}
            icon={Phone}
            error={fields.phone}
            onEdit={() =>
              setFields((previous) => clearField(previous, "phone"))
            }
          />
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button" disabled={busy} aria-busy={busy}>
          {busy ? (registration ? t.registering : t.signingIn) : t[mode]}
          {!busy && <ArrowLeft size={18} aria-hidden="true" />}
        </button>
      </form>
      <GoogleButton locale={locale} next={next} problem={google} below />
      <Link className={styles.guestButton} href={`${base}/checkout?guest=1`}>
        {locale === "ar" ? "المتابعة كزائر بدون حساب" : "Continue as a guest"}
      </Link>
      <div className={styles.accessSwitch}>
        <span>{registration ? t.haveAccount : t.noAccount}</span>
        <Link href={`${base}/${registration ? "login" : "register"}${query}`}>
          {registration ? t.login : t.register}
        </Link>
      </div>
    </div>
  );
}

// ---------- Address form ----------
function AddressFields({
  t,
  locale,
  initial,
  phoneError,
  onPhoneEdit,
}: {
  t: Copy;
  locale: Locale;
  initial?: Partial<Address>;
  phoneError?: unknown;
  onPhoneEdit?: () => void;
}) {
  return (
    <div className={styles.addressForm}>
      <label>
        {t.recipient}
        <input
          name="name"
          required
          autoComplete="name"
          defaultValue={initial?.name}
        />
      </label>
      <PhoneInput
        t={t}
        initial={initial?.phone}
        required
        error={phoneError}
        onEdit={onPhoneEdit}
      />
      <label className={styles.wide}>
        {t.line1}
        <input
          name="line1"
          required
          autoComplete="address-line1"
          defaultValue={initial?.line1}
        />
      </label>
      <label className={styles.wide}>
        {t.line2}
        <input
          name="line2"
          autoComplete="address-line2"
          defaultValue={initial?.line2}
        />
      </label>
      <label>
        {t.city}
        <input
          name="city"
          required
          autoComplete="address-level2"
          defaultValue={initial?.city}
        />
      </label>
      <label>
        {t.governorate}
        <select
          name="governorate"
          required
          defaultValue={initial?.governorate || ""}
        >
          <option value="" disabled>
            {t.choose}
          </option>
          {governorates.map(([ar, en]) => (
            <option key={ar} value={ar}>
              {locale === "ar" ? ar : en}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
const governorateName = (value: string, locale: Locale) =>
  locale === "ar"
    ? value
    : (governorates.find(([ar]) => ar === value)?.[1] ?? value);
function AddressText({
  address,
  locale,
}: {
  address: Omit<Address, "id" | "isDefault">;
  locale: Locale;
}) {
  return (
    <address className={styles.address}>
      <strong>{address.name}</strong>
      <span>{[address.line1, address.line2].filter(Boolean).join("، ")}</span>
      <span>
        {address.city} · {governorateName(address.governorate, locale)}
      </span>
      <span>
        <bdi dir="ltr">{address.phone}</bdi>
      </span>
    </address>
  );
}

// ---------- Account ----------
function AccountPasswordCard({
  t,
  onSaved,
  onError,
}: {
  t: Copy;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const currentPassword = useRef<HTMLInputElement>(null);
  const wasOpen = useRef(false);
  const formId = useId();
  const titleId = useId();
  const hintId = useId();
  const newPasswordId = useId();

  useEffect(() => {
    if (open) currentPassword.current?.focus();
    else if (wasOpen.current) trigger.current?.focus();
    wasOpen.current = open;
  }, [open]);

  const close = () => {
    setOpen(false);
  };

  return (
    <section className={styles.accountCard} aria-labelledby={titleId}>
      <div className={styles.securityHead}>
        <div className={styles.cardHead}>
          <span className={styles.cardIcon} aria-hidden="true">
            <LockKeyhole size={20} strokeWidth={1.6} />
          </span>
          <div>
            <h2 id={titleId}>{t.accountSecurity}</h2>
            <p>{t.passwordCardHint}</p>
          </div>
        </div>
        <button
          ref={trigger}
          type="button"
          className={`button secondary ${styles.outlineAction}`}
          aria-expanded={open}
          aria-controls={formId}
          disabled={saving}
          onClick={() => (open ? close() : setOpen(true))}
        >
          {t.changePassword}
        </button>
      </div>
      <div id={formId} hidden={!open}>
        {open && (
          <form
            className={styles.passwordForm}
            aria-label={t.changePassword}
            aria-busy={saving}
            onSubmit={async (e) => {
              e.preventDefault();
              if (saving) return;
              const form = e.currentTarget;
              onError("");
              setSaving(true);
              const r = await send(
                "/api/account/password",
                "POST",
                Object.fromEntries(new FormData(form)),
              );
              setSaving(false);
              if (r.ok) {
                form.reset();
                onSaved(t.passwordChanged);
                close();
              } else {
                onError(
                  r.status === 400 && r.data.code === "credentials"
                    ? t.currentPasswordIncorrect
                    : r.status === 400 &&
                        r.data.code === "invalid" &&
                        r.data.fields?.new
                      ? t.passwordHint
                      : accountError(t, r),
                );
              }
            }}
          >
            <div className={`${styles.fieldGrid} ${styles.passwordFields}`}>
              <label>
                {t.current}
                <input
                  ref={currentPassword}
                  name="current"
                  type="password"
                  required
                  autoComplete="current-password"
                />
              </label>
              <div className={styles.field}>
                <label htmlFor={newPasswordId}>{t.newPassword}</label>
                <input
                  id={newPasswordId}
                  name="new"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  aria-describedby={hintId}
                />
                <small id={hintId} className={styles.hint}>
                  {t.passwordHint}
                </small>
              </div>
            </div>
            <div className={styles.cardFoot}>
              <button
                className={`button ${styles.primaryAction}`}
                disabled={saving}
              >
                {t.savePassword}
              </button>
              <button
                type="button"
                className={`button secondary ${styles.outlineAction}`}
                disabled={saving}
                onClick={close}
              >
                {t.cancel}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

export function AccountArea({
  locale,
  tab,
  customer,
  addresses: initialAddresses,
  orders,
}: {
  locale: Locale;
  tab: "profile" | "addresses" | "orders";
  customer: Customer;
  addresses: Address[];
  orders: Order[];
}) {
  const t = copy[locale];
  const base = `/${locale}`;
  const router = useRouter();
  const [addresses, setAddresses] = useState(initialAddresses);
  // Cancelled orders the customer removed from this list during this visit.
  const [removed, setRemoved] = useState<number[]>([]);
  // A small confirmation popup after removing an order.
  const [removedPopup, setRemovedPopup] = useState<number | null>(null);
  // My orders stays current while it is open: staff confirming or shipping an
  // order shows here within seconds, without reloading the page.
  const [freshOrders, setFreshOrders] = useState<Order[] | null>(null);
  useEffect(() => {
    if (tab !== "orders") return;
    let busy = false;
    const load = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      const r = await fetch("/api/account/orders", { cache: "no-store" }).catch(
        () => null,
      );
      const data = r?.ok ? await r.json().catch(() => null) : null;
      if (Array.isArray(data?.orders)) setFreshOrders(data.orders);
      busy = false;
    };
    const timer = window.setInterval(load, 10000);
    document.addEventListener("visibilitychange", load);
    window.addEventListener("focus", load);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("focus", load);
    };
  }, [tab]);
  const listedOrders = (freshOrders ?? orders).filter(
    (o) => !removed.includes(o.number),
  );
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const profileBusy = useRef(false);
  const profileSaveButton = useRef<HTMLButtonElement>(null);
  const profileReturnFocus = useRef<HTMLElement | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const logoutBusy = useRef(false);
  const logoutReturnFocus = useRef<HTMLButtonElement | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [addressPending, setAddressPending] = useState(false);
  const addressBusy = useRef(false);
  const newAddressForm = useRef<HTMLFormElement>(null);
  const editAddressForm = useRef<HTMLFormElement>(null);
  const addressButtons = useRef(new Map<string, HTMLButtonElement>());
  const addressFocus = useRef<string | null>(null);

  // Disabling the active control can move focus to the document. Restore it
  // after the request, unless the customer deliberately focused another control.
  useEffect(() => {
    if (profileSaving || !profileReturnFocus.current) return;
    const previous = profileReturnFocus.current;
    profileReturnFocus.current = null;
    if (document.activeElement === document.body) {
      (previous.isConnected ? previous : profileSaveButton.current)?.focus();
    }
  }, [profileSaving]);

  useEffect(() => {
    if (loggingOut || !logoutReturnFocus.current) return;
    const previous = logoutReturnFocus.current;
    logoutReturnFocus.current = null;
    if (document.activeElement === document.body && previous.isConnected) {
      previous.focus();
    }
  }, [loggingOut]);

  // Focus after forms mount or actions are re-enabled. Closing an editor should
  // not leave keyboard users focused on a control that has been removed.
  useEffect(() => {
    if (addressPending || !addressFocus.current) return;
    const target = addressFocus.current;
    const control =
      target === "new-form"
        ? newAddressForm.current?.querySelector<HTMLInputElement>("input")
        : target === "edit-form"
          ? editAddressForm.current?.querySelector<HTMLInputElement>("input")
          : addressButtons.current.get(target);
    (
      control ??
      addressButtons.current.get("add") ??
      editAddressForm.current?.querySelector<HTMLInputElement>("input") ??
      newAddressForm.current?.querySelector<HTMLInputElement>("input")
    )?.focus();
    addressFocus.current = null;
  }, [adding, editing, addresses, addressPending]);

  const changeAddress = async ({
    url,
    method,
    body,
    success,
    onSuccess,
    retryFocus,
  }: {
    url: string;
    method: "POST" | "PUT" | "DELETE";
    body?: unknown;
    success: string;
    onSuccess: (nextAddresses: Address[]) => void;
    retryFocus: string;
  }) => {
    // The ref guards the interval before React renders disabled buttons, too.
    if (addressBusy.current) return;
    addressBusy.current = true;
    setAddressPending(true);
    setError("");
    setNotice("");
    try {
      const r = await send(url, method, body);
      if (r.ok) {
        setAddresses(r.data.addresses);
        onSuccess(r.data.addresses);
        done(success);
      } else {
        addressFocus.current = retryFocus;
        setError(message(t, r.data));
      }
    } finally {
      addressBusy.current = false;
      setAddressPending(false);
    }
  };
  const { signOut } = useStore();
  const tabs = [
    ["profile", t.profile],
    ["addresses", t.addresses],
    ["orders", t.orders],
  ] as const;
  const ordersTab = tab === "orders";
  const accountLabel = locale === "ar" ? "حسابي" : "My account";
  const done = (text: string) => {
    setError("");
    setNotice(text);
  };
  return (
    <div className={styles.ordersLayout}>
      <nav className={styles.ordersNav} aria-label={accountLabel}>
        <div className={styles.ordersIdentity}>
          <span className={styles.ordersAvatar} aria-hidden="true">
            <UserRound size={24} strokeWidth={1.6} />
          </span>
          <span>
            <strong>
              {[customer.firstName, customer.lastName]
                .filter(Boolean)
                .join(" ")}
            </strong>
            <span>{t.personalAccount}</span>
          </span>
        </div>
        {tabs.map(([key, name]) => {
          const Icon =
            key === "profile"
              ? UserRound
              : key === "addresses"
                ? MapPin
                : Package;
          return (
            <Link
              key={key}
              className={tab === key ? "active" : ""}
              aria-current={tab === key ? "page" : undefined}
              href={`${base}/account/${key}`}
            >
              <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
              {name}
            </Link>
          );
        })}
        <button
          type="button"
          className={styles.logout}
          disabled={loggingOut}
          aria-busy={loggingOut}
          onClick={async (e) => {
            if (logoutBusy.current) return;
            const trigger = e.currentTarget;
            logoutBusy.current = true;
            setLoggingOut(true);
            setError("");
            setNotice("");
            try {
              const response = await send("/api/account/logout", "POST");
              if (response.ok) {
                signOut();
                router.replace(`${base}/login`);
                router.refresh();
              } else {
                logoutReturnFocus.current = trigger;
                setError(accountError(t, response));
              }
            } finally {
              logoutBusy.current = false;
              setLoggingOut(false);
            }
          }}
        >
          <LogOut size={17} aria-hidden="true" />
          {t.logout}
        </button>
      </nav>
      <div className={styles.panel}>
        <div className={styles.ordersHeading}>
          <div>
            <h1 className={styles.ordersTitle}>
              {ordersTab
                ? t.orders
                : tab === "addresses"
                  ? t.addresses
                  : t.profile}
            </h1>
            <p>
              {ordersTab
                ? t.ordersLead
                : tab === "addresses"
                  ? t.addressesLead
                  : t.profileLead}
            </p>
          </div>
        </div>
        {notice && <Popup message={notice} onDone={() => setNotice("")} />}
        {error && (
          <Popup message={error} tone="error" onDone={() => setError("")} />
        )}
        {tab === "profile" && (
          <>
            <form
              className={styles.accountCard}
              aria-labelledby="profile-details-title"
              aria-busy={profileSaving}
              onSubmit={async (e) => {
                e.preventDefault();
                if (profileBusy.current) return;
                // Snapshot before disabling inputs; disabled fields are omitted
                // by FormData. The ref also guards same-tick submissions.
                const values = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                const active = document.activeElement;
                profileReturnFocus.current =
                  active instanceof HTMLElement &&
                  e.currentTarget.contains(active)
                    ? active
                    : null;
                profileBusy.current = true;
                setProfileSaving(true);
                setError("");
                setNotice("");
                try {
                  const r = await send("/api/account/me", "PUT", values);
                  if (r.ok) {
                    // Refresh can remount the phone field after its value changes.
                    if (profileReturnFocus.current)
                      profileReturnFocus.current = profileSaveButton.current;
                    done(t.saved);
                    router.refresh();
                  } else setError(accountError(t, r));
                } finally {
                  profileBusy.current = false;
                  setProfileSaving(false);
                }
              }}
            >
              <div className={styles.cardHead}>
                <span className={styles.cardIcon} aria-hidden="true">
                  <UserRound size={18} strokeWidth={1.7} />
                </span>
                <div>
                  <h2 id="profile-details-title">{t.yourDetails}</h2>
                  <p>{t.yourDetailsHint}</p>
                </div>
              </div>
              <div className={styles.fieldGrid}>
                <label>
                  {t.firstName}
                  <input
                    name="firstName"
                    required
                    disabled={profileSaving}
                    defaultValue={customer.firstName}
                    autoComplete="given-name"
                  />
                </label>
                <label>
                  {t.lastName}
                  <input
                    name="lastName"
                    disabled={profileSaving}
                    defaultValue={customer.lastName}
                    autoComplete="family-name"
                  />
                </label>
                <label>
                  {t.email}
                  <input
                    value={customer.email}
                    readOnly
                    dir="ltr"
                    disabled={profileSaving}
                  />
                </label>
                <PhoneInput
                  key={customer.phone}
                  t={t}
                  initial={customer.phone}
                  disabled={profileSaving}
                />
              </div>
              <div className={styles.cardFoot}>
                <button
                  ref={profileSaveButton}
                  className={`button ${styles.primaryAction}`}
                  disabled={profileSaving}
                >
                  {t.save}
                </button>
              </div>
            </form>
            <AccountPasswordCard t={t} onSaved={done} onError={setError} />
          </>
        )}
        {tab === "addresses" && (
          <>
            {adding && (
              <form
                ref={newAddressForm}
                className={styles.card}
                aria-label={t.newAddress}
                aria-busy={addressPending}
                onSubmit={async (e) => {
                  e.preventDefault();
                  await changeAddress({
                    url: "/api/account/addresses",
                    method: "POST",
                    body: Object.fromEntries(new FormData(e.currentTarget)),
                    success: t.addressAdded,
                    onSuccess: () => {
                      addressFocus.current = "add";
                      setAdding(false);
                    },
                    retryFocus: "new-form",
                  });
                }}
              >
                <h3>{t.newAddress}</h3>
                <AddressFields
                  t={t}
                  locale={locale}
                  initial={{
                    name: `${customer.firstName} ${customer.lastName}`.trim(),
                    phone: customer.phone,
                  }}
                />
                <div className={styles.actions}>
                  <button
                    className={`button ${styles.primaryAction}`}
                    disabled={addressPending}
                  >
                    {t.save}
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    disabled={addressPending}
                    onClick={() => {
                      addressFocus.current = "add";
                      setAdding(false);
                    }}
                  >
                    {t.cancel}
                  </button>
                </div>
              </form>
            )}
            {addresses.length === 0 && !adding && (
              <p className={`muted ${styles.accountCard}`}>{t.noAddresses}</p>
            )}
            <ul className={styles.addressList} aria-busy={addressPending}>
              {addresses.map((a) => (
                <li
                  key={a.id}
                  className={`${styles.card} ${editing === a.id ? "" : styles.savedAddress}`}
                >
                  {editing === a.id ? (
                    <form
                      ref={editAddressForm}
                      aria-label={`${t.edit}: ${a.line1}`}
                      aria-busy={addressPending}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await changeAddress({
                          url: `/api/account/addresses/${a.id}`,
                          method: "PUT",
                          body: Object.fromEntries(
                            new FormData(e.currentTarget),
                          ),
                          success: t.addressUpdated,
                          onSuccess: () => {
                            addressFocus.current = `edit:${a.id}`;
                            setEditing(null);
                          },
                          retryFocus: "edit-form",
                        });
                      }}
                    >
                      <AddressFields t={t} locale={locale} initial={a} />
                      <div className={styles.actions}>
                        <button
                          className={`button ${styles.primaryAction}`}
                          disabled={addressPending}
                        >
                          {t.save}
                        </button>
                        <button
                          type="button"
                          className="button secondary"
                          disabled={addressPending}
                          onClick={() => {
                            addressFocus.current = `edit:${a.id}`;
                            setEditing(null);
                          }}
                        >
                          {t.cancel}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className={styles.addressHead}>
                        <span className={styles.addressPin} aria-hidden="true">
                          <MapPin size={18} strokeWidth={1.7} />
                        </span>
                        <strong className={styles.addressName}>{a.name}</strong>
                        {a.isDefault && (
                          <span className={styles.badge}>
                            <Star size={13} aria-hidden="true" />
                            {t.default}
                          </span>
                        )}
                      </div>
                      <dl className={styles.addressFacts}>
                        <div>
                          <dt>{t.factAddress}</dt>
                          <dd>
                            {[a.line1, a.line2].filter(Boolean).join("، ")}
                          </dd>
                        </div>
                        <div>
                          <dt>{t.factArea}</dt>
                          <dd>
                            {a.city} · {governorateName(a.governorate, locale)}
                          </dd>
                        </div>
                        <div>
                          <dt>{t.factPhone}</dt>
                          <dd>
                            <bdi dir="ltr">{a.phone}</bdi>
                          </dd>
                        </div>
                      </dl>
                      <div className={styles.addressActions}>
                        <button
                          ref={(button) => {
                            if (button)
                              addressButtons.current.set(
                                `edit:${a.id}`,
                                button,
                              );
                            else addressButtons.current.delete(`edit:${a.id}`);
                          }}
                          type="button"
                          className={styles.addressAction}
                          disabled={addressPending}
                          onClick={() => {
                            addressFocus.current = "edit-form";
                            setEditing(a.id);
                          }}
                        >
                          <Pencil size={15} aria-hidden="true" />
                          {t.edit}
                        </button>
                        {!a.isDefault && (
                          <button
                            ref={(button) => {
                              if (button)
                                addressButtons.current.set(
                                  `default:${a.id}`,
                                  button,
                                );
                              else
                                addressButtons.current.delete(
                                  `default:${a.id}`,
                                );
                            }}
                            type="button"
                            className={styles.addressAction}
                            disabled={addressPending}
                            onClick={async () => {
                              await changeAddress({
                                url: `/api/account/addresses/${a.id}`,
                                method: "PUT",
                                body: { ...a, isDefault: true },
                                success: t.addressDefaultSet,
                                onSuccess: () => {
                                  addressFocus.current = `edit:${a.id}`;
                                },
                                retryFocus: `default:${a.id}`,
                              });
                            }}
                          >
                            <Star size={15} aria-hidden="true" />
                            {t.makeDefault}
                          </button>
                        )}
                        <button
                          ref={(button) => {
                            if (button)
                              addressButtons.current.set(
                                `delete:${a.id}`,
                                button,
                              );
                            else
                              addressButtons.current.delete(`delete:${a.id}`);
                          }}
                          type="button"
                          className={`${styles.addressAction} ${styles.addressRemove}`}
                          aria-label={`${t.remove}: ${a.line1}`}
                          disabled={addressPending}
                          onClick={async () => {
                            const index = addresses.findIndex(
                              (address) => address.id === a.id,
                            );
                            await changeAddress({
                              url: `/api/account/addresses/${a.id}`,
                              method: "DELETE",
                              success: t.addressRemoved,
                              onSuccess: (nextAddresses) => {
                                const next =
                                  nextAddresses[
                                    Math.min(index, nextAddresses.length - 1)
                                  ];
                                addressFocus.current = next
                                  ? `edit:${next.id}`
                                  : "add";
                              },
                              retryFocus: `delete:${a.id}`,
                            });
                          }}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          {t.remove}
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {!adding && (
              <button
                ref={(button) => {
                  if (button) addressButtons.current.set("add", button);
                  else addressButtons.current.delete("add");
                }}
                type="button"
                className={styles.addAddress}
                disabled={addressPending}
                onClick={() => {
                  addressFocus.current = "new-form";
                  setAdding(true);
                }}
              >
                <Plus size={18} aria-hidden="true" />
                {t.addAddress}
              </button>
            )}
          </>
        )}
        {tab === "orders" && (
          <>
            {removedPopup !== null && (
              <Popup
                message={
                  <>
                    {locale === "ar" ? "تم حذف الطلب بنجاح" : "Order removed"}{" "}
                    <bdi dir="ltr">#{removedPopup}</bdi>
                  </>
                }
                onDone={() => setRemovedPopup(null)}
              />
            )}
            {listedOrders.length === 0 ? (
              <Empty
                icon={<Package size={40} />}
                title={t.noOrders}
                href={`${base}/products`}
                label={t.shop}
              />
            ) : (
              <ul className={styles.orders}>
                {listedOrders.map((o) => (
                  <ManageableOrder
                    key={o.number}
                    locale={locale}
                    initial={o}
                    onRemoved={() => {
                      setRemoved((r) => [...r, o.number]);
                      setRemovedPopup(o.number);
                    }}
                  />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ---------- Order details ----------
const orderChanges = {
  ar: {
    delivery: "تعديل عنوان التوصيل والموبايل",
    editAddress: "تعديل العنوان",
    items: "تعديل المنتجات",
    cancel: "إلغاء الطلب",
    cancelAsk: "تأكيد إلغاء الطلب؟",
    cancelText: "بعد التأكيد سيُلغى الطلب بالكامل.",
    cancelConfirm: "تأكيد الإلغاء",
    close: "رجوع",
    saved: "تم تعديل الطلب.",
    cancelled: "تم إلغاء الطلب.",
    order_locked: "حالة الطلب الحالية لا تسمح بهذا الإجراء.",
    order_changed:
      "تغيّرت بيانات الطلب. راجع التفاصيل الحالية قبل المحاولة مرة أخرى.",
    unavailable:
      "أحد المنتجات أو الخيارات لم يعد متاحًا. راجع المنتجات المختارة.",
    itemsError:
      "راجع المنتجات والكميات. يجب أن يبقى منتج واحد على الأقل في الطلب.",
  },
  en: {
    delivery: "Edit delivery address and mobile number",
    editAddress: "Edit address",
    items: "Edit products",
    cancel: "Cancel order",
    cancelAsk: "Confirm cancellation?",
    cancelText: "Confirming will cancel the entire order.",
    cancelConfirm: "Confirm cancellation",
    close: "Back",
    saved: "Order updated.",
    cancelled: "Order cancelled.",
    order_locked: "The order's current status prevents this action.",
    order_changed:
      "The order changed. Review the current details before trying again.",
    unavailable:
      "A product or option is no longer available. Review your selections.",
    itemsError:
      "Review the products and quantities. The order needs at least one product.",
  },
};
type OrderMode = "delivery" | "items" | "cancel";

export function ManageableOrder({
  locale,
  initial,
  onRemoved,
}: {
  locale: Locale;
  initial: Order;
  // A cancelled order the customer removed from their list.
  onRemoved?: () => void;
}) {
  const t = copy[locale];
  const text = orderChanges[locale];
  const [updated, setUpdated] = useState<Order | null>(null);
  const order =
    updated && updated.version >= initial.version ? updated : initial;
  const cancelled = order.status === "cancelled";
  const cancelledByStore = cancelled && order.cancelledBy === "store";
  const [removeAsk, setRemoveAsk] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // Public card data: photos for the items, and stock for "order again".
  const catalog = useCatalogItems(
    order.items.flatMap((i) => (i.productId ? [i.productId] : [])),
    true,
  );
  const [mode, setMode] = useState<OrderMode | null>(null);
  const [editVersion, setEditVersion] = useState("");
  const [lines, setLines] = useState<OrderDraftLine[]>([]);
  const [phoneError, setPhoneError] = useState<unknown>("");
  const [notice, setNotice] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const labelId = useId();
  const endpoint = `/api/account/orders/${order.number}`;
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const editorRef = useRef<HTMLFormElement>(null);
  const deliveryTrigger = useRef<HTMLButtonElement>(null);
  const itemsTrigger = useRef<HTMLButtonElement>(null);
  const cancelTrigger = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const returnMode = useRef<OrderMode | null>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (busy || !moveFocus.current) return;
    if (!detailsRef.current?.open) {
      summaryRef.current?.focus();
    } else if (mode) {
      const field =
        mode === "delivery"
          ? editorRef.current?.elements.namedItem("name")
          : mode === "items"
            ? (editorRef.current?.querySelector('input[type="number"]') ??
              editorRef.current?.querySelector(
                'button[aria-haspopup="dialog"]',
              ))
            : backButton.current;
      if (field instanceof HTMLElement) field.focus();
      else backButton.current?.focus();
    } else {
      const trigger =
        returnMode.current === "delivery"
          ? deliveryTrigger.current
          : returnMode.current === "items"
            ? itemsTrigger.current
            : cancelTrigger.current;
      // Cancellation or a newer order status can remove the original action.
      (trigger ?? summaryRef.current)?.focus();
    }
    moveFocus.current = false;
  }, [mode, busy]);

  function open(next: OrderMode) {
    setNotice("");
    setProblem("");
    setPhoneError("");
    if (next === "items") setLines(orderDraft(order.items, locale));
    setEditVersion(order.version);
    returnMode.current = next;
    moveFocus.current = true;
    setMode(next);
  }

  function closeEditor() {
    moveFocus.current = true;
    setMode(null);
    setProblem("");
  }

  async function submit(form: HTMLFormElement) {
    if (busy || !mode) return;
    setProblem("");
    setPhoneError("");
    const values = Object.fromEntries(new FormData(form));
    if (mode === "delivery") {
      const issue = egyptianMobileIssue(String(values.phone ?? ""), true);
      if (issue) {
        setPhoneError(issue);
        focusField(form, "phone");
        return;
      }
    }
    setBusy(true);
    const response = await send(endpoint, "POST", {
      action: mode === "cancel" ? "cancel" : "edit",
      version: editVersion,
      ...(mode === "delivery" && { address: values }),
      ...(mode === "items" && {
        items: lines.map((line) =>
          "id" in line
            ? { id: line.id, quantity: line.quantity }
            : { variantId: line.variantId, quantity: line.quantity },
        ),
      }),
    });
    if (response.ok) {
      setUpdated(response.data.order);
      setNotice(mode === "cancel" ? text.cancelled : text.saved);
      closeEditor();
    } else {
      const code: unknown = response.data.code;
      if (code === "order_locked" || code === "order_changed") {
        const latest = await send(endpoint, "GET");
        if (latest.ok) setUpdated(latest.data.order);
        closeEditor();
        setProblem(text[code]);
      } else if (code === "unavailable") {
        setProblem(text.unavailable);
      } else if (code === "quantity" || code === "items") {
        setProblem(text.itemsError);
      } else if (mode === "delivery" && response.data.fields?.phone) {
        setPhoneError(response.data.fields.phone);
        focusField(form, "phone");
      } else {
        setProblem(message(t, response.data));
      }
    }
    setBusy(false);
  }

  const edit = order.selfService?.edit;
  const cancel = order.selfService?.cancel;
  const coverPhoto = order.items
    .map(
      (item) =>
        catalog.products.find((p) => p.id === item.productId)?.image?.url,
    )
    .find(Boolean);
  return (
    <li>
      {notice && <Popup message={notice} onDone={() => setNotice("")} />}
      {!mode && problem && (
        <Popup message={problem} tone="error" onDone={() => setProblem("")} />
      )}
      <details
        ref={detailsRef}
        className={styles.orderCard}
        onToggle={(event) => setExpanded(event.currentTarget.open)}
      >
        <summary ref={summaryRef}>
          <span className={styles.orderIcon} aria-hidden="true">
            {coverPhoto ? (
              <img src={coverPhoto} alt="" loading="lazy" />
            ) : (
              <Package size={20} strokeWidth={1.6} />
            )}
          </span>
          <span className={styles.orderHeading}>
            <strong>
              {t.order} #{order.number}
            </strong>
            <span>
              <time dateTime={order.placedAt}>
                {new Date(order.placedAt).toLocaleDateString(
                  locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB",
                  { dateStyle: "long" },
                )}
              </time>
              {" · "}
              {pieces(
                order.items.reduce((sum, item) => sum + item.quantity, 0),
                locale,
              )}
            </span>
          </span>
          <span
            className={`${styles.status} ${styles[`s_${order.status}`] || ""}`}
          >
            {cancelledByStore
              ? locale === "ar"
                ? "ملغي من المتجر"
                : "Cancelled by the store"
              : label(statusLabels, order.status, locale)}
          </span>
          <span className={styles.orderTotal}>
            <strong className={cancelled ? styles.voidTotal : undefined}>
              {money(order.total, locale)}
            </strong>
            <span className="sr-only">
              {expanded ? t.orderTotal : t.showDetails}
            </span>
          </span>
          {cancelled && onRemoved && (
            <button
              type="button"
              className={styles.removeOrder}
              aria-label={
                locale === "ar"
                  ? `حذف الطلب #${order.number} من طلباتي`
                  : `Remove order #${order.number} from my orders`
              }
              aria-expanded={removeAsk}
              onClick={(event) => {
                // Asks, without opening or closing the card.
                event.preventDefault();
                event.stopPropagation();
                setRemoveAsk(true);
              }}
            >
              <Trash2 size={16} aria-hidden="true" />
              <span>{locale === "ar" ? "حذف" : "Remove"}</span>
            </button>
          )}
          <ChevronDown
            className={styles.orderChevron}
            size={20}
            aria-hidden="true"
          />
        </summary>
        <div className={styles.orderCardBody}>
          {mode ? (
            <form
              ref={editorRef}
              className={styles.orderChangeForm}
              aria-labelledby={labelId}
              onSubmit={(event) => {
                event.preventDefault();
                void submit(event.currentTarget);
              }}
            >
              <h3 id={labelId}>
                {mode === "cancel" ? text.cancelAsk : text[mode]}
              </h3>
              {mode === "delivery" && (
                <AddressFields
                  t={t}
                  locale={locale}
                  initial={order.shippingAddress}
                  phoneError={phoneError}
                  onPhoneEdit={() => setPhoneError("")}
                />
              )}
              {mode === "items" && (
                <OrderItemsEditor
                  lines={lines}
                  locale={locale}
                  onChange={setLines}
                />
              )}
              {mode === "cancel" && <p className="muted">{text.cancelText}</p>}
              {problem && (
                <p className="error" role="alert">
                  {problem}
                </p>
              )}
              <div className={styles.orderFormActions}>
                <button
                  className={`button ${mode === "cancel" ? styles.cancelOrder : ""}`}
                  disabled={busy || (mode === "items" && !lines.length)}
                >
                  {mode === "cancel" ? text.cancelConfirm : t.save}
                </button>
                <button
                  ref={backButton}
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={closeEditor}
                >
                  {text.close}
                </button>
              </div>
            </form>
          ) : (
            <>
              {cancelled && (
                <OrderAgain locale={locale} order={order} catalog={catalog} />
              )}
              <OrderDetails
                locale={locale}
                order={order}
                products={catalog.products}
              />
              {(edit || cancel) && (
                <div className={styles.orderActions}>
                  {edit && (
                    <>
                      <button
                        ref={deliveryTrigger}
                        type="button"
                        className={styles.editAction}
                        onClick={() => open("delivery")}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        {text.editAddress}
                      </button>
                      <button
                        ref={itemsTrigger}
                        type="button"
                        className={styles.editAction}
                        onClick={() => open("items")}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        {text.items}
                      </button>
                    </>
                  )}
                  {cancel && (
                    <button
                      ref={cancelTrigger}
                      type="button"
                      className={styles.cancelAction}
                      onClick={() => open("cancel")}
                    >
                      {text.cancel}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </details>
      {removeAsk && onRemoved && (
        <RemoveOrder
          locale={locale}
          number={order.number}
          close={() => setRemoveAsk(false)}
          onRemoved={onRemoved}
        />
      )}
    </li>
  );
}

// Confirms removing a cancelled order from the customer's own list. The store
// keeps the order, its history and its sales record.
function RemoveOrder({
  locale,
  number,
  close,
  onRemoved,
}: {
  locale: Locale;
  number: number;
  close: () => void;
  onRemoved: () => void;
}) {
  const [removing, setRemoving] = useState(false);
  const [problem, setProblem] = useState("");
  const ar = locale === "ar";
  return (
    <div
      className={styles.removeConfirm}
      role="group"
      aria-label={ar ? "تأكيد الحذف" : "Confirm removal"}
    >
      <span>
        {ar
          ? `سيُحذف الطلب #${number} من قائمة طلباتك ولن تستطيع استرجاعه.`
          : `Order #${number} will be removed from your list for good.`}
      </span>
      <button
        type="button"
        className={`button ${styles.removeConfirmButton}`}
        disabled={removing}
        onClick={async () => {
          setRemoving(true);
          setProblem("");
          const response = await fetch(`/api/account/orders/${number}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "hide" }),
          }).catch(() => null);
          setRemoving(false);
          if (response?.ok) {
            onRemoved();
            return;
          }
          setProblem(
            ar
              ? "تعذر حذف الطلب. حاول مرة أخرى."
              : "The order couldn't be removed. Try again.",
          );
        }}
      >
        {removing
          ? ar
            ? "جارٍ الحذف…"
            : "Removing…"
          : ar
            ? "تأكيد الحذف"
            : "Remove"}
      </button>
      <button
        type="button"
        className="button secondary"
        disabled={removing}
        onClick={close}
      >
        {ar ? "رجوع" : "Go back"}
      </button>
      {problem && (
        <Popup message={problem} tone="error" onDone={() => setProblem("")} />
      )}
    </div>
  );
}

// A cancelled order: what happened, and a button that puts its products back
// in the bag (those still sold and in stock), then opens the bag.
function OrderAgain({
  locale,
  order,
  catalog,
}: {
  locale: Locale;
  order: Order;
  catalog: { loaded: boolean; products: CardProduct[] };
}) {
  const router = useRouter();
  const { add } = useStore();
  const [problem, setProblem] = useState("");
  const ar = locale === "ar";
  const lines = order.items.flatMap((item) => {
    const product = catalog.products.find((p) => p.id === item.productId);
    const variant = product?.variants.find((v) => v.id === item.variantId);
    return product && variant && available(variant)
      ? [{ product, variant, item }]
      : [];
  });
  const message =
    order.cancelledBy === "store"
      ? ar
        ? "ألغى المتجر هذا الطلب."
        : "The store cancelled this order."
      : order.cancelledBy === "customer"
        ? ar
          ? "ألغيت هذا الطلب."
          : "You cancelled this order."
        : ar
          ? "تم إلغاء هذا الطلب."
          : "This order was cancelled.";
  return (
    <div className={styles.cancelledNote}>
      <p>
        <Info size={20} aria-hidden="true" />
        {message}
      </p>
      {order.items.some((i) => i.productId) && (
        <button
          type="button"
          className={`button ${styles.orderAgainButton}`}
          disabled={!catalog.loaded}
          onClick={() => {
            if (!lines.length) {
              setProblem(
                ar
                  ? "منتجات هذا الطلب غير متاحة حاليًا."
                  : "This order's products aren't available right now.",
              );
              return;
            }
            for (const { product, variant, item } of lines)
              add(product.id, variant, item.quantity, item.customization ?? {});
            router.push(`/${locale}/cart`);
          }}
        >
          <ShoppingBag size={17} aria-hidden="true" />
          {ar ? "اطلب المنتجات مرة أخرى" : "Order these products again"}
        </button>
      )}
      {problem && (
        <Popup message={problem} tone="error" onDone={() => setProblem("")} />
      )}
    </div>
  );
}

// The details of one order in My orders: its products, then the delivery
// address beside the payment and totals. A cancelled order is a record: its
// products and the address on one line.
// "قطعة واحدة", "قطعتان", "3 قطع", "11 قطعة" / "1 item", "3 items".
function pieces(count: number, locale: Locale) {
  if (locale !== "ar") return `${count} ${count === 1 ? "item" : "items"}`;
  return arabicCount(count, "piece");
}

// Where an open or delivered order stands, step by step.
const trackSteps = [
  "pending",
  "confirmed",
  "preparing",
  "shipped",
  "delivered",
] as const;
const trackLabels: Record<(typeof trackSteps)[number], [string, string]> = {
  pending: ["تم الاستلام", "Received"],
  confirmed: ["تم التأكيد", "Confirmed"],
  preparing: ["قيد التجهيز", "Preparing"],
  shipped: ["تم الشحن", "Shipped"],
  delivered: ["تم التسليم", "Delivered"],
};

function OrderTrack({ locale, status }: { locale: Locale; status: string }) {
  const at = trackSteps.indexOf(status as (typeof trackSteps)[number]);
  if (at < 0) return null;
  const finished = status === "delivered";
  return (
    <ol
      className={styles.orderTrack}
      aria-label={locale === "ar" ? "حالة الطلب" : "Order progress"}
    >
      {trackSteps.map((step, index) => {
        const done = index < at || (finished && index === at);
        const now = index === at && !finished;
        return (
          <li
            key={step}
            className={done ? styles.trackDone : now ? styles.trackNow : ""}
            aria-current={now ? "step" : undefined}
          >
            <span className={styles.trackDot} aria-hidden="true">
              {done && <Check size={13} strokeWidth={3} />}
            </span>
            {trackLabels[step][locale === "ar" ? 0 : 1]}
          </li>
        );
      })}
    </ol>
  );
}

function OrderDetails({
  locale,
  order,
  products,
}: {
  locale: Locale;
  order: Order;
  products: CardProduct[];
}) {
  const t = copy[locale];
  const cancelled = order.status === "cancelled";
  const address = order.shippingAddress;
  const photo = (item: OrderItem) =>
    products.find((p) => p.id === item.productId)?.image?.url;
  return (
    <div className={styles.orderDetails}>
      <div className={styles.orderProducts}>
        <ul className={styles.orderItems}>
          {order.items.map((item) => {
            const options = item.options.filter(
              (o) => o.value !== "Default Title",
            );
            const url = photo(item);
            return (
              <li key={item.id}>
                <span className={styles.itemPhoto} aria-hidden="true">
                  {url ? (
                    <img src={url} alt="" loading="lazy" />
                  ) : (
                    <Package size={24} />
                  )}
                </span>
                <div>
                  <strong>{localized(item.title, locale)}</strong>
                  {options.length > 0 && (
                    <span className={styles.itemMeta}>
                      {options.map((o) => `${o.name}: ${o.value}`).join(" · ")}
                    </span>
                  )}
                  {item.customization &&
                    Object.entries(item.customization).map(([k, v]) => (
                      <span key={k} className={styles.personal}>
                        {k === "logo" ? t.logo : v}
                      </span>
                    ))}
                  <span className={styles.itemMeta}>
                    {t.quantity}: {item.quantity}
                  </span>
                </div>
                <strong className={styles.itemAmount}>
                  {money(item.lineTotal, locale)}
                </strong>
              </li>
            );
          })}
        </ul>
        <dl className={styles.orderSums}>
          <div>
            <dt>{t.subtotal}</dt>
            <dd>{money(order.subtotal, locale)}</dd>
          </div>
          {order.customizationTotal > 0 && (
            <div>
              <dt>{t.customization}</dt>
              <dd>{money(order.customizationTotal, locale)}</dd>
            </div>
          )}
          <div className={styles.orderGrand}>
            <dt>{t.total}</dt>
            <dd>{money(order.total, locale)}</dd>
          </div>
        </dl>
      </div>
      {cancelled ? (
        <p className={styles.addressLine}>
          <strong>{t.deliverTo}:</strong>{" "}
          {[
            address.name,
            [address.line1, address.line2].filter(Boolean).join("، "),
            `${address.city}، ${governorateName(address.governorate, locale)}`,
          ].join(" · ")}{" "}
          · <bdi dir="ltr">{address.phone}</bdi>
        </p>
      ) : (
        <>
          <OrderTrack locale={locale} status={order.status} />
          <div className={styles.orderInfo}>
            <section className={styles.infoCard}>
              <span className={styles.infoIcon} aria-hidden="true">
                <MapPin size={16} strokeWidth={1.8} />
              </span>
              <div>
                <h4>{t.deliverTo}</h4>
                <address className={styles.orderAddress}>
                  <strong>{address.name}</strong>
                  <span>
                    {[address.line1, address.line2].filter(Boolean).join("، ")}
                  </span>
                  <span>
                    {address.city}،{" "}
                    {governorateName(address.governorate, locale)}
                  </span>
                  <span>
                    <bdi dir="ltr">{address.phone}</bdi>
                  </span>
                </address>
              </div>
            </section>
            <div className={styles.infoStack}>
              <section className={styles.infoCard}>
                <span className={styles.infoIcon} aria-hidden="true">
                  <Banknote size={16} strokeWidth={1.8} />
                </span>
                <div>
                  <h4>{t.payment}</h4>
                  <strong>
                    {label(paymentLabels, order.paymentMethod, locale)}
                    {order.paymentStatus !== "unpaid" && (
                      <>
                        {" "}
                        · {label(paymentLabels, order.paymentStatus, locale)}
                      </>
                    )}
                  </strong>
                  {order.paymobState && (
                    <Link className="text-link" href={`/${locale}/order-confirmation?number=${order.number}`}>
                      {locale === "ar" ? "متابعة الدفع" : "View payment"}
                    </Link>
                  )}
                </div>
              </section>
              {order.notes && (
                <section className={styles.infoCard}>
                  <span className={styles.infoIcon} aria-hidden="true">
                    <MessageSquare size={16} strokeWidth={1.8} />
                  </span>
                  <div>
                    <h4>{t.yourNotes}</h4>
                    <strong>
                      <bdi>{order.notes}</bdi>
                    </strong>
                  </div>
                </section>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function OrderConfirmation({
  locale,
  order,
  returnedFromPaymob = false,
  guest = false,
  emailOn = false,
}: {
  locale: Locale;
  order: Order | null;
  returnedFromPaymob?: boolean;
  // Opened with a guest's private link: no account to send them to.
  guest?: boolean;
  // An email account is set, so the guest really got the confirmation email.
  emailOn?: boolean;
}) {
  const t = copy[locale];
  const base = `/${locale}`;
  const ar = locale === "ar";
  const router = useRouter();
  const { accountReady, cart, setCart } = useStore();
  const paidCard = order?.paymentMethod === "paymob_card" && order.paymentStatus === "paid" && order.status !== "cancelled";
  const number = order?.number;
  useEffect(() => {
    if (!paidCard || !accountReady || !number) return;
    try {
      const key = `kft-paymob-cart-${number}`;
      const saved = sessionStorage.getItem(key);
      if (!saved) return;
      const purchased = new Map<string, number>(JSON.parse(saved));
      sessionStorage.removeItem(key);
      setCart(cart.flatMap((line) => {
        const quantity = line.quantity - (purchased.get(line.key) || 0);
        return quantity > 0 ? [{ ...line, quantity }] : [];
      }));
    } catch {}
  }, [accountReady, cart, number, paidCard, setCart]);

  const waiting = order?.paymobState === "pending" || order?.paymobState === "failed";
  // Ask again every 5 seconds only while the card payment can still arrive;
  // once the payment time is over ("expired") there is nothing to wait for.
  const refresh = useRef(router.refresh);
  useEffect(() => {
    refresh.current = router.refresh;
  });
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) refresh.current();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [waiting]);
  const { products } = useCatalogItems(
    (order?.items ?? []).flatMap((item) =>
      item.productId ? [item.productId] : [],
    ),
    Boolean(order && !order.paymobState),
  );
  if (!order)
    return (
      <Empty
        icon={<Package size={40} />}
        title={t.notFound}
        href={guest ? `${base}/products` : `${base}/account/orders`}
        label={guest ? t.keepShopping : t.viewOrders}
      />
    );
  if (order.paymobState || (order.paymentMethod === "paymob_card" && order.status === "cancelled")) {
    let title = ar ? "بانتظار تأكيد الدفع" : "Waiting for payment confirmation";
    let description = ar
      ? "ستُحدَّث حالة الطلب تلقائيًا عند وصول تأكيد Paymob."
      : "Your order will update automatically when Paymob confirms your payment.";
    if (order.paymobState === "failed") {
      title = ar ? "لم تكتمل محاولة الدفع" : "Payment attempt incomplete";
      description = ar ? "يمكنك العودة إلى صفحة Paymob والمحاولة مرة أخرى." : "Return to Paymob to try again.";
    } else if (order.paymobState === "expired" || order.status === "cancelled") {
      title = ar ? "انتهت مهلة الدفع" : "Payment session expired";
      description = order.paymobState === "expired"
        ? (ar ? "نراجع نتيجة الدفع قبل انتهاء حجز المنتجات، وستُحدَّث حالة الطلب تلقائيًا." : "We are checking the payment result before releasing the items. The order will update automatically.")
        : (ar ? "يمكنك العودة إلى السلة وبدء طلب جديد." : "You can return to your cart to start a new order.");
      if (order.paymentStatus === "paid") {
        title = ar ? "الدفع قيد المراجعة" : "Payment under review";
        description = ar ? "وصل الدفع بعد انتهاء الطلب. تواصل مع خدمة العملاء برقم الطلب." :
          "Payment arrived after the order expired. Contact customer service with your order number.";
      }
    }
    return (
      <div className={styles.receipt}>
        <div className={styles.receiptHero}>
          <span className={styles.receiptCheck} aria-hidden="true"><Info size={26} /></span>
          <div>
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
          <p className={styles.receiptNumber}><small>{t.orderNumber}</small><strong>#{order.number}</strong></p>
        </div>
        <div className={styles.receiptActions}>
          {waiting && (!returnedFromPaymob || order.paymobState === "failed") && (
            <a className="button" href={`/api/paymob/resume/${order.number}?lang=${ar ? "ar" : "en"}`}>
              {ar ? "متابعة الدفع عبر Paymob" : "Continue to Paymob"}
            </a>
          )}
          {order.paymentStatus === "paid" ? (
            <Link className="button secondary" href={`${base}/contact`}>{ar ? "تواصل معنا" : "Contact us"}</Link>
          ) : (
            <Link className="button secondary" href={`${base}/cart`}>{t.backToBag}</Link>
          )}
        </div>
      </div>
    );
  }
  const photo = (item: OrderItem) =>
    products.find((p) => p.id === item.productId)?.image?.url;
  const address = order.shippingAddress;
  const cod = order.paymentMethod === "cod";
  const steps: [string, string][] = [
    [
      t.stepReceived,
      new Date(order.placedAt).toLocaleString(
        locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB",
        { dateStyle: "long", timeStyle: "short" },
      ),
    ],
    [t.stepPreparing, t.stepPreparingHint],
    [t.stepDelivery, cod ? t.stepDeliveryCod : t.stepDeliveryHint],
  ];
  return (
    <>
      <div className={styles.receipt}>
        <div className={styles.receiptHero}>
          <span className={styles.receiptCheck} aria-hidden="true">
            <Check size={30} strokeWidth={2.4} />
          </span>
          <div>
            <h1>{paidCard ? (ar ? "تم الدفع بنجاح" : "Payment received") : t.thanks}</h1>
            <p>
              {guest
                ? ar
                  ? "يمكنك متابعة حالة طلبك في أي وقت من رابط هذه الصفحة."
                  : "You can follow your order any time from this page's link."
                : t.followOrder}
            </p>
          </div>
          <p className={styles.receiptNumber}>
            <small>{t.orderNumber}</small>
            <strong>#{order.number}</strong>
          </p>
        </div>
        <section className={styles.receiptNext}>
          <h2>{t.whatNext}</h2>
          <ol>
            {steps.map(([title, hint], index) => (
              <li key={title} className={index === 0 ? styles.stepDone : ""}>
                <span className={styles.stepDot} aria-hidden="true">
                  {index === 0 ? (
                    <Check size={14} strokeWidth={3} />
                  ) : (
                    index + 1
                  )}
                </span>
                <strong>{title}</strong>
                <span>{hint}</span>
              </li>
            ))}
          </ol>
        </section>
        <div className={styles.receiptBody}>
          <section className={styles.receiptItems}>
            <h2>{t.products}</h2>
            <ul>
              {order.items.map((item) => {
                const options = item.options.filter(
                  (o) => o.value !== "Default Title",
                );
                const url = photo(item);
                return (
                  <li key={item.id}>
                    {url ? (
                      <img src={url} alt="" />
                    ) : (
                      <span className={styles.thumb} aria-hidden="true" />
                    )}
                    <div>
                      <strong>{localized(item.title, locale)}</strong>
                      {options.length > 0 && (
                        <span>
                          {options
                            .map((o) => `${o.name}: ${o.value}`)
                            .join(" · ")}
                        </span>
                      )}
                      {item.customization && (
                        <span>
                          {Object.values(item.customization)
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                      <span>
                        {t.quantity}: {item.quantity}
                      </span>
                    </div>
                    <b>{money(item.lineTotal, locale)}</b>
                  </li>
                );
              })}
            </ul>
            <div className={styles.subtotalRow}>
              <span>{t.subtotal}</span>
              <span>{money(order.subtotal, locale)}</span>
            </div>
            {order.customizationTotal > 0 && (
              <div className={styles.subtotalRow}>
                <span>{t.customization}</span>
                <span>{money(order.customizationTotal, locale)}</span>
              </div>
            )}
            <div className={styles.totalRow}>
              <span>{t.total}</span>
              <strong>{money(order.total, locale)}</strong>
            </div>
          </section>
          <aside className={styles.receiptInfo}>
            <div className={styles.infoBox}>
              <span className={styles.infoIcon} aria-hidden="true">
                <MapPin size={16} />
              </span>
              <div className={styles.infoText}>
                <small>{t.deliverTo}</small>
                <strong>{address.name}</strong>
                <span>
                  {[address.line1, address.line2].filter(Boolean).join("، ")}
                </span>
                <span>
                  {address.city}، {governorateName(address.governorate, locale)}
                </span>
                <span className={styles.phoneLine}>
                  <bdi dir="ltr">{address.phone}</bdi>
                </span>
              </div>
            </div>
            <div className={styles.infoBox}>
              <span className={styles.infoIcon} aria-hidden="true">
                <Banknote size={16} />
              </span>
              <div className={styles.infoText}>
                <small>{t.payment}</small>
                <strong>
                  {label(paymentLabels, order.paymentMethod, locale)}
                </strong>
              </div>
            </div>
            {order.notes && (
              <div className={styles.infoBox}>
                <span className={styles.infoIcon} aria-hidden="true">
                  <MessageSquare size={16} />
                </span>
                <div className={styles.infoText}>
                  <small>{t.yourNotes}</small>
                  <strong>{order.notes}</strong>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
      {guest && (
        <p className={styles.guestNote}>
          {emailOn
            ? ar
              ? "أرسلنا تأكيد الطلب ورابط متابعته إلى بريدك. احفظ رابط هذه الصفحة لمتابعة طلبك، أو أنشئ حسابًا بالبريد نفسه لتجد طلباتك فيه."
              : "We emailed the confirmation and a link to follow your order. Keep this page's link, or create an account with the same email to find your orders there."
            : ar
              ? "احفظ رابط هذه الصفحة في المفضلة أو انسخه، فهو طريقك لمتابعة حالة طلبك."
              : "Bookmark or copy this page's link: it is how you follow your order."}
        </p>
      )}
      <div className={styles.receiptActions}>
        <Link
          href={guest ? `${base}/register` : `${base}/account/orders`}
          className={`button ${styles.placeOrder}`}
        >
          {guest ? (ar ? "إنشاء حساب" : "Create an account") : t.viewOrders}
        </Link>
        <Link href={`${base}/products`} className={styles.secondaryAction}>
          {t.keepShopping}
        </Link>
      </div>
    </>
  );
}

// ---------- Checkout ----------
const paymentOptions: [string, string, string][] = [
  ["cod", "الدفع عند الاستلام", "Cash on delivery"],
  ["paymob_card", ...paymentLabels.paymob_card],
  [
    "wallet",
    "المحافظ الإلكترونية (فودافون كاش)",
    "Mobile wallets (Vodafone Cash)",
  ],
  ["instapay", "InstaPay", "InstaPay"],
  ["installments", "التقسيط", "Installments"],
];

export function Checkout({
  locale,
  customer,
  addresses,
  paymentMethods: offered,
  emailOn = false,
}: {
  locale: Locale;
  // null: buying as a guest (no account), with an email for the confirmation.
  customer: Customer | null;
  addresses: Address[];
  paymentMethods: string[];
  // An email account is set, so guests are emailed their order link.
  emailOn?: boolean;
}) {
  const guest = !customer;
  // Guests pay on delivery for now; card payment needs an account.
  const paymentMethods = guest
    ? offered.filter((m) => m !== "paymob_card")
    : offered;
  const [emailError, setEmailError] = useState(false);
  const t = copy[locale];
  const base = `/${locale}`;
  const router = useRouter();
  const { cart, setCart, ready } = useStore();
  const { loaded, products } = useCatalogItems(
    cart.map((l) => l.productId),
    ready,
  );
  const byId = new Map(products.map((p) => [p.id, p]));
  const [addressId, setAddressId] = useState<number | "new">(() => {
    const usable = addresses.filter(
      (address) => !egyptianMobileIssue(address.phone, true),
    );
    return usable.find((a) => a.isDefault)?.id ?? usable[0]?.id ?? "new";
  });
  const [changing, setChanging] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const usable = addresses.filter(
    (address) => !egyptianMobileIssue(address.phone, true),
  );
  const chosen = addresses.find((a) => a.id === addressId);
  const [method, setMethod] = useState(paymentMethods[0] || "");
  const card = method === "paymob_card";
  const submitLabel = card ? (locale === "ar" ? "المتابعة إلى Paymob" : "Continue to Paymob") : t.place;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [phoneError, setPhoneError] = useState<unknown>("");
  const enabledPayments = paymentOptions.filter(([key]) =>
    paymentMethods.includes(key),
  );
  const hasInvalidAddress = addresses.some((address) =>
    egyptianMobileIssue(address.phone, true),
  );
  // One key per checkout visit: a double click cannot create two orders.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const name = (p: CardProduct) => localized(p.title, locale);
  const lines = cart.map((line) => {
    const p = byId.get(line.productId);
    const v = p?.variants.find((x) => x.id === line.variantId);
    const personal = Object.values(line.personalization).some(Boolean);
    const unit = v ? v.price + (personal && p ? p.customizationCharge : 0) : 0;
    const ok = !!v && available(v) && line.quantity <= maxQuantity(v);
    return { line, p, v, unit, ok };
  });
  const valid = lines.length > 0 && lines.every((l) => l.ok);
  const total = lines.reduce((sum, l) => sum + l.unit * l.line.quantity, 0);
  const blocked = !valid || busy || !method || !(ready && loaded);

  // busy: an order was just placed and the cart emptied while the page moves
  // to the confirmation; do not flash "your bag is empty" in between.
  if (ready && loaded && cart.length === 0 && !busy)
    return (
      <Empty
        icon={<ShoppingBag size={44} />}
        title={t.emptyBag}
        href={`${base}/products`}
        label={t.shop}
      />
    );

  return (
    <form
      className={`checkout-form ${styles.checkout}`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || busy) return;
        const formElement = e.currentTarget;
        const form = new FormData(formElement);
        setError("");
        const issue =
          addressId === "new"
            ? egyptianMobileIssue(String(form.get("phone") ?? ""), true)
            : "";
        setPhoneError(issue);
        const email = String(form.get("email") ?? "").trim();
        const emailField = formElement.elements.namedItem("email");
        const badEmail =
          guest &&
          (!email ||
            (emailField instanceof HTMLInputElement &&
              emailField.validity.typeMismatch));
        setEmailError(Boolean(badEmail));
        if (badEmail) {
          focusField(formElement, "email");
          return;
        }
        if (issue) {
          focusField(formElement, "phone");
          return;
        }
        const address =
          addressId === "new"
            ? Object.fromEntries(
                ["name", "phone", "line1", "line2", "city", "governorate"].map(
                  (k) => [k, form.get(k)],
                ),
              )
            : { addressId };
        setBusy(true);
        const r = await send(guest ? "/api/checkout/guest" : "/api/checkout", "POST", {
          ...(guest ? { email } : {}),
          items: cart.map((l) => ({
            variantId: l.variantId,
            quantity: l.quantity,
            personalization: l.personalization,
          })),
          address,
          saveAddress: addressId === "new" && form.get("saveAddress") === "on",
          paymentMethod: method,
          notes: form.get("notes") ?? "",
          idempotencyKey,
          locale,
        });
        if (r.ok) {
          if (card && r.data.checkoutUrl) {
            try {
              sessionStorage.setItem(
                `kft-paymob-cart-${r.data.order.number}`,
                JSON.stringify(cart.map((line) => [line.key, line.quantity])),
              );
            } catch {}
            window.location.assign(r.data.checkoutUrl);
            return;
          }
          if (!card) setCart([]);
          router.replace(
            `${base}/order-confirmation?number=${r.data.order.number}` +
              (guest && r.data.accessKey
                ? `&key=${encodeURIComponent(r.data.accessKey)}`
                : ""),
          );
          router.refresh();
          return;
        }
        setBusy(false);
        if (r.data.code === "payment_pending" && typeof r.data.resumeNumber === "number") {
          router.replace(`${base}/order-confirmation?number=${r.data.resumeNumber}`);
          return;
        }
        if (r.data.code === "payment_unavailable") {
          setError(locale === "ar" ? "تعذّر فتح Paymob. حاول مرة أخرى بعد قليل." : "Paymob could not open. Try again shortly.");
          return;
        }
        if (r.status === 401 && !guest) {
          router.replace(`${base}/login?next=checkout`);
          return;
        }
        if (guest && r.data.fields?.email) {
          setEmailError(true);
          focusField(formElement, "email");
        } else if (addressId === "new" && r.data.fields?.phone) {
          setPhoneError(r.data.fields.phone);
          focusField(formElement, "phone");
        } else setError(message(t, r.data));
      }}
    >
      <div className={styles.checkoutMain}>
        {guest && (
          <p className={styles.guestBanner}>
            <UserRound size={16} aria-hidden="true" />
            {locale === "ar" ? "تشتري كزائر." : "You are buying as a guest."}{" "}
            <Link href={`${base}/login?next=checkout`}>
              {locale === "ar" ? "لديك حساب؟ سجّل الدخول" : "Have an account? Sign in"}
            </Link>
          </p>
        )}
        <section className={styles.block}>
          <div className={styles.blockHead}>
            <span className={styles.step}>1</span>
            <h2>{t.delivery}</h2>
            {addresses.length > 0 && addressId !== "new" && (
              <button
                type="button"
                className={styles.textButton}
                aria-expanded={changing}
                onClick={() => setChanging(!changing)}
              >
                {changing ? t.done : t.change}
              </button>
            )}
          </div>
          {chosen && !changing && (
            <div className={styles.infoBox}>
              <span className={styles.infoIcon} aria-hidden="true">
                <MapPin size={18} />
              </span>
              <address className={styles.address}>
                <strong>{chosen.name}</strong>
                <span>
                  {[chosen.line1, chosen.line2].filter(Boolean).join("، ")}
                </span>
                <span>
                  {chosen.city}، {governorateName(chosen.governorate, locale)}
                </span>
                <span className={styles.phoneLine}>
                  <Phone size={14} aria-hidden="true" />
                  <bdi dir="ltr">{chosen.phone}</bdi>
                </span>
              </address>
              {chosen.isDefault && (
                <span className={styles.chip}>{t.primaryAddress}</span>
              )}
            </div>
          )}
          {changing && addressId !== "new" && (
            <div
              className={styles.choices}
              role="radiogroup"
              aria-label={t.delivery}
            >
              {addresses.map((a) => {
                const invalid = Boolean(egyptianMobileIssue(a.phone, true));
                return (
                  <label
                    key={a.id}
                    className={`${styles.choice} ${addressId === a.id ? styles.chosen : ""} ${invalid ? styles.off : ""}`}
                  >
                    <input
                      type="radio"
                      name="address"
                      checked={addressId === a.id}
                      disabled={invalid}
                      onChange={() => {
                        setAddressId(a.id);
                        setChanging(false);
                      }}
                    />
                    <div>
                      <AddressText address={a} locale={locale} />
                      {invalid && (
                        <small className={styles.fieldError}>
                          {t.savedPhoneInvalid}
                        </small>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
          {hasInvalidAddress && (addressId === "new" || changing) && (
            <Link className="text-link" href={`${base}/account/addresses`}>
              {t.editAddresses}
            </Link>
          )}
          {addressId === "new" ? (
            <>
              <AddressFields
                t={t}
                locale={locale}
                initial={
                  customer
                    ? {
                        name: `${customer.firstName} ${customer.lastName}`.trim(),
                        phone: customer.phone,
                      }
                    : {}
                }
                phoneError={phoneError}
                onPhoneEdit={() => setPhoneError("")}
              />
              {guest ? (
                <div className={styles.field}>
                  <label htmlFor="guest-email">
                    {locale === "ar"
                      ? "البريد الإلكتروني (لتأكيد الطلب ومتابعته)"
                      : "Email (for the order confirmation and tracking)"}
                  </label>
                  <input
                    id="guest-email"
                    name="email"
                    type="email"
                    required
                    dir="ltr"
                    autoComplete="email"
                    aria-invalid={emailError}
                    aria-describedby="guest-email-hint"
                    onChange={() => setEmailError(false)}
                    onInvalid={() => setEmailError(true)}
                  />
                  <small
                    id="guest-email-hint"
                    className={emailError ? styles.fieldError : styles.hint}
                  >
                    {emailError
                      ? t.emailInvalid
                      : !emailOn
                        ? locale === "ar"
                          ? "نتواصل معك عليه بشأن طلبك عند الحاجة."
                          : "We use it to reach you about your order if needed."
                        : locale === "ar"
                          ? "نرسل إليه رقم الطلب ورابطًا لمتابعته."
                          : "We send the order number and a link to follow it."}
                  </small>
                </div>
              ) : (
                <label className={styles.saveAddress}>
                  <input type="checkbox" name="saveAddress" defaultChecked />
                  <span>{t.saveAddress}</span>
                </label>
              )}
              {usable.length > 0 && (
                <button
                  type="button"
                  className={styles.textButton}
                  onClick={() => {
                    setAddressId(usable[0].id);
                    setPhoneError("");
                  }}
                >
                  {t.useSaved}
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              className={styles.textButton}
              onClick={() => {
                setAddressId("new");
                setChanging(false);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              {t.anotherAddress}
            </button>
          )}
        </section>
        <section className={styles.block}>
          <div className={styles.blockHead}>
            <span className={styles.step}>2</span>
            <h2>{t.paymentMethod}</h2>
          </div>
          {enabledPayments.length === 1 ? (
            <div className={`${styles.infoBox} ${styles.payBox}`}>
              <span className={styles.infoIcon} aria-hidden="true">
                <Banknote size={18} />
              </span>
              <div className={styles.infoText}>
                <strong>
                  {locale === "ar"
                    ? enabledPayments[0][1]
                    : enabledPayments[0][2]}
                </strong>
                {enabledPayments[0][0] === "cod" && <span>{t.codHint}</span>}
              </div>
            </div>
          ) : enabledPayments.length ? (
            <div
              className={styles.choices}
              role="radiogroup"
              aria-label={t.paymentMethod}
            >
              {enabledPayments.map(([key, ar, en]) => (
                <label
                  key={key}
                  className={`${styles.choice} ${styles.payChoice} ${styles.payBox} ${key === "paymob_card" ? styles.paymobChoice : ""} ${method === key ? styles.chosen : ""}`}
                >
                  <input
                    type="radio"
                    name="payment"
                    checked={method === key}
                    onChange={() => setMethod(key)}
                  />
                  <span className={styles.infoIcon} aria-hidden="true">
                    {key === "paymob_card" ? (
                      <CreditCard size={17} />
                    ) : (
                      <Banknote size={17} />
                    )}
                  </span>
                  <div className={styles.infoText}>
                    <strong>{locale === "ar" ? ar : en}</strong>
                    <span>
                      {key === "cod"
                        ? t.codHint
                        : key === "paymob_card"
                          ? locale === "ar"
                            ? "ادفع بالبطاقة بأمان على صفحة Paymob."
                            : "Pay securely by card on Paymob's page."
                          : null}
                    </span>
                  </div>
                </label>
              ))}
            </div>
          ) : (
            <p className={styles.hint}>{t.noPayment}</p>
          )}
          {!paymentMethods.includes("paymob_card") && (
            <div
              className={`${styles.infoBox} ${styles.payBox} ${styles.unavailablePayment}`}
            >
              <span className={styles.infoIcon} aria-hidden="true">
                <CreditCard size={18} />
              </span>
              <div className={styles.infoText}>
                <strong>{label(paymentLabels, "paymob_card", locale)}</strong>
                <span>
                  {guest && offered.includes("paymob_card")
                    ? locale === "ar"
                      ? "متاح عند الشراء بحساب"
                      : "Available when buying with an account"
                    : locale === "ar"
                      ? "غير متاح حاليًا"
                      : "Currently unavailable"}
                </span>
              </div>
            </div>
          )}
        </section>
        <section className={styles.block}>
          <div className={styles.blockHead}>
            <span className={styles.step}>3</span>
            <h2>{t.notes}</h2>
          </div>
          {notesOpen ? (
            <label className={styles.notesField}>
              <span>{t.orderNotes}</span>
              <textarea
                name="notes"
                rows={3}
                maxLength={1000}
                placeholder={t.notesHint}
                autoFocus
              />
            </label>
          ) : (
            <button
              type="button"
              className={styles.textButton}
              onClick={() => setNotesOpen(true)}
            >
              <Plus size={16} aria-hidden="true" />
              {t.addNote}
              <small>{t.notesHint}</small>
            </button>
          )}
        </section>
      </div>
      <aside className={styles.summary}>
        <h2>{t.summary}</h2>
        <ul className={styles.lines}>
          {lines.map(({ line, p, v, unit, ok }) => (
            <li key={line.key} className={ok ? "" : styles.problem}>
              {p?.image ? (
                <img src={p.image.url} alt="" />
              ) : (
                <span className={styles.thumb} aria-hidden="true" />
              )}
              <div>
                <strong>{p ? name(p) : "—"}</strong>
                {v &&
                  v.options.filter((o) => o.value !== "Default Title").length >
                    0 && (
                    <span>
                      {v.options
                        .filter((o) => o.value !== "Default Title")
                        .map((o) => o.value)
                        .join(" · ")}
                    </span>
                  )}
                <span>
                  {t.quantity}: {line.quantity}
                </span>
              </div>
              {lines.length > 1 && (
                <span className={styles.lineTotal}>
                  {money(unit * line.quantity, locale)}
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className={styles.subtotalRow}>
          <span>{t.subtotal}</span>
          <span>{money(total, locale)}</span>
        </div>
        <div className={styles.totalRow}>
          <span>{t.total}</span>
          <strong>{money(total, locale)}</strong>
        </div>
        {!valid && ready && loaded && <p className="error">{t.review}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className={`button ${styles.placeOrder}`} disabled={blocked}>
          {busy ? t.placing : submitLabel}
        </button>
        {method === "cod" && (
          <ul className={styles.assure}>
            <li>
              <Check size={15} aria-hidden="true" />
              {t.assurePay}
            </li>
          </ul>
        )}
        <Link
          href={`${base}/cart`}
          className={`text-link ${styles.backToCart}`}
        >
          {t.backToBag}
        </Link>
      </aside>
      <div className={styles.mobileBar}>
        <div>
          <small>{t.total}</small>
          <strong>{money(total, locale)}</strong>
        </div>
        <button className={`button ${styles.placeOrder}`} disabled={blocked}>
          {busy ? t.placing : submitLabel}
        </button>
      </div>
    </form>
  );
}
