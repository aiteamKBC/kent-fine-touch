"use client";
import { useState } from "react";
import Link from "next/link";
import { Mail, MessageCircle, Package, Phone } from "lucide-react";
import type { CustomerServiceContact } from "@/lib/customer-service";
import type { Locale } from "@/lib/model";
import { clearInvalid, localizedInvalid } from "@/lib/form-validation";
import { Empty } from "./empty";
import { text } from "./text";
// Account, checkout, tracking, policy and information layouts. No product data.
export default function SupportingPage({
  locale,
  path,
  customerService,
  whatsappLink,
}: {
  locale: Locale;
  path: string[];
  customerService?: CustomerServiceContact | null;
  whatsappLink?: string;
}) {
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
            ? "وسائل الدفع لم تُهيأ بعد. لا يمكن إنشاء طلب أو تحصيل أموال في هذه المعاينة."
            : "Payment providers are not configured. Orders and payments cannot be submitted in this preview."}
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
          {["privacy", "terms", "returns"].map((x, i) => (
            <Link
              className={path[1] === x ? "active" : ""}
              key={x}
              href={`${base}/policies/${x}`}
            >
              {
                (locale === "ar"
                  ? ["الخصوصية", "الشروط", "الاسترجاع"]
                  : ["Privacy", "Terms", "Returns"])[i]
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
  else if (page === "contact") {
    const ar = locale === "ar";
    // Only channels that really reach the team: no unsent message form.
    const channels = [
      whatsappLink && {
        key: "whatsapp",
        icon: MessageCircle,
        label: ar ? "واتساب" : "WhatsApp",
        hint: ar ? "أسرع طريقة للتواصل معنا" : "The quickest way to reach us",
        value: ar ? "ابدأ المحادثة" : "Start a chat",
        href: whatsappLink,
        external: true,
      },
      customerService?.phone && {
        key: "phone",
        icon: Phone,
        label: ar ? "الهاتف" : "Phone",
        hint: ar ? "اتصل بخدمة العملاء" : "Call customer service",
        value: customerService.phone,
        href: customerService.phoneHref,
        ltr: true,
      },
      customerService?.email && {
        key: "email",
        icon: Mail,
        label: ar ? "البريد الإلكتروني" : "Email",
        hint: ar ? "راسلنا وسنرد عليك" : "Write to us",
        value: customerService.email,
        href: customerService.emailHref,
        ltr: true,
      },
    ].filter(Boolean) as {
      key: string;
      icon: typeof Phone;
      label: string;
      hint: string;
      value: string;
      href: string;
      external?: boolean;
      ltr?: boolean;
    }[];
    content = (
      <div className="contact-page">
        <p className="contact-lead">
          {ar
            ? "يسعدنا مساعدتك في اختيار تفاصيل مكتبك. تواصل معنا بالطريقة التي تناسبك."
            : "We are here to help you choose the details of your workspace. Reach us the way that suits you."}
        </p>
        <ul className="contact-channels">
          {channels.map((c) => (
            <li key={c.key}>
              <a
                href={c.href}
                {...(c.external && {
                  target: "_blank",
                  rel: "noopener noreferrer",
                })}
              >
                <span className="contact-icon">
                  <c.icon size={22} aria-hidden="true" />
                </span>
                <strong>{c.label}</strong>
                <small>{c.hint}</small>
                <span className="contact-value">
                  {c.ltr ? <bdi dir="ltr">{c.value}</bdi> : c.value}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    );
  } else if (page === "faq")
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
                "نعم. أضف المنتج إلى السلة وأكمل الطلب، والدفع حاليًا عند الاستلام.",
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
                "Yes. Add the product to your bag and complete checkout; payment is currently cash on delivery.",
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
