import Link from "@/lib/navigation";
import type { Locale } from "@/lib/model";

type Chapter = { label: string; title: string; body: string[] };

// Real product photos from the catalog, one per chapter.
const photos = [
  {
    src: "/media/ca6e1e4a42d0bdb4a3654f62ea9ea7a16abc844df89cfed79cb1f1357514b736.webp",
    alt: { ar: "طقم مكتب لييندا الخشبي", en: "Linda wooden desk set" },
  },
  {
    src: "/media/b1c3436fb7b2bee75c439af7b291118c22867bee6b4e168de908c25f1f007e71.webp",
    alt: { ar: "حامل كوسترز من طقم فيلورا", en: "Filora coaster holder" },
  },
  {
    src: "/media/4bb48ce5f17cc66236775b173ca6d9664ca295c339fddcd7ad221df727a64812.webp",
    alt: {
      ar: "حافظة مناديل كوادرادا مع صينية",
      en: "Quadrada tissue box with tray",
    },
  },
  {
    src: "/media/6e5375bc770946219b263417bf087c43766a723d16445178f52388ab8001067d.webp",
    alt: {
      ar: "حامل اسم كوادرادا بنص مخصص",
      en: "Quadrada name holder with custom text",
    },
  },
] as const;

// The owner's "about Kent" text, written in Modern Standard Arabic.
const copy: Record<
  Locale,
  { chapters: Chapter[]; closing: string; tagline: string; shop: string }
> = {
  ar: {
    chapters: [
      {
        label: "فلسفتنا في الاختيار",
        title: "لا نختار أي قطعة.. نختار ما يستحق أن يكون في مساحتك.",
        body: [
          "في Kent Fine Touch نؤمن بأن التفاصيل الصغيرة هي التي تصنع الفرق الكبير؛ لذلك فإن اختيار منتجاتنا ليس مجرد اختيار لشكل جميل، بل رحلة بحث عن التوازن بين الأناقة والجودة والعملية.",
          "كل قطعة نختارها يجب أن تضيف قيمة حقيقية إلى مساحتك، وأن تعكس ذوقك وشخصيتك.",
        ],
      },
      {
        label: "الجودة تبدأ من التفاصيل",
        title: "خامات نفخر بها.. وتفاصيل يمكنك ملاحظتها.",
        body: [
          "من اختيار الخامات، مرورًا بالتشطيبات، وصولًا إلى أدق التفاصيل، نحرص على أن يقدّم كل منتج إحساسًا يليق بتوقعاتك.",
          "نبحث عن الخامات المميزة والتصميمات المتقنة والتفاصيل التي تجعل المنتج ليس جميلًا فحسب، بل قطعة تستمتع باستخدامها كل يوم.",
        ],
      },
      {
        label: "تصميم يجمع بين الجمال والوظيفة",
        title: "لأن مساحتك تستحق أن تكون أجمل وأكثر تنظيمًا.",
        body: [
          "سواء كنت تجهّز مكتبك أو تضيف لمسة أنيقة إلى مساحتك، ستجد في مجموعات Kent اختيارات تجمع بين التصميم الراقي والاستخدام العملي.",
          "من أطقم المكتب والإكسسوارات إلى منظمات المساحات وتفاصيل الديكور، لكل قطعة دور في خلق مساحة أكثر ترتيبًا وأناقة.",
        ],
      },
      {
        label: "لمستك الخاصة",
        title: "ليست مجرد منتجات.. إنها تفاصيل تعبّر عنك.",
        body: [
          "لا نسعى إلى تقديم منتجات متشابهة فحسب، بل نحرص على توفير اختيارات تناسب اختلاف الأذواق والمساحات.",
          "لأننا نؤمن بأن المكان الذي تقضي فيه وقتك يجب أن يعكس شخصيتك، وأن يكون مصدر إلهام وراحة لك.",
        ],
      },
    ],
    closing: "Kent Fine Touch",
    tagline: "تفاصيل صغيرة، إحساس مختلف.",
    shop: "تسوّق المنتجات",
  },
  en: {
    chapters: [
      {
        label: "How we choose",
        title:
          "We don't pick just any piece. We pick what deserves a place in your space.",
        body: [
          "At Kent Fine Touch, we believe small details make the big difference. Choosing our products is never just about a beautiful shape; it is a search for the balance between elegance, quality and practicality.",
          "Every piece we choose has to add real value to your space and reflect your taste and personality.",
        ],
      },
      {
        label: "Quality starts with the details",
        title: "Materials we are proud of, and details you can notice.",
        body: [
          "From the choice of materials, through the finishing, down to the finest details, we make sure every product delivers a feeling worthy of your expectations.",
          "We look for distinctive materials, careful designs and the details that make a product not only beautiful but a piece you enjoy using every day.",
        ],
      },
      {
        label: "Design that is beautiful and useful",
        title:
          "Because your space deserves to be more beautiful and better organized.",
        body: [
          "Whether you are setting up your office or adding an elegant touch to your space, the Kent collections offer choices that combine refined design with everyday use.",
          "From desk sets and accessories to organizers and decorative details, every piece plays its part in a tidier, more elegant space.",
        ],
      },
      {
        label: "Your own touch",
        title: "Not just products, but details that express who you are.",
        body: [
          "We don't aim to offer more of the same. We care about choices that suit different tastes and different spaces.",
          "Because the place where you spend your time should reflect your personality and be a source of inspiration and comfort.",
        ],
      },
    ],
    closing: "Kent Fine Touch",
    tagline: "Small details, a different feeling.",
    shop: "Shop the collection",
  },
};

export function AboutStory({ locale }: { locale: Locale }) {
  const t = copy[locale];
  return (
    <div className="about-story">
      <ol className="about-chapters">
        {t.chapters.map((chapter, index) => (
          <li className="about-chapter" key={chapter.label}>
            <span className="about-number" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="about-chapter-text">
              <span className="about-label">{chapter.label}</span>
              <h2>{chapter.title}</h2>
              {chapter.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
            <figure className="about-photo">
              <img
                src={photos[index].src}
                alt={photos[index].alt[locale]}
                loading={index === 0 ? "eager" : "lazy"}
              />
            </figure>
          </li>
        ))}
      </ol>
      <div className="about-closing">
        <p>
          <strong dir="ltr">{t.closing}</strong>
          <span aria-hidden="true"> — </span>
          {t.tagline}
        </p>
        <Link className="button" href={`/${locale}/products`}>
          {t.shop}
        </Link>
      </div>
    </div>
  );
}
