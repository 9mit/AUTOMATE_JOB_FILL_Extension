import type { CandidateProfile, ReviewItem } from '../../types';

export interface ReviewSection {
  title: string;
  items: ReviewItem[];
}

export interface ReviewReport {
  sections: ReviewSection[];
  totalFields: number;
  completedFields: number;
  missingRequiredCount: number;
  unverifiedCount: number;
  conflictsCount: number;
  canSubmit: boolean;
  isEmptyProfile?: boolean;
}

export interface ReviewReportOptions {
  clearIfEmpty?: boolean;
}

export function toSafeString(val: any): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) return val.map(toSafeString).join('\n');
  return String(val);
}

/**
 * Detects whether a CandidateProfile is clean, freshly reset, or unpopulated.
 * Returns true if candidate has not provided any substantive credentials yet.
 */
export function isProfileEmpty(profile?: CandidateProfile | null): boolean {
  if (!profile) return true;
  const p = profile.personalInfo;
  const hasName = Boolean(p?.fullName && p.fullName.trim().length > 0);
  const hasEmail = Boolean(p?.email && p.email.trim().length > 0);
  const hasPhone = Boolean(p?.phone && p.phone.trim().length > 0);
  const hasCity = Boolean(p?.city && p.city.trim().length > 0);
  const hasState = Boolean(p?.state && p.state.trim().length > 0);
  const hasResume = Boolean(profile.resumeFileName);
  const hasEducation = Boolean(profile.education && profile.education.length > 0);
  const hasExperience = Boolean(profile.experience && profile.experience.length > 0);
  const hasInternships = Boolean(profile.internships && profile.internships.length > 0);
  const hasProjects = Boolean(profile.projects && profile.projects.length > 0);
  const allSkills = [
    ...(profile.skills?.languages || []),
    ...(profile.skills?.frameworks || []),
    ...(profile.skills?.libraries || []),
    ...(profile.skills?.databases || []),
    ...(profile.skills?.cloud || []),
    ...(profile.skills?.tools || []),
  ];
  const hasSkills = allSkills.length > 0;
  const hasCertifications = Boolean(profile.certifications && profile.certifications.length > 0);
  const hasCommonQuestions = Boolean(
    (profile.commonQuestions?.aboutYourself && profile.commonQuestions.aboutYourself.trim().length > 0) ||
    (profile.commonQuestions?.whyJoinCompany && profile.commonQuestions.whyJoinCompany.trim().length > 0) ||
    (profile.commonQuestions?.whyInterestedInRole && profile.commonQuestions.whyInterestedInRole.trim().length > 0) ||
    (profile.commonQuestions?.strengths && profile.commonQuestions.strengths.trim().length > 0) ||
    (profile.commonQuestions?.careerGoals && profile.commonQuestions.careerGoals.trim().length > 0) ||
    (profile.commonQuestions?.mostImportantProject && profile.commonQuestions.mostImportantProject.trim().length > 0) ||
    (profile.commonQuestions?.problemSolved && profile.commonQuestions.problemSolved.trim().length > 0) ||
    (profile.commonQuestions?.whatMakesYouSuitable && profile.commonQuestions.whatMakesYouSuitable.trim().length > 0)
  );

  return (
    !hasName &&
    !hasEmail &&
    !hasPhone &&
    !hasCity &&
    !hasState &&
    !hasResume &&
    !hasEducation &&
    !hasExperience &&
    !hasInternships &&
    !hasProjects &&
    !hasSkills &&
    !hasCertifications &&
    !hasCommonQuestions
  );
}

export function generateReviewReport(
  profile: CandidateProfile,
  options?: ReviewReportOptions
): ReviewReport {
  const empty = isProfileEmpty(profile);

  if (options?.clearIfEmpty && empty) {
    return {
      sections: [],
      totalFields: 0,
      completedFields: 0,
      missingRequiredCount: 0,
      unverifiedCount: 0,
      conflictsCount: 0,
      canSubmit: false,
      isEmptyProfile: true,
    };
  }

  const sections: ReviewSection[] = [];
  let total = 0;
  let completed = 0;
  let missingRequired = 0;
  let unverified = 0;
  let conflicts = 0;

  // 1. Personal Details
  const p = profile.personalInfo;
  const isEmailValid = Boolean(p.email && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(p.email));
  const isPhoneValid = Boolean(p.phone && p.phone.replace(/\D/g, '').length >= 10);

  const personalItems: ReviewItem[] = [
    {
      section: 'Personal Details',
      fieldName: 'fullName',
      label: 'Full Name',
      value: p.fullName || '',
      source: profile.resumeFileName ? 'resume' : 'profile',
      isVerified: Boolean(p.fullName && p.fullName.trim().length > 2),
      isRequired: true,
      warning: !p.fullName ? 'Full Name is required for job applications.' : undefined,
    },
    {
      section: 'Personal Details',
      fieldName: 'email',
      label: 'Email Address',
      value: p.email || '',
      source: profile.resumeFileName ? 'resume' : 'profile',
      isVerified: isEmailValid,
      isRequired: true,
      hasConflict: Boolean(p.email && !isEmailValid),
      warning: !p.email
        ? 'Valid email address is mandatory.'
        : (!isEmailValid ? 'Email format appears invalid.' : undefined),
    },
    {
      section: 'Personal Details',
      fieldName: 'phone',
      label: 'Phone / Mobile',
      value: p.phone || '',
      source: profile.resumeFileName ? 'resume' : 'profile',
      isVerified: isPhoneValid,
      isRequired: true,
      hasConflict: Boolean(p.phone && !isPhoneValid),
      warning: !p.phone
        ? 'Phone number is mandatory.'
        : (!isPhoneValid ? 'Phone number must contain at least 10 digits.' : undefined),
    },
    {
      section: 'Personal Details',
      fieldName: 'city',
      label: 'Current City',
      value: p.city || '',
      source: 'profile',
      isVerified: Boolean(p.city),
      isRequired: true,
      warning: !p.city ? 'City of residence is required.' : undefined,
    },
    {
      section: 'Personal Details',
      fieldName: 'state',
      label: 'State',
      value: p.state || '',
      source: 'profile',
      isVerified: Boolean(p.state),
      isRequired: true,
    },
    {
      section: 'Personal Details',
      fieldName: 'country',
      label: 'Country',
      value: p.country || '',
      source: 'profile',
      isVerified: Boolean(p.country && p.country.trim().length > 0),
      isRequired: true,
      warning: !p.country ? 'Country of residence is required.' : undefined,
    },
    {
      section: 'Personal Details',
      fieldName: 'linkedinUrl',
      label: 'LinkedIn Profile',
      value: p.linkedinUrl || '',
      source: profile.resumeFileName ? 'resume' : 'profile',
      isVerified: Boolean(p.linkedinUrl),
      isRequired: false,
    },
    {
      section: 'Personal Details',
      fieldName: 'githubUrl',
      label: 'GitHub Profile',
      value: p.githubUrl || '',
      source: profile.resumeFileName ? 'resume' : 'profile',
      isVerified: Boolean(p.githubUrl),
      isRequired: false,
    },
  ];
  sections.push({ title: 'Personal Details', items: personalItems });

  // 2. Education Background
  const eduItems: ReviewItem[] = [];
  const highestEdu = profile.education.find(e => e.isHighest) || profile.education[0];
  if (highestEdu) {
    const startYr = parseInt(highestEdu.startYear || '0', 10);
    const gradYr = parseInt(highestEdu.graduationYear || '0', 10);
    const yearConflict = startYr > 0 && gradYr > 0 && startYr > gradYr;
    const cgpaNum = parseFloat(highestEdu.cgpa || '0');
    const pctNum = parseFloat(highestEdu.percentage || '0');
    const scoreConflict = cgpaNum > 10 || pctNum > 100;

    eduItems.push(
      {
        section: 'Education',
        fieldName: 'highestDegree',
        label: 'Highest Degree',
        value: highestEdu.degree,
        source: 'resume',
        isVerified: Boolean(highestEdu.degree),
        isRequired: true,
      },
      {
        section: 'Education',
        fieldName: 'university',
        label: 'University / Board',
        value: highestEdu.university,
        source: 'resume',
        isVerified: Boolean(highestEdu.university && !highestEdu.university.includes('to be verified')),
        isRequired: true,
        warning: !highestEdu.university || highestEdu.university.includes('to be verified')
          ? 'Please verify university name.'
          : undefined,
      },
      {
        section: 'Education',
        fieldName: 'specialization',
        label: 'Branch / Specialization',
        value: highestEdu.specialization,
        source: 'resume',
        isVerified: Boolean(highestEdu.specialization),
        isRequired: true,
      },
      {
        section: 'Education',
        fieldName: 'graduationYear',
        label: 'Graduation Year',
        value: highestEdu.graduationYear,
        source: 'resume',
        isVerified: Boolean(highestEdu.graduationYear),
        isRequired: true,
        hasConflict: yearConflict,
        warning: !highestEdu.graduationYear
          ? 'Graduation year is required.'
          : (yearConflict ? 'Graduation year cannot be earlier than start year.' : undefined),
      },
      {
        section: 'Education',
        fieldName: 'score',
        label: 'CGPA or Percentage',
        value: highestEdu.cgpa ? `CGPA: ${highestEdu.cgpa}` : (highestEdu.percentage ? `${highestEdu.percentage}%` : ''),
        source: 'resume',
        isVerified: Boolean(highestEdu.cgpa || highestEdu.percentage),
        isRequired: false,
        hasConflict: scoreConflict,
        warning: scoreConflict ? 'Score exceeds maximum possible scale (CGPA > 10 or Percentage > 100).' : undefined,
      }
    );
  } else {
    eduItems.push({
      section: 'Education',
      fieldName: 'highestDegree',
      label: 'Highest Degree',
      value: '',
      source: 'profile',
      isVerified: false,
      isRequired: true,
      warning: 'No education details found in profile. Please add highest degree.',
    });
  }
  sections.push({ title: 'Education', items: eduItems });

  // 3. Professional Experience & Internships
  const expItems: ReviewItem[] = [];
  if (profile.experience.length > 0) {
    profile.experience.forEach((exp, i) => {
      const startYr = parseInt(exp.startDate || '0', 10);
      const endYr = exp.endDate === 'Present' ? 9999 : parseInt(exp.endDate || '0', 10);
      const dateConflict = startYr > 0 && endYr > 0 && endYr !== 9999 && startYr > endYr;

      const roleTitle = exp.title || (exp as any).jobTitle || (exp as any).role || '';
      expItems.push({
        section: 'Experience',
        fieldName: `company_${i}`,
        label: `${exp.isCurrent ? 'Current' : 'Previous'} Company`,
        value: `${exp.company} — ${roleTitle} (${exp.startDate} - ${exp.endDate})`,
        source: 'resume',
        isVerified: Boolean(exp.company && roleTitle),
        isRequired: false,
        hasConflict: dateConflict,
        warning: dateConflict ? 'Employment start date is after end date.' : undefined,
      });

      if (exp.responsibilities) {
        expItems.push({
          section: 'Experience',
          fieldName: `responsibilities_${i}`,
          label: `${exp.company} Responsibilities`,
          value: toSafeString(exp.responsibilities),
          source: 'resume',
          isVerified: true,
          isRequired: false,
        });
      }
    });
  } else {
    expItems.push({
      section: 'Experience',
      fieldName: 'experienceStatus',
      label: 'Experience',
      value: profile.personalInfo.fullName ? 'Entry Level / First Job' : '',
      source: 'profile',
      isVerified: Boolean(profile.personalInfo.fullName),
      isRequired: false,
    });
  }
  sections.push({ title: 'Work Experience', items: expItems });

  // 4. Projects and Technical Skills (Module E requirement)
  const projSkillsItems: ReviewItem[] = [];
  if (profile.projects.length > 0) {
    profile.projects.forEach((proj, idx) => {
      projSkillsItems.push({
        section: 'Projects & Skills',
        fieldName: `project_${idx}`,
        label: `Project: ${proj.name}`,
        value: `${proj.description || ''}${proj.githubUrl ? ` [Repo: ${proj.githubUrl}]` : ''}`,
        source: 'resume',
        isVerified: Boolean(proj.name),
        isRequired: false,
      });
    });
  }

  const allSkills = [
    ...profile.skills.languages,
    ...profile.skills.frameworks,
    ...profile.skills.databases,
    ...profile.skills.cloud,
    ...profile.skills.tools,
  ];
  projSkillsItems.push({
    section: 'Projects & Skills',
    fieldName: 'technicalSkills',
    label: 'Technical Skills',
    value: allSkills.length > 0 ? allSkills.join(', ') : '',
    source: 'profile',
    isVerified: allSkills.length > 0,
    isRequired: false,
    warning: allSkills.length === 0 ? 'No skills added.' : undefined,
  });

  if (profile.certifications.length > 0) {
    profile.certifications.forEach((cert, cIdx) => {
      projSkillsItems.push({
        section: 'Projects & Skills',
        fieldName: `cert_${cIdx}`,
        label: `Certification: ${cert.name}`,
        value: `${cert.issuer}${cert.date ? ` (${cert.date})` : ''}`,
        source: 'resume',
        isVerified: Boolean(cert.name),
        isRequired: false,
      });
    });
  }
  sections.push({ title: 'Projects and Technical Skills', items: projSkillsItems });

  // 5. Job Preferences & Availability
  const pref = profile.preferences;
  const relocationConflict =
    pref.willingToRelocate === 'no' &&
    Boolean(pref.preferredLocation) &&
    Boolean(p.city) &&
    pref.preferredLocation.toLowerCase() !== p.city.toLowerCase();

  const prefItems: ReviewItem[] = [
    {
      section: 'Preferences',
      fieldName: 'preferredLocation',
      label: 'Preferred Location',
      value: pref.preferredLocation || p.city,
      source: 'profile',
      isVerified: Boolean(pref.preferredLocation || p.city),
      isRequired: true,
      hasConflict: relocationConflict,
      warning: relocationConflict
        ? `Preferred location (${pref.preferredLocation}) differs from current city (${p.city}) while marked unwilling to relocate.`
        : undefined,
    },
    {
      section: 'Preferences',
      fieldName: 'willingToRelocate',
      label: 'Willing to Relocate',
      value: pref.willingToRelocate ? (pref.willingToRelocate === 'yes' ? 'Yes' : 'No') : '',
      source: 'profile',
      isVerified: Boolean(pref.willingToRelocate && profile.personalInfo.fullName),
      isRequired: true,
    },
    {
      section: 'Preferences',
      fieldName: 'expectedSalary',
      label: 'Expected Salary',
      value: pref.expectedSalary || '',
      source: 'profile',
      isVerified: Boolean(pref.expectedSalary),
      isRequired: false,
      warning: !pref.expectedSalary ? 'Not specified. You may be asked on the job form.' : undefined,
    },
    {
      section: 'Preferences',
      fieldName: 'noticePeriodDays',
      label: 'Notice Period',
      value: pref.noticePeriodDays ? `${pref.noticePeriodDays} Days` : '',
      source: 'profile',
      isVerified: Boolean(pref.noticePeriodDays),
      isRequired: false,
    },
  ];
  sections.push({ title: 'Job Preferences', items: prefItems });

  // 6. Common Screening Questions (Module B & E)
  const q = profile.commonQuestions;
  const qItems: ReviewItem[] = [
    {
      section: 'Common Questions',
      fieldName: 'aboutYourself',
      label: 'Tell us about yourself',
      value: q.aboutYourself || '',
      source: 'profile',
      isVerified: Boolean(q.aboutYourself && q.aboutYourself.length > 20),
      isRequired: false,
      warning: !q.aboutYourself ? 'Not answered in Common Questions yet.' : undefined,
    },
    {
      section: 'Common Questions',
      fieldName: 'whyJoinCompany',
      label: 'Why do you want to join our company?',
      value: q.whyJoinCompany || '',
      source: 'profile',
      isVerified: Boolean(q.whyJoinCompany && q.whyJoinCompany.length > 10),
      isRequired: false,
    },
    {
      section: 'Common Questions',
      fieldName: 'whyInterestedInRole',
      label: 'Why are you interested in this role?',
      value: q.whyInterestedInRole || '',
      source: 'profile',
      isVerified: Boolean(q.whyInterestedInRole),
      isRequired: false,
    },
    {
      section: 'Common Questions',
      fieldName: 'strengths',
      label: 'Key Strengths',
      value: q.strengths || '',
      source: 'profile',
      isVerified: Boolean(q.strengths),
      isRequired: false,
    },
    {
      section: 'Common Questions',
      fieldName: 'careerGoals',
      label: 'Career Goals',
      value: q.careerGoals || '',
      source: 'profile',
      isVerified: Boolean(q.careerGoals),
      isRequired: false,
    },
    {
      section: 'Common Questions',
      fieldName: 'mostImportantProject',
      label: 'Most Important Project',
      value: q.mostImportantProject || '',
      source: 'profile',
      isVerified: Boolean(q.mostImportantProject),
      isRequired: false,
    },
    {
      section: 'Common Questions',
      fieldName: 'problemSolved',
      label: 'Difficult Problem Solved',
      value: q.problemSolved || '',
      source: 'profile',
      isVerified: Boolean(q.problemSolved),
      isRequired: false,
    },
    {
      section: 'Common Questions',
      fieldName: 'whatMakesYouSuitable',
      label: 'Why you are a good fit',
      value: q.whatMakesYouSuitable || '',
      source: 'profile',
      isVerified: Boolean(q.whatMakesYouSuitable),
      isRequired: false,
    },
  ];
  sections.push({ title: 'Common Questions', items: qItems });

  // Calculate Metrics
  sections.forEach(sec => {
    sec.items.forEach(item => {
      total++;
      const safeVal = toSafeString(item.value);
      item.value = safeVal;
      if (safeVal.trim().length > 0) {
        completed++;
      } else if (item.isRequired) {
        missingRequired++;
      }
      if (!item.isVerified) {
        unverified++;
      }
      if (item.hasConflict) {
        conflicts++;
      }
    });
  });

  return {
    sections,
    totalFields: total,
    completedFields: completed,
    missingRequiredCount: missingRequired,
    unverifiedCount: unverified,
    conflictsCount: conflicts,
    canSubmit: missingRequired === 0 && conflicts === 0,
    isEmptyProfile: empty,
  };
}
