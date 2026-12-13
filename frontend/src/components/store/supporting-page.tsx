"use client";
import { AboutStory } from "./about-story";
import { PrivacyPolicy } from "./privacy-policy";
import { TermsPolicy } from "./terms-policy";
import { useState } from "react";
import Link from "next/link";
import {
  Ban,
  Facebook,
  Instagram,
  Mail,
  MessageCircle,
  Package,
  Phone,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type { CustomerServiceContact } from "@/lib/customer-service";
import type { SocialLinks } from "@/lib/social-links";
import type { Locale } from "@/lib/model";
import { clearInvalid, localizedInvalid } from "@/lib/form-validation";
import { Empty } from "./empty";
import { text } from "./text";
// "instagram.com/kentwnlegy" -> "kentwnlegy": the page name shown on the card.
function socialHandle(link: string) {
  try {
    return new URL(link).pathname.split("/").filter(Boolean).pop() ?? link;
  } catch {
    return link;
  }
}

// Account, checkout, tracking, policy and information layouts. No product data.
export default function SupportingPage({
  locale,
  path,
  customerService,
  whatsappLink,
  social,
}: {
  locale: Locale;
  path: string[];
  customerService?: CustomerServiceContact | null;
  whatsappLink?: string;
  social?: SocialLinks | null;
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
  // The owner's returns and warranty terms, as supplied (warranty certificate).
  const ar = locale === "ar";
  const warranty = [
    {
      icon: ShieldCheck,
      title: ar ? "ضمان لمدة عام" : "One-year warranty",
      text: ar
        ? "تضمن الشركة المنتج ضد عيوب الصناعة لمدة عام كامل من تاريخ الشراء."
        : "The company guarantees the product against manufacturing defects for one full year from the date of purchase.",
    },
    {
      icon: Wrench,
      title: ar ? "الإصلاح والاستبدال" : "Repair and replacement",
      text: ar
        ? "يتم الإصلاح أو الاستبدال عن طريق الشركة فقط، وإلا يسقط الضمان."
        : "Repair or replacement is carried out by the company only; otherwise the warranty is void.",
    },
    {
      icon: Ban,
      title: ar ? "متى يسقط الضمان" : "When the warranty ends",
      text: ar
        ? "لا يسري الضمان في حال إصلاح المنتج خارج الشركة."
        : "The warranty does not apply if the product is repaired outside the company.",
    },
  ];
  const returnsPolicy = (
    <div className="policy-page">
      <section className="policy-hero">
        <span className="policy-badge">
          <ShieldCheck size={18} aria-hidden="true" />
          {ar ? "ضمان عام كامل" : "Full one-year warranty"}
        </span>
        <h2>{ar ? "الضمان" : "Warranty"}</h2>
        <p>
          {ar
            ? "منتجاتنا مصنوعة بعناية، ونضمنها ضد عيوب الصناعة."
            : "Our products are made with care, and we guarantee them against manufacturing defects."}
        </p>
      </section>
      <ul className="policy-points">
        {warranty.map((item) => (
          <li key={item.title}>
            <span className="policy-icon">
              <item.icon size={22} aria-hidden="true" />
            </span>
            <div>
              <strong>{item.title}</strong>
              <p>{item.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <section className="policy-help">
        <div>
          <strong>
            {ar ? "تحتاج إلى استخدام الضمان؟" : "Need to use the warranty?"}
          </strong>
          <p>
            {ar
              ? "تواصل معنا وسنساعدك في الإصلاح أو الاستبدال."
              : "Contact us and we will help with the repair or replacement."}
          </p>
        </div>
        <div className="policy-actions">
          {whatsappLink && (
            <a
              className="button"
              href={whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={18} aria-hidden="true" />
              {ar ? "تواصل عبر واتساب" : "Chat on WhatsApp"}
            </a>
          )}
          <Link className="button secondary" href={`${base}/contact`}>
            {ar ? "طرق التواصل" : "Contact options"}
          </Link>
        </div>
      </section>
    </div>
  );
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
  } else if (page === "returns") content = returnsPolicy;
  else if (page === "tracking")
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
        {path[1] === "returns" ? (
          returnsPolicy
        ) : path[1] === "privacy" ? (
          <PrivacyPolicy contactHref={`${base}/contact`} />
        ) : path[1] === "terms" ? (
          <TermsPolicy
            returnsHref={`${base}/policies/returns`}
            contactHref={`${base}/contact`}
          />
        ) : (
          <>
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
          </>
        )}
      </div>
    );
  else if (page === "contact") {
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
      social?.instagram && {
        key: "instagram",
        icon: Instagram,
        label: ar ? "إنستجرام" : "Instagram",
        hint: ar ? "تابع أحدث منتجاتنا" : "See our latest pieces",
        value: "@" + socialHandle(social.instagram),
        href: social.instagram,
        external: true,
        ltr: true,
      },
      social?.facebook && {
        key: "facebook",
        icon: Facebook,
        label: ar ? "فيسبوك" : "Facebook",
        hint: ar ? "تابع صفحتنا" : "Follow our page",
        value: socialHandle(social.facebook),
        href: social.facebook,
        external: true,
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
  else content = <AboutStory locale={locale} />;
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
