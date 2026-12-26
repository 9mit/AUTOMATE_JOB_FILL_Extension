import { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Save,
  Loader2,
  ArrowRight,
  Sparkles,
  RotateCcw,
  FileText,
  AlertCircle,
  X,
  Plus,
  Trash2,
  Search,
} from 'lucide-react';
import type { CandidateProfile } from '../../types';
import { saveCandidateProfile, createEmptyProfile, normalizeQuestionKey } from '../../services/db';

interface Props {
  profile: CandidateProfile;
  onProfileUpdated: (p: CandidateProfile) => void;
  onNavigate?: (tab: string) => void;
}

function ensureFullProfile(p?: CandidateProfile | null): CandidateProfile {
  const empty = createEmptyProfile();
  if (!p) return empty;
  return {
    ...empty,
    ...p,
    personalInfo: { ...empty.personalInfo, ...(p.personalInfo || {}) },
    preferences: { ...empty.preferences, ...(p.preferences || {}) },
    commonQuestions: {
      ...empty.commonQuestions,
      ...(p.commonQuestions || {}),
      customAnswers: {
        ...(empty.commonQuestions.customAnswers || {}),
        ...(p.commonQuestions?.customAnswers || {}),
      },
    },
  };
}

export default function QuestionWizardTab({ profile, onProfileUpdated, onNavigate }: Props) {
  const [data, setData] = useState<CandidateProfile>(() => ensureFullProfile(profile));
  const [currentStep, setCurrentStep] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [customSearch, setCustomSearch] = useState('');
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');

  const dataRef = useRef<CandidateProfile>(data);
  dataRef.current = data;

  useEffect(() => {
    setData(ensureFullProfile(profile));
  }, [profile]);

  useEffect(() => {
    return () => {
      if (dataRef.current) {
        saveCandidateProfile(dataRef.current).catch(() => {});
        onProfileUpdated(dataRef.current);
      }
    };
  }, []);

  const steps = [
    { id: 'preferences', title: '1. Job preferences' },
    { id: 'employment', title: '2. Salary & notice' },
    { id: 'screening1', title: '3. About yourself' },
    { id: 'screening2', title: '4. Role & goals' },
    { id: 'screening3', title: '5. Strengths & projects' },
  ];

  const handleSave = async (isFinalStep = false) => {
    setIsSaving(true);
    setSaveError(null);
    try {
      const fullData = ensureFullProfile(data);
      await saveCandidateProfile(fullData);
      onProfileUpdated(fullData);
      setJustSaved(true);
      setToastMessage(isFinalStep ? 'All screening answers saved successfully.' : 'Answers saved to candidate profile.');
      setTimeout(() => setJustSaved(false), 2500);
      setTimeout(() => setToastMessage(null), 3500);

      if (isFinalStep) {
        setIsFinished(true);
        try {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch {}
      }
    } catch (err: any) {
      console.error('Failed to save common questions:', err);
      setSaveError(err?.message || 'Failed to save answers to local storage.');
      setToastMessage(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAndNext = async () => {
    await handleSave(false);
    setCurrentStep(prev => Math.min(steps.length - 1, prev + 1));
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  // Calculate questionnaire completion %
  const totalQuestions = 18;
  const answeredCount = [
    data.preferences?.preferredLocation,
    data.preferences?.willingToRelocate,
    data.preferences?.workplaceType,
    data.preferences?.shiftPreference,
    data.preferences?.willingToTravel,
    data.preferences?.preferredJobCategory,
    data.preferences?.currentSalary,
    data.preferences?.expectedSalary,
    data.preferences?.noticePeriodDays,
    data.preferences?.earliestJoiningDate,
    data.commonQuestions?.aboutYourself,
    data.commonQuestions?.whyJoinCompany,
    data.commonQuestions?.whyInterestedInRole,
    data.commonQuestions?.strengths,
    data.commonQuestions?.careerGoals,
    data.commonQuestions?.problemSolved,
    data.commonQuestions?.mostImportantProject,
    data.commonQuestions?.whatMakesYouSuitable,
  ].filter(val => typeof val === 'string' && val.trim().length > 0).length;

  const progressPct = Math.round((answeredCount / totalQuestions) * 100);

  const customAnswerEntries = Object.entries(data.commonQuestions?.customAnswers || {});
  const filteredCustomEntries = customAnswerEntries.filter(([q, a]) => {
    if (!customSearch.trim()) return true;
    const query = customSearch.toLowerCase().trim();
    return q.toLowerCase().includes(query) || a.toLowerCase().includes(query);
  });

  const handleAddCustomAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = newQuestion.trim();
    const a = newAnswer.trim();
    if (!q || !a) return;
    const norm = normalizeQuestionKey(q);
    const updatedCustom: Record<string, string> = { ...(data.commonQuestions?.customAnswers || {}) };
    for (const existingKey of Object.keys(updatedCustom)) {
      if (normalizeQuestionKey(existingKey) === norm && existingKey !== q) {
        delete updatedCustom[existingKey];
      }
    }
    updatedCustom[q] = a;
    const updatedProfile: CandidateProfile = {
      ...data,
      commonQuestions: {
        ...data.commonQuestions,
        customAnswers: updatedCustom,
      },
    };
    setData(updatedProfile);
    await saveCandidateProfile(updatedProfile);
    onProfileUpdated(updatedProfile);
    setNewQuestion('');
    setNewAnswer('');
    setToastMessage('Learned question and response saved.');
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleUpdateCustomAnswer = async (questionKey: string, value: string) => {
    const updatedCustom = {
      ...(data.commonQuestions?.customAnswers || {}),
      [questionKey]: value,
    };
    const updatedProfile: CandidateProfile = {
      ...data,
      commonQuestions: {
        ...data.commonQuestions,
        customAnswers: updatedCustom,
      },
    };
    setData(updatedProfile);
    await saveCandidateProfile(updatedProfile);
    onProfileUpdated(updatedProfile);
  };

  const handleDeleteCustomAnswer = async (questionKey: string) => {
    const updatedCustom = { ...(data.commonQuestions?.customAnswers || {}) };
    delete updatedCustom[questionKey];
    const updatedProfile: CandidateProfile = {
      ...data,
      commonQuestions: {
        ...data.commonQuestions,
        customAnswers: updatedCustom,
      },
    };
    setData(updatedProfile);
    await saveCandidateProfile(updatedProfile);
    onProfileUpdated(updatedProfile);
  };

  return (
    <div className="space-y-6">
      {/* Header & Progress */}
      <div className="border-b border-slate-200/80 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Common questions</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Answer recurring screening questions once to enable accurate automated form answers.
            </p>
          </div>
          <button
            onClick={() => handleSave(false)}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-medium text-xs shadow-xs transition-colors"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-white" strokeWidth={2} />
                <span>Saving...</span>
              </>
            ) : justSaved && !isFinished ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-white" strokeWidth={2} />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5 text-white" strokeWidth={1.75} />
                <span>Save answers</span>
              </>
            )}
          </button>
        </div>

        {/* Progress Bar */}
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600">Questionnaire completion</span>
            <span className="font-mono text-teal-700 font-semibold tabular-nums">
              {progressPct}% ({answeredCount}/{totalQuestions} answered)
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-teal-600 transition-all duration-300 rounded-full"
              style={{ width: `${progressPct}%` }}
            ></div>
          </div>
        </div>
      </div>

      {saveError && (
        <div className="rounded-xl border border-red-200 bg-red-50/80 p-3 text-xs text-red-800 flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" strokeWidth={2} />
          <span>{saveError}</span>
        </div>
      )}

      {/* When finished, show completion confirmation card */}
      {isFinished ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                <CheckCircle2 className="w-6 h-6 text-emerald-600" strokeWidth={2} />
              </div>
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                  <span>Questionnaire complete</span>
                </div>
                <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
                  Screening answers saved to profile
                </h2>
                <p className="text-xs text-slate-500 max-w-xl leading-relaxed">
                  Your job preferences, compensation details, and screening answers are securely saved in your local database. AutoFillBot will use these answers to automatically complete matching portal questions.
                </p>
              </div>
            </div>

            <div className="flex sm:flex-col items-center sm:items-end justify-between border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
              <span className="text-[11px] font-medium text-slate-500">Total Completion</span>
              <span className="text-xl font-bold text-teal-700 font-mono tabular-nums">{progressPct}%</span>
              <span className="text-[11px] text-slate-400 font-mono">({answeredCount}/{totalQuestions} answered)</span>
            </div>
          </div>

          {/* Summary Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 space-y-2">
              <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
                <span>Job preferences & compensation</span>
              </h4>
              <div className="text-xs text-slate-600 space-y-1.5">
                <div><span className="text-slate-400">Location:</span> {data.preferences?.preferredLocation || 'Not specified'}</div>
                <div><span className="text-slate-400">Workplace:</span> {data.preferences?.workplaceType || 'Hybrid'}</div>
                <div><span className="text-slate-400">Notice period:</span> {data.preferences?.noticePeriodDays ? `${data.preferences.noticePeriodDays} days` : 'Immediate'}</div>
                <div><span className="text-slate-400">Expected salary:</span> {data.preferences?.expectedSalary || 'Negotiable'}</div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 space-y-2">
              <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
                <span>Screening & highlights</span>
              </h4>
              <div className="text-xs text-slate-600 space-y-1.5">
                <div className="truncate"><span className="text-slate-400">About:</span> {data.commonQuestions?.aboutYourself ? `${data.commonQuestions.aboutYourself.substring(0, 45)}...` : 'Configured'}</div>
                <div className="truncate"><span className="text-slate-400">Key strengths:</span> {data.commonQuestions?.strengths ? `${data.commonQuestions.strengths.substring(0, 45)}...` : 'Configured'}</div>
                <div className="truncate"><span className="text-slate-400">Impactful project:</span> {data.commonQuestions?.mostImportantProject ? `${data.commonQuestions.mostImportantProject.substring(0, 45)}...` : 'Configured'}</div>
                <div className="truncate"><span className="text-slate-400">Role fit:</span> {data.commonQuestions?.whatMakesYouSuitable ? `${data.commonQuestions.whatMakesYouSuitable.substring(0, 45)}...` : 'Configured'}</div>
              </div>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
            <button
              onClick={() => setIsFinished(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors shadow-xs"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
              <span>Modify answers</span>
            </button>

            <div className="flex items-center gap-2.5">
              {onNavigate && (
                <button
                  onClick={() => onNavigate('onboarding')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors shadow-xs"
                >
                  <span>Return to overview</span>
                </button>
              )}
              {onNavigate && (
                <button
                  onClick={() => onNavigate('review')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium transition-colors shadow-xs"
                >
                  <span>Review profile credentials</span>
                  <ArrowRight className="w-3.5 h-3.5 text-white" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Step Indicator */}
          <div className="p-1 bg-slate-100 rounded-lg flex items-center gap-1 border border-slate-200/80 overflow-x-auto">
            {steps.map((st, i) => (
              <button
                key={st.id}
                onClick={() => setCurrentStep(i)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  currentStep === i
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/60 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                }`}
              >
                {st.title}
              </button>
            ))}
          </div>

          {/* Step 1: Job Preferences */}
          {currentStep === 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-semibold text-slate-900">Job preferences</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Location, workplace type, and shift flexibility.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Preferred work location <span className="text-teal-600">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Mumbai, Bengaluru, Hyderabad, Delhi"
                    value={data.preferences?.preferredLocation || ''}
                    onChange={e =>
                      setData({
                        ...data,
                        preferences: { ...data.preferences, preferredLocation: e.target.value },
                      })
                    }
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Willingness to relocate <span className="text-teal-600">*</span>
                  </label>
                  <select
                    value={data.preferences?.willingToRelocate || 'yes'}
                    onChange={e =>
                      setData({
                        ...data,
                        preferences: { ...data.preferences, willingToRelocate: e.target.value as any },
                      })
                    }
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500"
                  >
                    <option value="yes">Yes, open to relocate</option>
                    <option value="no">No, only preferred city</option>
                    <option value="negotiable">Open to discussion</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Workplace type</label>
                  <select
                    value={data.preferences?.workplaceType || 'hybrid'}
                    onChange={e =>
                      setData({
                        ...data,
                        preferences: { ...data.preferences, workplaceType: e.target.value as any },
                      })
                    }
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500"
                  >
                    <option value="hybrid">Hybrid (Office + Remote)</option>
                    <option value="office">Work from office</option>
                    <option value="remote">Remote (Work from home)</option>
                    <option value="any">Flexible with any model</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Work shift</label>
                  <select
                    value={data.preferences?.shiftPreference || 'day'}
                    onChange={e =>
                      setData({
                        ...data,
                        preferences: { ...data.preferences, shiftPreference: e.target.value as any },
                      })
                    }
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500"
                  >
                    <option value="day">Day shift</option>
                    <option value="rotational">Rotational shift</option>
                    <option value="night">Night shift</option>
                    <option value="flexible">Flexible</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Travel preference</label>
                  <select
                    value={data.preferences?.willingToTravel || 'moderate'}
                    onChange={e =>
                      setData({
                        ...data,
                        preferences: { ...data.preferences, willingToTravel: e.target.value as any },
                      })
                    }
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500"
                  >
                    <option value="moderate">Occasional travel</option>
                    <option value="yes">Open to frequent travel</option>
                    <option value="no">No travel preferred</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Preferred job category</label>
                  <input
                    type="text"
                    placeholder="e.g. Software Engineering, Data Analysis"
                    value={data.preferences?.preferredJobCategory || ''}
                    onChange={e =>
                      setData({
                        ...data,
                        preferences: { ...data.preferences, preferredJobCategory: e.target.value },
                      })
                    }
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Salary & Notice */}
          {currentStep === 1 && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-semibold text-slate-900">Salary & notice period</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Compensation metrics and availability.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Current salary (per year)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 8.5 LPA or 850000"
                    value={data.preferences?.currentSalary || ''}
                    onChange={e =>
                      setData({
                        ...data,
                        preferences: { ...data.preferences, currentSalary: e.target.value },
                      })
                    }
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 font-mono tabular-nums"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Leave blank for entry-level positions</span>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Expected salary (per year) <span className="text-teal-600">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 12 LPA or 1200000"
                    value={data.preferences?.expectedSalary || ''}
                    onChange={e =>
                      setData({
                        ...data,
                        preferences: { ...data.preferences, expectedSalary: e.target.value },
                      })
                    }
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Notice period (in days) <span className="text-teal-600">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 30 (or 0 for immediate)"
                    value={data.preferences?.noticePeriodDays || ''}
                    onChange={e =>
                      setData({
                        ...data,
                        preferences: { ...data.preferences, noticePeriodDays: e.target.value },
                      })
                    }
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 font-mono tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Earliest start date</label>
                  <input
                    type="text"
                    placeholder="e.g. Immediate, or 2 weeks"
                    value={data.preferences?.earliestJoiningDate || ''}
                    onChange={e =>
                      setData({
                        ...data,
                        preferences: { ...data.preferences, earliestJoiningDate: e.target.value },
                      })
                    }
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Screening - Tell us about yourself */}
          {currentStep === 2 && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-semibold text-slate-900">About yourself</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Professional summary and career progression goals.</p>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Tell us about yourself
                </label>
                <textarea
                  rows={4}
                  placeholder="Introduce your engineering experience, technical focus areas, and what challenges you seek..."
                  value={data.commonQuestions?.aboutYourself || ''}
                  onChange={e =>
                    setData({
                      ...data,
                      commonQuestions: { ...data.commonQuestions, aboutYourself: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 p-3 leading-relaxed bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 resize-y"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Career goals for the next 3 to 5 years
                </label>
                <textarea
                  rows={3}
                  placeholder="Describe where you envision your technical and professional growth over the next 3 to 5 years..."
                  value={data.commonQuestions?.careerGoals || ''}
                  onChange={e =>
                    setData({
                      ...data,
                      commonQuestions: { ...data.commonQuestions, careerGoals: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 p-3 leading-relaxed bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 resize-y"
                />
              </div>
            </div>
          )}

          {/* Step 4: Role & Motivation */}
          {currentStep === 3 && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-semibold text-slate-900">Role & company alignment</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Motivations for target organization and responsibilities.</p>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Why do you want to join this company?
                </label>
                <textarea
                  rows={4}
                  placeholder="What specifically interests you about the engineering scale, product mission, or team culture..."
                  value={data.commonQuestions?.whyJoinCompany || ''}
                  onChange={e =>
                    setData({
                      ...data,
                      commonQuestions: { ...data.commonQuestions, whyJoinCompany: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 p-3 leading-relaxed bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 resize-y"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Why are you interested in this position?
                </label>
                <textarea
                  rows={3}
                  placeholder="Describe how your past technical background aligns with the scope of this role..."
                  value={data.commonQuestions?.whyInterestedInRole || ''}
                  onChange={e =>
                    setData({
                      ...data,
                      commonQuestions: { ...data.commonQuestions, whyInterestedInRole: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 p-3 leading-relaxed bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 resize-y"
                />
              </div>
            </div>
          )}

          {/* Step 5: Strengths & Projects */}
          {currentStep === 4 && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="text-xs font-semibold text-slate-900">Strengths & problem solving</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">Core advantages, critical thinking, and technical projects.</p>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Key strengths and capabilities
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Distributed system design, performance profiling, clean code architecture, cross-functional execution..."
                  value={data.commonQuestions?.strengths || ''}
                  onChange={e =>
                    setData({
                      ...data,
                      commonQuestions: { ...data.commonQuestions, strengths: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 p-3 leading-relaxed bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 resize-y"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Describe a complex problem you solved
                </label>
                <textarea
                  rows={3}
                  placeholder="Outline a tough technical challenge, the systematic approach you chose, and the measurable outcome..."
                  value={data.commonQuestions?.problemSolved || ''}
                  onChange={e =>
                    setData({
                      ...data,
                      commonQuestions: { ...data.commonQuestions, problemSolved: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 p-3 leading-relaxed bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 resize-y"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Describe your most impactful project
                </label>
                <textarea
                  rows={3}
                  placeholder="Overview of the system architecture, your role, and the business or operational impact..."
                  value={data.commonQuestions?.mostImportantProject || ''}
                  onChange={e =>
                    setData({
                      ...data,
                      commonQuestions: { ...data.commonQuestions, mostImportantProject: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 p-3 leading-relaxed bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 resize-y"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Why are you a good fit for this role?
                </label>
                <textarea
                  rows={3}
                  placeholder="Summarize your qualifications and reasons you will deliver value in this position..."
                  value={data.commonQuestions?.whatMakesYouSuitable || ''}
                  onChange={e =>
                    setData({
                      ...data,
                      commonQuestions: { ...data.commonQuestions, whatMakesYouSuitable: e.target.value },
                    })
                  }
                  className="w-full text-xs rounded-lg border border-slate-200 p-3 leading-relaxed bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 resize-y"
                />
              </div>
            </div>
          )}

          {/* Step Navigation Controls */}
          <div className="flex items-center justify-between pt-2">
            <button
              onClick={() => {
                setCurrentStep(prev => Math.max(0, prev - 1));
                try {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } catch {}
              }}
              disabled={currentStep === 0 || isSaving}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium hover:bg-slate-50 transition-colors shadow-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5 text-current" strokeWidth={1.75} />
              <span>Previous</span>
            </button>

            {currentStep < steps.length - 1 ? (
              <button
                onClick={handleSaveAndNext}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-medium text-xs shadow-xs transition-colors"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-white" strokeWidth={2} />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <span>Save & next</span>
                    <ChevronRight className="w-3.5 h-3.5 text-white" strokeWidth={1.75} />
                  </>
                )}
              </button>
            ) : (
              <button
                onClick={() => handleSave(true)}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-xs shadow-xs transition-colors"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-white" strokeWidth={2} />
                    <span>Saving answers...</span>
                  </>
                ) : justSaved ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-white" strokeWidth={2} />
                    <span>Saved!</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-white" strokeWidth={2} />
                    <span>Finish & save</span>
                  </>
                )}
              </button>
            )}
          </div>
        </>
      )}

      {/* Learned & Custom Question Memory */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-600" strokeWidth={1.75} />
              <h3 className="text-xs font-semibold text-slate-900">Learned & custom answers</h3>
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 tabular-nums">
                {customAnswerEntries.length}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              AutoFillBot automatically learns questions and responses you fill manually on enabled forms for future applications.
            </p>
          </div>

          {customAnswerEntries.length > 0 && (
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
              <input
                type="text"
                value={customSearch}
                onChange={e => setCustomSearch(e.target.value)}
                placeholder="Filter learned questions..."
                className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:border-teal-500"
              />
            </div>
          )}
        </div>

        {/* Add new Q&A manually */}
        <form onSubmit={handleAddCustomAnswer} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Question label</label>
            <input
              type="text"
              value={newQuestion}
              onChange={e => setNewQuestion(e.target.value)}
              placeholder="e.g. Are you legally authorized to work?"
              className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Saved response</label>
            <input
              type="text"
              value={newAnswer}
              onChange={e => setNewAnswer(e.target.value)}
              placeholder="e.g. Yes"
              className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={!newQuestion.trim() || !newAnswer.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium transition-colors"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Add</span>
            </button>
          </div>
        </form>

        {filteredCustomEntries.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center text-xs text-slate-500">
            {customAnswerEntries.length === 0
              ? 'No custom answers learned yet. Fill out any extra questions on an enabled job form and AutoFillBot will save them here automatically.'
              : 'No learned questions match your filter.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-lg overflow-hidden">
            {filteredCustomEntries.map(([qKey, qVal]) => (
              <div key={qKey} className="p-3 bg-white flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="sm:w-1/2 text-xs font-medium text-slate-800 break-words">{qKey}</div>
                <div className="sm:w-1/2 flex items-center gap-2">
                  <input
                    type="text"
                    value={qVal}
                    onChange={e => {
                      const val = e.target.value;
                      setData(prev => ({
                        ...prev,
                        commonQuestions: {
                          ...prev.commonQuestions,
                          customAnswers: {
                            ...(prev.commonQuestions?.customAnswers || {}),
                            [qKey]: val,
                          },
                        },
                      }));
                    }}
                    onBlur={e => handleUpdateCustomAnswer(qKey, e.target.value)}
                    className="flex-1 text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 bg-slate-50 focus:bg-white text-slate-900 focus:outline-none focus:border-teal-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleDeleteCustomAnswer(qKey)}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors shrink-0"
                    title="Delete learned answer"
                    aria-label={`Delete ${qKey}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-xl border border-emerald-200 bg-white p-3.5 shadow-lg flex items-center gap-2.5 text-xs text-slate-800 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" strokeWidth={2} />
          </div>
          <span className="font-medium">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 text-slate-400 hover:text-slate-600 p-0.5"
            aria-label="Dismiss toast"
          >
            <X className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      )}
    </div>
  );
}
