import type {
  PersonalInfo,
  Education,
  WorkExperience,
  Internship,
  Project,
  Skills,
  Certification,
} from '../../types';

export interface ExtractedResumeData {
  personalInfo: Partial<PersonalInfo>;
  education: Education[];
  experience: WorkExperience[];
  internships: Internship[];
  projects: Project[];
  skills: Skills;
  certifications: Certification[];
  rawText: string;
  summary?: string;
  uncertainFields: Array<{
    field: string;
    value: any;
    reason: string;
  }>;
}
