/**
 * Universal AI Profile & Details Enhancement Service
 * Cleans job titles, company names, dates, bullet points (active voice & metrics),
 * project boundaries, and technical skill categorizations.
 * Gracefully falls back to deterministic parser when no API key is configured.
 */

import type { CandidateProfile, WorkExperience, Project, Education, Internship } from '../../types';
import type { AIEnhancementResult } from './types';
import { getSecureAIConfig } from './aiStorage';
import { AIClient } from './aiClient';
import { extractFromResumeText, isInvalidInstitutionName, cleanInstitutionName } from '../parser/resumeExtractor';
import { saveCandidateProfile } from '../db';

const SYSTEM_PROMPT = `You are a high-precision professional resume and candidate profile parsing engine.
Your mission is to clean up, normalize, and semantically structure candidate details from raw text or profile inputs into strict JSON format.

RULES:
1. STRICT ZERO FABRICATION: Do not invent missing companies, colleges, degrees, or dates. Retain all factual information faithfully.
2. JOB TITLES & ROLES:
   - Always extract and identify the exact Job Title / Role for every experience entry (e.g., "Software Engineer", "Frontend Developer", "Data Scientist", "Full Stack Developer", "Graduate Engineer Trainee").
   - Populate BOTH "title" and "jobTitle" with the identified role. Never omit the job title.
   - Ensure company names do NOT contain bullet fragments, action verbs, or trailing locations (e.g. "Acme Corp" rather than "Acme Corp, Metro City" or "rates and improve...").
3. BULLET POINTS:
   - Rewrite bullet points in clean active voice starting with strong action verbs (Built, Developed, Optimized, Architected, Engineered, Designed, Led, Implemented).
   - Preserve metrics (e.g., "35% reduction", "10,000+ users", "87% accuracy").
   - Fix any broken line wraps or mid-sentence line breaks.
4. PROJECTS:
   - Distinct project names: Project names must be clean titles, NEVER single programming languages (do NOT name a project "React" or "JavaScript").
   - Technologies: Extract technical stacks into an array of individual technology strings.
   - Descriptions: Provide clear, coherent descriptions of the actual project.
5. SKILLS:
   - Categorize technical skills into: languages, frameworks, libraries, databases, cloud, tools.
6. EDUCATION & INSTITUTIONS:
   - "college" and "university" must strictly be genuine educational institutions (e.g. "National Institute of Technology", "Stanford University", "BITS Pilani", "Delhi University").
   - NEVER populate college or university with hackathons, clubs, organizer roles, student societies, event descriptions, or bullet points (e.g. "•Inter-College Vibe Coding Hackathon Organizer").
   - Extracurricular hackathons, clubs, and organizer roles belong in "projects" or "experience", NEVER in education college/university.
7. JSON ONLY: Output valid JSON only, without any markdown backticks or commentary. Escape all internal quotes as \\".`;

export class AIEnhanceService {
  /**
   * Enhances an existing CandidateProfile using the configured LLM,
   * or falls back to clean deterministic parsing.
   */
  static async enhanceProfile(profile: CandidateProfile): Promise<AIEnhancementResult> {
    const config = await getSecureAIConfig();

    if (!config || !config.apiKey) {
      // Offline fallback: return current profile with calm guidance
      return {
        profile,
        fallback: true,
        message: 'Add an API key in Settings to enable deep semantic enhancement, or continue with deterministic parsing.',
      };
    }

    try {
      const userPrompt = `Clean and enhance this candidate profile. Output valid JSON matching the CandidateProfile schema:
${JSON.stringify({
  personalInfo: profile.personalInfo,
  education: profile.education,
  experience: profile.experience,
  internships: profile.internships,
  projects: profile.projects,
  skills: profile.skills,
  certifications: profile.certifications,
}, null, 2)}`;

      const rawResponse = await AIClient.executePrompt(config, userPrompt, SYSTEM_PROMPT);
      const enhancedData = this.repairAndParseJson(rawResponse);

      const mergedProfile: CandidateProfile = {
        ...profile,
        personalInfo: {
          ...profile.personalInfo,
          ...(enhancedData.personalInfo || {}),
        },
        education: Array.isArray(enhancedData.education) && enhancedData.education.length > 0
          ? enhancedData.education.map((e: Education, idx: number) => {
              const prevEdu = profile.education[idx] || profile.education[0];
              let college = cleanInstitutionName(e.college || '');
              let university = cleanInstitutionName(e.university || '');
              if (isInvalidInstitutionName(college)) {
                college = '';
              }
              if (isInvalidInstitutionName(university)) {
                university = '';
              }
              if (!college && prevEdu && !isInvalidInstitutionName(prevEdu.college)) {
                college = prevEdu.college;
              }
              if (!university && prevEdu && !isInvalidInstitutionName(prevEdu.university)) {
                university = prevEdu.university;
              }
              if (isInvalidInstitutionName(college)) {
                college = !isInvalidInstitutionName(university) ? university : '';
              }
              if (isInvalidInstitutionName(university)) {
                university = !isInvalidInstitutionName(college) ? college : '';
              }
              return {
                ...e,
                id: e.id || `edu_${Date.now()}_${idx}`,
                college: college || university || '',
                university: university || college || '',
                graduationYear: e.graduationYear !== undefined && e.graduationYear !== null ? String(e.graduationYear) : '',
                startYear: e.startYear !== undefined && e.startYear !== null ? String(e.startYear) : undefined,
                cgpa: e.cgpa !== undefined && e.cgpa !== null ? String(e.cgpa) : undefined,
                percentage: e.percentage !== undefined && e.percentage !== null ? String(e.percentage) : undefined,
              };
            })
          : profile.education,
        experience: Array.isArray(enhancedData.experience) && enhancedData.experience.length > 0
          ? enhancedData.experience.map((e: any, idx: number): WorkExperience => {
              const prevExp = profile.experience[idx] || profile.experience.find(d => d.company && (e.company || '').toLowerCase().includes(d.company.toLowerCase()));
              let resolvedTitle = e.title || e.jobTitle || e.role || prevExp?.title || prevExp?.jobTitle || '';
              const respText = Array.isArray(e.responsibilities)
                ? (e.responsibilities as string[]).join('\n')
                : (typeof e.responsibilities === 'string' ? e.responsibilities : '');
              if (!resolvedTitle && respText) {
                const firstLine = respText.split('\n')[0].trim().replace(/^[\s•\u2022\u25cf\u25aa*\-–—]+/, '').trim();
                if (firstLine.length > 2 && firstLine.length < 80 && !firstLine.endsWith('.')) {
                  resolvedTitle = firstLine;
                }
              }
              return {
                ...e,
                id: e.id || `exp_${Date.now()}_${idx}`,
                title: resolvedTitle,
                jobTitle: resolvedTitle,
                role: resolvedTitle,
                responsibilities: respText,
              };
            })
          : profile.experience,
        internships: Array.isArray(enhancedData.internships) && enhancedData.internships.length > 0
          ? enhancedData.internships.map((i: Internship, idx: number) => ({
              ...i,
              id: i.id || `intern_${Date.now()}_${idx}`,
            }))
          : profile.internships,
        projects: Array.isArray(enhancedData.projects) && enhancedData.projects.length > 0
          ? (() => {
              const list = enhancedData.projects
                .filter((p: Project) => p && p.name && p.name.trim().length > 1)
                .map((p: Project, idx: number) => {
                  const prev = profile.projects[idx] || profile.projects.find(
                    dp => dp.name.toLowerCase().includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(dp.name.toLowerCase())
                  );
                  const aiTechs = Array.isArray(p.technologies) ? p.technologies.filter(Boolean) : [];
                  const prevTechs = prev?.technologies || [];
                  const combinedTechs = Array.from(new Set([...aiTechs, ...prevTechs]));

                  let finalDesc = p.description?.trim() || '';
                  const isCutoff =
                    !finalDesc ||
                    /\b(?:with|and|or|to|for|in|on|by|of|at|from|using|including|through|via|into|onto|about|between|among|a|an|the|such\s+as)$/i.test(finalDesc) ||
                    (!/[.!?]$/.test(finalDesc) && prev?.description && prev.description.length > finalDesc.length + 10);
                  if ((isCutoff || !finalDesc) && prev?.description) {
                    finalDesc = prev.description;
                  }

                  return {
                    ...p,
                    id: p.id || prev?.id || `proj_${Date.now()}_${idx}`,
                    description: finalDesc,
                    technologies: combinedTechs,
                    githubUrl: p.githubUrl || prev?.githubUrl,
                    liveUrl: p.liveUrl || prev?.liveUrl,
                  };
                });

              for (const prevProj of profile.projects) {
                const exists = list.some(
                  (mp: Project) => mp.name.toLowerCase().includes(prevProj.name.toLowerCase()) || prevProj.name.toLowerCase().includes(mp.name.toLowerCase())
                );
                if (!exists) list.push(prevProj);
              }
              return list;
            })()
          : profile.projects,
        skills: this.normalizeSkills(enhancedData.skills, profile.skills),
        certifications: Array.isArray(enhancedData.certifications) && enhancedData.certifications.length > 0
          ? enhancedData.certifications
          : profile.certifications,
      };

      await saveCandidateProfile(mergedProfile);

      return {
        profile: mergedProfile,
        fallback: false,
        message: 'Details successfully enhanced with AI.',
        provider: config.provider,
        model: config.model,
      };
    } catch (err: any) {
      console.warn('AI enhancement error, falling back to current profile:', err);
      return {
        profile,
        fallback: true,
        message: `AI service unavailable (${err?.message || 'Network error'}). Kept current profile details.`,
      };
    }
  }

  /**
   * Enhances raw resume text.
   * If API key configured: uses LLM for deep semantic extraction.
   * If NOT configured: gracefully falls back to deterministic resume extractor.
   */
  static async enhanceResumeText(rawText: string, currentProfile?: CandidateProfile): Promise<AIEnhancementResult> {
    const config = await getSecureAIConfig();

    // 1. Always run deterministic extraction as bedrock baseline
    const deterministicData = extractFromResumeText(rawText);

    const baseProfile: CandidateProfile = currentProfile || {
      id: 'default',
      personalInfo: deterministicData.personalInfo as any,
      education: deterministicData.education,
      experience: deterministicData.experience,
      internships: deterministicData.internships,
      projects: deterministicData.projects,
      skills: deterministicData.skills,
      certifications: deterministicData.certifications,
      preferences: {
        preferredLocation: '',
        willingToRelocate: 'yes',
        workplaceType: 'hybrid',
        shiftPreference: 'day',
        willingToTravel: 'moderate',
      },
      commonQuestions: {
        aboutYourself: '',
        whyJoinCompany: '',
        whyInterestedInRole: '',
        strengths: '',
        careerGoals: '',
        mostImportantProject: '',
        problemSolved: '',
        whatMakesYouSuitable: '',
        customAnswers: {},
      },
      updatedAt: new Date().toISOString(),
    };

    if (!config || !config.apiKey) {
      const fallbackResultProfile: CandidateProfile = {
        ...baseProfile,
        personalInfo: { ...baseProfile.personalInfo, ...deterministicData.personalInfo },
        education: deterministicData.education.length > 0 ? deterministicData.education : baseProfile.education,
        experience: deterministicData.experience.length > 0 ? deterministicData.experience : baseProfile.experience,
        internships: deterministicData.internships.length > 0 ? deterministicData.internships : baseProfile.internships,
        projects: deterministicData.projects.length > 0 ? deterministicData.projects : baseProfile.projects,
        skills: deterministicData.skills,
        certifications: deterministicData.certifications,
      };
      await saveCandidateProfile(fallbackResultProfile);
      return {
        profile: fallbackResultProfile,
        fallback: true,
        message: 'Add an API key in Settings to enable deep semantic enhancement, or continue with deterministic parsing.',
      };
    }

    try {
      const userPrompt = `Extract structured candidate data from the following resume text into strict, valid JSON.
CRITICAL FORMATTING INSTRUCTIONS:
- Output valid JSON only without markdown or commentary.
- All internal double quotes inside strings must be escaped as \\".
- Do not output literal raw linebreaks inside JSON strings.
- Never output trailing commas before } or ].
- Keep all entries concise and complete so the output is never truncated.
- CRITICAL FOR PROJECTS: Output full project names, complete descriptions without dangling phrases, technologies array, and liveUrl/githubUrl.

TARGET JSON SCHEMA:
{
  "personalInfo": {
    "fullName": "Full Name",
    "email": "email@example.com",
    "phone": "Phone Number",
    "dob": "YYYY-MM-DD or empty",
    "gender": "male | female | other | empty",
    "city": "City",
    "state": "State / Province",
    "country": "Country",
    "linkedinUrl": "https://linkedin.com/in/... or empty",
    "githubUrl": "https://github.com/... or empty",
    "portfolioUrl": "https://... or empty"
  },
  "education": [
    {
      "degree": "e.g. B.Tech | M.Tech | B.Sc | BCA",
      "university": "University or Institute name",
      "college": "College name",
      "specialization": "Field of study",
      "graduationYear": "YYYY",
      "startYear": "YYYY",
      "cgpa": "e.g. 8.5",
      "percentage": "e.g. 85%"
    }
  ],
  "experience": [
    {
      "title": "Clean Job Title / Role (e.g. Software Engineer)",
      "jobTitle": "Clean Job Title / Role",
      "company": "Clean Company Name (no bullet text)",
      "location": "City, State or Remote",
      "startDate": "YYYY-MM or Month YYYY",
      "endDate": "YYYY-MM or Present",
      "responsibilities": [
        "Action verb bullet point with metrics..."
      ]
    }
  ],
  "internships": [
    {
      "role": "Role Title",
      "company": "Company Name",
      "duration": "Duration",
      "description": "Description"
    }
  ],
  "projects": [
    {
      "name": "Distinct Project Name",
      "description": "Project description",
      "technologies": ["React", "TypeScript", "Node.js"],
      "githubUrl": "Project GitHub URL if present",
      "liveUrl": "Project live URL if present"
    }
  ],
  "skills": {
    "languages": ["JavaScript", "Python"],
    "frameworks": ["React", "Express"],
    "libraries": ["Redux", "Tailwind CSS"],
    "databases": ["PostgreSQL", "MongoDB"],
    "cloud": ["AWS", "Docker"],
    "tools": ["Git", "VS Code"]
  },
  "certifications": [
    {
      "name": "Certification Name",
      "issuer": "Issuing Organization",
      "year": "YYYY"
    }
  ]
}

RESUME TEXT:
${rawText.slice(0, 10000)}`;

      const rawResponse = await AIClient.executePrompt(config, userPrompt, SYSTEM_PROMPT);
      const aiData = this.repairAndParseJson(rawResponse);

      // Merge projects: preserve exact GitHub and Live links detected deterministically,
      // merge technologies, and restore full deterministic description if AI output was truncated or cut off
      const mergedProjects: Project[] = Array.isArray(aiData.projects) && aiData.projects.length > 0
        ? (() => {
            const list = aiData.projects
              .filter((p: Project) => p && p.name && p.name.trim().length > 1)
              .map((p: Project, idx: number) => {
                const matchedDet = deterministicData.projects.find(
                  dp => dp.name.toLowerCase().includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(dp.name.toLowerCase())
                ) || deterministicData.projects[idx];

                const aiTechs = Array.isArray(p.technologies) ? p.technologies.filter(Boolean) : [];
                const detTechs = matchedDet?.technologies || [];
                let combinedTechs = Array.from(new Set([...aiTechs, ...detTechs]));
                if (combinedTechs.length === 0 && matchedDet?.technologies && matchedDet.technologies.length > 0) {
                  combinedTechs = [...matchedDet.technologies];
                }

                let finalDesc = p.description?.trim() || '';
                const isCutoff =
                  !finalDesc ||
                  /\b(?:with|and|or|to|for|in|on|by|of|at|from|using|including|through|via|into|onto|about|between|among|a|an|the|such\s+as)$/i.test(finalDesc) ||
                  (!/[.!?]$/.test(finalDesc) && matchedDet?.description && matchedDet.description.length > finalDesc.length + 10);
                if ((isCutoff || !finalDesc || (matchedDet?.description && matchedDet.description.length > finalDesc.length + 15)) && matchedDet?.description) {
                  finalDesc = matchedDet.description;
                }

                return {
                  ...p,
                  id: p.id || matchedDet?.id || `proj_${Date.now()}_${idx}`,
                  description: finalDesc,
                  technologies: combinedTechs,
                  githubUrl: p.githubUrl || matchedDet?.githubUrl,
                  liveUrl: p.liveUrl || matchedDet?.liveUrl,
                };
              });

            // Append any projects detected by deterministic baseline that AI dropped or ran out of tokens before reaching
            for (const detProj of deterministicData.projects) {
              const exists = list.some(
                (mp: Project) => mp.name.toLowerCase().includes(detProj.name.toLowerCase()) || detProj.name.toLowerCase().includes(mp.name.toLowerCase())
              );
              if (!exists) {
                list.push(detProj);
              }
            }
            return list;
          })()
        : (deterministicData.projects.length > 0 ? deterministicData.projects : baseProfile.projects);

      // Clean personal info: prioritize AI extracted details, fill blanks with deterministic extraction
      const mergedPersonalInfo = {
        ...baseProfile.personalInfo,
        ...deterministicData.personalInfo,
      };

      if (aiData.personalInfo && typeof aiData.personalInfo === 'object') {
        for (const [k, v] of Object.entries(aiData.personalInfo)) {
          if (typeof v === 'string' && v.trim().length > 0) {
            (mergedPersonalInfo as any)[k] = v.trim();
          }
        }
      }

      const mergedProfile: CandidateProfile = {
        ...baseProfile,
        personalInfo: mergedPersonalInfo,
        education: Array.isArray(aiData.education) && aiData.education.length > 0
          ? aiData.education.map((e: Education, idx: number) => {
              const detEdu = deterministicData.education[idx] || deterministicData.education[0];
              let college = cleanInstitutionName(e.college || '');
              let university = cleanInstitutionName(e.university || '');
              if (isInvalidInstitutionName(college)) {
                college = '';
              }
              if (isInvalidInstitutionName(university)) {
                university = '';
              }
              if (!college && detEdu && !isInvalidInstitutionName(detEdu.college)) {
                college = detEdu.college;
              }
              if (!university && detEdu && !isInvalidInstitutionName(detEdu.university)) {
                university = detEdu.university;
              }
              if (isInvalidInstitutionName(college)) {
                college = !isInvalidInstitutionName(university) ? university : '';
              }
              if (isInvalidInstitutionName(university)) {
                university = !isInvalidInstitutionName(college) ? college : '';
              }
              return {
                ...e,
                id: e.id || `edu_${Date.now()}_${idx}`,
                college: college || university || '',
                university: university || college || '',
                graduationYear: e.graduationYear !== undefined && e.graduationYear !== null ? String(e.graduationYear) : '',
                startYear: e.startYear !== undefined && e.startYear !== null ? String(e.startYear) : undefined,
                cgpa: e.cgpa !== undefined && e.cgpa !== null ? String(e.cgpa) : undefined,
                percentage: e.percentage !== undefined && e.percentage !== null ? String(e.percentage) : undefined,
              };
            })
          : (deterministicData.education.length > 0 ? deterministicData.education : baseProfile.education),
        experience: Array.isArray(aiData.experience) && aiData.experience.length > 0
          ? aiData.experience.map((e: any, idx: number): WorkExperience => {
              const detExp = deterministicData.experience[idx] || deterministicData.experience.find(d => d.company && (e.company || '').toLowerCase().includes(d.company.toLowerCase()));
              let resolvedTitle = e.title || e.jobTitle || e.role || detExp?.title || detExp?.jobTitle || '';
              const respText = Array.isArray(e.responsibilities)
                ? (e.responsibilities as string[]).join('\n')
                : (typeof e.responsibilities === 'string' ? e.responsibilities : '');
              if (!resolvedTitle && respText) {
                const firstLine = respText.split('\n')[0].trim().replace(/^[\s•\u2022\u25cf\u25aa*\-–—]+/, '').trim();
                if (firstLine.length > 2 && firstLine.length < 80 && !firstLine.endsWith('.')) {
                  resolvedTitle = firstLine;
                }
              }
              return {
                ...e,
                id: e.id || `exp_${Date.now()}_${idx}`,
                title: resolvedTitle,
                jobTitle: resolvedTitle,
                role: resolvedTitle,
                responsibilities: respText,
              };
            })
          : (deterministicData.experience.length > 0 ? deterministicData.experience : baseProfile.experience),
        internships: Array.isArray(aiData.internships) && aiData.internships.length > 0
          ? aiData.internships.map((i: Internship, idx: number) => ({ ...i, id: i.id || `intern_${Date.now()}_${idx}` }))
          : (deterministicData.internships.length > 0 ? deterministicData.internships : baseProfile.internships),
        projects: mergedProjects,
        skills: this.normalizeSkills(aiData.skills, deterministicData.skills),
        certifications: Array.isArray(aiData.certifications) && aiData.certifications.length > 0
          ? aiData.certifications
          : (deterministicData.certifications.length > 0 ? deterministicData.certifications : baseProfile.certifications),
      };

      await saveCandidateProfile(mergedProfile);

      return {
        profile: mergedProfile,
        fallback: false,
        message: 'Resume details successfully extracted and enhanced with AI.',
        provider: config.provider,
        model: config.model,
      };
    } catch (err: any) {
      console.warn('AI resume extraction failed, using deterministic parser result:', err);
      const mergedPersonalInfo: any = { ...baseProfile.personalInfo };
      for (const [key, val] of Object.entries(deterministicData.personalInfo)) {
        if (val !== undefined && val !== null && (typeof val !== 'string' || val.trim().length > 0)) {
          mergedPersonalInfo[key] = val;
        }
      }
      // Sanitize education in fallbackProfile so stale corrupted education never persists
      const sanitizedEdu = (deterministicData.education.length > 0 ? deterministicData.education : baseProfile.education).map(e => ({
        ...e,
        college: !isInvalidInstitutionName(e.college) ? e.college : (!isInvalidInstitutionName(e.university) ? e.university : ''),
        university: !isInvalidInstitutionName(e.university) ? e.university : (!isInvalidInstitutionName(e.college) ? e.college : ''),
      }));

      // Rescue title in fallbackProfile experience if title was empty
      const sanitizedExp = (deterministicData.experience.length > 0 ? deterministicData.experience : baseProfile.experience).map(e => {
        let title = e.title || e.jobTitle || e.role || '';
        if (!title && e.responsibilities) {
          const firstL = e.responsibilities.split('\n')[0].replace(/^[\s•\u2022\u25cf\u25aa*\-–—]+/, '').trim();
          if (firstL.length > 2 && firstL.length < 80 && !firstL.endsWith('.')) {
            title = firstL;
          }
        }
        return {
          ...e,
          title,
          jobTitle: title,
          role: title,
        };
      });

      // Restore full description and technologies in fallbackProfile projects if cut off
      const sanitizedProjects = (deterministicData.projects.length > 0 ? deterministicData.projects : baseProfile.projects).map(p => {
        const matchedDet = deterministicData.projects.find(dp => dp.name.toLowerCase().includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(dp.name.toLowerCase()));
        let desc = p.description || '';
        if ((!desc || /\b(?:with|and|or|to|for|in|on|by|of|at|from|using|including|through|via|into|onto|about|between|among|a|an|the|such\s+as)$/i.test(desc)) && matchedDet?.description) {
          desc = matchedDet.description;
        }
        return {
          ...p,
          description: desc,
          technologies: p.technologies && p.technologies.length > 0 ? p.technologies : (matchedDet?.technologies || []),
          liveUrl: p.liveUrl || matchedDet?.liveUrl,
          githubUrl: p.githubUrl || matchedDet?.githubUrl,
        };
      });

      const fallbackProfile: CandidateProfile = {
        ...baseProfile,
        personalInfo: mergedPersonalInfo,
        education: sanitizedEdu,
        experience: sanitizedExp,
        internships: deterministicData.internships.length > 0 ? deterministicData.internships : baseProfile.internships,
        projects: sanitizedProjects,
        skills: this.normalizeSkills(deterministicData.skills, baseProfile.skills),
        certifications: deterministicData.certifications.length > 0 ? deterministicData.certifications : baseProfile.certifications,
      };
      await saveCandidateProfile(fallbackProfile);

      const hasKey = Boolean(config?.apiKey && config.apiKey.trim().length > 0);
      const isFetchErr = err?.name === 'TypeError' || String(err?.message || '').toLowerCase().includes('fetch');
      const errNotice = isFetchErr
        ? 'Network connection to AI endpoint failed'
        : (err?.message || 'Model service unavailable');
      return {
        profile: fallbackProfile,
        fallback: true,
        message: hasKey
          ? `Deterministic extraction applied. (AI notice: ${errNotice} - used local baseline).`
          : 'Used deterministic parser baseline. Add an API key in Settings to enable deep semantic enhancement.',
      };
    }
  }

  /**
   * Robust skill normalization supporting both categorized skill objects and flat arrays
   */
  private static normalizeSkills(rawSkills: any, existingSkills: any): any {
    const base = {
      languages: [...(existingSkills?.languages || [])],
      frameworks: [...(existingSkills?.frameworks || [])],
      libraries: [...(existingSkills?.libraries || [])],
      databases: [...(existingSkills?.databases || [])],
      cloud: [...(existingSkills?.cloud || [])],
      tools: [...(existingSkills?.tools || [])],
    };

    if (!rawSkills) return base;

    if (Array.isArray(rawSkills)) {
      for (const item of rawSkills) {
        if (typeof item === 'string' && item.trim()) {
          base.languages.push(item.trim());
        }
      }
    } else if (typeof rawSkills === 'object') {
      if (Array.isArray(rawSkills.languages)) base.languages.push(...rawSkills.languages);
      if (Array.isArray(rawSkills.frameworks)) base.frameworks.push(...rawSkills.frameworks);
      if (Array.isArray(rawSkills.libraries)) base.libraries.push(...rawSkills.libraries);
      if (Array.isArray(rawSkills.databases)) base.databases.push(...rawSkills.databases);
      if (Array.isArray(rawSkills.cloud)) base.cloud.push(...rawSkills.cloud);
      if (Array.isArray(rawSkills.tools)) base.tools.push(...rawSkills.tools);
    }

    return {
      languages: Array.from(new Set(base.languages.filter(Boolean))),
      frameworks: Array.from(new Set(base.frameworks.filter(Boolean))),
      libraries: Array.from(new Set(base.libraries.filter(Boolean))),
      databases: Array.from(new Set(base.databases.filter(Boolean))),
      cloud: Array.from(new Set(base.cloud.filter(Boolean))),
      tools: Array.from(new Set(base.tools.filter(Boolean))),
    };
  }

  /**
   * Resilient JSON extraction and multi-stage repair engine.
   * Handles markdown fences, smart quotes, comments, trailing commas,
   * unescaped quotes inside values, raw newlines in strings, and truncated JSON.
   */
  static repairAndParseJson(raw: string): any {
    if (!raw || typeof raw !== 'string') {
      throw new Error('Empty AI response.');
    }

    // 1. Direct parse attempt on clean raw text
    try {
      return JSON.parse(raw.trim());
    } catch {
      // Proceed to multi-stage repair
    }

    // 2. Extract block within markdown code fences or outermost braces
    let text = raw.trim();
    const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenceMatch && fenceMatch[1]) {
      text = fenceMatch[1].trim();
    } else {
      text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
      const firstBrace = text.indexOf('{');
      if (firstBrace !== -1) {
        const lastBrace = text.lastIndexOf('}');
        const openBracketAfterLast = text.indexOf('[', lastBrace);
        const openBraceAfterLast = text.indexOf('{', lastBrace + 1);
        if (lastBrace !== -1 && lastBrace > firstBrace && openBracketAfterLast === -1 && openBraceAfterLast === -1) {
          text = text.slice(firstBrace, lastBrace + 1);
        } else {
          text = text.slice(firstBrace);
        }
      }
    }

    // Quick parse attempt after fence stripping
    try {
      return JSON.parse(text);
    } catch {
      // Continue repair
    }

    // 3. Normalize typographic smart/curly quotes
    text = text
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'");

    // 4. Strip Javascript comments outside strings
    text = text
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/[^\n\r]*/g, '$1');

    // 5. Fix missing commas between properties or array items prior to scanning
    text = text.replace(/([}\]"0-9a-zA-Z_])\s*\n\s*("[a-zA-Z0-9_]+"\s*:)/g, '$1,\n$2');

    // 6. Stateful scanner to fix raw newlines, tabs, and unescaped quotes inside string literals
    let inString = false;
    let isEscaped = false;
    let sanitized = '';

    for (let i = 0; i < text.length; i++) {
      const char = text[i];

      if (isEscaped) {
        sanitized += char;
        isEscaped = false;
        continue;
      }

      if (char === '\\') {
        sanitized += char;
        isEscaped = true;
        continue;
      }

      if (char === '"') {
        if (!inString) {
          inString = true;
          sanitized += char;
        } else {
          // Check if this quote is closing the string or is an unescaped internal quote
          const rest = text.slice(i + 1).trimStart();
          const nextChar = rest[0];
          const isNextProperty = /^"[a-zA-Z0-9_]+"\s*:/.test(rest);
          // Valid characters following a closing string quote in JSON: comma, colon, closing brace, closing bracket, or next property key
          if (!nextChar || nextChar === ',' || nextChar === ':' || nextChar === '}' || nextChar === ']' || isNextProperty) {
            inString = false;
            sanitized += char;
            if (isNextProperty) {
              sanitized += ',';
            }
          } else {
            // Unescaped quote inside string literal: escape it
            sanitized += '\\"';
          }
        }
        continue;
      }

      if (inString) {
        if (char === '\n') {
          sanitized += '\\n';
        } else if (char === '\r') {
          // Skip carriage return
        } else if (char === '\t') {
          sanitized += '\\t';
        } else {
          sanitized += char;
        }
      } else {
        sanitized += char;
      }
    }

    // 7. Fix trailing commas before } or ]
    sanitized = sanitized.replace(/,\s*([}\]])/g, '$1');

    // 8. Fix any remaining missing commas between properties or array items
    sanitized = sanitized.replace(/([}\]"0-9a-zA-Z_])\s*\n\s*("[a-zA-Z0-9_]+"\s*:)/g, '$1,\n$2');

    // 8. Balance unclosed brackets and braces if response was truncated
    const openBraces: string[] = [];
    let insideStr = false;
    let esc = false;

    for (let i = 0; i < sanitized.length; i++) {
      const c = sanitized[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (c === '\\') {
        esc = true;
        continue;
      }
      if (c === '"') {
        insideStr = !insideStr;
        continue;
      }
      if (!insideStr) {
        if (c === '{') openBraces.push('}');
        else if (c === '[') openBraces.push(']');
        else if (c === '}' || c === ']') {
          if (openBraces.length > 0 && openBraces[openBraces.length - 1] === c) {
            openBraces.pop();
          }
        }
      }
    }

    if (insideStr) {
      sanitized += '"';
    }

    while (openBraces.length > 0) {
      sanitized += openBraces.pop();
    }

    // Try parsing repaired JSON
    try {
      return JSON.parse(sanitized);
    } catch {
      // 9. Resilient fallback: Regex-based field salvaging
      return this.salvageFieldsWithRegex(raw);
    }
  }

  /**
   * Tolerant regex-based field extractor fallback when strict JSON parsing fails completely.
   * Guarantees candidate data is never discarded.
   */
  private static salvageFieldsWithRegex(raw: string): any {
    const result: any = {
      personalInfo: {},
      education: [],
      experience: [],
      internships: [],
      projects: [],
      skills: { languages: [], frameworks: [], libraries: [], databases: [], cloud: [], tools: [] },
      certifications: [],
    };

    const extractProp = (propName: string): string => {
      const re = new RegExp(`["']?${propName}["']?\\s*:\\s*["']([^"'\r\n]+)["']`, 'i');
      const m = raw.match(re);
      return m ? m[1].trim() : '';
    };

    result.personalInfo.fullName = extractProp('fullName') || extractProp('name');
    result.personalInfo.email = extractProp('email');
    result.personalInfo.phone = extractProp('phone') || extractProp('mobile');
    result.personalInfo.city = extractProp('city');
    result.personalInfo.state = extractProp('state');
    result.personalInfo.country = extractProp('country');
    result.personalInfo.linkedinUrl = extractProp('linkedinUrl') || extractProp('linkedin');
    result.personalInfo.githubUrl = extractProp('githubUrl') || extractProp('github');
    result.personalInfo.portfolioUrl = extractProp('portfolioUrl') || extractProp('portfolio');

    // Extract skills if present in text
    const skillsMatch = raw.match(/["']?skills["']?\s*:\s*\{([^}]+)\}/i);
    if (skillsMatch && skillsMatch[1]) {
      const inner = skillsMatch[1];
      const cats = ['languages', 'frameworks', 'libraries', 'databases', 'cloud', 'tools'] as const;
      for (const cat of cats) {
        const catMatch = inner.match(new RegExp(`["']?${cat}["']?\\s*:\\s*\\[([^\\]]*)\\]`, 'i'));
        if (catMatch && catMatch[1]) {
          const items = catMatch[1]
            .split(',')
            .map(s => s.replace(/["'\r\n]/g, '').trim())
            .filter(Boolean);
          result.skills[cat] = items;
        }
      }
    }

    // Extract education entries if present in text
    const eduDegreeMatches = Array.from(raw.matchAll(/["']?degree["']?\s*:\s*["']([^"']+)["']/gi));
    const eduUnivMatches = Array.from(raw.matchAll(/["']?university["']?\s*:\s*["']([^"']+)["']/gi));
    const eduYearMatches = Array.from(raw.matchAll(/["']?graduationYear["']?\s*:\s*["']([^"']+)["']/gi));

    if (eduDegreeMatches.length > 0) {
      for (let i = 0; i < eduDegreeMatches.length; i++) {
        const rawUniv = eduUnivMatches[i] ? eduUnivMatches[i][1] : '';
        const cleanedUniv = !isInvalidInstitutionName(rawUniv) ? cleanInstitutionName(rawUniv) : '';
        result.education.push({
          id: `edu_${Date.now()}_${i}`,
          degree: eduDegreeMatches[i][1],
          university: cleanedUniv,
          college: cleanedUniv,
          graduationYear: eduYearMatches[i] ? eduYearMatches[i][1] : '',
        });
      }
    }

    // Extract experience entries if present in text
    const expTitleMatches = Array.from(raw.matchAll(/["']?(?:jobTitle|title|role)["']?\s*:\s*["']([^"']+)["']/gi));
    const expCompMatches = Array.from(raw.matchAll(/["']?company["']?\s*:\s*["']([^"']+)["']/gi));
    const expLocMatches = Array.from(raw.matchAll(/["']?location["']?\s*:\s*["']([^"']+)["']/gi));
    const expStartMatches = Array.from(raw.matchAll(/["']?startDate["']?\s*:\s*["']([^"']+)["']/gi));
    const expEndMatches = Array.from(raw.matchAll(/["']?endDate["']?\s*:\s*["']([^"']+)["']/gi));

    if (expTitleMatches.length > 0) {
      for (let i = 0; i < expTitleMatches.length; i++) {
        const titleVal = expTitleMatches[i][1];
        result.experience.push({
          id: `exp_${Date.now()}_${i}`,
          title: titleVal,
          jobTitle: titleVal,
          role: titleVal,
          company: expCompMatches[i] ? expCompMatches[i][1] : '',
          location: expLocMatches[i] ? expLocMatches[i][1] : '',
          startDate: expStartMatches[i] ? expStartMatches[i][1] : '',
          endDate: expEndMatches[i] ? expEndMatches[i][1] : 'Present',
          responsibilities: '',
        });
      }
    }

    // Extract project entries if present in text
    const projNameMatches = Array.from(raw.matchAll(/["']?name["']?\s*:\s*["']([^"']+)["']/gi));
    const projDescMatches = Array.from(raw.matchAll(/["']?description["']?\s*:\s*["']([^"']+)["']/gi));
    const projTechMatches = Array.from(raw.matchAll(/["']?technologies["']?\s*:\s*\[([^\]]*)\]/gi));
    const projLiveMatches = Array.from(raw.matchAll(/["']?liveUrl["']?\s*:\s*["']([^"']+)["']/gi));
    const projGhMatches = Array.from(raw.matchAll(/["']?githubUrl["']?\s*:\s*["']([^"']+)["']/gi));

    if (projNameMatches.length > 0) {
      for (let i = 0; i < projNameMatches.length; i++) {
        const pName = projNameMatches[i][1].trim();
        if (
          pName &&
          pName.length > 2 &&
          !['personalinfo', 'education', 'skills', 'experience', 'certification name', 'issuing organization'].includes(pName.toLowerCase())
        ) {
          const rawTechs = projTechMatches[i] ? projTechMatches[i][1] : '';
          const parsedTechs = rawTechs
            ? rawTechs.split(',').map(s => s.replace(/["'\r\n]/g, '').trim()).filter(Boolean)
            : [];
          result.projects.push({
            id: `proj_${Date.now()}_${i}`,
            name: pName,
            description: projDescMatches[i] ? projDescMatches[i][1] : '',
            technologies: parsedTechs,
            liveUrl: projLiveMatches[i] ? projLiveMatches[i][1] : undefined,
            githubUrl: projGhMatches[i] ? projGhMatches[i][1] : undefined,
          });
        }
      }
    }

    return result;
  }
}
