/** Evidence-limited edits to review proposals; these are not live catalog edits. */
export type EvidenceCorrection = Readonly<{
  id: string;
  source: RegExp;
  before: string;
  after: string;
  reason: string;
}>;

export const evidenceCorrections: readonly EvidenceCorrection[] = [
  {
    id: "EN-01",
    source: /حامل قلمين معدن/u,
    before: "Metal dual pen holder",
    after: "Holder for two metal pens",
    reason:
      "The Arabic describes metal pens, not an established material for the holder.",
  },
  {
    id: "EN-02",
    source: /منظم اقلام نقي/u,
    before:
      "A clear pen organizer has also been added for an elegant, practical desk arrangement",
    after:
      "A pen organizer, described in the source as pure, has also been added for an elegant, practical desk arrangement",
    reason:
      "نقي does not establish transparency. The vague source adjective is retained without inventing a material or optical property.",
  },
  {
    id: "EN-03",
    source: /المادة:\s*المعدن المطلي/u,
    before: "Material: Plated metal",
    after: "Material: Coated metal",
    reason:
      "The source states coated metal, without establishing an electroplating process or precious-metal content.",
  },
  {
    id: "EN-04",
    source: /المعدن المطلي باللون الفضي او الذهبي/u,
    before:
      "This letter opener is designed as both a useful desk tool and a decorative piece. The source describes metal plated in silver or gold tones to complement different desk designs",
    after:
      "This letter opener is designed as both a useful desk tool and a decorative piece. The source describes metal with a silver- or gold-colored coating to complement different desk designs",
    reason:
      "Translate the stated coating color without asserting a specific coating process.",
  },
  {
    id: "EN-05",
    source: /منظم قواعد (?:كوستر )?حرارية (?:للأكواب|للاكواب)/u,
    before: "Heat coaster organizer",
    after: "Organizer for thermal cup coasters",
    reason:
      "Use a complete English noun phrase while retaining the source's thermal/coaster meaning.",
  },
  {
    id: "EN-06",
    source: /حامل قواعد كوستر حرارية (?:للأكواب|للاكواب)/u,
    before: "Coaster holder",
    after: "Holder for thermal cup coasters",
    reason: "Retain the thermal-coaster detail explicitly stated in Arabic.",
  },
  {
    id: "EN-07",
    source: /حامل (?:أوراق الملاحظات|ورق الملاحظات)/u,
    before: "Small paper holder",
    after: "Note paper holder",
    reason:
      "The source specifically names note paper, rather than only paper size.",
  },
  {
    id: "EN-08",
    source: /حامل (?:الاوراق الكبيرة|الأوراق الكبيرة|اوراق كبيرة)/u,
    before: "Paper holder",
    after: "Large paper holder",
    reason:
      "Retain the source's large-paper qualifier without inventing A4 dimensions.",
  },
  {
    id: "EN-09",
    source: /منظم (?:الاوراق الكبيرة|الأوراق الكبيرة|اوراق كبيرة)/u,
    before: "Paper holder",
    after: "Large paper organizer",
    reason: "Retain both organizer and large-paper wording from the source.",
  },
];
