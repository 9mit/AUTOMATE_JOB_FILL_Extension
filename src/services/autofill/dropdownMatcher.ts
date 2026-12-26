/**
 * AutoFillBot - Advanced Dropdown & Select Box Intelligent Matcher
 * 
 * Accurately understands:
 * - Standard <select> elements, multi-selects, datalists, and custom dropdowns
 * - Placeholder options (never selects empty/placeholder values, but correctly supports 0/Fresher)
 * - Semantic synonym dictionaries (Degrees with hierarchical priority, Gender, Countries,
 *   US States, Indian States, Notice Periods, Experience ranges, Months, Marital Status,
 *   Work Authorization, Workplace Preference, Shift, Referral Sources, EEOC Demographics,
 *   Yes/No booleans with full-phrase comprehension)
 * - Multi-select array resolution
 * - Token overlap and fuzzy matching
 */

export interface DropdownOption {
  label: string;
  value: string;
  index?: number;
}

// Patterns that identify default/placeholder options that MUST NOT be auto-selected
const PLACEHOLDER_TEXT_REGEX = /^(?:--\s*)?(?:select|choose|please\s*select|select\s*one|pick\s*one|none|default|optional|--|\s*)(?:\s*--)?$/i;
const PLACEHOLDER_PREFIX_REGEX = /^(?:--\s*)?(?:select|choose|please\s*select)\s+(?:an?\s+)?(?:option|item|one|country|state|city|degree|qualification|gender|status|year|month|value|title|role|company|branch|source|function)/i;

/**
 * Determine if an option is a placeholder/unselected default.
 * Does NOT treat '0' as placeholder if label indicates a genuine answer (e.g. '0 years', 'Fresher', '0').
 */
export function isPlaceholderOption(option: DropdownOption, index: number, _totalOptions: number): boolean {
  const val = (option.value || '').trim();
  const label = (option.label || '').trim();

  // If both value and label are empty
  if (!val && !label) return true;

  // If index is 0 and value is empty or -1 or explicit 'select'
  if (index === 0) {
    if (val === '' || val === '-1' || val.toLowerCase() === 'select') {
      return true;
    }
    // If val is '0', only treat as placeholder if label looks like placeholder text or is empty
    if (val === '0' && (PLACEHOLDER_TEXT_REGEX.test(label) || PLACEHOLDER_PREFIX_REGEX.test(label) || !label)) {
      return true;
    }
    if (PLACEHOLDER_TEXT_REGEX.test(label) || PLACEHOLDER_PREFIX_REGEX.test(label)) {
      return true;
    }
  }

  // Any option whose text is explicitly "Select..." or "-- Select --"
  if (PLACEHOLDER_TEXT_REGEX.test(label) || PLACEHOLDER_PREFIX_REGEX.test(label)) {
    return true;
  }

  // Value is empty string and label contains select/choose
  if (val === '' && (label.toLowerCase().includes('select') || label.toLowerCase().includes('choose'))) {
    return true;
  }

  return false;
}

/**
 * Clean and normalize text for comparison
 */
export function normalizeStr(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/\u00a0/g, ' ')           // Convert non-breaking space
    .replace(/['’]s\b/g, 's')          // Convert bachelor's -> bachelors, driver's -> drivers
    .replace(/['’]/g, '')              // Strip remaining apostrophes
    .replace(/[()[\]{}".,/\\:;_\-+=|!@#$%^&*~`]/g, ' ') // Strip punctuation
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Semantic synonym tables for common form domains
 */

// Prefix / Salutation
const SALUTATION_SYNONYMS: Record<string, string[]> = {
  mr: ['mr', 'mister', 'shri', 'sir'],
  ms: ['ms', 'miss', 'missus', 'mrs', 'shrimati', 'madam'],
  mrs: ['mrs', 'missus', 'ms', 'shrimati'],
  dr: ['dr', 'doctor'],
  prof: ['prof', 'professor'],
};

// Gender Synonyms
const GENDER_SYNONYMS: Record<string, string[]> = {
  male: ['male', 'm', 'man', 'he', 'he him', 'boy', 'masculine', 'm male'],
  female: ['female', 'f', 'woman', 'she', 'she her', 'girl', 'feminine', 'f female'],
  other: ['other', 'non binary', 'nonbinary', 'third gender', 'transgender', 'genderqueer', 'prefer not to say', 'decline to state', 'prefer not to disclose', 'decline'],
};

// Marital Status Synonyms
const MARITAL_STATUS_SYNONYMS: Record<string, string[]> = {
  single: ['single', 'unmarried', 'never married', 'not married'],
  married: ['married'],
  divorced: ['divorced', 'separated'],
  widowed: ['widowed', 'widower'],
  other: ['other', 'prefer not to say', 'decline to state'],
};

// Workplace Preference Synonyms
const WORKPLACE_SYNONYMS: Record<string, string[]> = {
  remote: ['remote', 'work from home', 'wfh', 'virtual', 'telecommute'],
  hybrid: ['hybrid', 'flexible', 'partially remote'],
  office: ['office', 'on site', 'onsite', 'in person', 'work from office', 'wfo'],
};

// Shift Preference Synonyms
const SHIFT_SYNONYMS: Record<string, string[]> = {
  day: ['day', 'day shift', 'regular', 'general', 'morning'],
  night: ['night', 'night shift', 'evening'],
  rotational: ['rotational', 'rotational shift', 'any', 'flexible', 'any shift', '24 7'],
};

// Employment Type Synonyms
const EMPLOYMENT_TYPE_SYNONYMS: Record<string, string[]> = {
  fulltime: ['full time', 'fulltime', 'permanent', 'regular', 'direct hire'],
  parttime: ['part time', 'parttime'],
  contract: ['contract', 'contractor', 'temporary', 'freelance', 'c2c', 'c2h', 'fixed term'],
  internship: ['internship', 'intern', 'co op', 'trainee'],
};

// Application Source / Referral Synonyms
const REFERRAL_SYNONYMS: Record<string, string[]> = {
  linkedin: ['linkedin', 'linkedin jobs', 'social media'],
  company_website: ['company careers website', 'company website', 'career site', 'careers portal', 'corporate website', 'direct', 'company site'],
  indeed: ['indeed', 'indeed jobs'],
  job_board: ['job board', 'online job portal', 'naukri', 'monster', 'glassdoor'],
  referral: ['employee referral', 'referral', 'friend', 'colleague', 'internal referral'],
  campus: ['campus', 'campus placement', 'university placement', 'college'],
};

// Language Proficiency Synonyms
const PROFICIENCY_SYNONYMS: Record<string, string[]> = {
  native: ['native', 'bilingual', 'fluent', 'expert', 'mother tongue'],
  professional: ['professional', 'professional working', 'advanced', 'full professional', 'working proficiency'],
  intermediate: ['intermediate', 'conversational', 'limited working'],
  basic: ['basic', 'elementary', 'beginner'],
};

// Work Authorization Synonyms
const WORK_AUTH_SYNONYMS: Record<string, string[]> = {
  authorized: [
    'yes', 'authorized', 'legally authorized', 'authorized to work', 'us citizen',
    'citizen', 'permanent resident', 'green card', 'eligible to work', 'work authorization',
    'authorized without sponsorship'
  ],
  sponsorship_required: [
    'require sponsorship', 'will require sponsorship', 'visa sponsorship required',
    'need sponsorship', 'sponsorship now or future', 'h1b', 'opt', 'cpt'
  ],
  not_authorized: ['no', 'not authorized', 'ineligible'],
};

// EEOC Race / Ethnicity Synonyms
const RACE_SYNONYMS: Record<string, string[]> = {
  asian: ['asian', 'asian indian', 'south asian', 'chinese', 'filipino', 'japanese', 'korean', 'vietnamese'],
  white: ['white', 'caucasian', 'european'],
  black: ['black', 'african american', 'african'],
  hispanic: ['hispanic', 'latino', 'latina', 'hispanic or latino'],
  native_american: ['american indian', 'alaska native', 'native american', 'indigenous'],
  pacific_islander: ['native hawaiian', 'pacific islander', 'other pacific islander'],
  two_or_more: ['two or more races', 'two or more', 'multiracial', 'mixed'],
  decline: ['decline to self identify', 'decline to state', 'prefer not to say', 'i do not wish to answer', 'decline'],
};

// EEOC Veteran Status Synonyms
const VETERAN_SYNONYMS: Record<string, string[]> = {
  not_veteran: ['i am not a protected veteran', 'not a veteran', 'no', 'not a protected veteran', 'non veteran'],
  veteran: ['i identify as one or more classifications of protected veteran', 'protected veteran', 'veteran', 'yes', 'active duty'],
  decline: ['i do not wish to self identify', 'decline', 'prefer not to say', 'choose not to answer'],
};

// EEOC Disability Status Synonyms
const DISABILITY_SYNONYMS: Record<string, string[]> = {
  no_disability: [
    'no i do not have a disability', 'no i dont have a disability',
    'no i do not have a disability or a history record of having a disability',
    'no', 'i do not have a disability', 'without disability', 'no disability'
  ],
  has_disability: [
    'yes i have a disability', 'yes i have a disability or have a history record of having a disability',
    'yes', 'i have a disability', 'individual with disability', 'with disability'
  ],
  decline: [
    'i dont wish to answer', 'i do not wish to answer', 'prefer not to say', 'decline',
    'choose not to answer'
  ],
};

// Degrees hierarchical priority (Doctorate -> Masters -> Bachelors -> Diploma -> 12th -> 10th)
const DEGREE_HIERARCHY: Array<{ key: string; synonyms: string[] }> = [
  {
    key: 'phd',
    synonyms: ['ph.d', 'phd', 'doctorate', 'doctoral', 'doctor of philosophy'],
  },
  {
    key: 'mtech',
    synonyms: [
      'm.tech', 'mtech', 'm e', 'm.e', 'm.e.', 'me', 'master of technology',
      'master of engineering', 'master', 'post graduate', 'postgraduate', 'pg',
      'm s', 'm.s', 'ms', 'masters', 'master degree', 'masters degree'
    ],
  },
  {
    key: 'mca',
    synonyms: ['mca', 'master of computer applications', 'master in computer applications'],
  },
  {
    key: 'mba',
    synonyms: ['mba', 'master of business administration', 'pgdm'],
  },
  {
    key: 'msc',
    synonyms: ['m.sc', 'msc', 'master of science', 'm.s.'],
  },
  {
    key: 'btech',
    synonyms: [
      'b.tech', 'btech', 'b e', 'b.e', 'b.e.', 'be', 'bachelor of technology',
      'bachelor of engineering', 'bachelor', 'undergraduate', 'graduation', 'graduate',
      'ug', 'b s', 'b.s', 'bs', 'bachelors', 'bachelor degree', 'bachelors degree'
    ],
  },
  {
    key: 'bca',
    synonyms: ['bca', 'bachelor of computer applications', 'bachelor in computer applications'],
  },
  {
    key: 'bsc',
    synonyms: ['b.sc', 'bsc', 'bachelor of science', 'b.s.', 'bs computer science', 'b.sc it'],
  },
  {
    key: 'bba',
    synonyms: ['bba', 'bachelor of business administration'],
  },
  {
    key: 'diploma',
    synonyms: ['diploma', 'polytechnic', 'associate degree', 'associate'],
  },
  {
    key: 'twelfth',
    synonyms: ['12th', '12', 'hsc', 'intermediate', 'higher secondary', 'senior secondary', 'class 12', '10 2', 'standard 12'],
  },
  {
    key: 'tenth',
    synonyms: ['10th', '10', 'ssc', 'matriculation', 'secondary school', 'secondary', 'class 10', 'high school', 'standard 10'],
  },
];

// Country Synonyms & Codes
const COUNTRY_SYNONYMS: Record<string, string[]> = {
  india: ['in', 'ind', 'india', 'republic of india', 'indian', '+91', '91', 'bharat'],
  unitedstates: ['us', 'usa', 'united states', 'united states of america', 'u s', 'u s a', 'american', '+1', '1'],
  unitedkingdom: ['uk', 'gb', 'gbr', 'united kingdom', 'great britain', 'england', 'british', '+44', '44'],
  canada: ['ca', 'can', 'canada', 'canadian', '+1'],
  australia: ['au', 'aus', 'australia', 'australian', '+61'],
  germany: ['de', 'deu', 'germany', 'deutschland', 'german'],
  singapore: ['sg', 'sgp', 'singapore', '+65'],
  unitedarabemirates: ['ae', 'are', 'united arab emirates', 'uae', 'dubai', 'abu dhabi', '+971'],
  france: ['fr', 'fra', 'france', 'french'],
  japan: ['jp', 'jpn', 'japan', 'japanese'],
  netherlands: ['nl', 'nld', 'netherlands', 'holland', 'dutch'],
  ireland: ['ie', 'irl', 'ireland', 'irish'],
};

// All 36 Indian States & Union Territories
const INDIAN_STATES: Record<string, string[]> = {
  andaman: ['an', 'andaman and nicobar', 'andaman and nicobar islands'],
  andhrapradesh: ['ap', 'andhra pradesh'],
  arunachalpradesh: ['ar', 'arunachal pradesh'],
  assam: ['as', 'assam'],
  bihar: ['br', 'bihar'],
  chandigarh: ['ch', 'chandigarh'],
  chhattisgarh: ['cg', 'ct', 'chhattisgarh'],
  dadranagarhaveli: ['dn', 'dadra and nagar haveli', 'daman and diu', 'dnvdd'],
  delhi: ['dl', 'delhi', 'nct of delhi', 'new delhi'],
  goa: ['ga', 'goa'],
  gujarat: ['gj', 'gujarat'],
  haryana: ['hr', 'haryana'],
  himachalpradesh: ['hp', 'himachal pradesh'],
  jammukashmir: ['jk', 'jammu and kashmir'],
  jharkhand: ['jh', 'jharkhand'],
  karnataka: ['ka', 'karnataka'],
  kerala: ['kl', 'kerala'],
  ladakh: ['la', 'ladakh'],
  lakshadweep: ['ld', 'lakshadweep'],
  madhyapradesh: ['mp', 'madhya pradesh'],
  maharashtra: ['mh', 'maharashtra'],
  manipur: ['mn', 'manipur'],
  meghalaya: ['ml', 'meghalaya'],
  mizoram: ['mz', 'mizoram'],
  nagaland: ['nl', 'nagaland'],
  odisha: ['or', 'od', 'odisha', 'orissa'],
  puducherry: ['py', 'puducherry', 'pondicherry'],
  punjab: ['pb', 'punjab'],
  rajasthan: ['rj', 'rajasthan'],
  sikkim: ['sk', 'sikkim'],
  tamilnadu: ['tn', 'tamil nadu', 'tamilnadu'],
  telangana: ['ts', 'tg', 'telangana'],
  tripura: ['tr', 'tripura'],
  uttarpradesh: ['up', 'uttar pradesh'],
  uttarakhand: ['uk', 'ua', 'uttarakhand', 'uttaranchal'],
  westbengal: ['wb', 'west bengal'],
};

// All 50 US States + DC
const US_STATES: Record<string, string[]> = {
  alabama: ['al', 'alabama'],
  alaska: ['ak', 'alaska'],
  arizona: ['az', 'arizona'],
  arkansas: ['ar', 'arkansas'],
  california: ['ca', 'california'],
  colorado: ['co', 'colorado'],
  connecticut: ['ct', 'connecticut'],
  delaware: ['de', 'delaware'],
  districtofcolumbia: ['dc', 'district of columbia', 'washington dc'],
  florida: ['fl', 'florida'],
  georgia: ['ga', 'georgia'],
  hawaii: ['hi', 'hawaii'],
  idaho: ['id', 'idaho'],
  illinois: ['il', 'illinois'],
  indiana: ['in', 'indiana'],
  iowa: ['ia', 'iowa'],
  kansas: ['ks', 'kansas'],
  kentucky: ['ky', 'kentucky'],
  louisiana: ['la', 'louisiana'],
  maine: ['me', 'maine'],
  maryland: ['md', 'maryland'],
  massachusetts: ['ma', 'massachusetts'],
  michigan: ['mi', 'michigan'],
  minnesota: ['mn', 'minnesota'],
  mississippi: ['ms', 'mississippi'],
  missouri: ['mo', 'missouri'],
  montana: ['mt', 'montana'],
  nebraska: ['ne', 'nebraska'],
  nevada: ['nv', 'nevada'],
  newhampshire: ['nh', 'new hampshire'],
  newjersey: ['nj', 'new jersey'],
  newmexico: ['nm', 'new mexico'],
  newyork: ['ny', 'new york'],
  northcarolina: ['nc', 'north carolina'],
  northdakota: ['nd', 'north dakota'],
  ohio: ['oh', 'ohio'],
  oklahoma: ['ok', 'oklahoma'],
  oregon: ['or', 'oregon'],
  pennsylvania: ['pa', 'pennsylvania'],
  rhodeisland: ['ri', 'rhode island'],
  southcarolina: ['sc', 'south carolina'],
  southdakota: ['sd', 'south dakota'],
  tennessee: ['tn', 'tennessee'],
  texas: ['tx', 'texas'],
  utah: ['ut', 'utah'],
  vermont: ['vt', 'vermont'],
  virginia: ['va', 'virginia'],
  washington: ['wa', 'washington'],
  westvirginia: ['wv', 'west virginia'],
  wisconsin: ['wi', 'wisconsin'],
  wyoming: ['wy', 'wyoming'],
};

// Month Names & Numbers
const MONTH_SYNONYMS: Record<string, string[]> = {
  '1': ['1', '01', 'jan', 'january'],
  '2': ['2', '02', 'feb', 'february'],
  '3': ['3', '03', 'mar', 'march'],
  '4': ['4', '04', 'apr', 'april'],
  '5': ['5', '05', 'may'],
  '6': ['6', '06', 'jun', 'june'],
  '7': ['7', '07', 'jul', 'july'],
  '8': ['8', '08', 'aug', 'august'],
  '9': ['9', '09', 'sep', 'september', 'sept'],
  '10': ['10', 'oct', 'october'],
  '11': ['11', 'nov', 'november'],
  '12': ['12', 'dec', 'december'],
};

/**
 * Match a target value to the best matching option in an array of DropdownOption
 */
export function findBestOptionIndex(
  options: DropdownOption[] | HTMLOptionsCollection | Array<{ label: string; value: string }>,
  targetValue: any,
  fieldLabelOrHint: string = ''
): number {
  if (!options || (options as any).length === 0) return -1;
  if (targetValue === null || targetValue === undefined) return -1;

  const targetStr = String(targetValue).trim();
  if (targetStr.length === 0) return -1;

  const normTarget = normalizeStr(targetStr);
  const hintNorm = normalizeStr(fieldLabelOrHint);

  const opts: DropdownOption[] = Array.from(options as any).map((o: any, idx: number) => ({
    label: (o.label !== undefined ? o.label : o.text) || '',
    value: o.value !== undefined ? String(o.value) : '',
    index: idx,
  }));

  // 1. Exact value match (case-insensitive) - skip placeholder
  for (let i = 0; i < opts.length; i++) {
    const opt = opts[i];
    if (isPlaceholderOption(opt, i, opts.length)) continue;
    if (opt.value.trim().toLowerCase() === targetStr.toLowerCase()) {
      return i;
    }
  }

  // 2. Exact label match (case-insensitive) - skip placeholder
  for (let i = 0; i < opts.length; i++) {
    const opt = opts[i];
    if (isPlaceholderOption(opt, i, opts.length)) continue;
    if (opt.label.trim().toLowerCase() === targetStr.toLowerCase()) {
      return i;
    }
  }

  // 3. Normalized string match on value or label
  for (let i = 0; i < opts.length; i++) {
    const opt = opts[i];
    if (isPlaceholderOption(opt, i, opts.length)) continue;
    const nVal = normalizeStr(opt.value);
    const nLabel = normalizeStr(opt.label);
    if (nVal === normTarget || nLabel === normTarget) {
      return i;
    }
  }

  // 4. Prefix / Salutation Matching (Mr, Ms, Mrs, Dr, Prof)
  if (hintNorm.includes('salutation') || hintNorm.includes('prefix') || hintNorm.includes('honorific') || hintNorm.includes('title')) {
    for (const [_key, synonyms] of Object.entries(SALUTATION_SYNONYMS)) {
      if (synonyms.includes(normTarget)) {
        for (let i = 0; i < opts.length; i++) {
          const opt = opts[i];
          if (isPlaceholderOption(opt, i, opts.length)) continue;
          const nVal = normalizeStr(opt.value);
          const nLabel = normalizeStr(opt.label);
          if (synonyms.includes(nVal) || synonyms.includes(nLabel)) {
            return i;
          }
        }
      }
    }
  }

  // 5. Full-Phrase & Boolean Yes/No matching
  // Evaluates boolean targets and full answer statements like "No, I do not have a disability"
  const isTargetNo =
    targetValue === false ||
    normTarget === 'no' ||
    normTarget === 'n' ||
    normTarget === 'false' ||
    normTarget === '0' ||
    normTarget.startsWith('no ') ||
    normTarget.includes('not a protected veteran') ||
    normTarget.includes('do not have a disability') ||
    normTarget.includes('not authorized') ||
    normTarget.includes('cannot relocate') ||
    normTarget.includes('ineligible');

  const isTargetYes =
    !isTargetNo && (
      targetValue === true ||
      normTarget === 'yes' ||
      normTarget === 'y' ||
      normTarget === 'true' ||
      normTarget === '1' ||
      normTarget.startsWith('yes ') ||
      normTarget.includes('authorized to work') ||
      normTarget.includes('open to relocate') ||
      normTarget.includes('willing to relocate') ||
      normTarget.includes('have a disability') ||
      normTarget.includes('protected veteran')
    );

  if (isTargetYes || isTargetNo) {
    const checkIsNo = (valOrLabel: string): boolean => {
      const n = normalizeStr(valOrLabel);
      if (!n) return false;
      return (
        n === 'no' ||
        n === 'n' ||
        n === '0' ||
        n === 'false' ||
        /\b(?:no|none|ineligible|unwilling|disagree)\b/i.test(n) ||
        n.includes('not a protected veteran') ||
        n.includes('do not have') ||
        n.includes('dont have') ||
        n.includes('cannot') ||
        n.includes('not authorized')
      );
    };

    const checkIsYes = (valOrLabel: string): boolean => {
      const n = normalizeStr(valOrLabel);
      if (!n || checkIsNo(valOrLabel)) return false;
      return (
        n === 'yes' ||
        n === 'y' ||
        n === '1' ||
        n === 'true' ||
        /\b(?:yes|agree|authorized|eligible|willing|citizen)\b/i.test(n) ||
        n.includes('open to relocate') ||
        n.includes('willing to relocate') ||
        n.includes('permanent')
      );
    };

    for (let i = 0; i < opts.length; i++) {
      const opt = opts[i];
      if (isPlaceholderOption(opt, i, opts.length)) continue;
      if (isTargetYes && (checkIsYes(opt.value) || checkIsYes(opt.label) || checkIsYes(`${opt.value} ${opt.label}`))) {
        return i;
      }
      if (isTargetNo && (checkIsNo(opt.value) || checkIsNo(opt.label) || checkIsNo(`${opt.value} ${opt.label}`))) {
        return i;
      }
    }
  }

  // 6. Gender Matching
  for (const [key, synonyms] of Object.entries(GENDER_SYNONYMS)) {
    if (synonyms.includes(normTarget) || normTarget === key) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.includes(nVal) || synonyms.includes(nLabel)) {
          return i;
        }
      }
    }
  }

  // 7. Degree / Education Matching (Hierarchical priority with token boundaries)
  for (const item of DEGREE_HIERARCHY) {
    const isTargetThisDegree = item.synonyms.some(s => {
      const sNorm = normalizeStr(s);
      return normTarget === sNorm ||
        new RegExp(`(^|\\s)${escapeRegex(sNorm)}(\\s|$)`, 'i').test(normTarget);
    });

    if (isTargetThisDegree) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);

        const matchesOption = item.synonyms.some(s => {
          const sNorm = normalizeStr(s);
          return nVal === sNorm ||
            nLabel === sNorm ||
            new RegExp(`(^|\\s)${escapeRegex(sNorm)}(\\s|$)`, 'i').test(nLabel) ||
            new RegExp(`(^|\\s)${escapeRegex(sNorm)}(\\s|$)`, 'i').test(nVal);
        });

        if (matchesOption) {
          return i;
        }
      }
    }
  }

  // 8. Work Authorization & Visa Status
  for (const [_key, synonyms] of Object.entries(WORK_AUTH_SYNONYMS)) {
    if (synonyms.some(s => normTarget.includes(s) || s.includes(normTarget))) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.some(s => nVal === s || nLabel.includes(s) || s.includes(nLabel))) {
          return i;
        }
      }
    }
  }

  // 9. Marital Status Matching
  for (const [_key, synonyms] of Object.entries(MARITAL_STATUS_SYNONYMS)) {
    if (synonyms.includes(normTarget)) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.includes(nVal) || synonyms.includes(nLabel)) {
          return i;
        }
      }
    }
  }

  // 10. Workplace Preference Matching (Remote, Hybrid, On-site)
  for (const [_key, synonyms] of Object.entries(WORKPLACE_SYNONYMS)) {
    if (synonyms.includes(normTarget)) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.includes(nVal) || synonyms.includes(nLabel)) {
          return i;
        }
      }
    }
  }

  // 11. Shift Preference Matching
  for (const [_key, synonyms] of Object.entries(SHIFT_SYNONYMS)) {
    if (synonyms.includes(normTarget)) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.includes(nVal) || synonyms.includes(nLabel)) {
          return i;
        }
      }
    }
  }

  // 12. Employment Type Matching
  for (const [_key, synonyms] of Object.entries(EMPLOYMENT_TYPE_SYNONYMS)) {
    if (synonyms.includes(normTarget)) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.includes(nVal) || synonyms.includes(nLabel)) {
          return i;
        }
      }
    }
  }

  // 13. Referral / Application Source Matching
  for (const [_key, synonyms] of Object.entries(REFERRAL_SYNONYMS)) {
    if (synonyms.some(s => normTarget.includes(s) || s.includes(normTarget))) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.some(s => nVal === s || nLabel.includes(s) || s.includes(nLabel))) {
          return i;
        }
      }
    }
  }

  // 14. Language / English Proficiency
  for (const [_key, synonyms] of Object.entries(PROFICIENCY_SYNONYMS)) {
    if (synonyms.includes(normTarget)) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.includes(nVal) || synonyms.includes(nLabel)) {
          return i;
        }
      }
    }
  }

  // 15. EEOC Race / Ethnicity
  for (const [_key, synonyms] of Object.entries(RACE_SYNONYMS)) {
    if (synonyms.includes(normTarget)) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.some(s => nVal === s || nLabel.includes(s) || s.includes(nLabel))) {
          return i;
        }
      }
    }
  }

  // 16. EEOC Veteran Status
  for (const [_key, synonyms] of Object.entries(VETERAN_SYNONYMS)) {
    if (synonyms.some(s => normTarget === s || normTarget.includes(s) || s.includes(normTarget))) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.some(s => nVal === s || nLabel.includes(s) || s.includes(nLabel))) {
          return i;
        }
      }
    }
  }

  // 17. EEOC Disability Status
  for (const [_key, synonyms] of Object.entries(DISABILITY_SYNONYMS)) {
    if (synonyms.some(s => normTarget === s || normTarget.includes(s) || s.includes(normTarget))) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.some(s => nVal === s || nLabel.includes(s) || s.includes(nLabel))) {
          return i;
        }
      }
    }
  }

  // 18. Country Matching
  for (const [_countryKey, synonyms] of Object.entries(COUNTRY_SYNONYMS)) {
    if (synonyms.includes(normTarget)) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.includes(nVal) || synonyms.includes(nLabel)) {
          return i;
        }
      }
    }
  }

  // 19. State Matching (Prioritize Indian states if target is Indian state, US if US state)
  const isIndianState = Object.values(INDIAN_STATES).some(arr => arr.includes(normTarget));
  const isUSState = Object.values(US_STATES).some(arr => arr.includes(normTarget));
  const statesList = isIndianState ? [INDIAN_STATES, US_STATES] : (isUSState ? [US_STATES, INDIAN_STATES] : [INDIAN_STATES, US_STATES]);

  for (const stateDict of statesList) {
    for (const [_stateKey, synonyms] of Object.entries(stateDict)) {
      if (synonyms.includes(normTarget)) {
        for (let i = 0; i < opts.length; i++) {
          const opt = opts[i];
          if (isPlaceholderOption(opt, i, opts.length)) continue;
          const nVal = normalizeStr(opt.value);
          const nLabel = normalizeStr(opt.label);
          if (synonyms.includes(nVal) || synonyms.includes(nLabel)) {
            return i;
          }
        }
      }
    }
  }

  // 20. Month Matching
  for (const [_monthKey, synonyms] of Object.entries(MONTH_SYNONYMS)) {
    if (synonyms.includes(normTarget)) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = normalizeStr(opt.value);
        const nLabel = normalizeStr(opt.label);
        if (synonyms.includes(nVal) || synonyms.includes(nLabel)) {
          return i;
        }
      }
    }
  }

  // 21. Year Matching (e.g. 2024 vs 24)
  if (hintNorm.includes('year') || hintNorm.includes('passing') || hintNorm.includes('grad') || hintNorm.includes('birth') || hintNorm.includes('yop')) {
    if (/^\d{4}$/.test(targetStr)) {
      const shortYear = targetStr.slice(2);
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = opt.value.trim();
        const nLabel = opt.label.trim();
        if (nVal === targetStr || nLabel === targetStr || nVal === shortYear || nLabel === shortYear) {
          return i;
        }
      }
    } else if (/^\d{2}$/.test(targetStr)) {
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i];
        if (isPlaceholderOption(opt, i, opts.length)) continue;
        const nVal = opt.value.trim();
        const nLabel = opt.label.trim();
        if (nVal === targetStr || nLabel === targetStr || nVal.endsWith(targetStr) || nLabel.endsWith(targetStr)) {
          return i;
        }
      }
    }
  }

  // 22. Experience Ranges / Numbers
  const targetNumMatch = targetStr.match(/\b\d+(?:\.\d+)?\b/);
  if (targetNumMatch && (hintNorm.includes('exp') || hintNorm.includes('year') || /experience/i.test(targetStr))) {
    const targetNum = parseFloat(targetNumMatch[0]);

    for (let i = 0; i < opts.length; i++) {
      const opt = opts[i];
      if (isPlaceholderOption(opt, i, opts.length)) continue;
      const combined = `${opt.label} ${opt.value}`;

      // Check range: e.g. "3-5" or "3 to 5"
      const rangeMatch = combined.match(/(\d+)\s*(?:-|to)\s*(\d+)/i);
      if (rangeMatch) {
        const min = parseFloat(rangeMatch[1]);
        const max = parseFloat(rangeMatch[2]);
        if (targetNum >= min && targetNum <= max) {
          return i;
        }
      }

      // Check "5+" or "more than 5"
      const plusMatch = combined.match(/(\d+)\s*\+/);
      if (plusMatch) {
        const min = parseFloat(plusMatch[1]);
        if (targetNum >= min) {
          return i;
        }
      }

      // Check single number match
      const optNumMatch = combined.match(/\b(\d+)\b/);
      if (optNumMatch && parseFloat(optNumMatch[1]) === targetNum) {
        return i;
      }
    }
  }

  // 23. Notice Period Matching (Accurate: Avoids matching generic 'month' for 30 days)
  if (hintNorm.includes('notice') || hintNorm.includes('joining') || hintNorm.includes('availab')) {
    const is30 = normTarget.includes('30') || normTarget.includes('1 month') || normTarget.includes('one month') || normTarget.includes('4 weeks');
    const is60 = normTarget.includes('60') || normTarget.includes('2 month') || normTarget.includes('two month') || normTarget.includes('8 weeks');
    const is90 = normTarget.includes('90') || normTarget.includes('3 month') || normTarget.includes('three month') || normTarget.includes('12 weeks');
    const is15 = normTarget.includes('15') || normTarget.includes('2 weeks') || normTarget.includes('two weeks');
    const isImmediate = normTarget === '0' || normTarget === '00' || normTarget.includes('immediate') || normTarget.includes('serving');

    for (let i = 0; i < opts.length; i++) {
      const opt = opts[i];
      if (isPlaceholderOption(opt, i, opts.length)) continue;
      const text = normalizeStr(`${opt.label} ${opt.value}`);

      if (isImmediate && (text.includes('immediate') || text.includes('serving') || text === '0' || text.includes('less than 15'))) {
        return i;
      }
      if (is15 && (text.includes('15') || text.includes('two weeks') || text.includes('2 weeks'))) {
        return i;
      }
      if (is30 && (text.includes('30') || text.includes('1 month') || text.includes('one month') || text.includes('4 weeks'))) {
        return i;
      }
      if (is60 && (text.includes('60') || text.includes('2 month') || text.includes('two month') || text.includes('8 weeks'))) {
        return i;
      }
      if (is90 && (text.includes('90') || text.includes('3 month') || text.includes('three month') || text.includes('12 weeks'))) {
        return i;
      }
    }
  }

  // 24. Token Overlap & Fuzzy Substring Match
  const targetTokens = normTarget.split(/\s+/).filter(w => w.length > 2 && !['and', 'the', 'for', 'with', 'from'].includes(w));
  if (targetTokens.length > 0) {
    let bestScore = 0;
    let bestIndex = -1;

    for (let i = 0; i < opts.length; i++) {
      const opt = opts[i];
      if (isPlaceholderOption(opt, i, opts.length)) continue;
      const optText = normalizeStr(`${opt.label} ${opt.value}`);
      const optTokens = optText.split(/\s+/).filter(w => w.length > 2);

      let matchedTokens = 0;
      for (const t of targetTokens) {
        if (optTokens.some(ot => ot === t || ot.startsWith(t) || t.startsWith(ot))) {
          matchedTokens++;
        }
      }

      const score = matchedTokens / targetTokens.length;
      if (score > bestScore && score >= 0.5) {
        bestScore = score;
        bestIndex = i;
      }
    }

    if (bestIndex !== -1) {
      return bestIndex;
    }
  }

  // 25. Fallback: Contains whole target substring (only if target is >= 3 chars)
  if (normTarget.length >= 3) {
    for (let i = 0; i < opts.length; i++) {
      const opt = opts[i];
      if (isPlaceholderOption(opt, i, opts.length)) continue;
      const nLabel = normalizeStr(opt.label);
      const nVal = normalizeStr(opt.value);
      if (nLabel.includes(normTarget) || nVal.includes(normTarget)) {
        return i;
      }
    }
  }

  return -1;
}

/**
 * Match multiple target values for a multi-select dropdown (<select multiple> or tags control)
 */
export function findBestOptionIndices(
  options: DropdownOption[] | HTMLOptionsCollection | Array<{ label: string; value: string }>,
  targetValues: any[] | string,
  fieldLabelOrHint: string = ''
): number[] {
  if (!options || (options as any).length === 0) return [];
  if (!targetValues) return [];

  let targets: string[] = [];
  if (Array.isArray(targetValues)) {
    targets = targetValues.map(v => String(v).trim()).filter(Boolean);
  } else if (typeof targetValues === 'string') {
    targets = targetValues.split(/[,;\n|]/).map(v => v.trim()).filter(Boolean);
  }

  const selectedIndices = new Set<number>();

  for (const target of targets) {
    const idx = findBestOptionIndex(options, target, fieldLabelOrHint);
    if (idx !== -1) {
      selectedIndices.add(idx);
    }
  }

  return Array.from(selectedIndices);
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
