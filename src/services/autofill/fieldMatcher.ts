import type { CandidateProfile, DetectedField, FieldMapping, ConfidenceLevel } from '../../types';

function readProfileProperty(profile: CandidateProfile, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined, profile) ?? '';
}

interface MatchRule {
  targetProperty: string;
  labelRegex: RegExp;
  nameRegex: RegExp;
  getValue: (profile: CandidateProfile) => any;
  confidence: ConfidenceLevel;
}

export function matchFieldsToProfile(
  detectedFields: DetectedField[],
  profile: CandidateProfile
): FieldMapping[] {
  const highestEdu = profile.education.find(e => e.isHighest) || profile.education[0];
  const edu10th = profile.education.find(e => /10|tenth|ssc|matric/i.test(e.degree));
  const edu12th = profile.education.find(e => /12|twelfth|hsc|intermediate/i.test(e.degree));
  const currentExp = profile.experience.find(e => e.isCurrent) || profile.experience[0];

  // Helper for DOB extraction
  const getDobParts = (p: CandidateProfile) => {
    const dob = p.personalInfo.dob || '';
    if (!dob) return { year: '', month: '', day: '' };
    if (dob.includes('-')) {
      const parts = dob.split('-');
      if (parts[0].length === 4) {
        return { year: parts[0], month: parts[1] || '', day: parts[2] || '' };
      }
    }
    if (dob.includes('/')) {
      const parts = dob.split('/');
      if (parts[2]?.length === 4) {
        return { year: parts[2], month: parts[1] || '', day: parts[0] || '' };
      }
    }
    return { year: '', month: '', day: '' };
  };

  const rules: MatchRule[] = [
    // 1. Full Name
    {
      targetProperty: 'personalInfo.fullName',
      labelRegex: /\b(?:full\s*name|candidate\s*name|applicant\s*name|your\s*name|^name$)\b/i,
      nameRegex: /(?:full[-_]?name|candidate[-_]?name|applicant[-_]?name|^name$|txtname|txtfullname|txtcandidatename)/i,
      getValue: p => p.personalInfo.fullName || '',
      confidence: 'HIGH',
    },
    // 2. First Name
    {
      targetProperty: 'personalInfo.firstName',
      labelRegex: /\b(?:first\s*name|given\s*name|forename)\b/i,
      nameRegex: /(?:first[-_]?name|fname|txtfirstname)/i,
      getValue: p => {
        const parts = (p.personalInfo.fullName || '').trim().split(/\s+/);
        return parts[0] || '';
      },
      confidence: 'HIGH',
    },
    // 3. Middle Name
    {
      targetProperty: 'personalInfo.middleName',
      labelRegex: /\b(?:middle\s*name|second\s*name)\b/i,
      nameRegex: /(?:middle[-_]?name|mname|txtmiddlename)/i,
      getValue: p => {
        const parts = (p.personalInfo.fullName || '').trim().split(/\s+/);
        return parts.length > 2 ? parts.slice(1, -1).join(' ') : '';
      },
      confidence: 'HIGH',
    },
    // 4. Last Name (Accurate: extracts only the final family/surname)
    {
      targetProperty: 'personalInfo.lastName',
      labelRegex: /\b(?:last\s*name|surname|family\s*name)\b/i,
      nameRegex: /(?:last[-_]?name|lname|txtlastname|surname)/i,
      getValue: p => {
        const parts = (p.personalInfo.fullName || '').trim().split(/\s+/);
        return parts.length > 1 ? parts[parts.length - 1] : '';
      },
      confidence: 'HIGH',
    },
    // 5. Preferred Name / Nickname
    {
      targetProperty: 'personalInfo.preferredName',
      labelRegex: /\b(?:preferred\s*name|nickname|display\s*name|known\s*as)\b/i,
      nameRegex: /(?:preferred[-_]?name|nickname|display[-_]?name)/i,
      getValue: p => (p.personalInfo as any).preferredName || (p.personalInfo.fullName ? p.personalInfo.fullName.split(/\s+/)[0] : ''),
      confidence: 'HIGH',
    },
    // 6. Prefix / Salutation
    {
      targetProperty: 'personalInfo.prefix',
      labelRegex: /\b(?:salutation|prefix|honorific|name\s*title)\b/i,
      nameRegex: /(?:salutation|prefix|ddlsalutation|name[-_]?title)/i,
      getValue: p => readProfileProperty(p, 'personalInfo.prefix'),
      confidence: 'HIGH',
    },
    // 7. Pronouns
    {
      targetProperty: 'personalInfo.pronouns',
      labelRegex: /\b(?:pronouns?|preferred\s*pronouns?)\b/i,
      nameRegex: /(?:pronouns?|preferred[-_]?pronouns?)/i,
      getValue: p => {
        return (p.personalInfo as any).pronouns || ''; 
      },
      confidence: 'HIGH',
    },
    // 8. Confirm Email
    {
      targetProperty: 'personalInfo.confirmEmail',
      labelRegex: /\b(?:confirm\s*email|re-?enter\s*email|verify\s*email)\b/i,
      nameRegex: /(?:confirm[-_]?email|reenter[-_]?email|txtconfirmemail|verify[-_]?email)/i,
      getValue: p => p.personalInfo.email || '',
      confidence: 'HIGH',
    },
    // 9. Email
    {
      targetProperty: 'personalInfo.email',
      labelRegex: /\b(?:email|e-mail|email\s*address|primary\s*email)\b/i,
      nameRegex: /(?:primary[-_]?email|email[-_]?address|txtemail|txtemailid|^e[-_]?mail$|^email$)/i,
      getValue: p => p.personalInfo.email || '',
      confidence: 'HIGH',
    },
    // 9b. Secondary / Alternate Email
    {
      targetProperty: 'personalInfo.altEmail',
      labelRegex: /\b(?:alt(?:ernate)?\s*email|secondary\s*email|other\s*email)\b/i,
      nameRegex: /(?:alt[-_]?email|secondary[-_]?email|alternate[-_]?email|other[-_]?email)/i,
      getValue: p => p.personalInfo.email || '',
      confidence: 'MEDIUM',
    },
    // 10. Phone / Mobile
    {
      targetProperty: 'personalInfo.phone',
      labelRegex: /\b(?:phone|mobile|contact|contact\s*no|mobile\s*number|phone\s*number|cell\s*phone|telephone)\b/i,
      nameRegex: /(?:mobile[-_]?number|phone[-_]?number|cell[-_]?phone|contact[-_]?no|txtphone|txtmobile|^mobile$|^phone$|^contact$)/i,
      getValue: p => p.personalInfo.phone || '',
      confidence: 'HIGH',
    },
    // 11. Secondary / Alternate Mobile
    {
      targetProperty: 'personalInfo.altPhone',
      labelRegex: /\b(?:alt(?:ernate)?\s*phone|alternate\s*mobile|secondary\s*contact|secondary\s*phone)\b/i,
      nameRegex: /(?:alt[-_]?phone|alt[-_]?mobile|secondary[-_]?phone|alternate[-_]?contact)/i,
      getValue: p => p.personalInfo.phone || '',
      confidence: 'MEDIUM',
    },
    // 12. Country / Phone Code
    {
      targetProperty: 'personalInfo.countryCode',
      labelRegex: /\b(?:country\s*code|isd\s*code|phone\s*code)\b/i,
      nameRegex: /(?:countrycode|isdcode|phonecode|ddlcountrycode)/i,
      getValue: p => ({ india: '+91', 'united states': '+1', usa: '+1', canada: '+1', 'united kingdom': '+44' }[p.personalInfo.country?.toLowerCase() || ''] || ''),
      confidence: 'HIGH',
    },
    // 13. Phone Type / Device
    {
      targetProperty: 'personalInfo.phoneType',
      labelRegex: /\b(?:phone\s*type|device\s*type|type\s*of\s*phone)\b/i,
      nameRegex: /(?:phonetype|devicetype)/i,
      getValue: p => readProfileProperty(p, 'personalInfo.phoneType'),
      confidence: 'HIGH',
    },
    // 14. Date of Birth (Full)
    {
      targetProperty: 'personalInfo.dob',
      labelRegex: /\b(?:date\s*of\s*birth|dob|birth\s*date)\b/i,
      nameRegex: /(?:dob|birthdate|dateofbirth|txtdob)/i,
      getValue: p => p.personalInfo.dob || '',
      confidence: 'HIGH',
    },
    // 15. DOB Day
    {
      targetProperty: 'personalInfo.dobDay',
      labelRegex: /\b(?:birth\s*day|day\s*of\s*birth)\b/i,
      nameRegex: /(?:birthday|dobday|ddlday)/i,
      getValue: p => getDobParts(p).day,
      confidence: 'HIGH',
    },
    // 16. DOB Month
    {
      targetProperty: 'personalInfo.dobMonth',
      labelRegex: /\b(?:birth\s*month|month\s*of\s*birth)\b/i,
      nameRegex: /(?:birthmonth|dobmonth|ddlmonth)/i,
      getValue: p => getDobParts(p).month,
      confidence: 'HIGH',
    },
    // 17. DOB Year
    {
      targetProperty: 'personalInfo.dobYear',
      labelRegex: /\b(?:birth\s*year|year\s*of\s*birth)\b/i,
      nameRegex: /(?:birthyear|dobyear|ddlyear)/i,
      getValue: p => getDobParts(p).year,
      confidence: 'HIGH',
    },
    // 18. Age / 18+ Verification
    {
      targetProperty: 'preferences.isAdult',
      labelRegex: /\b(?:18\s*years|at\s*least\s*18|legal\s*age|age\s*18|18\s*or\s*older|over\s*(?:the\s*age\s*of\s*)?18|18\s*\+)\b/i,
      nameRegex: /(?:is18|above18|age18|is_adult|over18|eighteen_or_older|legal_age)/i,
      getValue: p => readProfileProperty(p, 'preferences.isAdult'),
      confidence: 'HIGH',
    },
    // 19. Gender
    {
      targetProperty: 'personalInfo.gender',
      labelRegex: /\b(?:gender|sex)\b/i,
      nameRegex: /(?:gender|sex|ddlgender|rdo_gender)/i,
      getValue: p => p.personalInfo.gender || '',
      confidence: 'HIGH',
    },
    // 20. Marital Status
    {
      targetProperty: 'personalInfo.maritalStatus',
      labelRegex: /\b(?:marital\s*status|marital)\b/i,
      nameRegex: /(?:marital[-_]?status|marital|ddlmarital)/i,
      getValue: p => (p.personalInfo as any).maritalStatus || '',
      confidence: 'HIGH',
    },
    // 21. Father's / Guardian Name (common on Indian career forms)
    {
      targetProperty: 'personalInfo.fatherName',
      labelRegex: /\b(?:father'?s?\s*name|guardian'?s?\s*name)\b/i,
      nameRegex: /(?:father[-_]?name|guardian[-_]?name|txtfathername)/i,
      getValue: p => (p.personalInfo as any).fatherName || '',
      confidence: 'MEDIUM',
    },
    // 22. Mother's Name
    {
      targetProperty: 'personalInfo.motherName',
      labelRegex: /\b(?:mother'?s?\s*name)\b/i,
      nameRegex: /(?:mother[-_]?name|txtmothername)/i,
      getValue: p => (p.personalInfo as any).motherName || '',
      confidence: 'MEDIUM',
    },
    // 23. Blood Group
    {
      targetProperty: 'personalInfo.bloodGroup',
      labelRegex: /\b(?:blood\s*group)\b/i,
      nameRegex: /(?:blood[-_]?group|ddlbloodgroup)/i,
      getValue: p => (p.personalInfo as any).bloodGroup || '',
      confidence: 'MEDIUM',
    },
    // 24. Current City
    {
      targetProperty: 'personalInfo.city',
      labelRegex: /\b(?:current\s*city|city|location|current\s*location|town)\b/i,
      nameRegex: /(?:current[-_]?city|city|location|txtcity|candidate[-_]?city)/i,
      getValue: p => p.personalInfo.city || '',
      confidence: 'HIGH',
    },
    // 25. State / Province
    {
      targetProperty: 'personalInfo.state',
      labelRegex: /\b(?:state|province|region)\b/i,
      nameRegex: /(?:current[-_]?state|state|ddlstate|province|region)/i,
      getValue: p => p.personalInfo.state || '',
      confidence: 'HIGH',
    },
    // 26. Country
    {
      targetProperty: 'personalInfo.country',
      labelRegex: /\b(?:country|nationality|citizenship)\b/i,
      nameRegex: /(?:current[-_]?country|country|ddlcountry|nationality|citizenship)/i,
      getValue: p => p.personalInfo.country || '',
      confidence: 'HIGH',
    },
    // 27. Pincode / Zip Code
    {
      targetProperty: 'personalInfo.pincode',
      labelRegex: /\b(?:pincode|pin\s*code|postal\s*code|zip\s*code|zip)\b/i,
      nameRegex: /(?:pin[-_]?code|zip[-_]?code|postal[-_]?code|txtpincode|zip|postalcode)/i,
      getValue: p => p.personalInfo.pincode || '',
      confidence: 'HIGH',
    },
    // 28. Address Line 1 / Street
    {
      targetProperty: 'personalInfo.address',
      labelRegex: /\b(?:address\s*line\s*1|street\s*address|residential\s*address|permanent\s*address|address|street)\b/i,
      nameRegex: /(?:address[-_]?line[-_]?1|address1|street[-_]?address|txtaddress|street|^address$)/i,
      getValue: p => p.personalInfo.address || (p.personalInfo.city ? `${p.personalInfo.city}, ${p.personalInfo.state}` : ''),
      confidence: 'HIGH',
    },
    // 29. Address Line 2 / Apt / Suite
    {
      targetProperty: 'personalInfo.address2',
      labelRegex: /\b(?:address\s*line\s*2|apartment|suite|unit|flat)\b/i,
      nameRegex: /(?:address2|addressline2|apt|suite)/i,
      getValue: p => readProfileProperty(p, 'personalInfo.address2'),
      confidence: 'LOW',
    },
    // 30. County / District
    {
      targetProperty: 'personalInfo.county',
      labelRegex: /\b(?:county|district)\b/i,
      nameRegex: /(?:county|district)/i,
      getValue: p => p.personalInfo.city || '',
      confidence: 'HIGH',
    },
    // 31. LinkedIn URL
    {
      targetProperty: 'personalInfo.linkedinUrl',
      labelRegex: /\b(?:linkedin|linkedin\s*url|linkedin\s*profile)\b/i,
      nameRegex: /(?:linkedin|txtlinkedin)/i,
      getValue: p => p.personalInfo.linkedinUrl || '',
      confidence: 'HIGH',
    },
    // 32. GitHub URL
    {
      targetProperty: 'personalInfo.githubUrl',
      labelRegex: /\b(?:github|github\s*url|github\s*profile)\b/i,
      nameRegex: /(?:github|txtgithub)/i,
      getValue: p => p.personalInfo.githubUrl || '',
      confidence: 'HIGH',
    },
    // 33a. Company Website / Employer Website (Must not match personal portfolio)
    {
      targetProperty: 'experience.companyWebsite',
      labelRegex: /\b(?:company\s*website|employer\s*website|organization\s*website|company\s*url|employer\s*url)\b/i,
      nameRegex: /(?:company[-_]?website|employer[-_]?website|company[-_]?url|employer[-_]?url)/i,
      getValue: p => readProfileProperty(p, 'experience.companyWebsite'),
      confidence: 'LOW',
    },
    // 33b. Portfolio / Personal Website URL
    {
      targetProperty: 'personalInfo.portfolioUrl',
      labelRegex: /\b(?:portfolio(?:\s*url|\s*link)?|personal\s*website|candidate\s*website|personal\s*url|personal\s*link|blog)\b/i,
      nameRegex: /(?:portfolio|personal[-_]?website|personal[-_]?url|txtwebsite|txtportfolio)/i,
      getValue: p => p.personalInfo.portfolioUrl || '',
      confidence: 'HIGH',
    },
    // 34. Twitter / X URL
    {
      targetProperty: 'personalInfo.twitterUrl',
      labelRegex: /\b(?:twitter|twitter\s*url|x\s*profile|x\s*url)\b/i,
      nameRegex: /(?:twitter|xurl|twitterurl)/i,
      getValue: p => (p.personalInfo as any).twitterUrl || '',
      confidence: 'MEDIUM',
    },

    // 34b. Has Degree / Bachelor's Degree Question (Yes/No)
    {
      targetProperty: 'education.hasDegree',
      labelRegex: /\b(?:(?:do\s*you\s*have|possess|hold)\s*(?:a\s*)?(?:bachelor'?s?|degree|university\s*degree)|completed\s*(?:a\s*)?(?:bachelor|degree)|have\s*(?:a\s*)?bachelor)\b/i,
      nameRegex: /(?:has[-_]?degree|has[-_]?bachelors|completed[-_]?degree)/i,
      getValue: p => p.education.some(e => /bachelor|b\.?\s*(tech|sc|e|a|com|ca)\b/i.test(e.degree) && !!e.graduationYear && Number(e.graduationYear) < new Date().getFullYear()) ? 'Yes' : '',
      confidence: 'HIGH',
    },

    // 35. Education: Degree / Highest Qualification
    {
      targetProperty: 'education.degree',
      labelRegex: /\b(?:highest\s*qualification|qualification|degree|highest\s*degree|education\s*level|highest\s*level\s*of\s*education)\b/i,
      nameRegex: /(?:highest[-_]?degree|highest[-_]?qualification|qualification|ddlqualification|degree)/i,
      getValue: () => highestEdu?.degree || '',
      confidence: 'HIGH',
    },
    // 36. Education: University / Institute
    {
      targetProperty: 'education.university',
      labelRegex: /\b(?:university|institute|college|institution|school\s*name|board)\b/i,
      nameRegex: /(?:university|institute|college|board|txtcollege|txtinstitute)/i,
      getValue: () => highestEdu?.university || highestEdu?.college || '',
      confidence: 'HIGH',
    },
    // 37. Education: Specialization / Branch / Major
    {
      targetProperty: 'education.specialization',
      labelRegex: /\b(?:branch|specialization|stream|major|field\s*of\s*study|discipline)\b/i,
      nameRegex: /(?:branch|specialization|stream|major|ddlbranch|txtspecialization)/i,
      getValue: () => highestEdu?.specialization || '',
      confidence: 'HIGH',
    },
    // 38. Education: Graduation Year
    {
      targetProperty: 'education.graduationYear',
      labelRegex: /\b(?:passing\s*year|year\s*of\s*passing|graduation\s*year|completion\s*year|end\s*year)\b/i,
      nameRegex: /(?:passingyear|gradyear|yearofpassing|yop|txtpassyear|txtgradyear)/i,
      getValue: () => highestEdu?.graduationYear || '',
      confidence: 'HIGH',
    },
    // 39. Education: Start Year
    {
      targetProperty: 'education.startYear',
      labelRegex: /\b(?:start\s*year|admission\s*year|commencement\s*year)\b/i,
      nameRegex: /(?:startyear|admissionyear|commenceyear)/i,
      getValue: () => highestEdu?.startYear || '',
      confidence: 'HIGH',
    },
    // 40. Education: CGPA / Percentage
    {
      targetProperty: 'education.cgpaOrPercentage',
      labelRegex: /\b(?:cgpa|percentage|marks|grade|score|gpa)\b/i,
      nameRegex: /(?:cgpa|percentage|marks|grade|score|txtcgpa|txtpercentage)/i,
      getValue: () => highestEdu?.cgpa || highestEdu?.percentage || '',
      confidence: 'HIGH',
    },
    // 41. Education Type (Full-time / Regular)
    {
      targetProperty: 'education.type',
      labelRegex: /\b(?:education\s*type|course\s*type|study\s*mode)\b/i,
      nameRegex: /(?:educationtype|coursetype|studymode)/i,
      getValue: p => readProfileProperty(p, 'education.type'),
      confidence: 'HIGH',
    },
    // 42. Education Gaps / Backlogs
    {
      targetProperty: 'education.backlogs',
      labelRegex: /\b(?:backlogs?|active\s*backlogs?|number\s*of\s*backlogs?|arrears)\b/i,
      nameRegex: /(?:backlogs?|arrears)/i,
      getValue: p => readProfileProperty(p, 'education.backlogs'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'education.gapInEducation',
      labelRegex: /\b(?:gap\s*in\s*education|education\s*gap|academic\s*gap)\b/i,
      nameRegex: /(?:educationgap|academicgap)/i,
      getValue: p => readProfileProperty(p, 'education.gapInEducation'),
      confidence: 'HIGH',
    },

    // 43. 10th / Secondary Details
    {
      targetProperty: 'education.10th',
      labelRegex: /\b(?:10th|matriculation|ssc|secondary\s*school)\b/i,
      nameRegex: /(?:10th|ssc|matric)/i,
      getValue: () => edu10th?.percentage || edu10th?.cgpa || edu10th?.university || '',
      confidence: 'HIGH',
    },
    // 44. 12th / Senior Secondary Details
    {
      targetProperty: 'education.12th',
      labelRegex: /\b(?:12th|hsc|intermediate|senior\s*secondary|higher\s*secondary)\b/i,
      nameRegex: /(?:12th|hsc|intermediate)/i,
      getValue: () => edu12th?.percentage || edu12th?.cgpa || edu12th?.university || '',
      confidence: 'HIGH',
    },

    // 45. Total Work Experience (Years)
    {
      targetProperty: 'experience.totalYears',
      labelRegex: /\b(?:total\s*experience|years\s*of\s*experience|work\s*experience|total\s*exp|experience\s*in\s*years|^experience$|^exp$)\b/i,
      nameRegex: /(?:totalexperience|totalexp|experienceyears|workexp|txttotalexp|txtexpyears|^experience$|^exp$|ddlexp)/i,
      getValue: p => {
        if (!p.experience.length || p.experience.some(e => e.totalYears == null)) return '';
        const total = p.experience.reduce((acc, curr) => acc + (curr.totalYears || 0), 0);
        return String(total);
      },
      confidence: 'HIGH',
    },
    // 46. Total Work Experience (Months)
    {
      targetProperty: 'experience.totalMonths',
      labelRegex: /\b(?:experience\s*in\s*months|total\s*months|exp\s*months)\b/i,
      nameRegex: /(?:totalmonths|expmonths)/i,
      getValue: p => {
        if (!p.experience.length || p.experience.some(e => e.totalYears == null)) return '';
        const total = p.experience.reduce((acc, curr) => acc + (curr.totalYears || 0), 0);
        return String(total * 12);
      },
      confidence: 'HIGH',
    },
    // 47. Current Company
    {
      targetProperty: 'experience.company',
      labelRegex: /\b(?:current\s*company|current\s*employer|present\s*company|present\s*employer|company\s*name|organization)\b/i,
      nameRegex: /(?:current[-_]?company|present[-_]?company|employer|txtcompany|txtcurrentcompany|txtemployer|current[-_]?employer|company[-_]?name)/i,
      getValue: () => currentExp?.company || '',
      confidence: 'HIGH',
    },
    // 48. Current Designation
    {
      targetProperty: 'experience.title',
      labelRegex: /\b(?:designation|current\s*designation|job\s*title|current\s*role|current\s*position|role)\b/i,
      nameRegex: /(?:designation|job[-_]?title|current[-_]?role|current[-_]?designation|current[-_]?title|txtcurrentdesignation|txtrole)/i,
      getValue: () => currentExp?.title || (currentExp as any)?.jobTitle || (currentExp as any)?.role || '',
      confidence: 'HIGH',
    },
    // 49. Experience Start Date
    {
      targetProperty: 'experience.startDate',
      labelRegex: /\b(?:joining\s*date|start\s*date|employment\s*start)\b/i,
      nameRegex: /(?:joining[-_]?date|start[-_]?date|employment[-_]?start)/i,
      getValue: () => currentExp?.startDate || '',
      confidence: 'HIGH',
    },
    // 50. Reason for Leaving / Change
    {
      targetProperty: 'experience.reasonForLeaving',
      labelRegex: /\b(?:reason\s*for\s*leaving|reason\s*for\s*change|looking\s*for\s*change)\b/i,
      nameRegex: /(?:reason[-_]?for[-_]?leaving|reason[-_]?for[-_]?change)/i,
      getValue: p => readProfileProperty(p, 'experience.reasonForLeaving'),
      confidence: 'HIGH',
    },
    // Internship
    {
      targetProperty: 'internships.0.details',
      labelRegex: /\b(?:internship|intern\s*experience|internship\s*details|intern\s*role)\b/i,
      nameRegex: /(?:internship|intern)/i,
      getValue: p => (p.internships && p.internships[0] ? `${p.internships[0].role} at ${p.internships[0].company}` : ''),
      confidence: 'HIGH',
    },

    // 51. Current CTC / Salary
    {
      targetProperty: 'preferences.currentSalary',
      labelRegex: /\b(?:current\s*ctc|current\s*salary|present\s*ctc|present\s*salary|current\s*compensation|base\s*salary)\b/i,
      nameRegex: /(?:current[-_]?ctc|current[-_]?salary|present[-_]?ctc|txtcurrentctc|current[-_]?compensation)/i,
      getValue: p => p.preferences.currentSalary || '',
      confidence: 'HIGH',
    },
    // 52. Expected CTC / Salary
    {
      targetProperty: 'preferences.expectedSalary',
      labelRegex: /\b(?:expected\s*ctc|expected\s*salary|target\s*salary|desired\s*compensation|desired\s*salary)\b/i,
      nameRegex: /(?:expected[-_]?ctc|expected[-_]?salary|txtexpectedctc|desired[-_]?salary|target[-_]?salary)/i,
      getValue: p => p.preferences.expectedSalary || '',
      confidence: 'HIGH',
    },
    // 53. Notice Period (Days)
    {
      targetProperty: 'preferences.noticePeriodDays',
      labelRegex: /\b(?:notice\s*period|notice\s*days|notice\s*period\s*in\s*days|availability\s*to\s*join)\b/i,
      nameRegex: /(?:notice[-_]?period|notice[-_]?days|notice|txtnoticeperiod|txtnotice)/i,
      getValue: p => p.preferences.noticePeriodDays || '',
      confidence: 'HIGH',
    },
    // 54. Earliest Joining Date
    {
      targetProperty: 'preferences.earliestJoiningDate',
      labelRegex: /\b(?:earliest\s*start\s*date|earliest\s*joining|available\s*from|start\s*date)\b/i,
      nameRegex: /(?:earlieststart|earliestjoining|availablefrom)/i,
      getValue: p => p.preferences.earliestJoiningDate || '',
      confidence: 'HIGH',
    },
    // 55. Preferred Location
    {
      targetProperty: 'preferences.preferredLocation',
      labelRegex: /\b(?:preferred\s*location|preferred\s*city|work\s*location|choice\s*of\s*location|desired\s*location)\b/i,
      nameRegex: /(?:preferredlocation|preferredcity|worklocation)/i,
      getValue: p => p.preferences.preferredLocation || p.personalInfo.city || '',
      confidence: 'HIGH',
    },
    // 56. Relocate
    {
      targetProperty: 'preferences.willingToRelocate',
      labelRegex: /\b(?:relocate|willingness\s*to\s*relocate|ready\s*to\s*relocate|open\s*to\s*relocate)\b/i,
      nameRegex: /(?:relocate|willingtorelocate)/i,
      getValue: p => (p.preferences.willingToRelocate === 'yes' ? 'Yes' : p.preferences.willingToRelocate === 'no' ? 'No' : ''),
      confidence: 'HIGH',
    },
    // 57. Travel
    {
      targetProperty: 'preferences.willingToTravel',
      labelRegex: /\b(?:travel|willingness\s*to\s*travel|ready\s*to\s*travel)\b/i,
      nameRegex: /(?:willingtotravel|travel)/i,
      getValue: p => (p.preferences.willingToTravel === 'yes' ? 'Yes' : (p.preferences.willingToTravel === 'no' ? 'No' : '')),
      confidence: 'HIGH',
    },
    // 58. Workplace Preference
    {
      targetProperty: 'preferences.workplaceType',
      labelRegex: /\b(?:workplace\s*type|remote\s*or\s*office|work\s*mode|work\s*arrangement)\b/i,
      nameRegex: /(?:workplacetype|workmode|workarrangement)/i,
      getValue: p => p.preferences.workplaceType || '',
      confidence: 'HIGH',
    },
    // 59. Shift Preference
    {
      targetProperty: 'preferences.shiftPreference',
      labelRegex: /\b(?:shift\s*preference|work\s*shift|comfortable\s*with\s*shifts|rotational\s*shift)\b/i,
      nameRegex: /(?:shiftpreference|workshift|rotationalshift)/i,
      getValue: p => p.preferences.shiftPreference || '',
      confidence: 'HIGH',
    },
    // 60. Employment Type Desired
    {
      targetProperty: 'preferences.employmentType',
      labelRegex: /\b(?:employment\s*type|job\s*type|desired\s*job\s*type)\b/i,
      nameRegex: /(?:employmenttype|jobtype)/i,
      getValue: p => readProfileProperty(p, 'preferences.employmentType'),
      confidence: 'HIGH',
    },
    // 61. Preferred Function / Category
    {
      targetProperty: 'preferences.preferredJobCategory',
      labelRegex: /\b(?:job\s*category|preferred\s*function|domain|area\s*of\s*interest)\b/i,
      nameRegex: /(?:jobcategory|function)/i,
      getValue: p => p.preferences.preferredJobCategory || '',
      confidence: 'HIGH',
    },

    // 62. Technical Skills
    {
      targetProperty: 'skills.all',
      labelRegex: /\b(?:key\s*skills|technical\s*skills|skills|technologies|primary\s*skills|core\s*skills)\b/i,
      nameRegex: /(?:skills|technicalskills|keyskills)/i,
      getValue: p => {
        const allSkills = [
          ...(p.skills.languages || []),
          ...(p.skills.frameworks || []),
          ...(p.skills.databases || []),
          ...(p.skills.cloud || []),
          ...(p.skills.tools || []),
        ];
        return allSkills.length > 0 ? allSkills.join(', ') : '';
      },
      confidence: 'HIGH',
    },
    // 63. Languages Known
    {
      targetProperty: 'skills.languagesKnown',
      labelRegex: /\b(?:languages\s*known|languages\s*spoken|spoken\s*languages)\b/i,
      nameRegex: /(?:languagesknown|spokenlanguages)/i,
      getValue: p => readProfileProperty(p, 'skills.languagesKnown'),
      confidence: 'HIGH',
    },
    // 64. English Proficiency
    {
      targetProperty: 'skills.englishProficiency',
      labelRegex: /\b(?:english\s*proficiency|english\s*level|proficiency\s*in\s*english)\b/i,
      nameRegex: /(?:englishproficiency|englishlevel)/i,
      getValue: p => readProfileProperty(p, 'skills.englishProficiency'),
      confidence: 'HIGH',
    },

    // 65. Work Authorization & Sponsorship
    {
      targetProperty: 'preferences.workAuthorization',
      labelRegex: /\b(?:legally\s*authorized|authorized\s*to\s*work|work\s*authorization|eligible\s*to\s*work|right\s*to\s*work|work\s*auth|^auth$)\b/i,
      nameRegex: /(?:authorized[-_]?to[-_]?work|work[-_]?authorization|eligible[-_]?work|work[-_]?auth|ddlauth|^auth$)/i,
      getValue: p => readProfileProperty(p, 'preferences.workAuthorization'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.requireSponsorship',
      labelRegex: /\b(?:(?:require|need|will\s*require|will\s*need)\s*(?:visa\s*|employer\s*|company\s*)?sponsorship|sponsorship\s*(?:now\s*or\s*in\s*the\s*future|for\s*employment|to\s*work)|visa\s*sponsorship)\b/i,
      nameRegex: /(?:require[-_]?sponsorship|visa[-_]?sponsorship|need[-_]?sponsorship|sponsorship[-_]?required)/i,
      getValue: p => readProfileProperty(p, 'preferences.requireSponsorship'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.availableFullTime',
      labelRegex: /\b(?:available\s*(?:to\s*work\s*)?full-?time|willing\s*to\s*work\s*full-?time|can\s*you\s*work\s*full-?time)\b/i,
      nameRegex: /(?:available[-_]?full[-_]?time|can[-_]?work[-_]?full[-_]?time|full[-_]?time[-_]?available)/i,
      getValue: p => readProfileProperty(p, 'preferences.availableFullTime'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.visaStatus',
      labelRegex: /\b(?:visa\s*status|work\s*permit\s*type|citizenship\s*status)\b/i,
      nameRegex: /(?:visa[-_]?status|work[-_]?permit|citizenship[-_]?status)/i,
      getValue: p => readProfileProperty(p, 'preferences.visaStatus'),
      confidence: 'HIGH',
    },

    // 66. Equal Opportunity & Demographics (EEOC)
    {
      targetProperty: 'preferences.race',
      labelRegex: /\b(?:race|ethnicity|demographics?)\b/i,
      nameRegex: /(?:race|ethnicity|eeoc)/i,
      getValue: p => readProfileProperty(p, 'preferences.race'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.veteranStatus',
      labelRegex: /\b(?:veteran\s*status|protected\s*veteran|military\s*service)\b/i,
      nameRegex: /(?:veteranstatus|protectedveteran|veteran)/i,
      getValue: p => readProfileProperty(p, 'preferences.veteranStatus'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.disabilityStatus',
      labelRegex: /\b(?:disability\s*status|have\s*a\s*disability|individual\s*with\s*disability)\b/i,
      nameRegex: /(?:disabilitystatus|disability)/i,
      getValue: p => readProfileProperty(p, 'preferences.disabilityStatus'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.sexualOrientation',
      labelRegex: /\b(?:sexual\s*orientation|lgbtq)\b/i,
      nameRegex: /(?:sexualorientation|lgbtq)/i,
      getValue: p => readProfileProperty(p, 'preferences.sexualOrientation'),
      confidence: 'HIGH',
    },

    // 67. Standard Verification & Background Questions
    {
      targetProperty: 'preferences.criminalHistory',
      labelRegex: /\b(?:convicted\s*of\s*a\s*felony|criminal\s*record|conviction\s*history|felony)\b/i,
      nameRegex: /(?:criminalrecord|felonyconviction|criminalhistory)/i,
      getValue: p => readProfileProperty(p, 'preferences.criminalHistory'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.relativesWorking',
      labelRegex: /\b(?:relatives\s*working|friends\s*or\s*relatives\s*employed|conflict\s*of\s*interest)\b/i,
      nameRegex: /(?:relativesemployed|conflictofinterest)/i,
      getValue: p => readProfileProperty(p, 'preferences.relativesWorking'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.formerEmployee',
      labelRegex: /\b(?:previously\s*employed|worked\s*for\s*(?:us|this\s*company)|former\s*employee)\b/i,
      nameRegex: /(?:previouslyemployed|formeremployee)/i,
      getValue: p => readProfileProperty(p, 'preferences.formerEmployee'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.driversLicense',
      labelRegex: /\b(?:driver'?s?\s*license|valid\s*driver'?s?\s*license)\b/i,
      nameRegex: /(?:driverslicense|validlicense)/i,
      getValue: p => readProfileProperty(p, 'preferences.driversLicense'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.securityClearance',
      labelRegex: /\b(?:security\s*clearance|active\s*clearance)\b/i,
      nameRegex: /(?:securityclearance|clearance)/i,
      getValue: p => readProfileProperty(p, 'preferences.securityClearance'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.nonCompete',
      labelRegex: /\b(?:non-?compete|restrictive\s*covenant)\b/i,
      nameRegex: /(?:noncompete|restrictivecovenant)/i,
      getValue: p => readProfileProperty(p, 'preferences.nonCompete'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.backgroundCheck',
      labelRegex: /\b(?:background\s*check|undergo\s*background)\b/i,
      nameRegex: /(?:backgroundcheck)/i,
      getValue: p => readProfileProperty(p, 'preferences.backgroundCheck'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.drugScreening',
      labelRegex: /\b(?:drug\s*screening|drug\s*test)\b/i,
      nameRegex: /(?:drugscreening|drugtest)/i,
      getValue: p => readProfileProperty(p, 'preferences.drugScreening'),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'preferences.referralSource',
      labelRegex: /\b(?:how\s*did\s*you\s*hear|referral\s*source|application\s*source|source)\b/i,
      nameRegex: /(?:referralsource|applicationsource|howdidyouhear)/i,
      getValue: p => readProfileProperty(p, 'preferences.referralSource'),
      confidence: 'HIGH',
    },

    // 68. Common Long-form Recruitment Questions
    {
      targetProperty: 'commonQuestions.aboutYourself',
      labelRegex: /\b(?:tell\s*us\s*about\s*yourself|about\s*yourself|brief\s*summary|profile\s*summary|cover\s*letter|bio)\b/i,
      nameRegex: /(?:aboutyourself|summary|profilesummary|coverletter|bio)/i,
      getValue: p => p.commonQuestions.aboutYourself || '',
      confidence: 'HIGH',
    },
    {
      targetProperty: 'commonQuestions.whyJoinCompany',
      labelRegex: /\b(?:why\s*join|why\s*do\s*you\s*want\s*to\s*join|why\s*jio|why\s*this\s*company|why\s*work\s*here)\b/i,
      nameRegex: /(?:whyjoin|whycompany|whyjio)/i,
      getValue: p => p.commonQuestions.whyJoinCompany || '',
      confidence: 'HIGH',
    },
    {
      targetProperty: 'commonQuestions.whyInterestedInRole',
      labelRegex: /\b(?:why\s*interested\s*in\s*role|why\s*this\s*role|interest\s*in\s*role)\b/i,
      nameRegex: /(?:whyrole|interestinrole)/i,
      getValue: p => p.commonQuestions.whyInterestedInRole || '',
      confidence: 'HIGH',
    },
    {
      targetProperty: 'commonQuestions.strengths',
      labelRegex: /\b(?:strengths|key\s*strengths|what\s*are\s*your\s*strengths)\b/i,
      nameRegex: /(?:strengths)/i,
      getValue: p => p.commonQuestions.strengths || '',
      confidence: 'HIGH',
    },
    {
      targetProperty: 'commonQuestions.careerGoals',
      labelRegex: /\b(?:career\s*goals|goals|where\s*do\s*you\s*see\s*yourself)\b/i,
      nameRegex: /(?:careergoals|goals)/i,
      getValue: p => p.commonQuestions.careerGoals || '',
      confidence: 'HIGH',
    },
    {
      targetProperty: 'commonQuestions.mostImportantProject',
      labelRegex: /\b(?:important\s*project|key\s*project|major\s*project|describe\s*your\s*project|project\s*details)\b/i,
      nameRegex: /(?:keyproject|majorproject|projectdescription)/i,
      getValue: p => p.commonQuestions.mostImportantProject || (p.projects[0] ? `${p.projects[0].name}: ${p.projects[0].description}` : ''),
      confidence: 'HIGH',
    },
    {
      targetProperty: 'commonQuestions.problemSolved',
      labelRegex: /\b(?:problem\s*solved|challenge\s*faced|difficult\s*situation|problem\s*you\s*solved)\b/i,
      nameRegex: /(?:problemsolved|challenge)/i,
      getValue: p => p.commonQuestions.problemSolved || '',
      confidence: 'HIGH',
    },
    {
      targetProperty: 'commonQuestions.whatMakesYouSuitable',
      labelRegex: /\b(?:why\s*should\s*we\s*hire\s*you|suitable\s*for\s*this\s*position|why\s*hire\s*you|suitability)\b/i,
      nameRegex: /(?:whyyourself|whyshouldwehireyou|suitability)/i,
      getValue: p => p.commonQuestions.whatMakesYouSuitable || '',
      confidence: 'HIGH',
    },
  ];

  const mappings: FieldMapping[] = [];

  for (const field of detectedFields) {
    // Sensitive / consent field safety guard
    if (field.isSensitive) {
      mappings.push({
        fieldId: field.id,
        selector: field.selector,
        fieldName: field.name,
        fieldLabel: field.label,
        fieldType: field.type,
        mappedProperty: 'NONE (Sensitive)',
        mappedValue: null,
        confidence: 'LOW',
        reason: 'Sensitive security or legal consent field — AutoFillBot strictly avoids autofilling this.',
        status: 'skipped',
      });
      continue;
    }

    let matchedRule: MatchRule | null = null;

    const autocomplete = (field.autocomplete || '').split(/\s+/).at(-1) || '';
    const autocompleteProperties: Record<string, string> = { 'given-name': 'personalInfo.firstName', 'family-name': 'personalInfo.lastName', name: 'personalInfo.fullName', email: 'personalInfo.email', tel: 'personalInfo.phone', 'address-line1': 'personalInfo.address', 'address-level2': 'personalInfo.city', 'address-level1': 'personalInfo.state', 'postal-code': 'personalInfo.pincode', 'country-name': 'personalInfo.country' };
    matchedRule = rules.find(r => r.targetProperty === autocompleteProperties[autocomplete]) || null;
    // 1. Try matching by Label
    if (!matchedRule && field.label && field.label !== 'Unlabeled Field') {
      matchedRule = rules.find(r => r.labelRegex.test(field.label || '')) || null;
    }

    // 2. Try matching by Name / ID if no label match
    if (!matchedRule && (field.name || field.id)) {
      matchedRule = rules.find(r => r.nameRegex.test(field.name || '') || r.nameRegex.test(field.id || '')) || null;
    }

    // 3. Try matching by Placeholder
    if (!matchedRule && field.placeholder) {
      matchedRule = rules.find(r => r.labelRegex.test(field.placeholder || '')) || null;
    }

    // Do not map candidate personalInfo to third-party contact fields (e.g. Manager Email, Emergency Phone)
    if (
      matchedRule &&
      matchedRule.targetProperty.startsWith('personalInfo.') &&
      matchedRule.targetProperty !== 'personalInfo.fatherName' &&
      matchedRule.targetProperty !== 'personalInfo.motherName' &&
      /\b(?:manager|supervisor|emergency|reference|referee|recruiter|spouse|guardian)\b/i.test(
        `${field.label || ''} ${field.name || ''} ${field.placeholder || ''} ${field.ariaLabel || ''}`
      )
    ) {
      matchedRule = null;
    }

    // Custom answers require the same question; token overlap can invert yes/no intent.
    const normalizeQuestion = (text: string) =>
      (text || '')
        .toLowerCase()
        .replace(/\((?:required|optional)\)/gi, ' ')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    const candidateLabels = [
      field.label && field.label !== 'Unlabeled Field' ? field.label : '',
      field.ariaLabel || '',
      field.placeholder || '',
      field.name || '',
    ]
      .map(normalizeQuestion)
      .filter(Boolean);
    const explicitAnswer = Object.entries(profile.commonQuestions?.customAnswers || {}).find(
      ([key, val]) =>
        typeof val === 'string' &&
        val.trim().length > 0 &&
        candidateLabels.includes(normalizeQuestion(key))
    );
    if (explicitAnswer) matchedRule = {
      targetProperty: 'commonQuestions.customAnswers.' + explicitAnswer[0], labelRegex: /.*/, nameRegex: /.*/,
      getValue: () => explicitAnswer[1], confidence: 'HIGH',
    };

    // 5. Dynamic Fallbacks for Projects / Certifications
    if (!matchedRule) {
      const fieldText = (field.label + ' ' + field.name + ' ' + (field.placeholder || '')).toLowerCase();
      if (fieldText.includes('project') && fieldText.includes('name') && profile.projects?.[0]?.name) {
        matchedRule = {
          targetProperty: 'projects.0.name',
          labelRegex: /project.*name/i,
          nameRegex: /project.*name/i,
          getValue: () => profile.projects[0].name,
          confidence: 'HIGH',
        };
      } else if (fieldText.includes('project') && (fieldText.includes('link') || fieldText.includes('url')) && profile.projects?.[0]?.githubUrl) {
        matchedRule = {
          targetProperty: 'projects.0.githubUrl',
          labelRegex: /project.*(?:url|link)/i,
          nameRegex: /project.*(?:url|link)/i,
          getValue: () => profile.projects[0].githubUrl || profile.projects[0].liveUrl || '',
          confidence: 'HIGH',
        };
      } else if (fieldText.includes('certificat') && profile.certifications?.[0]?.name) {
        matchedRule = {
          targetProperty: 'certifications.0.name',
          labelRegex: /certificat/i,
          nameRegex: /certificat/i,
          getValue: () => profile.certifications[0].name,
          confidence: 'HIGH',
        };
      }
    }

    // 6. Intelligent Universal Knowledge Base Fallback
    // When no hardcoded regex matched, inspect question intent using profile data
    if (!matchedRule) {
      const text = (field.label + ' ' + field.name).toLowerCase();

      // Skills fallback
      if (/\b(?:skill|technology|tech\s*stack|programming|languages?)\b/i.test(text)) {
        const skillsList = [...profile.skills.languages, ...profile.skills.frameworks, ...profile.skills.tools];
        if (skillsList.length > 0) {
          matchedRule = {
            targetProperty: 'skills.all',
            labelRegex: /skill/i,
            nameRegex: /skill/i,
            getValue: () => skillsList.join(', '),
            confidence: 'MEDIUM',
          };
        }
      }
      // Project description fallback
      else if (/\bproject\b/i.test(text) && profile.projects[0]) {
        matchedRule = {
          targetProperty: 'projects.0.description',
          labelRegex: /project/i,
          nameRegex: /project/i,
          getValue: () => `${profile.projects[0].name}: ${profile.projects[0].description}`,
          confidence: 'MEDIUM',
        };
      }
      // Experience / Work history fallback
      else if (/\b(?:experience|responsibilities|work\s*history|job\s*duties)\b/i.test(text) && !/\bintern/i.test(text) && currentExp) {
        matchedRule = {
          targetProperty: 'experience.responsibilities',
          labelRegex: /experience/i,
          nameRegex: /experience/i,
          getValue: () => currentExp.responsibilities || `${currentExp.title} at ${currentExp.company}`,
          confidence: 'MEDIUM',
        };
      }
      // Salary / Compensation fallback
      else if (/\b(?:salary|ctc|package|compensation|remuneration)\b/i.test(text) && profile.preferences.expectedSalary) {
        matchedRule = {
          targetProperty: 'preferences.expectedSalary',
          labelRegex: /salary/i,
          nameRegex: /salary/i,
          getValue: () => profile.preferences.expectedSalary,
          confidence: 'MEDIUM',
        };
      }
      // Notice period / Availability fallback
      else if (/\b(?:notice|joining|available|start\s*date)\b/i.test(text)) {
        matchedRule = {
          targetProperty: 'preferences.noticePeriodDays',
          labelRegex: /notice/i,
          nameRegex: /notice/i,
          getValue: () => profile.preferences.noticePeriodDays || '',
          confidence: 'MEDIUM',
        };
      }
      // Internship fallback
      else if (/\binternship\b/i.test(text) && profile.internships?.[0]) {
        matchedRule = {
          targetProperty: 'internships.0.role',
          labelRegex: /internship/i,
          nameRegex: /internship/i,
          getValue: () => `${profile.internships[0].role} at ${profile.internships[0].company}`,
          confidence: 'MEDIUM',
        };
      }
      // University / College fallback
      else if (/\b(?:university|college|school|institution)\b/i.test(text) && (highestEdu?.university || highestEdu?.college)) {
        matchedRule = {
          targetProperty: 'education.university',
          labelRegex: /university/i,
          nameRegex: /university/i,
          getValue: () => highestEdu?.university || highestEdu?.college || '',
          confidence: 'MEDIUM',
        };
      }
      // Degree / Specialization fallback
      else if (/\b(?:degree|qualification|major|field\s*of\s*study|specialization)\b/i.test(text) && highestEdu?.degree) {
        matchedRule = {
          targetProperty: 'education.degree',
          labelRegex: /degree/i,
          nameRegex: /degree/i,
          getValue: () => highestEdu?.specialization ? `${highestEdu.degree} in ${highestEdu.specialization}` : highestEdu.degree,
          confidence: 'MEDIUM',
        };
      }
      // Location / City fallback
      else if (/\b(?:city|location|town)\b/i.test(text) && profile.personalInfo.city) {
        matchedRule = {
          targetProperty: 'personalInfo.city',
          labelRegex: /location/i,
          nameRegex: /location/i,
          getValue: () => profile.personalInfo.city,
          confidence: 'MEDIUM',
        };
      }
      // Website / Portfolio / Link fallback
      else if (/\b(?:portfolio|website|link|url)\b/i.test(text) && (profile.personalInfo.portfolioUrl || profile.personalInfo.linkedinUrl)) {
        matchedRule = {
          targetProperty: 'personalInfo.portfolioUrl',
          labelRegex: /url/i,
          nameRegex: /url/i,
          getValue: () => profile.personalInfo.portfolioUrl || profile.personalInfo.linkedinUrl || '',
          confidence: 'MEDIUM',
        };
      }
    }

    if (matchedRule) {
      const val = matchedRule.getValue(profile);
      const hasValue = val !== undefined && val !== null && String(val).trim().length > 0;

      mappings.push({
        fieldId: field.id,
        selector: field.selector,
        fieldName: field.name,
        fieldLabel: field.label,
        fieldType: field.type,
        mappedProperty: matchedRule.targetProperty,
        mappedValue: hasValue ? val : '',
        confidence: hasValue ? matchedRule.confidence : 'LOW',
        reason: hasValue
          ? `Matched "${field.label || field.name}" to CandidateProfile.${matchedRule.targetProperty}`
          : `Matched field to ${matchedRule.targetProperty}, but no value is saved in your Candidate Profile.`,
        status: hasValue ? 'pending' : 'unresolved',
      });
    } else {
      mappings.push({
        fieldId: field.id,
        selector: field.selector,
        fieldName: field.name,
        fieldLabel: field.label,
        fieldType: field.type,
        mappedProperty: 'NONE',
        mappedValue: null,
        confidence: 'LOW',
        reason: 'No confident profile match found for this field.',
        status: 'unresolved',
      });
    }
  }

  return mappings.map(mapping => ({ ...mapping, expectedLabel: mapping.fieldLabel }));
}
