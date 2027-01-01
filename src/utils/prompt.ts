import type { ProfileMode } from '@/lib/storage';

const TIMEZONE_LOCALE_HINTS: ReadonlyArray<{
  match: RegExp;
  culture: string;
}> = [
  {
    match: /^Asia\/(Kolkata|Calcutta)$/i,
    culture:
      'India (use authentic varied Indian first & last names across regions e.g. Rohan Deshmukh, Ananya Iyer, Kabir Verma, Meera Nair, Vikram Kulkarni, +91 10-digit mobile numbers, Indian cities/states and 6-digit PIN codes)',
  },
  {
    match: /^Asia\/Tokyo$/i,
    culture:
      'Japan (use authentic varied Japanese names in romanized form unless page text is Japanese, e.g. Haruto Takahashi, Yui Sato, Ren Kobayashi, Mio Watanabe, +81 phone numbers, Japanese cities/prefectures and NNN-NNNN postal codes)',
  },
  {
    match: /^Asia\/Seoul$/i,
    culture:
      'South Korea (use authentic Korean names e.g. Minjun Kim, Seoyeon Park, Jihoon Choi, +82 phone numbers, Korean cities/districts)',
  },
  {
    match: /^Asia\/(Shanghai|Chongqing|Hong_Kong|Taipei|Singapore)$/i,
    culture:
      'East/Southeast Asia matching the exact timezone city (authentic local names, local phone format, local city/postal code)',
  },
  {
    match: /^Asia\/Dubai$/i,
    culture:
      'UAE / Middle East (authentic regional names, +971 phone numbers, Dubai/Abu Dhabi addresses)',
  },
  {
    match: /^Europe\/London$/i,
    culture:
      'United Kingdom (authentic British names, +44 phone numbers, UK cities and UK postcodes)',
  },
  {
    match: /^Europe\/(Berlin|Munich|Zurich|Vienna)$/i,
    culture:
      'DACH / Germany-Austria-Switzerland (authentic German/Swiss/Austrian names, local phone format and cities)',
  },
  {
    match: /^Europe\/Paris$/i,
    culture:
      'France (authentic French names, +33 phone numbers, French cities and 5-digit postcodes)',
  },
  {
    match: /^America\/(Toronto|Vancouver|Montreal)$/i,
    culture:
      'Canada (authentic Canadian names, North American phone format, Canadian cities/provinces/postal codes)',
  },
  {
    match: /^America\/Sao_Paulo$/i,
    culture:
      'Brazil (authentic Brazilian names, +55 phone numbers, Brazilian cities/states)',
  },
  {
    match: /^Australia\//i,
    culture:
      'Australia (authentic Australian names, +61 phone numbers, Australian cities/states/postcodes)',
  },
  {
    match: /^America\//i,
    culture:
      'United States / Americas matching the timezone city (varied realistic local names, phone formats, cities, states, and postal codes)',
  },
];

export function describeTimezonePersona(timezone: string): string {
  const found = TIMEZONE_LOCALE_HINTS.find((entry) => entry.match.test(timezone));
  if (found) return found.culture;
  return `Country/region corresponding to timezone "${timezone || 'UTC'}" (authentic local names, phone format, cities, and postal codes)`;
}

function generateEntropySeed(): string {
  const rand = Math.floor(100000 + Math.random() * 899999);
  return `${Date.now().toString(36)}-${rand}`;
}

export interface BuildPromptInput {
  mode: ProfileMode;
  userInfo: string;
  tempEmail?: string;
  timezone: string;
  formDataPayload: unknown;
}

export function buildSmartFormPrompt({
  mode,
  userInfo,
  tempEmail,
  timezone,
  formDataPayload,
}: BuildPromptInput): string {
  const isRandomMode = mode === 'random' || userInfo.trim().length === 0;
  const localeHint = describeTimezonePersona(timezone);
  const variationSeed = generateEntropySeed();

  if (isRandomMode) {
    return `You are an intelligent form-filling assistant.
Return ONLY a strict JSON object mapping EVERY field "id" in FormPayload to a realistic string value: {"fl_0":"value", ...}.
Mode: RANDOM_BY_TIMEZONE
VariationSeed: ${variationSeed}
Timezone: ${timezone || 'UTC'}
LocaleGuidance: ${localeHint}
TempEmail: ${JSON.stringify(tempEmail || '')}

Rules:
- Invent a BRAND-NEW, completely original person on every request using VariationSeed and LocaleGuidance (never reuse generic placeholders like John Doe, Jane Doe, Test User, or Alex Smith).
- Keep the generated first name, last name, username, email (if TempEmail is empty), phone, city, company, and bio internally consistent for that single invented person.
- If TempEmail is non-empty, use TempEmail for email fields.
- For "select" fields with "options", choose the single most realistic non-placeholder string from "options".
- For "date" fields, return YYYY-MM-DD.
- Fill ALL field IDs present in FormPayload.
- Return raw JSON object only. No markdown fences, no commentary.

FormPayload: ${JSON.stringify(formDataPayload)}
`;
  }

  return `You are an intelligent form-filling assistant.
Return ONLY a strict JSON object mapping EVERY field "id" in FormPayload to its string value: {"fl_0":"value", ...}.
Mode: ACTIVE_PROFILE
VariationSeed: ${variationSeed}
Timezone: ${timezone || 'UTC'}
LocaleGuidance: ${localeHint}
UserData: ${JSON.stringify(userInfo)}
TempEmail: ${JSON.stringify(tempEmail || '')}

Rules:
- Use ALL relevant details from UserData across every matching field on the entire form (full name, split first/last name, email, phone, address, city, state, postal code, company, job title, website, notes, bio).
- If TempEmail is non-empty, use TempEmail for email fields unless UserData explicitly provides a specific email to prefer.
- For "select" fields with "options", choose the exact matching option string from "options" (or the best realistic non-placeholder option if UserData does not specify).
- For any form fields not covered by UserData, generate realistic values consistent with UserData and LocaleGuidance.
- For "date" fields, return YYYY-MM-DD.
- Fill ALL field IDs present in FormPayload.
- Return raw JSON object only. No markdown fences, no commentary.

FormPayload: ${JSON.stringify(formDataPayload)}
`;
}
