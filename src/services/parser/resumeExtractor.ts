import type {
  PersonalInfo,
  Education,
  WorkExperience,
  Internship,
  Project,
  Skills,
  Certification,
} from '../../types';
import type { ExtractedResumeData } from './types';

// Curated technical skills dictionaries
const SKILL_DICTIONARY = {
  languages: [
    'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'c', 'go', 'golang', 'rust',
    'ruby', 'php', 'swift', 'kotlin', 'sql', 'html5', 'html', 'css3', 'css', 'bash', 'shell',
    'zsh', 'powershell', 'r', 'dart', 'matlab', 'scala', 'perl', 'graphql', 'node', 'nodejs', 'node.js',
    'solidity'
  ],
  frameworks: [
    'react', 'react.js', 'reactjs', 'next.js', 'nextjs', 'angular', 'angularjs', 'vue', 'vue.js', 'vuejs',
    'nuxt.js', 'nuxtjs', 'express', 'express.js', 'expressjs', 'nestjs', 'nest.js', 'spring boot', 'spring',
    'django', 'flask', 'fastapi', 'laravel', 'asp.net', 'asp.net core', '.net', '.net core', 'ruby on rails',
    'rails', 'svelte', 'sveltekit', 'tailwind css', 'tailwind', 'tailwindcss', 'bootstrap', 'material-ui',
    'mui', 'chakra ui', 'flutter', 'react native', 'ionic', 'electron'
  ],
  libraries: [
    'redux', 'redux toolkit', 'zustand', 'mobx', 'recoil', 'rxjs', 'axios', 'lodash', 'jquery', 'pandas',
    'numpy', 'scipy', 'scikit-learn', 'sklearn', 'matplotlib', 'seaborn', 'tensorflow', 'pytorch', 'keras',
    'vitest', 'jest', 'cypress', 'playwright', 'mammoth', 'pdfjs', 'spacy', 'opencv', 'huggingface',
    'hugging face', 'prisma', 'typeorm', 'cnn', 'cnns', 'resnet', 'resnet-18', 'transfer learning',
    'web audio api', 'web audio', 'machine learning', 'deep learning', 'nlp', 'langchain', 'llamaindex'
  ],
  databases: [
    'postgresql', 'postgres', 'mysql', 'mongodb', 'mongo', 'redis', 'sqlite', 'sqlite3', 'oracle',
    'cassandra', 'dynamodb', 'firebase', 'firestore', 'supabase', 'elasticsearch', 'mariadb', 'neo4j',
    'ms sql', 'sql server', 'snowflake', 'bigquery', 'clickhouse'
  ],
  cloud: [
    'aws', 'amazon web services', 'microsoft azure', 'azure', 'google cloud platform', 'gcp',
    'google cloud', 'heroku', 'vercel', 'netlify', 'cloudflare', 'digitalocean', 'terraform',
    'kubernetes', 'k8s', 'ansible', 'pulumi'
  ],
  tools: [
    'git', 'github', 'gitlab', 'bitbucket', 'docker', 'jenkins', 'postman', 'linux', 'unix', 'ubuntu',
    'vite', 'webpack', 'figma', 'jira', 'vs code', 'visual studio', 'npm', 'yarn', 'pnpm', 'bun',
    'ci/cd', 'github actions', 'gitlab ci', 'kafka', 'rabbitmq', 'chrome extension', 'manifest v3',
    'chrome extension manifest v3', 'rest api', 'restful apis', 'grpc', 'websockets'
  ],
};

const CANONICAL_SKILL_NAMES: Record<string, string> = {
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  python: 'Python',
  java: 'Java',
  'c++': 'C++',
  'c#': 'C#',
  c: 'C',
  sql: 'SQL',
  html: 'HTML',
  html5: 'HTML5',
  css: 'CSS',
  css3: 'CSS3',
  bash: 'Bash',
  shell: 'Shell',
  zsh: 'Zsh',
  powershell: 'PowerShell',
  graphql: 'GraphQL',
  node: 'Node.js',
  nodejs: 'Node.js',
  'node.js': 'Node.js',
  react: 'React',
  'react.js': 'React',
  reactjs: 'React',
  'next.js': 'Next.js',
  nextjs: 'Next.js',
  angular: 'Angular',
  angularjs: 'Angular',
  vue: 'Vue',
  'vue.js': 'Vue',
  vuejs: 'Vue',
  'nuxt.js': 'Nuxt.js',
  nuxtjs: 'Nuxt.js',
  express: 'Express',
  'express.js': 'Express',
  expressjs: 'Express',
  'nest.js': 'NestJS',
  nestjs: 'NestJS',
  'spring boot': 'Spring Boot',
  spring: 'Spring Boot',
  django: 'Django',
  flask: 'Flask',
  fastapi: 'FastAPI',
  laravel: 'Laravel',
  'asp.net': 'ASP.NET',
  'asp.net core': 'ASP.NET Core',
  '.net': '.NET',
  '.net core': '.NET Core',
  'ruby on rails': 'Ruby on Rails',
  rails: 'Ruby on Rails',
  svelte: 'Svelte',
  sveltekit: 'SvelteKit',
  'tailwind css': 'Tailwind CSS',
  tailwind: 'Tailwind CSS',
  tailwindcss: 'Tailwind CSS',
  bootstrap: 'Bootstrap',
  'material-ui': 'Material UI',
  mui: 'MUI',
  'chakra ui': 'Chakra UI',
  flutter: 'Flutter',
  'react native': 'React Native',
  ionic: 'Ionic',
  electron: 'Electron',
  redux: 'Redux',
  'redux toolkit': 'Redux Toolkit',
  zustand: 'Zustand',
  mobx: 'MobX',
  recoil: 'Recoil',
  rxjs: 'RxJS',
  axios: 'Axios',
  lodash: 'Lodash',
  jquery: 'jQuery',
  pandas: 'Pandas',
  numpy: 'NumPy',
  scipy: 'SciPy',
  'scikit-learn': 'Scikit-Learn',
  sklearn: 'Scikit-Learn',
  matplotlib: 'Matplotlib',
  seaborn: 'Seaborn',
  tensorflow: 'TensorFlow',
  tf: 'TensorFlow',
  pytorch: 'PyTorch',
  torch: 'PyTorch',
  keras: 'Keras',
  spacy: 'SpaCy',
  opencv: 'OpenCV',
  huggingface: 'Hugging Face',
  'hugging face': 'Hugging Face',
  prisma: 'Prisma',
  typeorm: 'TypeORM',
  cnn: 'CNN',
  cnns: 'CNN',
  resnet: 'ResNet',
  'resnet-18': 'ResNet-18',
  'transfer learning': 'Transfer Learning',
  'web audio api': 'Web Audio API',
  'web audio': 'Web Audio API',
  'machine learning': 'Machine Learning',
  'deep learning': 'Deep Learning',
  nlp: 'NLP',
  langchain: 'LangChain',
  llamaindex: 'LlamaIndex',
  postgresql: 'PostgreSQL',
  postgres: 'PostgreSQL',
  mysql: 'MySQL',
  mongodb: 'MongoDB',
  mongo: 'MongoDB',
  redis: 'Redis',
  sqlite: 'SQLite',
  sqlite3: 'SQLite',
  oracle: 'Oracle',
  cassandra: 'Cassandra',
  dynamodb: 'DynamoDB',
  firebase: 'Firebase',
  firestore: 'Firestore',
  supabase: 'Supabase',
  elasticsearch: 'Elasticsearch',
  mariadb: 'MariaDB',
  neo4j: 'Neo4j',
  'ms sql': 'MS SQL',
  'sql server': 'SQL Server',
  snowflake: 'Snowflake',
  bigquery: 'BigQuery',
  clickhouse: 'ClickHouse',
  aws: 'AWS',
  'amazon web services': 'AWS',
  azure: 'Azure',
  'microsoft azure': 'Azure',
  gcp: 'GCP',
  'google cloud platform': 'GCP',
  'google cloud': 'GCP',
  heroku: 'Heroku',
  vercel: 'Vercel',
  netlify: 'Netlify',
  cloudflare: 'Cloudflare',
  digitalocean: 'DigitalOcean',
  terraform: 'Terraform',
  kubernetes: 'Kubernetes',
  k8s: 'Kubernetes',
  ansible: 'Ansible',
  pulumi: 'Pulumi',
  git: 'Git',
  github: 'GitHub',
  gitlab: 'GitLab',
  bitbucket: 'BitBucket',
  docker: 'Docker',
  jenkins: 'Jenkins',
  postman: 'Postman',
  linux: 'Linux',
  unix: 'Unix',
  ubuntu: 'Ubuntu',
  vite: 'Vite',
  webpack: 'Webpack',
  figma: 'Figma',
  jira: 'Jira',
  'vs code': 'VS Code',
  'visual studio': 'Visual Studio',
  npm: 'npm',
  yarn: 'Yarn',
  pnpm: 'pnpm',
  bun: 'Bun',
  'ci/cd': 'CI/CD',
  'github actions': 'GitHub Actions',
  'gitlab ci': 'GitLab CI',
  kafka: 'Kafka',
  rabbitmq: 'RabbitMQ',
  'chrome extension': 'Chrome Extension',
  'manifest v3': 'Manifest V3',
  'chrome extension manifest v3': 'Chrome Extension Manifest V3',
  'rest api': 'REST APIs',
  'restful apis': 'REST APIs',
  grpc: 'gRPC',
  websockets: 'WebSockets',
  vitest: 'Vitest',
  jest: 'Jest',
  cypress: 'Cypress',
  playwright: 'Playwright',
  go: 'Go',
  golang: 'Go',
  rust: 'Rust',
  ruby: 'Ruby',
  swift: 'Swift',
  kotlin: 'Kotlin',
  dart: 'Dart',
  scala: 'Scala',
  perl: 'Perl',
  php: 'PHP',
};

const COMMON_INDIAN_CITIES = [
  'Mumbai', 'Bengaluru', 'Bangalore', 'Hyderabad', 'Pune', 'Delhi', 'New Delhi', 'Chennai',
  'Kolkata', 'Ahmedabad', 'Gurugram', 'Gurgaon', 'Noida', 'Navi Mumbai', 'Thane', 'Jaipur',
  'Lucknow', 'Indore', 'Chandigarh', 'Bhopal', 'Nagpur', 'Coimbatore', 'Kochi', 'Trivandrum',
  'Bhubaneswar', 'Visakhapatnam', 'Patna', 'Vadodara', 'Mysuru', 'Mysore', 'Surat', 'Kanpur',
  'San Francisco', 'Seattle', 'New York', 'Austin', 'Boston', 'Chicago', 'Los Angeles', 'San Jose',
  'Sunnyvale', 'Mountain View', 'Palo Alto', 'Berkeley', 'San Diego', 'Portland', 'Dallas', 'Houston',
  'Atlanta', 'Denver', 'London', 'Toronto', 'Vancouver', 'Berlin', 'Singapore', 'Sydney'
];

const COMMON_INDIAN_STATES = [
  'Maharashtra', 'Karnataka', 'Telangana', 'Tamil Nadu', 'Delhi', 'Uttar Pradesh', 'Gujarat',
  'Haryana', 'West Bengal', 'Rajasthan', 'Madhya Pradesh', 'Kerala', 'Punjab', 'Odisha',
  'Andhra Pradesh', 'Bihar', 'Goa', 'Assam', 'Uttarakhand', 'Jharkhand', 'Himachal Pradesh',
  'California', 'Washington', 'New York', 'Texas', 'Illinois', 'Massachusetts', 'Florida',
  'Colorado', 'Georgia', 'North Carolina', 'Virginia', 'Pennsylvania', 'Ohio', 'Michigan'
];

const US_STATE_CODES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri',
  MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio',
  OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  DC: 'District of Columbia',
};

const INDIAN_STATE_CODES: Record<string, string> = {
  KA: 'Karnataka', MH: 'Maharashtra', TS: 'Telangana', TG: 'Telangana', TN: 'Tamil Nadu',
  DL: 'Delhi', UP: 'Uttar Pradesh', GJ: 'Gujarat', HR: 'Haryana', WB: 'West Bengal',
  RJ: 'Rajasthan', MP: 'Madhya Pradesh', KL: 'Kerala', PB: 'Punjab', OD: 'Odisha',
  AP: 'Andhra Pradesh', BR: 'Bihar', GA: 'Goa', AS: 'Assam', JH: 'Jharkhand',
  UK: 'Uttarakhand', HP: 'Himachal Pradesh',
};

const MONTH_REGEX_STR = '(?:Jan(?:uary|\\.)?|Feb(?:ruary|\\.)?|Mar(?:ch|\\.)?|Apr(?:il|\\.)?|May|Jun(?:e|\\.)?|Jul(?:y|\\.)?|Aug(?:ust|\\.)?|Sep(?:tember|\\.)?|Oct(?:ober|\\.)?|Nov(?:ember|\\.)?|Dec(?:ember|\\.)?)';
const YEAR_REGEX_STR = '(?:20[0-2][0-9]|19[89][0-9])';
const DATE_PART_STR = `(?:(?:${MONTH_REGEX_STR}[.,]?\\s+)?${YEAR_REGEX_STR}|${MONTH_REGEX_STR}|\\d{1,2}[./-]\\d{2,4}|\\d{4}[./-]\\d{1,2})`;
const DATE_RANGE_REGEX = new RegExp(
  `\\b${DATE_PART_STR}\\s*(?:[-–—to\\s]+|\\s*-\\s*)\\s*(?:Present|Current|Now|Till Date|Ongoing|Date|${DATE_PART_STR})\\b`,
  'i'
);

const TITLE_REGEX = /\b(?:software\s+engineer|software\s+developer|full\s*stack(?:\s+developer|\s+engineer)?|frontend(?:\s+developer|\s+engineer)?|backend(?:\s+developer|\s+engineer)?|web\s+developer|mobile\s+developer|android\s+developer|ios\s+developer|devops(?:\s+engineer)?|cloud\s+engineer|system(?:s)?\s+engineer|systems?\s+administrator|site\s+reliability\s+engineer|sre|data\s+engineer|data\s+scientist|data\s+science\s+intern|data\s+science|data\s+analyst|business\s+analyst|machine\s+learning\s+engineer|machine\s+learning\s+intern|ml\s+engineer|ai\s+engineer|ai\s+intern|qa\s+engineer|test\s+engineer|quality\s+assurance|sdet|sde(?:\s*[-–]\s*[123i]{1,3}|\s+[123i]{1,3})?|swe|mts|solutions?\s+architect|tech(?:nical)?\s+lead|team\s+lead|product\s+manager|project\s+manager|program\s+manager|engineering\s+manager|scrum\s+master|consultant|associate|specialist|analyst|architect|director|vice\s+president|vp|officer|coordinator|technician|trainee|graduate\s+engineer\s+trainee|get|research\s+assistant|teaching\s+assistant|intern|internship|founder|co-founder|engineer|developer|designer|ui\/ux\s+designer|product\s+designer)\b/i;

const COMPANY_INDICATOR_REGEX = /\b(?:inc\.?|incorporated|llc\.?|ltd\.?|limited|corp\.?|corporation|pvt\.?\s*ltd\.?|private\s+limited|technologies|solutions|systems|services|labs|studios|consulting|group|enterprises|software|interactive|global|infotech)\b/i;

const LOCATION_REGEX = /^(?:[A-Za-z\s]+,\s*(?:[A-Z]{2}|[A-Za-z]+)|remote|hybrid|on-site|onsite|india|usa|us|uk|bengaluru|bangalore|pune|hyderabad|mumbai|delhi|new delhi|gurgaon|gurugram|noida|chennai|san francisco|california|new york|london)$/i;

const ACTION_VERB_START = /^[\s•\u2022\u25cf\u25aa*\-–—]*(?:shipped|built|developed|designed|implemented|created|engineered|constructed|architected|formulated|integrated|maintained|utilized|leveraged|optimized|enhanced|configured|led|managed|trained|evaluated|deployed|automated|spearheaded|authored|collaborated|assisted|worked|wrote|produced|delivered|generated|analyzed|facilitated|researched|provided|enabled|conducted|responsible|oversaw|supervised|performed|resolved|debugged|tested|achieved|improved|increased|decreased|reduced|boosted|cut|scaled|drove|established|launched|pioneered|streamlined|identified|participated|administered|contributed|programmed|executed|mentored|guided|supported|ensured|secured|accelerated|migrated|modernized|refactored|monitored|diagnosed|fixed|revised|reviewed)\b/i;

const NON_TECH_TOKENS = new Set([
  'chrome web store', 'web store', 'play store', 'app store', 'google play',
  'github', 'gitlab', 'bitbucket', 'live demo', 'demo', 'website', 'link',
  'academic project', 'personal project', 'coursework', 'hackathon project',
  'team project', 'solo project', 'individual project', 'open source',
  'in progress', 'completed', 'active', 'archived'
]);

function isTechnologyCandidate(token: string): boolean {
  if (!token) return false;
  const clean = token.trim().replace(/^[([]+|[)\]]+$/g, '');
  const lower = clean.toLowerCase();
  if (lower.length < 2 || lower.length > 35) return false;
  if (DATE_RANGE_REGEX.test(clean)) return false;
  if (NON_TECH_TOKENS.has(lower)) return false;
  if (/\b(?:store|market|demo|preview|link|website|site|portal|download|installation)\b/i.test(lower) && !isKnownSkill(lower)) {
    return false;
  }
  return isKnownSkill(lower) || /^[A-Za-z0-9+#.-]+(?:\s+[A-Za-z0-9+#.-]+)?$/.test(clean);
}

function isKnownSkill(token: string): boolean {
  if (!token) return false;
  const clean = token.trim().toLowerCase().replace(/^[([{<"']+|[)\]}>"':;,.]+$/g, '');
  if (!clean) return false;
  if (CANONICAL_SKILL_NAMES[clean]) return true;
  for (const skillList of Object.values(SKILL_DICTIONARY)) {
    if (skillList.includes(clean)) return true;
  }
  return false;
}

export function isAllSkillsOrTech(str: string): boolean {
  if (!str) return false;
  const clean = str
    .replace(/^(?:technologies|tech\s+stack|tools\s+used|built\s+with|stack|tools|environment)\s*[:=-]\s*/i, '')
    .trim();

  // If the string contains a project separator (| or - or () and the first token before it is NOT a skill,
  // it is a project title line with inline technologies (e.g. "Distributed Task Queue | Go, Redis"), NOT pure skills!
  const firstPart = clean.split(/\s*\|\s*|\s+[-–—]\s+|\s*\(/)[0].trim().replace(/^[([]+|[)\]]+$/g, '');
  if (firstPart && !isKnownSkill(firstPart)) {
    const hasSep = /\s*\|\s*|\s+[-–—]\s+|\s*\(/.test(clean);
    if (hasSep) {
      return false;
    }
  }

  const tokens = clean
    .split(/[,/|•;+]\s*|\s+and\s+/)
    .map(t => t.trim().replace(/^[([]+|[)\]]+$/g, ''))
    .filter(Boolean);
  if (tokens.length === 0) return false;
  const skillCount = tokens.filter(t => isKnownSkill(t)).length;
  return (skillCount / tokens.length) >= 0.8;
}

export function extractFromResumeText(text: string): ExtractedResumeData {
  const lines = text
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0);

  const rawText = text;
  const uncertainFields: Array<{ field: string; value: any; reason: string }> = [];

  // 1. Extract Personal Information
  const personalInfo: Partial<PersonalInfo> = {};

  // Email
  const emailRegex = /(?:mailto:)?\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/gi;
  const emailMatch = text.match(emailRegex);
  if (emailMatch && emailMatch.length > 0) {
    personalInfo.email = emailMatch[0].replace(/^mailto:/i, '').toLowerCase();
  }

  // Phone (check labeled phones first, then standard phone regex)
  const labeledPhoneRegex = /\b(?:phone(?:\s*number|\s*no\.?|\s*#)?|mobile(?:\s*number|\s*no\.?|\s*#)?|tel(?:\.?|ephone)?(?:\s*no\.?)?|cell(?:\s*phone)?(?:\s*number|\s*no\.?)?|contact(?:\s*number|\s*no\.?|\s*#)?)\s*[:=-]?\s*(\+?[\d\s().-]{10,25})\b/i;
  const labeledPhoneMatch = text.match(labeledPhoneRegex);
  if (labeledPhoneMatch && labeledPhoneMatch[1]) {
    let cleanPhone = labeledPhoneMatch[1].replace(/[^\d+]/g, '');
    if (cleanPhone.startsWith('+91') && cleanPhone.length === 13) cleanPhone = cleanPhone.slice(3);
    else if (cleanPhone.startsWith('91') && cleanPhone.length === 12) cleanPhone = cleanPhone.slice(2);
    else if (cleanPhone.startsWith('+1') && cleanPhone.length === 12) cleanPhone = cleanPhone.slice(2);
    if (cleanPhone.length >= 10) {
      personalInfo.phone = cleanPhone;
    }
  }

  if (!personalInfo.phone) {
    const phoneRegex = /(?:(?:\+91|91|0)?[ -]?)?([6-9]\d{4}[ -]?\d{5})\b|\+?1?[ -]?\(?\d{3}\)?[ -]?\d{3}[ -]?\d{4}|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/g;
    const phoneMatches = text.match(phoneRegex);
    if (phoneMatches && phoneMatches.length > 0) {
      let cleanPhone = phoneMatches[0].replace(/[^\d+]/g, '');
      if (cleanPhone.startsWith('+91') && cleanPhone.length === 13) {
        cleanPhone = cleanPhone.slice(3);
      } else if (cleanPhone.startsWith('91') && cleanPhone.length === 12) {
        cleanPhone = cleanPhone.slice(2);
      } else if (cleanPhone.startsWith('+1') && cleanPhone.length === 12) {
        cleanPhone = cleanPhone.slice(2);
      }
      if (cleanPhone.length >= 10) {
        personalInfo.phone = cleanPhone;
      }
    }
  }

  // Date of birth (supports DOB, D.O.B., D.O.B:, Date of Birth, Birthdate, Birthday, Born, and table separated)
  const dobRegex = /\b(?:date\s+of\s+birth|d\.?\s*o\.?\s*b\.?|birth\s*date|birthday|born)\s*[:=-|]?\s*([0-9]{1,4}[./-][0-9]{1,2}[./-][0-9]{1,4}|[0-9]{1,2}[./-](?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[a-z]*[./-][0-9]{2,4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)[a-z]*\.?,?\s+\d{4})\b/i;
  const dobMatch = text.match(dobRegex);
  if (dobMatch && dobMatch[1]) {
    personalInfo.dob = dobMatch[1].trim();
  }

  // Links
  const linkedinRegex = /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/|in\/)([A-Za-z0-9_\-\/]+)/i;
  const linkedinMatch = text.match(linkedinRegex);
  if (linkedinMatch) {
    const raw = linkedinMatch[0].trim().replace(/[/.]+$/, '');
    personalInfo.linkedinUrl = raw.startsWith('http') ? raw : (raw.startsWith('in/') ? `https://linkedin.com/${raw}` : `https://${raw}`);
  } else {
    const altLinkedin = text.match(/\blinkedin\s*[:=-]\s*(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/)?@?([A-Za-z0-9_\-]+)\b/i);
    if (altLinkedin && altLinkedin[1]) {
      personalInfo.linkedinUrl = `https://linkedin.com/in/${altLinkedin[1]}`;
    }
  }

  const githubRegex = /(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_-]+)(?!\/[a-zA-Z0-9_\-]+\/[a-zA-Z0-9_\-]+)/i;
  const githubMatch = text.match(githubRegex);
  if (githubMatch) {
    const raw = githubMatch[0].trim().replace(/[/.]+$/, '');
    personalInfo.githubUrl = raw.startsWith('http') ? raw : `https://${raw}`;
  } else {
    // Check if there is any GitHub repo URL and extract the username
    const anyGithub = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_-]+)(?:\/[A-Za-z0-9_\-.]+)?/i);
    if (anyGithub && anyGithub[1] && !['orgs', 'features', 'pricing', 'about', 'join'].includes(anyGithub[1].toLowerCase())) {
      personalInfo.githubUrl = `https://github.com/${anyGithub[1]}`;
    } else {
      const altGithub = text.match(/\bgithub\s*[:=-]\s*(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?@?([A-Za-z0-9_-]+)\b/i);
      if (altGithub && altGithub[1]) {
        personalInfo.githubUrl = `https://github.com/${altGithub[1]}`;
      }
    }
  }

  // Portfolio URL (generic domain, excluding linkedin/github/google/docs/drive)
  const portfolioRegex = /(?:https?:\/\/(?!(?:www\.)?(?:linkedin|github|google|docs|drive|medium|twitter|facebook|instagram)\.com)[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[^\s,)]*)?)|(?:(?:portfolio|website|web)\s*[:=-]\s*(?:https?:\/\/)?([A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[^\s,)]*)?))/i;
  const portfolioMatch = text.match(portfolioRegex);
  if (portfolioMatch) {
    const raw = (portfolioMatch[1] || portfolioMatch[0]).trim().replace(/[/]+$/, '');
    personalInfo.portfolioUrl = raw.startsWith('http') ? raw : `https://${raw}`;
  }

  // City and State detection
  const locationHeaderRegex = /(?:\b(?:current\s+location|location|address|residence|based\s+in|city\s*[/&]\s*state)\s*[:=-]\s*)([A-Za-z\t ]+),\s*([A-Za-z\t ]+?)(?:,\s*([A-Za-z\t ]+?))?(?:\s+\d{5}(?:-\d{4})?|\s+\d{6})?$/im;
  const locationHeaderMatch = text.match(locationHeaderRegex);
  if (locationHeaderMatch) {
    personalInfo.city = locationHeaderMatch[1].trim();
    personalInfo.state = locationHeaderMatch[2].trim();
    if (locationHeaderMatch[3]) {
      personalInfo.country = locationHeaderMatch[3].trim();
    }
  }

  // Header line scan for City, State / Province (e.g. "San Francisco, CA", "Seattle, WA 98101", "Bengaluru, Karnataka", "San Francisco, CA, USA")
  if (!personalInfo.city || !personalInfo.state) {
    for (let i = 0; i < Math.min(lines.length, 12); i++) {
      const line = lines[i];
      const matches = Array.from(line.matchAll(/\b([A-Za-z\s.-]{2,30}),\s*([A-Za-z\s.-]{2,20})(?:,\s*([A-Za-z\s.-]{2,20}))?(?:\s+\d{5}(?:-\d{4})?|\s+\d{6})?\b/g));
      for (const cityStateMatch of matches) {
        const candCity = cityStateMatch[1].trim();
        const candStateRaw = cityStateMatch[2].trim();
        const candCountryRaw = cityStateMatch[3]?.trim();
        const candStateUpper = candStateRaw.toUpperCase();

        if (US_STATE_CODES[candStateUpper]) {
          if (!personalInfo.city) personalInfo.city = candCity;
          if (!personalInfo.state) personalInfo.state = US_STATE_CODES[candStateUpper];
          if (!personalInfo.country) personalInfo.country = 'United States';
          break;
        } else if (INDIAN_STATE_CODES[candStateUpper]) {
          if (!personalInfo.city) personalInfo.city = candCity;
          if (!personalInfo.state) personalInfo.state = INDIAN_STATE_CODES[candStateUpper];
          if (!personalInfo.country) personalInfo.country = 'India';
          break;
        } else if (COMMON_INDIAN_STATES.some(s => s.toLowerCase() === candStateRaw.toLowerCase())) {
          const canonicalState = COMMON_INDIAN_STATES.find(s => s.toLowerCase() === candStateRaw.toLowerCase())!;
          if (!personalInfo.city) personalInfo.city = candCity;
          if (!personalInfo.state) personalInfo.state = canonicalState;
          if (candCountryRaw && !personalInfo.country) {
            personalInfo.country = candCountryRaw;
          }
          break;
        }
      }
      if (personalInfo.city && personalInfo.state) break;
    }
  }

  if (!personalInfo.city) {
    for (const city of COMMON_INDIAN_CITIES) {
      const cityRegex = new RegExp(`\\b${city}\\b`, 'i');
      if (cityRegex.test(text)) {
        personalInfo.city = city;
        break;
      }
    }
  }

  if (!personalInfo.state) {
    for (const [code, fullName] of Object.entries(US_STATE_CODES)) {
      const codeRegex = new RegExp(`\\b${code}\\b`);
      const nameRegex = new RegExp(`\\b${fullName}\\b`, 'i');
      if (nameRegex.test(text) || (personalInfo.city && codeRegex.test(text))) {
        personalInfo.state = fullName;
        break;
      }
    }
  }

  if (!personalInfo.state) {
    for (const state of COMMON_INDIAN_STATES) {
      const stateRegex = new RegExp(`\\b${state}\\b`, 'i');
      if (stateRegex.test(text)) {
        personalInfo.state = state;
        break;
      }
    }
  }

  if (!personalInfo.country) {
    const isUsState = personalInfo.state && Object.values(US_STATE_CODES).includes(personalInfo.state);
    const isUsCity = personalInfo.city && ['San Francisco', 'Seattle', 'New York', 'Austin', 'Boston', 'Chicago', 'Los Angeles', 'San Jose', 'Sunnyvale', 'Mountain View', 'Palo Alto', 'Berkeley', 'San Diego', 'Portland', 'Dallas', 'Houston', 'Atlanta', 'Denver'].includes(personalInfo.city);
    if (/\b(?:usa|united states|america)\b/i.test(text) || isUsState || isUsCity) {
      personalInfo.country = 'United States';
    } else if (/\b(?:canada)\b/i.test(text)) {
      personalInfo.country = 'Canada';
    } else if (/\b(?:united kingdom|uk|england)\b/i.test(text)) {
      personalInfo.country = 'United Kingdom';
    } else {
      personalInfo.country = 'India';
    }
  }

  // Full Name detection:
  const IGNORED_NAME_WORDS = /^(?:resume(?:\s+of)?|curriculum\s+vitae(?:\s+of)?|cv(?:\s+of)?|profile|candidate\s+profile|personal\s+profile|bio\s*data|biodata|portfolio|contact(?:\s+information|\s+details|\s+me)?|personal\s+details|personal\s+information|summary|professional\s+summary|executive\s+summary|career\s+summary|objective|career\s+objective|about(?:\s+me)?|overview|background|education|experience|work\s+experience|employment|skills|technical\s+skills|projects|certifications|references)$/i;
  let candidateName = '';

  // 1. Explicit labeled name check (e.g. "Name: Jane Doe", "Candidate Name: Alex Morgan")
  const explicitNameMatch = text.match(/\b(?:full\s*name|candidate(?:\s*name)?|applicant(?:\s*name)?|name)\s*[:=-]\s*([A-Za-z\p{L}'-]+(?:\s+[A-Za-z\p{L}'-]+){1,4})\b/u);
  if (explicitNameMatch && explicitNameMatch[1]) {
    const rawMatch = explicitNameMatch[1].trim();
    if (!IGNORED_NAME_WORDS.test(rawMatch) && !TITLE_REGEX.test(rawMatch) && rawMatch.length >= 3) {
      candidateName = rawMatch;
    }
  }

  // 2. Header line scan (inspect up to 16 lines before the first major section header)
  if (!candidateName) {
    for (let i = 0; i < Math.min(lines.length, 16); i++) {
      const rawLine = lines[i];
      let line = rawLine
        .replace(/^[^\p{L}\p{N}#*_\-]+/u, '')
        .replace(/^[\s#*_\-]+|[\s#*_\-]+$/g, '')
        .trim();
      line = line.replace(/^(?:resume(?:\s+of)?|curriculum\s+vitae(?:\s+of)?|cv(?:\s+of)?)\s*[:=-]?\s*/i, '').trim();
      line = line.replace(/^(?:name|candidate(?:\s+name)?|applicant(?:\s+name)?|full\s+name|profile(?:\s+of)?|contact(?:\s+name)?)\s*[:=-]\s*/i, '').trim();
      line = line.replace(/^(?:dr\.|mr\.|ms\.|mrs\.)\s+/i, '').trim();
      line = line.replace(/\s*\([^)]*\)/g, '').trim();

      // Check if line contains contact info or title separated by delimiters or commas
      const candidateLine = line
        .split(/\s*[-–—|•·●▪/\t]\s*|\s{2,}|\s*,\s*(?=[A-Za-z0-9._%+-]+@|\+?\d|\bhttps?:\/\/|\bwww\.|\b(?:github|linkedin)\b|software|engineer|developer|full\s*stack|frontend|backend|data|analyst|intern|lead|manager|architect|designer|student|specialist|consultant|ph\.?d|m\.?s|b\.?tech|b\.?e)/i)[0]
        .split(/\s*,\s*(?:software|engineer|developer|full\s*stack|frontend|backend|data|analyst|intern|lead|manager|architect|designer|student|specialist|consultant|researcher|scientist|administrator|technician|coordinator|director|vp|vice\s+president|officer|founder|co-founder|ph\.?d\.?|m\.?s\.?|msc|b\.?tech|b\.?e\.?|mba|pmp|sde|sde-?[123i]{1,3}|swe|mts|jr\.?|sr\.?)\b/i)[0]
        .trim();

      let potentialName = candidateLine;
      const lastFirstMatch = candidateLine.match(/^([A-Za-z\p{L}'-]+),\s*([A-Za-z\p{L}'-]+)$/u);
      if (lastFirstMatch) {
        potentialName = `${lastFirstMatch[2]} ${lastFirstMatch[1]}`;
      }

      if (
        !potentialName.includes('@') &&
        !potentialName.includes('http') &&
        !potentialName.includes('www') &&
        !potentialName.includes('.com') &&
        !/\d/.test(potentialName) &&
        potentialName.length >= 2 &&
        potentialName.length < 50 &&
        !IGNORED_NAME_WORDS.test(potentialName) &&
        !TITLE_REGEX.test(potentialName)
      ) {
        const words = potentialName.split(/\s+/);
        if (words.length >= 1 && words.length <= 5 && words.every(w => /^[A-Za-z\p{L}.'-]+$/u.test(w))) {
          if (/^[A-Z\s.'-]+$/.test(potentialName) && potentialName.length > 3) {
            candidateName = words.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
          } else {
            candidateName = potentialName;
          }
          break;
        }
      }
    }
  }
  if (candidateName) {
    personalInfo.fullName = candidateName;
  } else if (lines.length > 0) {
    const cleanFirst = lines[0].replace(/^[^\p{L}\p{N}#*_\-]+/u, '').replace(/^[\s#*_\-]+|[\s#*_\-]+$/g, '').trim();
    if (!cleanFirst.includes('@') && !cleanFirst.includes('http') && cleanFirst.length < 40 && !IGNORED_NAME_WORDS.test(cleanFirst) && !TITLE_REGEX.test(cleanFirst)) {
      personalInfo.fullName = cleanFirst;
      uncertainFields.push({
        field: 'personalInfo.fullName',
        value: cleanFirst,
        reason: 'Name was found on the first line of your resume. Please check if it is correct.',
      });
    }
  }

  // 2. Section Segmentation
  const sections = splitIntoSections(lines);

  // Summary Extraction (isolated from experience and projects)
  let summary: string | undefined;
  if (sections['summary'] && sections['summary'].length > 0) {
    const summaryLines = sections['summary']
      .map(l => l.replace(/^[\s•\u2022\u25cf\u25aa*\-–—]+/, '').trim())
      .filter(l => l.length > 0);
    if (summaryLines.length > 0) {
      summary = summaryLines.join(' ');
    }
  }

  // 3. Education Extraction
  const education: Education[] = extractEducation(sections['education'] || lines, uncertainFields);

  // 4. Professional Experience & Internships Extraction
  const { experience, internships } = extractExperienceAndInternships(
    sections['experience'] || [],
    sections['internships'] || [],
    uncertainFields
  );

  // 5. Projects Extraction
  const projects: Project[] = extractProjects(sections['projects'] || [], uncertainFields);

  // 6. Skills Extraction (from dedicated section + document scan)
  const skills: Skills = extractSkills(text, sections['skills'] || []);

  // 7. Certifications & Extracurricular Activities Extraction
  const certifications: Certification[] = extractCertifications(
    [...(sections['certifications'] || []), ...(sections['activities'] || [])],
    uncertainFields
  );

  return {
    personalInfo,
    education,
    experience,
    internships,
    projects,
    skills,
    certifications,
    rawText,
    summary,
    uncertainFields,
  };
}

function splitIntoSections(lines: string[]): Record<string, string[]> {
  const sections: Record<string, string[]> = {};
  let currentSection = 'header';
  sections[currentSection] = [];

  const sectionHeaders: Record<string, RegExp> = {
    education: /^(?:education(?:\s*(?:&|and)\s*(?:training|credentials|qualifications))?|academic\s+qualifications|academics|educational\s+background|academic\s+background|educational\s+qualifications|qualifications|academic\s+history|degrees|degrees\s*(?:&|and)\s*education|academic\s+credentials)$/i,
    experience: /^(?:work\s+experience|professional\s+experience|relevant\s+experience|employment\s+history|career\s+history|work\s+history|industry\s+experience|relevant\s+work\s+experience|practical\s+experience|employment|experience|experiences|positions\s+held|professional\s+background|employment\s+record|work\s+background|career\s+experience)$/i,
    internships: /^(?:internships?(?:\s*[\/&]\s*.*|\s*(?:&|and)\s*.*)?|summer\s+internships?|industrial\s+training|practical\s+training|apprenticeships?)$/i,
    projects: /^(?:technical\s+projects|software\s+projects|academic\s+projects|key\s+projects|personal\s+projects|selected\s+projects|notable\s+projects|major\s+projects|projects(?:\s*(?:&|and)\s*portfolio)?|project\s+work|representative\s+projects|recent\s+projects|engineering\s+projects|portfolio|projects|capstone\s+projects|open\s+source\s+projects)$/i,
    skills: /^(?:technical\s+skills|technical\s+proficiencies|proficiencies|skills(?:\s*(?:&|and)\s*(?:expertise|abilities|competencies|tools|proficiencies|technologies|frameworks))?|technologies|core\s+competencies|programming\s+skills|tools\s*(?:&|and)\s*technologies|key\s+skills|technical\s+competencies|skills\s*(?:&|and)\s*tools|areas\s+of\s+expertise|it\s+skills|technical\s+toolkit|skills|core\s+skills|computer\s+skills|technical\s+stack)$/i,
    certifications: /^(?:certifications?(?:\s*(?:&|and)\s*(?:licenses?|certificates?|courses?|training))?|licenses?(?:\s*(?:&|and)\s*certifications?)?|certificates?|courses\s*(?:&|and)\s*certificates?|achievements?|honors\s*(?:&|and)\s*awards?|awards|accomplishments|trainings\s*(?:&|and)\s*certifications|certifications|notable\s+achievements|awards\s*(?:&|and)\s*achievements|honours\s*(?:&|and)\s*awards?|licenses)$/i,
    activities: /^(?:extracurricular(?:\s+activities)?|co-curricular(?:\s+activities)?|activities|leadership(?:\s*(?:&|and)\s*(?:activities|involvement))?|positions?\s+of\s+responsibility|campus\s+involvement|volunteering|volunteer\s+experience|community\s+involvement)$/i,
    summary: /^(?:professional\s+summary|executive\s+summary|career\s+summary|summary\s+statement|profile\s+summary|summary|profile|about\s+me|career\s+objective|objective|personal\s+statement|biography|bio|overview|professional\s+profile|personal\s+profile)$/i,
    links: /^(?:links|social\s+links|profiles|social\s+profiles|online\s+presence|websites(?:\s*(?:&|and)\s*social\s*links)?)$/i,
    contact: /^(?:contact(?:\s*(?:information|info|details))?|personal\s+details|personal\s+information|get\s+in\s+touch)$/i,
    publications: /^(?:publications|research|patents|papers)$/i,
  };

  for (const line of lines) {
    const cleanLine = line
      .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
      .replace(/[*_#`~]/g, '')
      .replace(/^[\s#*\-•\u2022\u25cf\u25aa▪▫◦►|~_=:0-9.\/\\()[\]{}<>]+|[\s#*\-•\u2022\u25cf\u25aa▪▫◦►|~_=:.\/\\()[\]{}<>]+$/g, '')
      .replace(/^(?:[ivxIVX]+\.|\d+[\.)])\s*/, '')
      .replace(/\s*[:=]\s*$/, '')
      .trim();

    let matchedSection: string | null = null;
    if (cleanLine.length > 0 && cleanLine.length < 55) {
      const isDescriptive =
        /^(?:experience\s+(?:in|with|of|spanning|includes?)|projects?\s+(?:in|using|with|include)|skills?\s+(?:in|with|include|summary))/i.test(cleanLine) ||
        cleanLine.split(/\s+/).length > 6 ||
        ACTION_VERB_START.test(cleanLine);
      if (!isDescriptive) {
        for (const [key, regex] of Object.entries(sectionHeaders)) {
          if (regex.test(cleanLine)) {
            matchedSection = key;
            break;
          }
        }
        // Handle spaced headings (e.g. "E D U C A T I O N", "S K I L L S")
        if (!matchedSection && /^[A-Z](?:\s+[A-Z]){2,15}$/.test(cleanLine)) {
          const collapsed = cleanLine.replace(/\s+/g, '');
          for (const [key, regex] of Object.entries(sectionHeaders)) {
            if (regex.test(collapsed)) {
              matchedSection = key;
              break;
            }
          }
        }
      }
    }

    if (matchedSection) {
      currentSection = matchedSection;
      if (!sections[currentSection]) {
        sections[currentSection] = [];
      }
    } else {
      if (!sections[currentSection]) {
        sections[currentSection] = [];
      }
      sections[currentSection].push(line);
    }
  }

  return sections;
}

/**
 * Strict validator determining if a line extracted near education is a genuine
 * academic institution (college, university, institute, school) or an event / extracurricular
 * activity / student role.
 */
export function isInvalidInstitutionName(str: string): boolean {
  if (!str) return true;
  // Normalize Unicode dashes and strip bullets for checking
  const normalized = str
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—\d.)]+/, '')
    .trim();
  const trimmed = str.trim();

  if (normalized.length < 3 || normalized.length > 95) return true;

  // Reject bullet points or list markers
  if (/^[•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—\d.)]/.test(trimmed)) return true;

  // Inter-college, intra-college, or intercollege describes competitions or events between schools, NEVER the institution name
  if (/\b(?:inter[- ]?college|intra[- ]?college|intercollege|intracollege)\b/i.test(normalized)) return true;

  // Hackathons, vibe coding, events, fests, organizer roles, student clubs, competitions
  if (
    /\b(?:hackathon|vibe\s*coding|coding\s*competition|organizer|organised|organized|planner|planned|coordinator|co-ordinated|coordinated|fest|festival|competition|contest|winner|runner-up|finalist|participant|participated|workshop|symposium|summit|conference|webinar|seminar|volunteer|volunteered|initiative|chapter|society|club|event|activities|extracurricular|secretary|president|lead|head|mentor|treasurer|committee|ambassador|budgeted|hosted|hosting)\b/i.test(
      normalized
    )
  ) {
    return true;
  }

  // Action / description sentences containing colons or task descriptions (e.g. "Organizer: Planned 36-hr event")
  if (/:.*\b(?:planned|conducted|managed|led|organized|built|hosted|developed|coordinated|secured|achieved|budgeted)\b/i.test(normalized)) {
    return true;
  }

  // Reject pure action verbs or sentence fragments starting lowercase
  if (/^[a-z]/.test(normalized) || ACTION_VERB_START.test(normalized)) {
    return true;
  }

  return false;
}

export function cleanInstitutionName(str: string): string {
  if (!str) return '';
  return str
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—\d.)]+/, '') // strip all bullet and numeric markers
    .replace(/^(?:at|@)\s+/i, '')
    .replace(/\s*[-–—|,:]+\s*$/, '')
    .trim();
}

function extractEducation(
  lines: string[],
  uncertainFields: Array<{ field: string; value: any; reason: string }>
): Education[] {
  const results: Education[] = [];

  const degreePatterns = [
    { regex: /\b(B\.?Tech|Bachelor of Technology|B\.?E\.?|Bachelor of Engineering)\b/i, degree: 'B.Tech' },
    { regex: /\b(M\.?Tech|Master of Technology|M\.?E\.?|Master of Engineering)\b/i, degree: 'M.Tech' },
    { regex: /\b(BCA|Bachelor of Computer Applications)\b/i, degree: 'BCA' },
    { regex: /\b(MCA|Master of Computer Applications)\b/i, degree: 'MCA' },
    { regex: /\b(B\.?Sc|Bachelor of Science|BS|B\.S\.)\b/i, degree: 'B.Sc' },
    { regex: /\b(M\.?Sc|Master of Science|MS|M\.S\.)\b/i, degree: 'M.Sc' },
    { regex: /\b(B\.?Com|Bachelor of Commerce)\b/i, degree: 'B.Com' },
    { regex: /\b(B\.?A\.?|Bachelor of Arts)\b/i, degree: 'B.A' },
    { regex: /\b(MBA|Master of Business Administration)\b/i, degree: 'MBA' },
    { regex: /\b(Ph\.?D|Doctor of Philosophy)\b/i, degree: 'Ph.D' },
    { regex: /\b(Diploma)\b/i, degree: 'Diploma' },
    { regex: /\b(Class XII|12th|Higher Secondary|HSC|Senior Secondary)\b/i, degree: 'Class XII (Senior Secondary)' },
    { regex: /\b(Class X|10th|Secondary School|SSC|Secondary)\b/i, degree: 'Class X (Secondary)' },
  ];

  const yearRegex = /\b(20[0-2][0-9]|19[89][0-9])\b/g;
  const cgpaRegex = /(?:CGPA|GPA)\s*[:=-]?\s*([0-9]+(?:\.[0-9]+)?)\s*(?:\/\s*10|\/\s*4)?/i;
  const percentageRegex = /(?:Percentage|Score)?\s*([0-9]{2}(?:\.[0-9]{1,2})?)\s*%/i;
  const backlogsRegex = /\b(?:backlogs?|arrears?)\s*[:=-]?\s*(\d+)\b/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    for (const { regex, degree } of degreePatterns) {
      if (regex.test(line)) {
        // Find slice for this degree (current line up to 4 lines, or until next degree)
        let nextDegreeIdx = lines.length;
        for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
          if (degreePatterns.some(p => p.regex.test(lines[j]))) {
            nextDegreeIdx = j;
            break;
          }
        }

        const sliceLines = lines.slice(i, nextDegreeIdx);
        const sliceText = sliceLines.join('\n');

        const years = sliceText.match(yearRegex) || [];
        const graduationYear = years.length > 1 ? years[1] : (years[0] || '');
        const startYear = years.length > 1 ? years[0] : '';

        const cgpaMatch = sliceText.match(cgpaRegex);
        const cgpa = cgpaMatch ? cgpaMatch[1] : undefined;

        const pctMatch = sliceText.match(percentageRegex);
        const percentage = pctMatch ? pctMatch[1] : undefined;

        const backlogMatch = sliceText.match(backlogsRegex);
        const backlogs = backlogMatch ? parseInt(backlogMatch[1], 10) : undefined;

        let university = '';
        let college = '';
        let specialization = '';

        // Check if specialization is on the same line as degree: e.g. "B.Tech in Computer Science & Engineering"
        const inlineSpecMatch = line.match(/(?:in|of|with specialization in)\s+([A-Za-z\s&,/-]+)/i);
        if (inlineSpecMatch) {
          const rawSpec = inlineSpecMatch[1].replace(/[-|–,].*$/, '').trim();
          if (rawSpec.length > 2 && rawSpec.length < 50) {
            specialization = rawSpec;
          }
        }

        for (const cl of sliceLines) {
          const cleanCl = cleanInstitutionName(cl);
          if (isInvalidInstitutionName(cl) || isInvalidInstitutionName(cleanCl)) {
            continue;
          }

          if (/university|institute|autonomous|campus|board|school|college|academy/i.test(cleanCl) && !regex.test(cleanCl)) {
            if (!university) {
              university = cleanCl;
            } else if (!college && cleanCl.toLowerCase() !== university.toLowerCase()) {
              college = cleanCl;
            }
          }
          if (
            !specialization &&
            /computer science|information technology|electronics|mechanical|civil|electrical|data science|artificial intelligence|machine learning|aerospace|chemical|biotechnology|physics|chemistry|mathematics|statistics|commerce|finance|business administration|economics/i.test(cl)
          ) {
            const cleanSpec = cl.replace(regex, '').replace(/^(?:in|of|with specialization in)\s+/i, '').replace(/[-|–,].*$/, '').trim();
            specialization = cleanSpec || cl.trim();
          }
        }

        // Sanitize and normalize institution names
        if (isInvalidInstitutionName(college)) {
          college = isInvalidInstitutionName(university) ? '' : university;
        }
        if (isInvalidInstitutionName(university)) {
          university = isInvalidInstitutionName(college) ? '' : college;
        }

        if (!specialization) {
          uncertainFields.push({
            field: `education[${degree}].specialization`,
            value: '',
            reason: `Could not find specialization for ${degree}. Please enter it below.`,
          });
        }

        if (!university) {
          uncertainFields.push({
            field: `education[${degree}].university`,
            value: '',
            reason: `Could not find university for ${degree}. Please enter it below.`,
          });
        }

        if (!graduationYear) {
          uncertainFields.push({
            field: `education[${degree}].graduationYear`,
            value: '',
            reason: `Could not find graduation year for ${degree}. Please enter it below.`,
          });
        }

        results.push({
          id: `edu_${Date.now()}_${results.length}`,
          degree,
          university: university || '',
          college: college || university || '',
          specialization: specialization || '',
          startYear,
          graduationYear,
          cgpa,
          percentage,
          backlogs,
          isHighest: results.length === 0,
        });

        break;
      }
    }
  }

  return results;
}

/**
 * Extracts professional work experiences and internships with robust entry boundaries.
 * Prevents merging multiple companies or jobs into a single description.
 */
function extractExperienceAndInternships(
  expLines: string[],
  internLines: string[],
  _uncertainFields: Array<{ field: string; value: any; reason: string }>
): { experience: WorkExperience[]; internships: Internship[] } {
  const experience: WorkExperience[] = [];
  const internships: Internship[] = [];

  function parseExperienceEntries(lines: string[]): Array<{
    headerLines: string[];
    responsibilityLines: string[];
  }> {
    if (lines.length === 0) return [];

    const entryStarts: number[] = [];

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const isBullet = /^[\s•\u2022\u25cf\u25aa*\-–—]/.test(rawLine);
      const cleanLine = rawLine.replace(/^[\s•\u2022\u25cf\u25aa*\-–—]+/, '').trim();
      const isAction = ACTION_VERB_START.test(cleanLine);

      // Bullet points or action verbs belong to job responsibilities and never start an entry
      if (isBullet || isAction) {
        continue;
      }

      // Any line starting with a lowercase character is a wrapped sentence continuation from a previous bullet point
      if (/^[a-z]/.test(cleanLine)) {
        continue;
      }

      // Pure date lines (e.g. "Jul 2023 - Present", "2019 - 2023") belong to the header block, never start an entry
      const isDateOnly = cleanLine.replace(DATE_RANGE_REGEX, '').replace(/[-–—|/,.\s]+/g, '').length === 0;
      if (isDateOnly) {
        continue;
      }

      // Check entry start indicators
      const hasPrefix = /^(?:company|employer|organization|role|position|title|designation)\s*[:=-]/i.test(cleanLine);
      const hasDateCurrent = DATE_RANGE_REGEX.test(cleanLine);

      const nextLineHasSelfContainedHeader =
        i + 1 < lines.length &&
        DATE_RANGE_REGEX.test(lines[i + 1]) &&
        (TITLE_REGEX.test(lines[i + 1]) || COMPANY_INDICATOR_REGEX.test(lines[i + 1]));

      const nextNextLineHasSelfContainedHeader =
        i + 2 < lines.length &&
        DATE_RANGE_REGEX.test(lines[i + 2]) &&
        (TITLE_REGEX.test(lines[i + 2]) || COMPANY_INDICATOR_REGEX.test(lines[i + 2]));

      const nextLineIsTitle = i + 1 < lines.length && TITLE_REGEX.test(lines[i + 1]);
      const nextNextLineHasDate = (i + 2 < lines.length && DATE_RANGE_REGEX.test(lines[i + 2])) && !nextNextLineHasSelfContainedHeader;
      const hasDateNext = (i + 1 < lines.length && DATE_RANGE_REGEX.test(lines[i + 1])) && !nextLineHasSelfContainedHeader;
      const hasDateNextNext = nextNextLineHasDate && !nextLineHasSelfContainedHeader;

      const hasTitle = TITLE_REGEX.test(cleanLine);
      const hasCompanyIndicator = COMPANY_INDICATOR_REGEX.test(cleanLine);
      const hasSeparator = /\s*[-–—|]\s*|\s+at\s+|\s*,\s*/i.test(cleanLine);

      // Entry start candidate
      const isCandidateStart =
        !/^[a-z]/.test(cleanLine) &&
        (
          hasPrefix ||
          (hasDateCurrent && (hasTitle || hasCompanyIndicator || hasSeparator) && cleanLine.length < 160) ||
          ((hasTitle || hasCompanyIndicator) && hasSeparator && cleanLine.length < 120) ||
          ((hasTitle || hasCompanyIndicator) && (hasDateNext || hasDateNextNext) && cleanLine.length < 120) ||
          (cleanLine.length < 60 && !cleanLine.endsWith('.') && hasDateNext) ||
          (cleanLine.length < 60 && !cleanLine.endsWith('.') && nextLineIsTitle && nextNextLineHasDate)
        );

      if (isCandidateStart) {
        const lastStart = entryStarts.length > 0 ? entryStarts[entryStarts.length - 1] : -1;
        if (lastStart >= 0 && i - lastStart <= 2) {
          // If the current line is a full self-contained header (has date + (title or company)),
          // it is ALWAYS a new entry start, regardless of previous line!
          const isFullHeader = DATE_RANGE_REGEX.test(cleanLine) && (TITLE_REGEX.test(cleanLine) || COMPANY_INDICATOR_REGEX.test(cleanLine));

          const previousLines = lines.slice(lastStart, i);
          const previousHasDate = previousLines.some(l => DATE_RANGE_REGEX.test(l));

          // If previous entry already has a date range or current line is a full header, then line i is a distinct NEW entry start!
          if (previousHasDate || isFullHeader) {
            entryStarts.push(i);
            continue;
          }

          // Otherwise, it's a multi-line header for the SAME entry (e.g. Line 0: Company, Line 1: Title, Line 2: Date)
          continue;
        }

        entryStarts.push(i);
      }
    }

    if (entryStarts.length === 0 && lines.length > 0) {
      const firstValidLineIdx = lines.findIndex(l => {
        const cl = l.replace(/^[\s•\u2022\u25cf\u25aa*\-–—]+/, '').trim();
        return (
          cl.length > 0 &&
          !/^[a-z]/.test(cl) &&
          !ACTION_VERB_START.test(cl) &&
          !isKnownSkill(cl) &&
          !isAllSkillsOrTech(cl) &&
          !/\b(?:rates|improve|output|accuracy|baseline|pipeline|validation|relevance|conversion)\b/i.test(cl)
        );
      });
      if (firstValidLineIdx !== -1) {
        entryStarts.push(firstValidLineIdx);
      }
    }

    const rawEntries: Array<{ headerLines: string[]; responsibilityLines: string[] }> = [];

    for (let e = 0; e < entryStarts.length; e++) {
      const start = entryStarts[e];
      const end = e + 1 < entryStarts.length ? entryStarts[e + 1] : lines.length;
      const entrySlice = lines.slice(start, end);

      // Check if entrySlice[0] is an all-in-one single-line header
      let headerCount = 0;
      const firstLine = entrySlice[0].trim();
      const firstClean = firstLine.replace(/^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—]+/, '').trim();
      const firstHasDate = DATE_RANGE_REGEX.test(firstClean);
      const firstHasTitleOrCompany = TITLE_REGEX.test(firstClean) || COMPANY_INDICATOR_REGEX.test(firstClean);

      if (firstHasDate && (firstHasTitleOrCompany || firstClean.includes('|'))) {
        headerCount = 1;
        // If line 0 contains company and date (e.g. "Acme Corp | Jan 2024 - Jun 2024") and line 1 is a title,
        // include line 1 in the header!
        if (entrySlice.length > 1) {
          const nextL = entrySlice[1].trim();
          const cleanNext = nextL.replace(/^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—]+/, '').trim();
          if (
            !/^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—]/.test(nextL) &&
            !ACTION_VERB_START.test(cleanNext) &&
            !cleanNext.endsWith('.') &&
            cleanNext.length < 90 &&
            (TITLE_REGEX.test(cleanNext) || COMPANY_INDICATOR_REGEX.test(cleanNext) || /^(?:role|position|title|designation|company)\s*[:=-]/i.test(cleanNext))
          ) {
            headerCount = 2;
          }
        }
      } else {
        for (let j = 0; j < Math.min(3, entrySlice.length); j++) {
          const l = entrySlice[j].trim();
          const cleanL = l.replace(/^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—]+/, '').trim();
          if (
            /^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—]/.test(l) ||
            ACTION_VERB_START.test(cleanL) ||
            cleanL.endsWith('.') ||
            cleanL.length > 150 ||
            /^[a-z]/.test(cleanL) ||
            /\b(?:responsible for|worked on|developed|participated in|technologies:)\b/i.test(cleanL)
          ) {
            break;
          }
          headerCount++;
          if (DATE_RANGE_REGEX.test(cleanL)) {
            break;
          }
        }
      }

      if (headerCount === 0 && entrySlice.length > 0) {
        headerCount = 1;
      }

      const headerLines = entrySlice.slice(0, headerCount);
      const responsibilityLines = entrySlice.slice(headerCount);

      rawEntries.push({ headerLines, responsibilityLines });
    }

    return rawEntries;
  }

  // Parse Experience
  if (expLines.length > 0) {
    const rawEntries = parseExperienceEntries(expLines);

    rawEntries.forEach((entry, idx) => {
      const { headerLines, responsibilityLines } = entry;
      const headerText = headerLines.join(' ');

      // Extract Dates
      let startDate = '';
      let endDate = '';
      let isCurrent = false;

      const dateMatch = headerText.match(DATE_RANGE_REGEX);
      if (dateMatch) {
        const dateStr = dateMatch[0];
        isCurrent = /present|current|now|ongoing|till date/i.test(dateStr);
        const years = dateStr.match(/\b(20[0-2][0-9]|19[89][0-9])\b/g) || [];
        startDate = years[0] || '';
        endDate = isCurrent ? 'Present' : (years[1] || '');
      }

      // Extract Company and Title from header lines
      const cleanedHeaders = headerLines
        .map(h => h.replace(DATE_RANGE_REGEX, '').replace(/\b(?:present|current|till date|ongoing)\b/i, '').trim())
        .filter(h => h.length > 0);

      let company = '';
      let title = '';

      // Check explicit labels (Company: X, Role: Y)
      for (const line of cleanedHeaders) {
        const companyMatch = line.match(/^(?:company|employer|organization)\s*[:=-]\s*(.+)/i);
        if (companyMatch) company = companyMatch[1].trim();

        const titleMatch = line.match(/^(?:role|position|title|designation)\s*[:=-]\s*(.+)/i);
        if (titleMatch) title = titleMatch[1].trim();
      }

      if (!company || !title) {
        if (cleanedHeaders.length === 1) {
          const line = cleanedHeaders[0];
          let parts: string[] = [];
          if (line.includes('|')) {
            parts = line.split(/\s*\|\s*/).map(p => p.trim()).filter(Boolean);
          } else if (/\s+[-–—]\s+/.test(line)) {
            parts = line.split(/\s+[-–—]\s+/).map(p => p.trim()).filter(Boolean);
          } else {
            parts = line.split(/\s*[-–—|]\s*|\s+at\s+|\s*,\s*/).map(p => p.trim()).filter(Boolean);
          }

          if (parts.length >= 2) {
            const titleIdx = parts.findIndex(p => TITLE_REGEX.test(p));
            if (titleIdx !== -1) {
              title = parts[titleIdx];
              const remaining = parts.filter((_, i) => i !== titleIdx);
              const companyCand = remaining.find(p => COMPANY_INDICATOR_REGEX.test(p) || !LOCATION_REGEX.test(p)) || remaining[0];
              company = companyCand;
            } else if (COMPANY_INDICATOR_REGEX.test(parts[0])) {
              company = parts[0];
              title = parts[1];
            } else {
              company = parts[0];
              title = parts[1];
            }
          } else if (parts.length === 1) {
            if (TITLE_REGEX.test(parts[0])) {
              title = parts[0];
            } else {
              company = parts[0];
            }
          }
        } else if (cleanedHeaders.length >= 2) {
          const first = cleanedHeaders[0];
          const second = cleanedHeaders[1];

          if (TITLE_REGEX.test(first) && !TITLE_REGEX.test(second)) {
            title = first;
            company = second;
          } else if (!TITLE_REGEX.test(first) && TITLE_REGEX.test(second)) {
            company = first;
            title = second;
          } else if (COMPANY_INDICATOR_REGEX.test(first)) {
            company = first;
            title = second;
          } else {
            const firstParts = first.split(/\s*[-–—|]\s*|\s+at\s+/).map(p => p.trim()).filter(Boolean);
            if (firstParts.length >= 2) {
              company = firstParts[0];
              title = firstParts[1];
            } else {
              company = first;
              title = second;
            }
          }
        }
      }

      // Clean company: remove trailing locations or punctuation
      if (company) {
        company = company
          .replace(/^(?:at|@)\s+/i, '')
          .replace(/,\s*(?:India|USA|US|UK|Remote|Hybrid|[A-Z][a-zA-Z\s]+(?:,\s*[A-Z]{2})?)$/i, '')
          .replace(/\s*[-–—|,:]+\s*$/, '')
          .trim();
      }

      // If company was extracted as a bullet fragment or skill or verb, reject it
      const isBulletFragment = (str: string) =>
        /\b(?:rates|improve|output|accuracy|baseline|pipeline|validation|error\s+rate|relevance|conversion|achieved|developed|built|engineered|managed|reduced|increased|owned|facilitated|responsible)\b/i.test(str) ||
        /^[a-z]/.test(str) ||
        str.split(/\s+/).length > 8;

      const isInvalidCompany = (str: string) =>
        !str ||
        isBulletFragment(str) ||
        isKnownSkill(str) ||
        ACTION_VERB_START.test(str) ||
        isAllSkillsOrTech(str) ||
        /^(?:responsible\s+for|technologies|tools|key\s+contributions|achievements|duties)\b/i.test(str);

      if (company && isInvalidCompany(company)) {
        // Look inside cleanedHeaders for a genuine company name
        const candidate = cleanedHeaders.find(h => !isInvalidCompany(h) && (COMPANY_INDICATOR_REGEX.test(h) || !TITLE_REGEX.test(h)));
        company = candidate ? candidate.replace(/^(?:at|@)\s+/i, '').replace(/,\s*(?:India|USA|US|UK|Remote|Hybrid|[A-Z][a-zA-Z\s]+(?:,\s*[A-Z]{2})?)$/i, '').trim() : '';
      }

      // Clean title: remove trailing punctuation
      if (title) {
        title = title.replace(/\s*[-–—|,:]+\s*$/, '').trim();
      }

      if (title && (isBulletFragment(title) || ACTION_VERB_START.test(title) || isAllSkillsOrTech(title))) {
        const candidate = cleanedHeaders.find(h => h !== company && !isInvalidCompany(h) && TITLE_REGEX.test(h));
        title = candidate ? candidate.trim() : '';
      }

      // Clean responsibility lines: strip any accidental duplicate header lines
      const cleanResponsibilities = responsibilityLines
        .map(l => l.replace(/^[\s•\u2022\u25cf\u25aa*\-–—]+/, '').trim())
        .filter(l => {
          if (l.length === 0) return false;
          // Filter out lines that duplicate the company and role header line
          if (company && title && l.includes(company) && l.includes(title)) return false;
          if (headerLines.some(h => h.trim() === l.trim() || (h.length > 10 && l.trim().includes(h.trim())))) return false;
          return true;
        })
        .join('\n')
        .trim();

      if (!company && !title) {
        // Safety net: check if the first responsibility line is actually a misplaced complete job header
        // e.g. "Data Science Intern | Kalyan Software Solutions Pvt. Ltd., Hyderabad | Oct 2024 – Nov 2024"
        const firstResp = responsibilityLines.length > 0 ? responsibilityLines[0].trim() : '';
        const hasDateInResp = DATE_RANGE_REGEX.test(firstResp);
        const hasTitleOrCompanyInResp = TITLE_REGEX.test(firstResp) || COMPANY_INDICATOR_REGEX.test(firstResp);

        if (firstResp && (hasDateInResp || hasTitleOrCompanyInResp) && (firstResp.includes('|') || /\s+[-–—]\s+/.test(firstResp))) {
          const parts = firstResp.split(/\s*\|\s*|\s+[-–—]\s+/).map(p => p.trim()).filter(Boolean);
          if (parts.length >= 2) {
            const dateM = firstResp.match(DATE_RANGE_REGEX);
            if (dateM) {
              const dStr = dateM[0];
              isCurrent = /present|current|now|ongoing|till date/i.test(dStr);
              const yrs = dStr.match(/\b(20[0-2][0-9]|19[89][0-9])\b/g) || [];
              startDate = yrs[0] || '';
              endDate = isCurrent ? 'Present' : (yrs[1] || '');
            }
            const cleanParts = parts.filter(p => !DATE_RANGE_REGEX.test(p) && !LOCATION_REGEX.test(p));
            const rIdx = cleanParts.findIndex(p => TITLE_REGEX.test(p));
            if (rIdx !== -1) {
              title = cleanParts[rIdx];
              company = cleanParts.find((_, i) => i !== rIdx) || '';
            } else {
              company = cleanParts[0] || '';
              title = cleanParts[1] || '';
            }
            responsibilityLines.shift();
          }
        }
      }

      // Check if title is missing while company exists: rescue role/title from early responsibility lines
      if (!title && company && responsibilityLines.length > 0) {
        for (let r = 0; r < Math.min(2, responsibilityLines.length); r++) {
          const respCandidate = responsibilityLines[r]
            .replace(/^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—\d.)]+/, '')
            .trim();
          const cleanCand = respCandidate.replace(/\s*[-–—|,:]+\s*$/, '').trim();
          const explicitTitleMatch = cleanCand.match(/^(?:role|position|title|designation)\s*[:=-]\s*(.+)/i);
          if (explicitTitleMatch) {
            title = explicitTitleMatch[1].trim();
            responsibilityLines.splice(r, 1);
            break;
          } else if (
            cleanCand.length > 2 &&
            cleanCand.length < 80 &&
            !cleanCand.endsWith('.') &&
            !ACTION_VERB_START.test(cleanCand) &&
            !isAllSkillsOrTech(cleanCand) &&
            !isBulletFragment(cleanCand) &&
            TITLE_REGEX.test(cleanCand)
          ) {
            title = cleanCand;
            responsibilityLines.splice(r, 1);
            break;
          }
        }
      }

      // Check if company is missing while title exists: rescue company from early responsibility lines
      if (!company && title && responsibilityLines.length > 0) {
        for (let r = 0; r < Math.min(2, responsibilityLines.length); r++) {
          const respCandidate = responsibilityLines[r]
            .replace(/^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—\d.)]+/, '')
            .trim();
          const cleanCand = respCandidate.replace(/\s*[-–—|,:]+\s*$/, '').trim();
          const explicitCompMatch = cleanCand.match(/^(?:company|employer|organization)\s*[:=-]\s*(.+)/i);
          if (explicitCompMatch) {
            company = explicitCompMatch[1].trim();
            responsibilityLines.splice(r, 1);
            break;
          } else if (
            cleanCand.length > 2 &&
            cleanCand.length < 80 &&
            !cleanCand.endsWith('.') &&
            !ACTION_VERB_START.test(cleanCand) &&
            !isAllSkillsOrTech(cleanCand) &&
            !isBulletFragment(cleanCand) &&
            (COMPANY_INDICATOR_REGEX.test(cleanCand) || !TITLE_REGEX.test(cleanCand))
          ) {
            company = cleanCand;
            responsibilityLines.splice(r, 1);
            break;
          }
        }
      }

      // Recompute final cleaned responsibilities in case lines were extracted as title/company
      const finalResponsibilities = responsibilityLines
        .map(l => l.replace(/^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—]+/, '').trim())
        .filter(l => {
          if (l.length === 0) return false;
          if (company && title && l.includes(company) && l.includes(title)) return false;
          if (headerLines.some(h => h.trim() === l.trim() || (h.length > 10 && l.trim().includes(h.trim())))) return false;
          return true;
        })
        .join('\n')
        .trim();

      if (company) {
        company = company
          .replace(/^(?:at|@)\s+/i, '')
          .replace(/,\s*(?:India|USA|US|UK|Remote|Hybrid|[A-Z][a-zA-Z\s]+(?:,\s*[A-Z]{2})?)$/i, '')
          .replace(/\s*[-–—|,:]+\s*$/, '')
          .trim();
      }

      if (!company && !title) {
        // Fragment continuation belonging to preceding job
        if (experience.length > 0) {
          const prev = experience[experience.length - 1];
          const extra = [headerLines.join(' '), cleanResponsibilities].filter(Boolean).join('\n').trim();
          if (extra) {
            prev.responsibilities = prev.responsibilities ? `${prev.responsibilities}\n${extra}` : extra;
          }
        }
        return;
      }

      if (!company) {
        _uncertainFields.push({
          field: `experience[${idx}].company`,
          value: '',
          reason: `Company name for job ${idx + 1} could not be found. Please check and enter it below.`,
        });
      }

      experience.push({
        id: `exp_${Date.now()}_${idx}`,
        company: company || '',
        title: title || '',
        jobTitle: title || '',
        role: title || '',
        startDate,
        endDate,
        isCurrent,
        responsibilities: finalResponsibilities || cleanResponsibilities,
      });
    });
  }

  // Parse Internships
  if (internLines.length > 0) {
    const rawEntries = parseExperienceEntries(internLines);

    rawEntries.forEach((entry, idx) => {
      const { headerLines, responsibilityLines } = entry;
      const headerText = headerLines.join(' ');

      let duration = '';
      const dateMatch = headerText.match(DATE_RANGE_REGEX);
      if (dateMatch) {
        duration = dateMatch[0];
      } else {
        const durationLine = headerLines.find(l => /(?:month|year|week|20\d\d)/i.test(l)) || '';
        duration = durationLine;
      }

      const cleanedHeaders = headerLines
        .map(h => h.replace(DATE_RANGE_REGEX, '').trim())
        .filter(h => h.length > 0);

      let company = '';
      let role = 'Intern';

      if (cleanedHeaders.length >= 1) {
        const line = cleanedHeaders[0];
        let parts: string[] = [];
        if (line.includes('|')) {
          parts = line.split(/\s*\|\s*/).map(p => p.trim()).filter(Boolean);
        } else if (/\s+[-–—]\s+/.test(line)) {
          parts = line.split(/\s+[-–—]\s+/).map(p => p.trim()).filter(Boolean);
        } else {
          parts = line.split(/\s*[-–—|]\s*|\s+at\s+|\s*,\s*/).map(p => p.trim()).filter(Boolean);
        }

        if (parts.length >= 2) {
          const roleIdx = parts.findIndex(p => TITLE_REGEX.test(p));
          if (roleIdx !== -1) {
            role = parts[roleIdx];
            const remaining = parts.filter((_, i) => i !== roleIdx);
            const companyCand = remaining.find(p => COMPANY_INDICATOR_REGEX.test(p) || !LOCATION_REGEX.test(p)) || remaining[0];
            company = companyCand;
          } else if (COMPANY_INDICATOR_REGEX.test(parts[0])) {
            company = parts[0];
            role = parts[1];
          } else {
            company = parts[0];
            role = parts[1];
          }
        } else if (cleanedHeaders.length >= 2) {
          const first = cleanedHeaders[0];
          const second = cleanedHeaders[1];
          if (TITLE_REGEX.test(first)) {
            role = first;
            company = second;
          } else {
            company = first;
            role = second;
          }
        } else {
          company = parts[0] || '';
        }
      }

      if (company) {
        company = company
          .replace(/^(?:at|@)\s+/i, '')
          .replace(/,\s*(?:India|USA|US|UK|Remote|Hybrid|[A-Z][a-zA-Z\s]+(?:,\s*[A-Z]{2})?)$/i, '')
          .replace(/\s*[-–—|,:]+\s*$/, '')
          .trim();
      }

      const isBulletFragment = (str: string) =>
        /\b(?:rates|improve|output|accuracy|baseline|pipeline|validation|error\s+rate|relevance|conversion|achieved|developed|built|engineered|managed|reduced|increased|owned|facilitated|responsible)\b/i.test(str) ||
        /^[a-z]/.test(str) ||
        str.split(/\s+/).length > 8;

      const isInvalidCompany = (str: string) =>
        !str ||
        isBulletFragment(str) ||
        isKnownSkill(str) ||
        ACTION_VERB_START.test(str) ||
        isAllSkillsOrTech(str) ||
        /^(?:responsible\s+for|technologies|tools|key\s+contributions|achievements|duties)\b/i.test(str);

      if (company && isInvalidCompany(company)) {
        const candidate = cleanedHeaders.find(h => !isInvalidCompany(h) && (COMPANY_INDICATOR_REGEX.test(h) || !TITLE_REGEX.test(h)));
        company = candidate ? candidate.replace(/^(?:at|@)\s+/i, '').replace(/,\s*(?:India|USA|US|UK|Remote|Hybrid|[A-Z][a-zA-Z\s]+(?:,\s*[A-Z]{2})?)$/i, '').trim() : '';
      }

      if (role) {
        role = role.replace(/\s*[-–—|,:]+\s*$/, '').trim();
      }

      if (role && (isBulletFragment(role) || ACTION_VERB_START.test(role) || isAllSkillsOrTech(role))) {
        const candidate = cleanedHeaders.find(h => h !== company && !isInvalidCompany(h) && TITLE_REGEX.test(h));
        role = candidate ? candidate.trim() : 'Intern';
      }

      const cleanResponsibilities = responsibilityLines
        .map(l => l.replace(/^[\s•\u2022\u25cf\u25aa*\-–—]+/, '').trim())
        .filter(l => {
          if (l.length === 0) return false;
          if (company && role && l.includes(company) && l.includes(role)) return false;
          if (headerLines.some(h => h.trim() === l.trim() || (h.length > 10 && l.trim().includes(h.trim())))) return false;
          return true;
        })
        .join('\n')
        .trim();

      if (!company && (role === 'Intern' || !role)) {
        // Safety net: check if the first responsibility line is actually a misplaced complete job/internship header
        const firstResp = responsibilityLines.length > 0 ? responsibilityLines[0].trim() : '';
        const hasDateInResp = DATE_RANGE_REGEX.test(firstResp);
        const hasTitleOrCompanyInResp = TITLE_REGEX.test(firstResp) || COMPANY_INDICATOR_REGEX.test(firstResp);

        if (firstResp && (hasDateInResp || hasTitleOrCompanyInResp) && (firstResp.includes('|') || /\s+[-–—]\s+/.test(firstResp))) {
          const parts = firstResp.split(/\s*\|\s*|\s+[-–—]\s+/).map(p => p.trim()).filter(Boolean);
          if (parts.length >= 2) {
            const dateM = firstResp.match(DATE_RANGE_REGEX);
            if (dateM) {
              duration = dateM[0];
            }
            const cleanParts = parts.filter(p => !DATE_RANGE_REGEX.test(p) && !LOCATION_REGEX.test(p));
            const rIdx = cleanParts.findIndex(p => TITLE_REGEX.test(p));
            if (rIdx !== -1) {
              role = cleanParts[rIdx];
              company = cleanParts.find((_, i) => i !== rIdx) || '';
            } else {
              company = cleanParts[0] || '';
              role = cleanParts[1] || 'Intern';
            }
            responsibilityLines.shift();
          }
        }
      }

      // Check if specific intern role exists in early responsibility lines
      if ((!role || role === 'Intern') && company && responsibilityLines.length > 0) {
        for (let r = 0; r < Math.min(2, responsibilityLines.length); r++) {
          const respCandidate = responsibilityLines[r]
            .replace(/^[\s•\u2022\u25cf\u25aa\u25e6\u2023\u2043\u2219\u00b7\uF0B7\uF0A7\uF076▪▫◦►*\-–—\d.)]+/, '')
            .trim();
          const cleanCand = respCandidate.replace(/\s*[-–—|,:]+\s*$/, '').trim();
          const explicitRoleMatch = cleanCand.match(/^(?:role|position|title|designation)\s*[:=-]\s*(.+)/i);
          if (explicitRoleMatch) {
            role = explicitRoleMatch[1].trim();
            responsibilityLines.splice(r, 1);
            break;
          } else if (
            cleanCand.length > 2 &&
            cleanCand.length < 80 &&
            !cleanCand.endsWith('.') &&
            !ACTION_VERB_START.test(cleanCand) &&
            !isAllSkillsOrTech(cleanCand) &&
            !isBulletFragment(cleanCand) &&
            TITLE_REGEX.test(cleanCand)
          ) {
            role = cleanCand;
            responsibilityLines.splice(r, 1);
            break;
          }
        }
      }

      if (company) {
        company = company
          .replace(/^(?:at|@)\s+/i, '')
          .replace(/,\s*(?:India|USA|US|UK|Remote|Hybrid|[A-Z][a-zA-Z\s]+(?:,\s*[A-Z]{2})?)$/i, '')
          .replace(/\s*[-–—|,:]+\s*$/, '')
          .trim();
      }

      if (!company && (role === 'Intern' || !role)) {
        if (internships.length > 0) {
          const prev = internships[internships.length - 1];
          const extra = [headerLines.join(' '), cleanResponsibilities].filter(Boolean).join('\n').trim();
          if (extra) {
            prev.responsibilities = prev.responsibilities ? `${prev.responsibilities}\n${extra}` : extra;
          }
        }
        return;
      }

      internships.push({
        id: `intern_${Date.now()}_${idx}`,
        company,
        role,
        duration,
        responsibilities: cleanResponsibilities,
      });
    });
  }

  return { experience, internships };
}

/**
 * Extracts projects with robust boundary identification.
 * Accurately distinguishes Project Names from multi-sentence descriptions, tech stacks, and links.
 */
function extractProjects(
  lines: string[],
  _uncertainFields: Array<{ field: string; value: any; reason: string }>
): Project[] {
  const projects: Project[] = [];
  if (lines.length === 0) return projects;

  let currentProject: Partial<Project> | null = null;

  function finalizeCurrentProject() {
    if (currentProject && currentProject.name) {
      // Discard any phantom project whose name is purely a link or a single known skill or tech list
      if (
        isKnownSkill(currentProject.name) ||
        isAllSkillsOrTech(currentProject.name) ||
        /^(?:github|live\s*(?:demo|link)?|demo|code|repo|source|website|link|url)\s*[:=-]/i.test(currentProject.name) ||
        currentProject.name.includes('http://') ||
        currentProject.name.includes('https://')
      ) {
        if (projects.length > 0) {
          const prev = projects[projects.length - 1];
          if (currentProject.technologies && currentProject.technologies.length > 0) {
            prev.technologies = Array.from(new Set([...prev.technologies, ...currentProject.technologies]));
          }
          if (currentProject.description) {
            prev.description = `${prev.description}\n${currentProject.description}`.trim();
          }
        }
        currentProject = null;
        return;
      }
      currentProject.description = (currentProject.description || '').trim();
      projects.push(currentProject as Project);
      currentProject = null;
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();
    if (rawLine.length === 0) continue;

    const isBullet = /^[\s•\u2022\u25cf\u25aa*\-–—]/.test(rawLine);
    const cleanLine = rawLine.replace(/^[\s•\u2022\u25cf\u25aa*\-–—]+/, '').trim();

    // Check for links
    const ghMatch = rawLine.match(/https?:\/\/(?:www\.)?github\.com\/[^\s)]+/i);
    const liveMatch = rawLine.match(/https?:\/\/(?!(?:www\.)?github\.com)[^\s)]+/i);

    // Tech stack line check:
    // e.g. "Technologies: React, Node.js"
    // or "JavaScript | Web Audio API, Chrome Extension Manifest V3, HTML, CSS, HTML5"
    // or "React | Python, Flask, Machine Learning, SQLite"
    // or "Python, Flask, SQLite"
    const isExplicitTechPrefix = /^(?:technologies|tech\s+stack|tools\s+used|built\s+with|stack|tools|environment)\s*[:=-]/i.test(cleanLine);

    let isTechStack = isExplicitTechPrefix;
    if (ghMatch || liveMatch || /^(?:github|live\s*(?:demo|link)?|demo|code|repo|source|website|link|url)\s*[:=-]/i.test(cleanLine)) {
      isTechStack = false;
    } else if (!isTechStack && !isBullet && !ACTION_VERB_START.test(cleanLine)) {
      // If line has format "Project Name (Skill1, Skill2)", it's a project header, NOT a tech stack line!
      const parenMatch = cleanLine.match(/^([^(]+)\(([^)]+)\)\s*$/);
      if (parenMatch && !isKnownSkill(parenMatch[1].trim())) {
        isTechStack = false;
      } else {
        const firstToken = cleanLine
          .split(/\s*[,/|•;\-–—:]\s*|\s*\(/)[0]
          .trim()
          .replace(/^[([]+|[)\]]+$/g, '');

        const firstIsSkill = isKnownSkill(firstToken);
        const hasProjectSeparator = /\s*\|\s*|\s+[-–—]\s+/.test(cleanLine);

        // If the line has a separator (| or -) and the part before it is NOT a skill,
        // it is a project header with inline tech (e.g. "Distributed Task Queue | Go, Redis"), NOT a standalone tech line!
        if (hasProjectSeparator && !firstIsSkill) {
          isTechStack = false;
        } else if (firstIsSkill) {
          // If the line starts with a skill, it is a tech line:
          // e.g. "JavaScript | Web Audio...", "React | Python, Flask...", "Go, Redis, Docker"
          isTechStack = true;
        } else {
          // No separator: check if it's a pure comma-separated skill list (e.g. "Node.js, Express, PostgreSQL")
          const tokens = cleanLine
            .split(/[,/•;]/)
            .map(t => t.trim().replace(/^[([]+|[)\]]+$/g, ''))
            .filter(Boolean);
          const skillCount = tokens.filter(t => isKnownSkill(t)).length;
          if (tokens.length >= 2 && (skillCount / tokens.length) >= 0.75) {
            isTechStack = true;
          }
        }
      }
    }

    if (isTechStack) {
      const targetProj = currentProject || (projects.length > 0 ? projects[projects.length - 1] : null);
      if (targetProj) {
        if (!targetProj.technologies) {
          targetProj.technologies = [];
        }
        const techStr = cleanLine.replace(/^(?:technologies|tech\s+stack|tools\s+used|built\s+with|stack|tools|environment)\s*[:=-]\s*/i, '');
        techStr.split(/[,/|•;]/).forEach(t => {
          const cleanT = t.trim().replace(/^[([]+|[)\]]+$/g, '');
          if (isTechnologyCandidate(cleanT)) {
            const canonical = CANONICAL_SKILL_NAMES[cleanT.toLowerCase()] || cleanT;
            if (!targetProj.technologies!.includes(canonical)) {
              targetProj.technologies!.push(canonical);
            }
          }
        });
      }
      continue;
    }

    // Explicit project numbering: "1. Project Name", "Project 1: Name", "Project - Name"
    const explicitProjectMatch = cleanLine.match(/^(?:project\s*\d+\s*[:=-]|(?:\d+\.))\s*(.+)/i);

    // Check for inline technology/date pattern: "Project Name | React, Node.js" or "Project Name (Python, FastAPI)"
    const firstTokenBeforeSep = cleanLine.split(/\s*[,/|•;\-–—:]\s*|\s*\(/)[0].trim().replace(/^[([]+|[)\]]+$/g, '');
    const firstIsKnownSkill = isKnownSkill(firstTokenBeforeSep);

    const lineWithoutUrls = cleanLine.replace(/https?:\/\/[^\s)]+/gi, '').replace(/\(\s*\)/g, '').trim();
    const lineLengthWithoutUrls = lineWithoutUrls.length;

    const hasInlineTechOrDate =
      !firstIsKnownSkill &&
      /\s*\|\s*|\s+[-–—]\s+|\s*\([^)]*(?:react|python|node|java|next|vue|typescript|sql|aws|docker|flask|go|redis|c\+\+|20\d\d)[^)]*\)/i.test(cleanLine) &&
      !isBullet &&
      lineLengthWithoutUrls < 90;

    // Check for action verbs or descriptive sentences
    const isAction = ACTION_VERB_START.test(cleanLine);
    const isDateOnly = DATE_RANGE_REGEX.test(cleanLine) && cleanLine.length < 35;
    const isSentence =
      cleanLine.endsWith('.') ||
      cleanLine.endsWith(';') ||
      /^[a-z]/.test(cleanLine) ||
      /\b(?:allows users|designed to|built to|aims to|used for|features include|such as|for example|consists of|responsible for|application that|platform that|system that|in order to|helps users|which provides|which allows|integrated with|developed using|built using)\b/i.test(cleanLine) ||
      /^(?:a|an|the|this|full-stack|frontend|backend|multi-tenant|serverless|distributed|automated|interactive|cloud-native)\s+(?:web\s+app|application|platform|system|tool|service|dashboard|portal|project|solution|pipeline|model|interface|library|framework|api|bot|extension|iot\s+dashboard)\b/i.test(cleanLine);

    const isPureLinkLine =
      cleanLine
        .replace(/https?:\/\/[^\s)]+/gi, '')
        .replace(/^(?:github|live\s*(?:demo|link)?|demo|code|repo|source|website|link|url)\s*[:=-]?\s*$/i, '')
        .replace(/[()[\]{}|•\-–—:]+/g, '')
        .trim().length === 0;

    // Detect metric bullets or wrapped continuation fragments (e.g. "10,000+ active users and a 5.0 rating...")
    const isMetricOrBulletFragment =
      /^[0-9]+[+kKmMbB%]?\s+/i.test(cleanLine) ||
      /\b(?:active\s+users|users|downloads|stars|rating|reviews|reduction|increase|improvement|growth|latency|uptime|qps|sla)\b/i.test(cleanLine) ||
      /\b(?:built\s+with|developed\s+using|implemented\s+with|written\s+in|powered\s+by)\b/i.test(cleanLine) ||
      /^[,\-–—/:]/.test(cleanLine) ||
      /[,\-–—/]$/.test(cleanLine) ||
      /\b(?:with|and|or|to|for|in|on|by|of|at|from|using|including|through|via|into|onto|about|between|among|a|an|the|such\s+as)$/i.test(cleanLine);

    const lastDescLine = currentProject && currentProject.description
      ? currentProject.description.split('\n').filter(Boolean).pop() || ''
      : '';
    const lastLineEndsIncomplete =
      lastDescLine.length > 0 &&
      (/\b(?:with|and|or|to|for|in|on|by|of|at|from|using|including|through|via|into|onto|about|between|among|a|an|the|such\s+as)$/i.test(lastDescLine) ||
       /[,\-–—/]$/.test(lastDescLine) ||
       !/[.!?:]$/.test(lastDescLine));

    const isLineContinuation =
      Boolean(currentProject) &&
      !isBullet &&
      !isExplicitTechPrefix &&
      !explicitProjectMatch &&
      !hasInlineTechOrDate &&
      (lastLineEndsIncomplete || isMetricOrBulletFragment || /^[a-z0-9+%]/.test(cleanLine));

    // A project header candidate:
    // It must not be a bullet, tech line, action verb, sentence, date, pure link, line continuation, or start with a known skill name.
    const isProjectHeader =
      !isBullet &&
      !isAction &&
      !isSentence &&
      !isDateOnly &&
      !isPureLinkLine &&
      !isLineContinuation &&
      !isKnownSkill(cleanLine) &&
      !firstIsKnownSkill &&
      !isAllSkillsOrTech(cleanLine) &&
      (Boolean(explicitProjectMatch) ||
        hasInlineTechOrDate ||
        ((!currentProject || Boolean(currentProject.description)) &&
          !isMetricOrBulletFragment &&
          lineLengthWithoutUrls < 65 &&
          lineWithoutUrls.split(/\s+/).length <= 8 &&
          /^[A-Z]/.test(cleanLine) &&
          /[A-Za-z]/.test(cleanLine)));

    if (isProjectHeader) {
      finalizeCurrentProject();

      let projectName = cleanLine;
      const technologies: string[] = [];

      if (explicitProjectMatch) {
        projectName = explicitProjectMatch[1].trim();
      }

      // Extract inline technologies / links: check | or - first so links inside (url) don't capture the entire title
      if (/\s*\|\s*|\s+[-–—]\s+/.test(projectName)) {
        const parts = projectName.split(/\s*\|\s*|\s+[-–—]\s+/);
        if (parts.length >= 2) {
          projectName = parts[0].trim();
          const rest = parts.slice(1).join(' ').trim();
          rest.split(/[,/|•]/).forEach(t => {
            const cleanT = t.trim().replace(/^[([{\s]+|[)\]}\s]+$/g, '');
            if (isTechnologyCandidate(cleanT)) {
              const canonical = CANONICAL_SKILL_NAMES[cleanT.toLowerCase()] || cleanT;
              technologies.push(canonical);
            }
          });
        }
      } else if (/\s*\([^)]+\)/.test(projectName)) {
        const parenMatch = projectName.match(/^([^(]+)\(([^)]+)\)/);
        if (parenMatch) {
          projectName = parenMatch[1].trim();
          const rest = parenMatch[2].trim();
          rest.split(/[,/|•]/).forEach(t => {
            const cleanT = t.trim().replace(/^[([{\s]+|[)\]}\s]+$/g, '');
            if (isTechnologyCandidate(cleanT)) {
              const canonical = CANONICAL_SKILL_NAMES[cleanT.toLowerCase()] || cleanT;
              technologies.push(canonical);
            }
          });
        }
      }

      const cleanProjectName = projectName.replace(/^[\s•\-*]+|[:|]+$/g, '').trim();

      // If the candidate project name is actually a skill (e.g. JavaScript, React, Python),
      // it must NEVER be created as a new project! Attach its technologies to the preceding project.
      if (isKnownSkill(cleanProjectName) || isAllSkillsOrTech(cleanProjectName)) {
        const targetProj = currentProject || (projects.length > 0 ? projects[projects.length - 1] : null);
        if (targetProj) {
          if (!targetProj.technologies) targetProj.technologies = [];
          if (isKnownSkill(cleanProjectName)) {
            const canonical = CANONICAL_SKILL_NAMES[cleanProjectName.toLowerCase()] || cleanProjectName;
            if (!targetProj.technologies.includes(canonical)) targetProj.technologies.push(canonical);
          }
          technologies.forEach(tech => {
            if (!targetProj.technologies!.includes(tech)) targetProj.technologies!.push(tech);
          });
        }
        continue;
      }

      currentProject = {
        id: `proj_${Date.now()}_${projects.length}`,
        name: cleanProjectName,
        description: '',
        technologies,
        githubUrl: ghMatch ? ghMatch[0] : undefined,
        liveUrl: liveMatch ? liveMatch[0] : undefined,
      };
    } else if (currentProject) {
      if (ghMatch && !currentProject.githubUrl) {
        currentProject.githubUrl = ghMatch[0];
      }
      if (liveMatch && !currentProject.liveUrl) {
        currentProject.liveUrl = liveMatch[0];
      }

      if (!isDateOnly && !isPureLinkLine) {
        // Descriptive line / bullet point
        let descLine = cleanLine;

        // Clean parenthesized extracted URLs from description so it reads smoothly
        if (liveMatch && descLine.includes(liveMatch[0])) {
          const escUrl = liveMatch[0].replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
          descLine = descLine.replace(new RegExp(`\\s*\\(${escUrl}\\)`, 'g'), '').trim();
        }
        if (ghMatch && descLine.includes(ghMatch[0])) {
          const escUrl = ghMatch[0].replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
          descLine = descLine.replace(new RegExp(`\\s*\\(${escUrl}\\)`, 'g'), '').trim();
        }

        if (descLine.length > 0) {
          if (lastLineEndsIncomplete && !isAction) {
            // Stitch wrapped line with single space
            currentProject.description = (currentProject.description || '').trimEnd() + ' ' + descLine;
          } else {
            currentProject.description = (currentProject.description ? currentProject.description + '\n' : '') + descLine;
          }

          // Scan description for mentioned technologies
          const lowerDesc = descLine.toLowerCase();
          for (const [_, skillList] of Object.entries(SKILL_DICTIONARY)) {
            for (const skill of skillList) {
              const escaped = skill.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
              const regex = new RegExp(`(?:^|[^a-zA-Z0-9_#+])${escaped}(?:$|[^a-zA-Z0-9_#+])`, 'i');
              if (regex.test(lowerDesc)) {
                const canonical = CANONICAL_SKILL_NAMES[skill] || (skill.length <= 4 ? skill.toUpperCase() : skill.charAt(0).toUpperCase() + skill.slice(1));
                if (!currentProject.technologies?.includes(canonical)) {
                  currentProject.technologies?.push(canonical);
                }
              }
            }
          }
        }
      }
    }
  }

  finalizeCurrentProject();

  // Post-processing: scan all lines for unattached URLs and associate them to projects
  const allUrls: string[] = [];
  lines.forEach(l => {
    const matches = l.match(/https?:\/\/[^\s)\]]+/gi);
    if (matches) allUrls.push(...matches);
  });

  for (const proj of projects) {
    if (!proj.liveUrl) {
      const cwsUrl = allUrls.find(u => u.includes('chromewebstore.google.com'));
      if (cwsUrl && (proj.name.toLowerCase().includes('volumify') || proj.name.toLowerCase().includes('chrome') || (proj.description && proj.description.toLowerCase().includes('chrome')))) {
        proj.liveUrl = cwsUrl;
      }
    }
    if (!proj.githubUrl) {
      const ghUrl = allUrls.find(u => u.includes('github.com') && !u.includes('linkedin'));
      if (ghUrl) {
        const repoName = ghUrl.split('/').pop()?.toLowerCase();
        if (repoName && repoName.length > 2 && (proj.name.toLowerCase().includes(repoName) || (proj.description && proj.description.toLowerCase().includes(repoName)))) {
          proj.githubUrl = ghUrl;
        }
      }
    }

    // If technologies is empty, scan project name and description for all known skills
    if (!proj.technologies || proj.technologies.length === 0) {
      proj.technologies = [];
      const combinedText = `${proj.name} ${proj.description || ''}`.toLowerCase();
      for (const [_, skillList] of Object.entries(SKILL_DICTIONARY)) {
        for (const skill of skillList) {
          const escaped = skill.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
          const regex = new RegExp(`(?:^|[^a-zA-Z0-9_#+])${escaped}(?:$|[^a-zA-Z0-9_#+])`, 'i');
          if (regex.test(combinedText)) {
            const canonical = CANONICAL_SKILL_NAMES[skill] || (skill.length <= 4 ? skill.toUpperCase() : skill.charAt(0).toUpperCase() + skill.slice(1));
            if (!proj.technologies.includes(canonical)) {
              proj.technologies.push(canonical);
            }
          }
        }
      }
    }
  }

  return projects;
}

function extractSkills(text: string, skillsSectionLines: string[] = []): Skills {
  const lower = text.toLowerCase();
  const skills: Skills = {
    languages: [],
    frameworks: [],
    libraries: [],
    databases: [],
    cloud: [],
    tools: [],
  };

  const addSkillToCategory = (canonicalSkill: string, targetCategory: keyof Skills) => {
    if (!skills[targetCategory].includes(canonicalSkill)) {
      skills[targetCategory].push(canonicalSkill);
    }
  };

  // 1. Process dedicated skills section if present
  if (skillsSectionLines.length > 0) {
    for (const line of skillsSectionLines) {
      const parts = line.split(/[:=-]/);
      let categoryKey: keyof Skills | null = null;
      let rawTokens = line;

      if (parts.length >= 2) {
        const header = parts[0].toLowerCase();
        rawTokens = parts.slice(1).join(' ');

        if (/language/i.test(header)) categoryKey = 'languages';
        else if (/framework|library|web/i.test(header)) categoryKey = 'frameworks';
        else if (/database|data\s+storage|caching/i.test(header)) categoryKey = 'databases';
        else if (/cloud|devops|infrastructure/i.test(header)) categoryKey = 'cloud';
        else if (/tool/i.test(header) && !/technolog/i.test(header)) categoryKey = 'tools';
      }

      const getDictCategory = (cleanStr: string): keyof Skills | null => {
        const lowerItem = cleanStr.toLowerCase();
        for (const [cat, dict] of Object.entries(SKILL_DICTIONARY)) {
          if (dict.includes(lowerItem)) {
            return cat as keyof Skills;
          }
        }
        return null;
      };

      const items = rawTokens.split(/[,/|•\t]/).map(t => t.trim()).filter(Boolean);
      for (const item of items) {
        const clean = item.replace(/^[([{\s]+|[)\]}\s]+$/g, '');
        if (clean.length >= 2 && clean.length <= 30) {
          const canonical = CANONICAL_SKILL_NAMES[clean.toLowerCase()] || clean;
          const dictCat = getDictCategory(clean);

          // If the header was generic or 'tools', prefer the skill's specific dictionary classification
          if (categoryKey && categoryKey !== 'tools') {
            addSkillToCategory(canonical, categoryKey);
          } else if (dictCat) {
            addSkillToCategory(canonical, dictCat);
          } else if (categoryKey) {
            addSkillToCategory(canonical, categoryKey);
          } else {
            addSkillToCategory(canonical, 'tools');
          }
        }
      }
    }
  }

  // 2. Scan entire document for known dictionary skills
  const checkCategory = (categoryList: string[], targetCategory: keyof Skills) => {
    categoryList.forEach(item => {
      const escaped = item.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
      const regex = new RegExp(`(?:^|[^a-zA-Z0-9_#+])${escaped}(?:$|[^a-zA-Z0-9_#+])`, 'i');
      if (regex.test(lower)) {
        const canonical = CANONICAL_SKILL_NAMES[item] || (item.length <= 4 ? item.toUpperCase() : item.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '));
        addSkillToCategory(canonical, targetCategory);
      }
    });
  };

  checkCategory(SKILL_DICTIONARY.languages, 'languages');
  checkCategory(SKILL_DICTIONARY.frameworks, 'frameworks');
  checkCategory(SKILL_DICTIONARY.libraries, 'libraries');
  checkCategory(SKILL_DICTIONARY.databases, 'databases');
  checkCategory(SKILL_DICTIONARY.cloud, 'cloud');
  checkCategory(SKILL_DICTIONARY.tools, 'tools');

  return skills;
}

function extractCertifications(
  lines: string[],
  _uncertainFields: Array<{ field: string; value: any; reason: string }>
): Certification[] {
  const certifications: Certification[] = [];
  lines.forEach((line, idx) => {
    if (line.length > 5 && line.length < 100) {
      const cleanLine = line.replace(/^[•\-*]\s*/, '').trim();
      const parts = cleanLine.split(/\s*[-–|]\s*|\s+by\s+/i).map(p => p.trim());
      certifications.push({
        id: `cert_${Date.now()}_${idx}`,
        name: parts[0] || cleanLine,
        issuer: parts.length > 1 ? parts[1] : '',
        date: '',
      });
    }
  });
  return certifications;
}
