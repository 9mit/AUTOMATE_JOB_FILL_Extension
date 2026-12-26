import { useState, useEffect, useRef } from 'react';
import {
  UploadCloud,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  RefreshCw,
  Edit3,
  Save,
  Info,
  Briefcase,
  Award,
  Sparkles,
  X,
  ArrowRight,
} from 'lucide-react';
import { parsePdf } from '../../services/parser/pdfParser';
import { parseDocx } from '../../services/parser/docxParser';
import { extractFromResumeText, isInvalidInstitutionName } from '../../services/parser/resumeExtractor';
import { saveResume, saveCandidateProfile, deleteResume } from '../../services/db';
import { AIEnhanceService, getSecureAIConfig } from '../../services/ai';
import type { CandidateProfile } from '../../types';
import type { ExtractedResumeData } from '../../services/parser/types';
import type { StoredResume } from '../../services/db';

interface Props {
  profile: CandidateProfile;
  latestResume?: StoredResume;
  onProfileUpdated: (p: CandidateProfile) => void;
  onResumeDeleted: () => void;
  onResumeUploaded?: (r: StoredResume) => void;
  onNavigate?: (tab: string) => void;
}

export default function ResumeUploadTab({
  profile,
  latestResume,
  onProfileUpdated,
  onResumeDeleted,
  onResumeUploaded,
  onNavigate,
}: Props) {
  const [isParsing, setIsParsing] = useState(false);
  const [extractedData, setExtractedData] = useState<ExtractedResumeData | null>(null);
  const [editableProfile, setEditableProfile] = useState<CandidateProfile | null>(null);
  const [currentRawText, setCurrentRawText] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [enhanceBanner, setEnhanceBanner] = useState<{ type: 'success' | 'info'; text: string } | null>(null);

  const editableProfileRef = useRef<CandidateProfile | null>(editableProfile);
  editableProfileRef.current = editableProfile;

  useEffect(() => {
    return () => {
      if (editableProfileRef.current) {
        const hasData =
          Boolean(editableProfileRef.current.personalInfo.fullName?.trim()) ||
          Boolean(editableProfileRef.current.personalInfo.email?.trim()) ||
          editableProfileRef.current.education.length > 0 ||
          editableProfileRef.current.experience.length > 0;
        if (hasData) {
          saveCandidateProfile(editableProfileRef.current).catch(() => {});
          onProfileUpdated(editableProfileRef.current);
        }
      }
    };
  }, []);

  useEffect(() => {
    if (!latestResume && !profile.resumeFileName) {
      setExtractedData(null);
      setEditableProfile(null);
      setCurrentRawText('');
    } else {
      if (latestResume?.rawText) {
        setCurrentRawText(latestResume.rawText);
      }
      if (!editableProfile && (profile.resumeFileName || latestResume)) {
        setEditableProfile(profile);
      } else if (editableProfile && profile.updatedAt && profile.updatedAt !== editableProfile.updatedAt) {
        setEditableProfile(profile);
      }
    }
  }, [latestResume, profile.resumeFileName, profile.updatedAt]);

  const handleNavigateToProfile = async () => {
    if (editableProfile) {
      await saveCandidateProfile(editableProfile);
      onProfileUpdated(editableProfile);
    }
    onNavigate?.('profile');
  };

  const handleEnhanceWithAI = async () => {
    const rawText = latestResume?.rawText || extractedData?.rawText || currentRawText || '';
    if (!rawText.trim()) {
      setEnhanceBanner({
        type: 'info',
        text: 'Please upload a resume first to extract and enhance credentials.',
      });
      return;
    }

    setIsEnhancing(true);
    setEnhanceBanner(null);
    try {
      const result = await AIEnhanceService.enhanceResumeText(rawText, editableProfile || profile);
      setEditableProfile(result.profile);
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
        text: `Enhancement fallback: ${err?.message || 'Using deterministic extraction baseline.'}`,
      });
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setIsParsing(true);
    setSaveSuccess(false);

    try {
      const fileName = file.name;
      const fileExt = fileName.split('.').pop()?.toLowerCase();
      const arrayBuffer = await file.arrayBuffer();

      let text = '';
      if (fileExt === 'pdf') {
        text = await parsePdf(arrayBuffer);
      } else if (fileExt === 'docx') {
        text = await parseDocx(arrayBuffer);
      } else if (fileExt === 'txt') {
        text = new TextDecoder('utf-8').decode(arrayBuffer);
      } else {
        throw new Error('Unsupported file format. Please upload a PDF, Word (.docx), or text file.');
      }

      if (!text || text.trim().length === 0) {
        throw new Error('Could not read text from this file. Please make sure your resume contains selectable text rather than scanned raster images.');
      }

      // Store resume locally
      const stored: StoredResume = {
        id: `resume_${Date.now()}`,
        fileName: file.name,
        fileType: fileExt,
        fileSize: file.size,
        rawText: text,
        uploadedAt: new Date().toISOString(),
      };
      await saveResume(stored);
      setCurrentRawText(text);
      onResumeUploaded?.(stored);

      // Run deterministic resume intelligence extractor
      const extracted = extractFromResumeText(text);
      setExtractedData(extracted);

      // Merge into a candidate profile copy for review & edit
      const mergedPersonalInfo: any = { ...profile.personalInfo };
      for (const [key, val] of Object.entries(extracted.personalInfo)) {
        if (val !== undefined && val !== null && (typeof val !== 'string' || val.trim().length > 0)) {
          mergedPersonalInfo[key] = val;
        }
      }

      const updated: CandidateProfile = {
        ...profile,
        personalInfo: mergedPersonalInfo,
        education: extracted.education.length > 0 ? extracted.education : profile.education,
        experience: extracted.experience.length > 0 ? extracted.experience : profile.experience,
        internships: extracted.internships.length > 0 ? extracted.internships : profile.internships,
        projects: extracted.projects.length > 0 ? extracted.projects : profile.projects,
        skills: {
          languages: Array.from(new Set([...(profile.skills?.languages || []), ...(extracted.skills?.languages || [])])),
          frameworks: Array.from(new Set([...(profile.skills?.frameworks || []), ...(extracted.skills?.frameworks || [])])),
          libraries: Array.from(new Set([...(profile.skills?.libraries || []), ...(extracted.skills?.libraries || [])])),
          databases: Array.from(new Set([...(profile.skills?.databases || []), ...(extracted.skills?.databases || [])])),
          cloud: Array.from(new Set([...(profile.skills?.cloud || []), ...(extracted.skills?.cloud || [])])),
          tools: Array.from(new Set([...(profile.skills?.tools || []), ...(extracted.skills?.tools || [])])),
        },
        certifications: extracted.certifications.length > 0 ? extracted.certifications : profile.certifications,
        commonQuestions: {
          ...profile.commonQuestions,
          aboutYourself: extracted.summary || profile.commonQuestions?.aboutYourself || '',
        },
        resumeFileName: file.name,
        resumeFileDate: new Date().toISOString(),
      };

      setEditableProfile(updated);
      await saveCandidateProfile(updated);
      onProfileUpdated(updated);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);

      // If an AI API key is configured, perform deep semantic enhancement automatically
      getSecureAIConfig().then(aiCfg => {
        if (aiCfg?.apiKey) {
          AIEnhanceService.enhanceResumeText(text, updated).then(enhancedRes => {
            if (enhancedRes && !enhancedRes.fallback && enhancedRes.profile) {
              setEditableProfile(enhancedRes.profile);
              saveCandidateProfile(enhancedRes.profile).catch(() => {});
              onProfileUpdated(enhancedRes.profile);
            }
          }).catch(() => {});
        }
      }).catch(() => {});
    } catch (err: any) {
      console.error('Resume parsing failed:', err);
      setErrorMessage(err?.message || 'Failed to process resume file.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleSaveToProfile = async () => {
    if (!editableProfile) return;
    await saveCandidateProfile(editableProfile);
    onProfileUpdated(editableProfile);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleDeleteResume = async () => {
    if (latestResume) {
      await deleteResume(latestResume.id);
    }
    const cleanProfile: CandidateProfile = {
      ...profile,
      resumeFileName: undefined,
      resumeFileDate: undefined,
    };
    await saveCandidateProfile(cleanProfile);
    onProfileUpdated(cleanProfile);
    onResumeDeleted();
    setExtractedData(null);
    setEditableProfile(null);
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-slate-200/80 pb-4">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Resume intelligence</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Upload your resume in PDF or Word format to extract structured credentials. Stored solely in local IndexedDB.
        </p>
      </div>

      {/* Current Stored Resume Info */}
      {(latestResume || profile.resumeFileName) && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200/80 text-teal-700 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {latestResume?.fileName || profile.resumeFileName}
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                <span>Uploaded {new Date(latestResume?.uploadedAt || profile.resumeFileDate || '').toLocaleDateString()}</span>
                {latestResume?.fileSize && (
                  <>
                    <span>•</span>
                    <span className="font-mono tabular-nums">{formatFileSize(latestResume.fileSize)}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleDeleteResume}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 text-xs font-medium transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Delete resume</span>
            </button>
          </div>
        </div>
      )}

      {/* Upload Dropzone */}
      <div className="rounded-xl border border-dashed border-slate-300 hover:border-slate-400 bg-white p-8 text-center transition-colors cursor-pointer relative group">
        <input
          type="file"
          accept=".pdf,.docx,.txt"
          onChange={handleFileUpload}
          disabled={isParsing}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <div className="flex flex-col items-center justify-center space-y-2.5">
          <div className="w-11 h-11 rounded-xl bg-slate-100 group-hover:bg-slate-200/70 text-slate-700 flex items-center justify-center transition-colors">
            {isParsing ? (
              <RefreshCw className="w-5 h-5 animate-spin text-teal-600" strokeWidth={2} />
            ) : (
              <UploadCloud className="w-5 h-5" strokeWidth={1.75} />
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-900">
              {isParsing ? 'Extracting credentials from resume...' : 'Click or drop your resume here'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Supports PDF and Word (.docx) files up to 10 MB</p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-[10px] font-medium text-slate-600 border border-slate-200">
            <Info className="w-3 h-3 text-slate-500" strokeWidth={1.75} />
            <span>100% private. Processed on-device without remote servers.</span>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-700 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" strokeWidth={1.75} />
          <div>{errorMessage}</div>
        </div>
      )}

      {saveSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-800 flex items-center justify-between gap-2 font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={2} />
            <span>Extracted credentials saved to candidate profile.</span>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={handleNavigateToProfile}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 underline ml-2"
            >
              <span>View Candidate Profile</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          )}
        </div>
      )}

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

      {/* Extraction Review Section */}
      {editableProfile && (
        <div className="space-y-5 pt-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Review extracted details</h2>
              <p className="text-xs text-slate-500">Verify extracted fields before saving to candidate profile.</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleEnhanceWithAI}
                disabled={isEnhancing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100/80 text-teal-800 font-medium text-xs border border-teal-200/80 transition-colors shadow-xs disabled:opacity-50"
                title="Deep semantic enhancement with AI model"
              >
                <Sparkles className={`w-3.5 h-3.5 text-teal-600 ${isEnhancing ? 'animate-spin' : ''}`} strokeWidth={1.75} />
                <span>{isEnhancing ? 'Enhancing...' : 'Enhance details with AI'}</span>
              </button>
              <button
                onClick={handleSaveToProfile}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs shadow-xs transition-colors"
              >
                <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Save to profile</span>
              </button>
              {onNavigate && (
                <button
                  type="button"
                  onClick={handleNavigateToProfile}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-medium transition-colors"
                >
                  <span>Candidate profile</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>

          {/* Uncertainty Warnings */}
          {extractedData?.uncertainFields && extractedData.uncertainFields.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" strokeWidth={2} />
                <span>Verification recommended for the following fields:</span>
              </div>
              <ul className="text-xs text-amber-800 space-y-0.5 list-disc list-inside">
                {extractedData.uncertainFields.map((u, i) => (
                  <li key={i}>{u.reason}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Personal Info Form */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-2">
              <Edit3 className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
              <span>Personal details</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Full name</label>
                <input
                  type="text"
                  value={editableProfile.personalInfo.fullName}
                  onChange={e =>
                    setEditableProfile({
                      ...editableProfile,
                      personalInfo: { ...editableProfile.personalInfo, fullName: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Email address</label>
                <input
                  type="email"
                  value={editableProfile.personalInfo.email}
                  onChange={e =>
                    setEditableProfile({
                      ...editableProfile,
                      personalInfo: { ...editableProfile.personalInfo, email: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Phone number</label>
                <input
                  type="text"
                  value={editableProfile.personalInfo.phone}
                  onChange={e =>
                    setEditableProfile({
                      ...editableProfile,
                      personalInfo: { ...editableProfile.personalInfo, phone: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Date of birth</label>
                <input
                  type="text"
                  value={editableProfile.personalInfo.dob || ''}
                  placeholder="YYYY-MM-DD"
                  onChange={e =>
                    setEditableProfile({
                      ...editableProfile,
                      personalInfo: { ...editableProfile.personalInfo, dob: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">City</label>
                <input
                  type="text"
                  value={editableProfile.personalInfo.city}
                  onChange={e =>
                    setEditableProfile({
                      ...editableProfile,
                      personalInfo: { ...editableProfile.personalInfo, city: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">State / Province</label>
                <input
                  type="text"
                  value={editableProfile.personalInfo.state}
                  onChange={e =>
                    setEditableProfile({
                      ...editableProfile,
                      personalInfo: { ...editableProfile.personalInfo, state: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Country</label>
                <input
                  type="text"
                  value={editableProfile.personalInfo.country}
                  onChange={e =>
                    setEditableProfile({
                      ...editableProfile,
                      personalInfo: { ...editableProfile.personalInfo, country: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">LinkedIn URL</label>
                <input
                  type="text"
                  value={editableProfile.personalInfo.linkedinUrl || ''}
                  onChange={e =>
                    setEditableProfile({
                      ...editableProfile,
                      personalInfo: { ...editableProfile.personalInfo, linkedinUrl: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">GitHub URL</label>
                <input
                  type="text"
                  value={editableProfile.personalInfo.githubUrl || ''}
                  onChange={e =>
                    setEditableProfile({
                      ...editableProfile,
                      personalInfo: { ...editableProfile.personalInfo, githubUrl: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>
            </div>
          </div>

          {/* Education Entries */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">
              Education credentials ({editableProfile.education.length})
            </h3>
            {editableProfile.education.map((edu, idx) => (
              <div key={idx} className="p-3.5 rounded-lg border border-slate-100 bg-slate-50/70 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Degree</label>
                    <input
                      type="text"
                      value={edu.degree}
                      onChange={e => {
                        const edus = [...editableProfile.education];
                        edus[idx].degree = e.target.value;
                        setEditableProfile({ ...editableProfile, education: edus });
                      }}
                      className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">University / College</label>
                    <input
                      type="text"
                      value={(!isInvalidInstitutionName(edu.college) ? edu.college : '') || (!isInvalidInstitutionName(edu.university) ? edu.university : '')}
                      onChange={e => {
                        const edus = [...editableProfile.education];
                        edus[idx].university = e.target.value;
                        edus[idx].college = e.target.value;
                        setEditableProfile({ ...editableProfile, education: edus });
                      }}
                      className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Graduation year</label>
                    <input
                      type="text"
                      value={edu.graduationYear}
                      onChange={e => {
                        const edus = [...editableProfile.education];
                        edus[idx].graduationYear = e.target.value;
                        setEditableProfile({ ...editableProfile, education: edus });
                      }}
                      className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Work Experience Entries */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-2">
              <Briefcase className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
              <span>Work experience ({editableProfile.experience.length})</span>
            </h3>
            {editableProfile.experience.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No work experience detected in document.</p>
            ) : (
              editableProfile.experience.map((exp, idx) => (
                <div key={idx} className="p-3.5 rounded-lg border border-slate-100 bg-slate-50/70 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">Company name</label>
                      <input
                        type="text"
                        value={exp.company}
                        onChange={e => {
                          const exps = [...editableProfile.experience];
                          exps[idx].company = e.target.value;
                          setEditableProfile({ ...editableProfile, experience: exps });
                        }}
                        className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">Job title / Role</label>
                      <input
                        type="text"
                        value={exp.title || exp.jobTitle || exp.role || ''}
                        onChange={e => {
                          const exps = [...editableProfile.experience];
                          exps[idx].title = e.target.value;
                          exps[idx].jobTitle = e.target.value;
                          exps[idx].role = e.target.value;
                          setEditableProfile({ ...editableProfile, experience: exps });
                        }}
                        className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">Dates</label>
                      <input
                        type="text"
                        value={exp.endDate ? `${exp.startDate} - ${exp.endDate}` : exp.startDate}
                        onChange={e => {
                          const exps = [...editableProfile.experience];
                          const parts = e.target.value.split('-');
                          exps[idx].startDate = parts[0]?.trim() || '';
                          exps[idx].endDate = parts[1]?.trim() || '';
                          exps[idx].isCurrent = /present|current/i.test(exps[idx].endDate);
                          setEditableProfile({ ...editableProfile, experience: exps });
                        }}
                        className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Responsibilities</label>
                    <textarea
                      rows={3}
                      value={exp.responsibilities}
                      onChange={e => {
                        const exps = [...editableProfile.experience];
                        exps[idx].responsibilities = e.target.value;
                        setEditableProfile({ ...editableProfile, experience: exps });
                      }}
                      className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white resize-y"
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Projects Entries */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-2">
              <Award className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
              <span>Projects ({editableProfile.projects.length})</span>
            </h3>
            {editableProfile.projects.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No projects detected in document.</p>
            ) : (
              editableProfile.projects.map((proj, idx) => (
                <div key={idx} className="p-3.5 rounded-lg border border-slate-100 bg-slate-50/70 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">Project name</label>
                      <input
                        type="text"
                        value={proj.name}
                        onChange={e => {
                          const projs = [...editableProfile.projects];
                          projs[idx].name = e.target.value;
                          setEditableProfile({ ...editableProfile, projects: projs });
                        }}
                        className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">GitHub / Live URL</label>
                      <input
                        type="text"
                        value={proj.githubUrl || proj.liveUrl || ''}
                        onChange={e => {
                          const projs = [...editableProfile.projects];
                          const val = e.target.value;
                          if (val.includes('github.com')) {
                            projs[idx].githubUrl = val;
                          } else {
                            projs[idx].liveUrl = val;
                          }
                          setEditableProfile({ ...editableProfile, projects: projs });
                        }}
                        className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">Technologies</label>
                      <input
                        type="text"
                        value={(proj.technologies || []).join(', ')}
                        onChange={e => {
                          const projs = [...editableProfile.projects];
                          projs[idx].technologies = e.target.value.split(',').map(t => t.trim()).filter(Boolean);
                          setEditableProfile({ ...editableProfile, projects: projs });
                        }}
                        className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={proj.description}
                      onChange={e => {
                        const projs = [...editableProfile.projects];
                        projs[idx].description = e.target.value;
                        setEditableProfile({ ...editableProfile, projects: projs });
                      }}
                      className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white resize-y"
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Technical Skills Extracted */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">Extracted skills</h3>
            <div className="flex flex-wrap gap-1.5">
              {[
                ...editableProfile.skills.languages,
                ...editableProfile.skills.frameworks,
                ...editableProfile.skills.databases,
                ...editableProfile.skills.cloud,
                ...editableProfile.skills.tools,
              ].map((skill, sIdx) => (
                <span
                  key={sIdx}
                  className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-xs font-medium"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
