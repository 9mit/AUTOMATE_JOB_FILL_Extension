import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  GraduationCap,
  Briefcase,
  Code2,
  Award,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  X,
  Sparkles,
  Info,
  UploadCloud,
} from 'lucide-react';
import type { CandidateProfile, Education, WorkExperience, Project } from '../../types';
import { saveCandidateProfile, resetAllInformation, getLatestResume, saveResume, type StoredResume } from '../../services/db';
import { AIEnhanceService } from '../../services/ai';
import { extractFromResumeText, isInvalidInstitutionName } from '../../services/parser/resumeExtractor';
import { parsePdf } from '../../services/parser/pdfParser';
import { parseDocx } from '../../services/parser/docxParser';

interface Props {
  profile: CandidateProfile;
  latestResume?: StoredResume;
  onProfileUpdated: (p: CandidateProfile) => void;
  onProfileReset?: () => void;
}

export default function CandidateProfileTab({ profile, latestResume, onProfileUpdated, onProfileReset }: Props) {
  const [data, setData] = useState<CandidateProfile>(profile);
  const [activeSection, setActiveSection] = useState<'personal' | 'education' | 'experience' | 'skills' | 'projects'>('personal');
  const [newSkillInput, setNewSkillInput] = useState('');
  const [selectedSkillCategory, setSelectedSkillCategory] = useState<keyof CandidateProfile['skills']>('languages');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [enhanceBanner, setEnhanceBanner] = useState<{ type: 'success' | 'info'; text: string } | null>(null);
  const [storedResume, setStoredResume] = useState<StoredResume | null>(latestResume || null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const dataRef = useRef<CandidateProfile>(data);
  dataRef.current = data;

  useEffect(() => {
    setData(profile);
  }, [profile]);

  useEffect(() => {
    async function autoPopulateIfEmpty(resume: StoredResume | null) {
      if (!resume || !resume.rawText?.trim()) return;
      const isProfileEmpty =
        !dataRef.current.personalInfo.fullName?.trim() &&
        !dataRef.current.personalInfo.email?.trim() &&
        dataRef.current.education.length === 0 &&
        dataRef.current.experience.length === 0;

      if (isProfileEmpty) {
        const extracted = extractFromResumeText(resume.rawText);
        const mergedPersonalInfo: any = { ...dataRef.current.personalInfo };
        for (const [key, val] of Object.entries(extracted.personalInfo)) {
          if (val !== undefined && val !== null && (typeof val !== 'string' || val.trim().length > 0)) {
            mergedPersonalInfo[key] = val;
          }
        }
        const updated: CandidateProfile = {
          ...dataRef.current,
          personalInfo: mergedPersonalInfo,
          education: extracted.education.length > 0 ? extracted.education : dataRef.current.education,
          experience: extracted.experience.length > 0 ? extracted.experience : dataRef.current.experience,
          internships: extracted.internships.length > 0 ? extracted.internships : dataRef.current.internships,
          projects: extracted.projects.length > 0 ? extracted.projects : dataRef.current.projects,
          skills: {
            languages: Array.from(new Set([...(dataRef.current.skills?.languages || []), ...(extracted.skills?.languages || [])])),
            frameworks: Array.from(new Set([...(dataRef.current.skills?.frameworks || []), ...(extracted.skills?.frameworks || [])])),
            libraries: Array.from(new Set([...(dataRef.current.skills?.libraries || []), ...(extracted.skills?.libraries || [])])),
            databases: Array.from(new Set([...(dataRef.current.skills?.databases || []), ...(extracted.skills?.databases || [])])),
            cloud: Array.from(new Set([...(dataRef.current.skills?.cloud || []), ...(extracted.skills?.cloud || [])])),
            tools: Array.from(new Set([...(dataRef.current.skills?.tools || []), ...(extracted.skills?.tools || [])])),
          },
          certifications: extracted.certifications.length > 0 ? extracted.certifications : dataRef.current.certifications,
          resumeFileName: resume.fileName,
          resumeFileDate: resume.uploadedAt,
        };
        setData(updated);
        await saveCandidateProfile(updated);
        onProfileUpdated(updated);
      }
    }

    if (latestResume) {
      setStoredResume(latestResume);
      autoPopulateIfEmpty(latestResume);
    } else {
      getLatestResume().then(r => {
        setStoredResume(r || null);
        if (r) autoPopulateIfEmpty(r);
      }).catch(() => {});
    }
  }, [latestResume]);

  useEffect(() => {
    return () => {
      if (dataRef.current) {
        const hasData =
          Boolean(dataRef.current.personalInfo.fullName?.trim()) ||
          Boolean(dataRef.current.personalInfo.email?.trim()) ||
          dataRef.current.education.length > 0 ||
          dataRef.current.experience.length > 0;
        if (hasData) {
          saveCandidateProfile(dataRef.current).catch(() => {});
          onProfileUpdated(dataRef.current);
        }
      }
    };
  }, []);

  const handleEnhanceWithAI = async () => {
    const isProfileEmpty =
      !data.personalInfo.fullName?.trim() &&
      !data.personalInfo.email?.trim() &&
      data.education.length === 0 &&
      data.experience.length === 0;

    const latestResume = storedResume || await getLatestResume();

    if (isProfileEmpty && !latestResume?.rawText?.trim()) {
      setEnhanceBanner({
        type: 'info',
        text: 'Upload a resume or enter your details before enhancing with AI.',
      });
      return;
    }

    setIsEnhancing(true);
    setEnhanceBanner(null);
    try {
      let result;
      if (latestResume?.rawText?.trim()) {
        result = await AIEnhanceService.enhanceResumeText(latestResume.rawText, data);
      } else {
        result = await AIEnhanceService.enhanceProfile(data);
      }

      setData(result.profile);
      await saveCandidateProfile(result.profile);
      onProfileUpdated(result.profile);
      setEnhanceBanner({
        type: result.fallback ? 'info' : 'success',
        text: result.message,
      });
      if (!result.fallback) {
        setTimeout(() => setEnhanceBanner(null), 5000);
      }
    } catch (err: any) {
      setEnhanceBanner({
        type: 'info',
        text: `Enhancement fallback: ${err?.message || 'Offline mode active.'}`,
      });
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleDirectResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsEnhancing(true);
    setEnhanceBanner(null);
    try {
      const fileName = file.name;
      const fileExt = fileName.split('.').pop()?.toLowerCase();
      const arrayBuffer = await file.arrayBuffer();

      let text = '';
      if (fileExt === 'pdf') {
        text = await parsePdf(arrayBuffer);
      } else if (fileExt === 'docx') {
        text = await parseDocx(arrayBuffer);
      } else {
        const decoder = new TextDecoder('utf-8');
        text = decoder.decode(arrayBuffer);
      }

      if (!text || text.trim().length === 0) {
        throw new Error('Could not read text from this file. Ensure it contains selectable text.');
      }

      const stored: StoredResume = {
        id: `resume_${Date.now()}`,
        fileName: file.name,
        fileType: fileExt || 'pdf',
        fileSize: file.size,
        rawText: text,
        uploadedAt: new Date().toISOString(),
      };
      await saveResume(stored);
      setStoredResume(stored);

      const result = await AIEnhanceService.enhanceResumeText(text, data);
      setData(result.profile);
      await saveCandidateProfile(result.profile);
      onProfileUpdated(result.profile);

      setEnhanceBanner({
        type: 'success',
        text: `Resume ${file.name} successfully parsed and credentials populated into candidate profile.`,
      });
      setTimeout(() => setEnhanceBanner(null), 5000);
    } catch (err: any) {
      setEnhanceBanner({
        type: 'info',
        text: `Resume upload extraction: ${err?.message || 'Could not parse resume.'}`,
      });
    } finally {
      setIsEnhancing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExtractFromStoredResume = async () => {
    const resume = storedResume || await getLatestResume();
    if (!resume?.rawText?.trim()) return;

    setIsEnhancing(true);
    setEnhanceBanner(null);
    try {
      const result = await AIEnhanceService.enhanceResumeText(resume.rawText, data);
      setData(result.profile);
      await saveCandidateProfile(result.profile);
      onProfileUpdated(result.profile);
      setEnhanceBanner({
        type: result.fallback ? 'info' : 'success',
        text: 'Credentials successfully extracted and populated into candidate profile.',
      });
      setTimeout(() => setEnhanceBanner(null), 5000);
    } catch (err: any) {
      setEnhanceBanner({
        type: 'info',
        text: `Extraction fallback: ${err?.message || 'Using deterministic baseline.'}`,
      });
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleSave = async () => {
    await saveCandidateProfile(data);
    onProfileUpdated(data);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleResetInfo = async () => {
    setIsResetting(true);
    try {
      const empty = await resetAllInformation();
      setData(empty);
      onProfileUpdated(empty);
      onProfileReset?.();
      setShowResetConfirm(false);
      setResetSuccess(true);
      setTimeout(() => setResetSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to reset candidate profile:', err);
    } finally {
      setIsResetting(false);
    }
  };

  const addEducation = () => {
    const newEdu: Education = {
      id: `edu_${Date.now()}`,
      degree: 'B.Tech',
      university: '',
      college: '',
      specialization: 'Computer Science',
      graduationYear: new Date().getFullYear().toString(),
      isHighest: data.education.length === 0,
    };
    setData({ ...data, education: [...data.education, newEdu] });
  };

  const removeEducation = (index: number) => {
    const updated = data.education.filter((_, i) => i !== index);
    setData({ ...data, education: updated });
  };

  const addExperience = () => {
    const newExp: WorkExperience = {
      id: `exp_${Date.now()}`,
      company: '',
      title: 'Software Engineer',
      startDate: '2023',
      endDate: 'Present',
      isCurrent: true,
      responsibilities: '',
    };
    setData({ ...data, experience: [...data.experience, newExp] });
  };

  const removeExperience = (index: number) => {
    const updated = data.experience.filter((_, i) => i !== index);
    setData({ ...data, experience: updated });
  };

  const addProject = () => {
    const newProj: Project = {
      id: `proj_${Date.now()}`,
      name: '',
      description: '',
      technologies: [],
    };
    setData({ ...data, projects: [...data.projects, newProj] });
  };

  const removeProject = (index: number) => {
    const updated = data.projects.filter((_, i) => i !== index);
    setData({ ...data, projects: updated });
  };

  const addSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkillInput.trim()) return;
    const current = data.skills[selectedSkillCategory] || [];
    if (!current.includes(newSkillInput.trim())) {
      setData({
        ...data,
        skills: {
          ...data.skills,
          [selectedSkillCategory]: [...current, newSkillInput.trim()],
        },
      });
    }
    setNewSkillInput('');
  };

  const removeSkill = (category: keyof CandidateProfile['skills'], skill: string) => {
    setData({
      ...data,
      skills: {
        ...data.skills,
        [category]: data.skills[category].filter(s => s !== skill),
      },
    });
  };

  const navSections = [
    { key: 'personal', label: 'Personal details', icon: User },
    { key: 'education', label: 'Education', icon: GraduationCap, count: data.education.length },
    { key: 'experience', label: 'Experience', icon: Briefcase, count: data.experience.length },
    { key: 'skills', label: 'Skills', icon: Code2 },
    { key: 'projects', label: 'Projects', icon: Award, count: data.projects.length },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-slate-200/80 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Candidate profile</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage personal credentials used to automatically populate application fields.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleEnhanceWithAI}
            disabled={isEnhancing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100/80 text-teal-800 font-medium text-xs border border-teal-200/80 transition-colors shadow-xs disabled:opacity-50"
            title="Clean titles, format bullet points, separate tech tokens with AI"
          >
            <Sparkles className={`w-3.5 h-3.5 text-teal-600 ${isEnhancing ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            <span>{isEnhancing ? 'Enhancing...' : 'Enhance details with AI'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-red-50 text-slate-600 hover:text-red-700 font-medium text-xs border border-slate-200 hover:border-red-200 transition-colors shadow-xs"
            title="Reset information and clear all fields"
          >
            <RotateCcw className="w-3.5 h-3.5 text-current" strokeWidth={1.75} />
            <span>Reset info</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs shadow-xs transition-colors"
          >
            <Save className="w-3.5 h-3.5 text-white" strokeWidth={1.75} />
            <span>Save changes</span>
          </button>
        </div>
      </div>

      {storedResume && (!data.personalInfo.fullName?.trim() || !data.personalInfo.email?.trim()) ? (
        <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-100 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
              <UploadCloud className="w-4 h-4" strokeWidth={2} />
            </div>
            <div>
              <div className="text-xs font-semibold text-teal-950">
                Uploaded resume detected: {storedResume.fileName}
              </div>
              <div className="text-[11px] text-teal-700">
                Your profile is not yet populated. Extract and apply credentials in one click.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExtractFromStoredResume}
            disabled={isEnhancing}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs shadow-xs transition-colors shrink-0 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-white" strokeWidth={2} />
            <span>{isEnhancing ? 'Extracting...' : 'Extract details from resume'}</span>
          </button>
        </div>
      ) : (!data.personalInfo.fullName?.trim() || !data.personalInfo.email?.trim()) ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200/80 flex items-center justify-center text-teal-700 shrink-0">
              <UploadCloud className="w-4 h-4 text-teal-700" strokeWidth={2} />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Candidate profile is empty
              </div>
              <div className="text-[11px] text-slate-500">
                Upload your resume (PDF/DOCX) to automatically populate all fields, or fill them in manually below.
              </div>
            </div>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs shadow-xs transition-colors shrink-0 cursor-pointer">
            <Sparkles className="w-3.5 h-3.5 text-white" strokeWidth={2} />
            <span>{isEnhancing ? 'Parsing resume...' : 'Upload resume to populate'}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt"
              onChange={handleDirectResumeUpload}
              disabled={isEnhancing}
              className="hidden"
            />
          </label>
        </div>
      ) : null}

      {enhanceBanner && (
        <div
          className={`rounded-xl border p-3.5 text-xs flex items-center justify-between gap-2 font-medium ${
            enhanceBanner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
              : 'border-slate-200 bg-slate-50 text-slate-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {enhanceBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={2} />
            ) : (
              <Info className="w-4 h-4 text-teal-600 shrink-0" strokeWidth={2} />
            )}
            <span>{enhanceBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setEnhanceBanner(null)}
            className="text-slate-400 hover:text-slate-600 p-1"
          >
            <X className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      )}

      {resetSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={2} />
          <span>All candidate information has been reset. Every field has been cleared.</span>
        </div>
      )}

      {savedSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={2} />
          <span>Profile changes saved successfully.</span>
        </div>
      )}

      {/* Segmented Section Navigation */}
      <div className="p-1 bg-slate-100 rounded-lg flex items-center gap-1 border border-slate-200/80 overflow-x-auto">
        {navSections.map(tab => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveSection(tab.key)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors shrink-0 ${
                isActive
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-teal-600' : 'text-slate-400'}`} strokeWidth={1.75} />
              <span>{tab.label}</span>
              {'count' in tab && tab.count !== undefined && tab.count > 0 && (
                <span className="font-mono text-[10px] text-slate-400 font-normal tabular-nums">
                  ({tab.count})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Personal Tab */}
      {activeSection === 'personal' && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-xs font-semibold text-slate-900">Contact & location</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">Primary information requested on almost all job applications.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Full name</label>
              <input
                type="text"
                value={data.personalInfo.fullName}
                onChange={e =>
                  setData({
                    ...data,
                    personalInfo: { ...data.personalInfo, fullName: e.target.value },
                  })
                }
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Email address</label>
              <input
                type="email"
                value={data.personalInfo.email}
                onChange={e =>
                  setData({
                    ...data,
                    personalInfo: { ...data.personalInfo, email: e.target.value },
                  })
                }
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Phone number</label>
              <input
                type="text"
                value={data.personalInfo.phone}
                onChange={e =>
                  setData({
                    ...data,
                    personalInfo: { ...data.personalInfo, phone: e.target.value },
                  })
                }
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Date of birth</label>
              <input
                type="text"
                value={data.personalInfo.dob || ''}
                placeholder="YYYY-MM-DD"
                onChange={e =>
                  setData({
                    ...data,
                    personalInfo: { ...data.personalInfo, dob: e.target.value },
                  })
                }
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">City</label>
              <input
                type="text"
                value={data.personalInfo.city}
                onChange={e =>
                  setData({
                    ...data,
                    personalInfo: { ...data.personalInfo, city: e.target.value },
                  })
                }
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">State / Province</label>
              <input
                type="text"
                value={data.personalInfo.state}
                onChange={e =>
                  setData({
                    ...data,
                    personalInfo: { ...data.personalInfo, state: e.target.value },
                  })
                }
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">LinkedIn profile URL</label>
              <input
                type="text"
                value={data.personalInfo.linkedinUrl || ''}
                onChange={e =>
                  setData({
                    ...data,
                    personalInfo: { ...data.personalInfo, linkedinUrl: e.target.value },
                  })
                }
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">GitHub profile URL</label>
              <input
                type="text"
                value={data.personalInfo.githubUrl || ''}
                onChange={e =>
                  setData({
                    ...data,
                    personalInfo: { ...data.personalInfo, githubUrl: e.target.value },
                  })
                }
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 font-mono text-[11px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Country</label>
              <input
                type="text"
                value={data.personalInfo.country || ''}
                onChange={e =>
                  setData({
                    ...data,
                    personalInfo: { ...data.personalInfo, country: e.target.value },
                  })
                }
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Portfolio / Website URL</label>
              <input
                type="text"
                value={data.personalInfo.portfolioUrl || ''}
                placeholder="https://..."
                onChange={e =>
                  setData({
                    ...data,
                    personalInfo: { ...data.personalInfo, portfolioUrl: e.target.value },
                  })
                }
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 font-mono text-[11px]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Education Tab */}
      {activeSection === 'education' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">Education history</h3>
              <p className="text-[11px] text-slate-500">Degree, college, specialization, and grades.</p>
            </div>
            <button
              onClick={addEducation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-current" strokeWidth={1.75} />
              <span>Add education</span>
            </button>
          </div>

          {data.education.map((edu, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <span className="text-xs font-semibold text-slate-800">Degree #{idx + 1}</span>
                <button
                  onClick={() => removeEducation(idx)}
                  className="text-slate-400 hover:text-red-600 p-1 rounded transition-colors"
                  title="Remove education entry"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Degree</label>
                  <input
                    type="text"
                    value={edu.degree}
                    onChange={e => {
                      const list = [...data.education];
                      list[idx].degree = e.target.value;
                      setData({ ...data, education: list });
                    }}
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">University</label>
                  <input
                    type="text"
                    value={!isInvalidInstitutionName(edu.university) ? edu.university : (!isInvalidInstitutionName(edu.college) ? edu.college : '')}
                    onChange={e => {
                      const list = [...data.education];
                      list[idx].university = e.target.value;
                      if (!list[idx].college) list[idx].college = e.target.value;
                      setData({ ...data, education: list });
                    }}
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">College / Institute</label>
                  <input
                    type="text"
                    value={(!isInvalidInstitutionName(edu.college) ? edu.college : '') || (!isInvalidInstitutionName(edu.university) ? edu.university : '')}
                    onChange={e => {
                      const list = [...data.education];
                      list[idx].college = e.target.value;
                      if (!list[idx].university) list[idx].university = e.target.value;
                      setData({ ...data, education: list });
                    }}
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Specialization / Major</label>
                  <input
                    type="text"
                    value={edu.specialization}
                    onChange={e => {
                      const list = [...data.education];
                      list[idx].specialization = e.target.value;
                      setData({ ...data, education: list });
                    }}
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Graduation year</label>
                  <input
                    type="text"
                    value={edu.graduationYear}
                    onChange={e => {
                      const list = [...data.education];
                      list[idx].graduationYear = e.target.value;
                      setData({ ...data, education: list });
                    }}
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 font-mono tabular-nums focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Grade (CGPA or %)</label>
                  <input
                    type="text"
                    value={edu.cgpa || edu.percentage || ''}
                    placeholder="e.g. 8.5 or 85%"
                    onChange={e => {
                      const list = [...data.education];
                      list[idx].cgpa = e.target.value;
                      setData({ ...data, education: list });
                    }}
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 font-mono tabular-nums focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Experience Tab */}
      {activeSection === 'experience' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">Work experience</h3>
              <p className="text-[11px] text-slate-500">Professional employment chronology.</p>
            </div>
            <button
              onClick={addExperience}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-current" strokeWidth={1.75} />
              <span>Add experience</span>
            </button>
          </div>

          {data.experience.length === 0 ? (
            <div className="rounded-xl border border-slate-200/80 bg-white p-8 text-center text-xs text-slate-500 shadow-xs">
              No work experience added yet. Click &ldquo;Add experience&rdquo; to add your previous or current roles.
            </div>
          ) : (
            data.experience.map((exp, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <span className="text-xs font-semibold text-slate-800">Role #{idx + 1}</span>
                  <button
                    onClick={() => removeExperience(idx)}
                    className="text-slate-400 hover:text-red-600 p-1 rounded transition-colors"
                    title="Remove experience entry"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Company name</label>
                    <input
                      type="text"
                      value={exp.company}
                      onChange={e => {
                        const list = [...data.experience];
                        list[idx].company = e.target.value;
                        setData({ ...data, experience: list });
                      }}
                      className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Job title / Role</label>
                    <input
                      type="text"
                      value={exp.title || exp.jobTitle || exp.role || ''}
                      onChange={e => {
                        const list = [...data.experience];
                        list[idx].title = e.target.value;
                        list[idx].jobTitle = e.target.value;
                        list[idx].role = e.target.value;
                        setData({ ...data, experience: list });
                      }}
                      className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Dates (Start - End)</label>
                    <input
                      type="text"
                      value={`${exp.startDate} - ${exp.endDate}`}
                      onChange={e => {
                        const list = [...data.experience];
                        const parts = e.target.value.split('-');
                        list[idx].startDate = parts[0]?.trim() || '';
                        list[idx].endDate = parts[1]?.trim() || 'Present';
                        setData({ ...data, experience: list });
                      }}
                      className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Responsibilities</label>
                  <textarea
                    rows={3}
                    value={Array.isArray(exp.responsibilities) ? exp.responsibilities.join('\n') : (exp.responsibilities || '')}
                    onChange={e => {
                      const list = [...data.experience];
                      list[idx].responsibilities = e.target.value;
                      setData({ ...data, experience: list });
                    }}
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 resize-y"
                  />
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Skills Tab */}
      {activeSection === 'skills' && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-xs font-semibold text-slate-900">Technical skills</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">Categorized skills used during keyword and dropdown matching.</p>
          </div>

          <form onSubmit={addSkill} className="flex gap-2">
            <select
              value={selectedSkillCategory}
              onChange={e => setSelectedSkillCategory(e.target.value as any)}
              className="text-xs rounded-lg border border-slate-200 px-3 py-2 bg-slate-50 text-slate-800 font-medium focus:outline-none focus:border-teal-500"
            >
              <option value="languages">Languages</option>
              <option value="frameworks">Frameworks</option>
              <option value="databases">Databases</option>
              <option value="cloud">Cloud</option>
              <option value="tools">Tools</option>
            </select>
            <input
              type="text"
              placeholder="e.g. Docker, PostgreSQL, React..."
              value={newSkillInput}
              onChange={e => setNewSkillInput(e.target.value)}
              className="flex-1 text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
            />
            <button
              type="submit"
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-medium transition-colors shadow-xs"
            >
              Add skill
            </button>
          </form>

          <div className="space-y-4 pt-1">
            {(['languages', 'frameworks', 'databases', 'cloud', 'tools'] as const).map(cat => (
              <div key={cat} className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-700 capitalize tracking-wide">{cat}</span>
                <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                  {(data.skills[cat] || []).length === 0 ? (
                    <span className="text-[11px] text-slate-400 italic">None added</span>
                  ) : (
                    (data.skills[cat] || []).map(skill => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-800 text-xs font-medium border border-slate-200/80"
                      >
                        <span>{skill}</span>
                        <button
                          type="button"
                          onClick={() => removeSkill(cat, skill)}
                          className="text-slate-400 hover:text-red-500 transition-colors p-0.5 rounded"
                          title="Remove skill"
                        >
                          <X className="w-3 h-3 text-current" strokeWidth={2} />
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Projects Tab */}
      {activeSection === 'projects' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">Key engineering projects</h3>
              <p className="text-[11px] text-slate-500">Notable personal, academic, or open-source projects.</p>
            </div>
            <button
              onClick={addProject}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-current" strokeWidth={1.75} />
              <span>Add project</span>
            </button>
          </div>

          {data.projects.map((proj, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-semibold text-slate-800">Project #{idx + 1}</span>
                <button
                  onClick={() => removeProject(idx)}
                  className="text-slate-400 hover:text-red-600 p-1 rounded transition-colors"
                  title="Remove project"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Project name</label>
                  <input
                    type="text"
                    value={proj.name}
                    onChange={e => {
                      const list = [...data.projects];
                      list[idx].name = e.target.value;
                      setData({ ...data, projects: list });
                    }}
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">GitHub / Live URL</label>
                  <input
                    type="text"
                    value={proj.githubUrl || proj.liveUrl || ''}
                    onChange={e => {
                      const list = [...data.projects];
                      const val = e.target.value;
                      if (val.includes('github.com')) {
                        list[idx].githubUrl = val;
                      } else {
                        list[idx].liveUrl = val;
                      }
                      setData({ ...data, projects: list });
                    }}
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 font-mono text-[11px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Technologies used (comma separated)</label>
                <input
                  type="text"
                  value={(proj.technologies || []).join(', ')}
                  onChange={e => {
                    const list = [...data.projects];
                    list[idx].technologies = e.target.value.split(',').map(t => t.trim()).filter(Boolean);
                    setData({ ...data, projects: list });
                  }}
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={proj.description}
                  onChange={e => {
                    const list = [...data.projects];
                    list[idx].description = e.target.value;
                    setData({ ...data, projects: list });
                  }}
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 resize-y"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-red-600 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" strokeWidth={2} />
                <span>Reset all information & clear fields?</span>
              </div>
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <p>
                This will immediately clear every single field in your profile and erase all saved data on this computer:
              </p>
              <ul className="list-disc list-inside space-y-1 text-slate-500 pl-1">
                <li>Personal info (Name, Email, Phone, Location, Links)</li>
                <li>Education, Work Experience, Internships, Projects, and Skills</li>
                <li>Saved application drafts and uploaded resume files</li>
              </ul>
              <p className="font-semibold text-red-700 pt-1">
                Every field will become completely blank and brand new. This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={isResetting}
                onClick={() => setShowResetConfirm(false)}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isResetting}
                onClick={handleResetInfo}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-medium shadow-xs transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isResetting ? 'Resetting...' : 'Yes, reset everything'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
