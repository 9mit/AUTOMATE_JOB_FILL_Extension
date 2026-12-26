import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Edit,
  Info,
  ArrowRight,
  Sparkles,
  UploadCloud,
  User,
} from 'lucide-react';
import type { CandidateProfile } from '../../types';
import { generateReviewReport, isProfileEmpty, toSafeString } from '../../services/review/reviewEngine';

interface Props {
  profile: CandidateProfile;
  onNavigate: (tab: string) => void;
}

export default function FinalReviewTab({ profile, onNavigate }: Props) {
  const [confirmedDeclaration, setConfirmedDeclaration] = useState(false);
  const isCleanReset = isProfileEmpty(profile);
  const report = generateReviewReport(profile, { clearIfEmpty: true });

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200/80 pb-4">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Review profile credentials</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Verify completeness and identify any conflicting or missing fields before applying.
        </p>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Total fields</div>
          <div className="text-xl font-semibold text-slate-900 font-mono tabular-nums mt-1">{report.totalFields}</div>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs">
          <div className="text-[11px] font-medium text-emerald-700">Completed</div>
          <div className="text-xl font-semibold text-emerald-800 font-mono tabular-nums mt-1">{report.completedFields}</div>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs">
          <div className="text-[11px] font-medium text-amber-700">Missing required</div>
          <div className="text-xl font-semibold text-amber-800 font-mono tabular-nums mt-1">{report.missingRequiredCount}</div>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs">
          <div className="text-[11px] font-medium text-indigo-700">Needs review</div>
          <div className="text-xl font-semibold text-indigo-800 font-mono tabular-nums mt-1">{report.unverifiedCount}</div>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white shadow-xs">
          <div className="text-[11px] font-medium text-red-700">Conflicts</div>
          <div className={`text-xl font-semibold font-mono tabular-nums mt-1 ${report.conflictsCount > 0 ? 'text-red-700' : 'text-slate-400'}`}>
            {report.conflictsCount}
          </div>
        </div>
      </div>

      {/* Clean Reset Empty State */}
      {isCleanReset ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 mx-auto mb-3.5">
            <Sparkles className="w-6 h-6 text-teal-600" strokeWidth={1.75} />
          </div>
          <h3 className="text-sm font-semibold text-slate-900 tracking-tight">
            Profile has been reset
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
            Profile has been reset. Upload a resume or fill in your details to run a completeness verification.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              onClick={() => onNavigate('resume')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs shadow-xs transition-colors"
            >
              <UploadCloud className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Upload Resume</span>
            </button>
            <button
              onClick={() => onNavigate('profile')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-medium text-xs shadow-xs transition-colors"
            >
              <User className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Fill Profile Details</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Conflicts Warning */}
          {report.conflictsCount > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" strokeWidth={2} />
              <div className="text-xs text-red-800 space-y-1">
                <span className="font-semibold">Inconsistent or conflicting details detected:</span>
                <p>
                  Found {report.conflictsCount} field(s) with potential date overlaps or mismatched values. Please check them below.
                </p>
              </div>
            </div>
          )}

          {/* Missing Info Warning */}
          {report.missingRequiredCount > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" strokeWidth={2} />
              <div className="text-xs text-amber-800 space-y-1">
                <span className="font-semibold">Mandatory application fields missing:</span>
                <p>
                  You have {report.missingRequiredCount} required item(s) without answers. Job sites may reject incomplete forms.
                </p>
                <button
                  onClick={() => onNavigate('profile')}
                  className="mt-1 font-semibold text-amber-900 hover:text-black inline-flex items-center gap-1"
                >
                  <span>Fill in missing details</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          )}

          {/* Categorized Sections */}
          <div className="space-y-4">
            {report.sections.map((section, sIdx) => (
              <div key={sIdx} className="rounded-xl border border-slate-200/80 bg-white overflow-hidden shadow-xs">
                <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200/80 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900 capitalize tracking-wide">{section.title}</h3>
                  <button
                onClick={() =>
                  onNavigate(
                    section.title.toLowerCase().includes('personal') ||
                    section.title.toLowerCase().includes('education') ||
                    section.title.toLowerCase().includes('experience') ||
                    section.title.toLowerCase().includes('project')
                      ? 'profile'
                      : 'wizard'
                  )
                }
                className="text-[11px] font-medium text-teal-700 hover:text-teal-800 flex items-center gap-1 transition-colors"
              >
                <Edit className="w-3 h-3" strokeWidth={1.75} />
                <span>Edit section</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              {section.items.map((item, iIdx) => (
                <div key={iIdx} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/40 transition-colors">
                  <div className="space-y-0.5 max-w-sm">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-800">{item.label}</span>
                      {item.isRequired && (
                        <span className="text-[10px] text-red-600 font-semibold bg-red-50 border border-red-100 px-1.5 py-0.5 rounded">
                          Required
                        </span>
                      )}
                    </div>
                    {item.warning && (
                      <span className="text-[11px] text-amber-700 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" strokeWidth={1.75} />
                        <span>{item.warning}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-slate-800 font-medium text-right max-w-xs truncate" title={toSafeString(item.value)}>
                      {toSafeString(item.value).trim() ? (
                        toSafeString(item.value)
                      ) : (
                        <span className="text-slate-400 italic">Not provided</span>
                      )}
                    </div>

                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-md font-medium ${
                        item.source === 'resume'
                          ? 'bg-teal-50 text-teal-700 border border-teal-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200/80'
                      }`}
                    >
                      {item.source === 'resume' ? 'From resume' : 'Profile'}
                    </span>

                    {item.isVerified ? (
                      <span title="Verified credential">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={2} />
                      </span>
                    ) : (
                      <span title="Review recommended">
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" strokeWidth={2} />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
        </>
      )}

      {/* Confirmation & Safety Statement */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            id="candidate-review-confirm"
            checked={confirmedDeclaration}
            onChange={e => setConfirmedDeclaration(e.target.checked)}
            disabled={isCleanReset}
            className="w-4 h-4 mt-0.5 text-teal-600 rounded border-slate-300 focus:ring-teal-500 disabled:opacity-40"
          />
          <label htmlFor="candidate-review-confirm" className={`text-xs leading-relaxed select-none ${isCleanReset ? 'text-slate-400 cursor-not-allowed' : 'text-slate-700 cursor-pointer'}`}>
            <strong className={isCleanReset ? 'text-slate-500' : 'text-slate-900'}>Confirmation:</strong> I have reviewed my candidate profile credentials and verify that the information is accurate and up to date.
          </label>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
          <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" strokeWidth={1.75} />
          <div>
            <strong className="text-slate-800">Safety protocol:</strong> AutoFillBot <strong>never clicks Submit for you</strong>. You always review filled fields and manually submit applications yourself on the hiring site.
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          {isCleanReset ? (
            <span className="text-[11px] text-slate-400 font-medium">Complete profile setup to verify and submit applications.</span>
          ) : (
            <span />
          )}
          <button
            onClick={() => window.open('https://careers.jio.com', '_blank')}
            disabled={!confirmedDeclaration || isCleanReset}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium text-xs shadow-xs transition-colors"
          >
            <span>Open job site</span>
            <ExternalLink className="w-3.5 h-3.5 text-white" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  );
}
