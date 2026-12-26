import { useState } from 'react';
import {
  UploadCloud,
  FileText,
  Shield,
  Zap,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import applicationsCover from '../../assets/images/applications-cover.jpg';

interface Props {
  onNavigate: (tab: string) => void;
  hasResume: boolean;
  hasProfile: boolean;
  hasQuestions?: boolean;
  hasApplications?: boolean;
}

export default function OnboardingTab({ onNavigate, hasResume, hasProfile, hasQuestions, hasApplications }: Props) {
  const [coverFailed, setCoverFailed] = useState(false);
  const coverImageUrl = (typeof chrome !== 'undefined' && chrome.runtime?.getURL)
    ? chrome.runtime.getURL('images/applications-cover.jpg')
    : applicationsCover;

  const steps = [
    {
      step: '1',
      title: 'Upload your resume',
      desc: 'Upload a PDF or Word document. AutoFillBot automatically extracts your contact details, education, work experience, and technical skills.',
      done: hasResume,
      action: () => onNavigate('resume'),
      btnText: hasResume ? 'Resume saved' : 'Upload resume',
    },
    {
      step: '2',
      title: 'Verify candidate profile',
      desc: 'Review parsed details, verify graduation dates, and add missing project links before autofilling applications.',
      done: hasProfile,
      action: () => onNavigate('profile'),
      btnText: 'View profile',
    },
    {
      step: '3',
      title: 'Configure common answers',
      desc: 'Save your salary expectations, notice period, location preferences, and screening responses once.',
      done: Boolean(hasQuestions),
      action: () => onNavigate('wizard'),
      btnText: hasQuestions ? 'Answers saved' : 'Open questions',
    },
    {
      step: '4',
      title: 'Autofill live job applications',
      desc: 'Navigate to any career portal. AutoFillBot detects form questions and fills matching fields with one click.',
      done: Boolean(hasApplications),
      action: () => window.open('https://careers.jio.com', '_blank'),
      btnText: 'Open job site',
      external: true,
    },
    {
      step: '5',
      title: 'Track analytics & application history',
      desc: 'Review submitted applications, visualize daily momentum and companies covered, and restore saved drafts if a session times out.',
      done: Boolean(hasApplications),
      action: () => onNavigate('analytics'),
      btnText: 'View analytics',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative rounded-2xl bg-slate-900 border border-slate-800 text-white shadow-sm overflow-hidden min-h-[220px]">
        {/* Subtle background cover presentation */}
        <div className="absolute inset-y-0 right-0 w-full md:w-1/2 pointer-events-none overflow-hidden flex items-center justify-end">
          {!coverFailed ? (
            <img
              src={coverImageUrl}
              alt="AutoFillBot Cover Banner"
              onError={() => setCoverFailed(true)}
              className="w-full h-full object-cover object-center opacity-40 mix-blend-luminosity"
            />
          ) : (
            <svg
              className="w-full h-full opacity-20"
              viewBox="0 0 400 240"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect x="40" y="30" width="150" height="190" rx="8" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
              <line x1="65" y1="65" x2="160" y2="65" stroke="#0d9488" strokeWidth="3" strokeLinecap="round" />
              <line x1="65" y1="95" x2="140" y2="95" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="65" y1="125" x2="155" y2="125" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" />
              <rect x="210" y="50" width="160" height="160" rx="8" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
              <circle cx="250" cy="90" r="12" fill="#0d9488" />
              <line x1="275" y1="90" x2="340" y2="90" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="250" cy="130" r="12" fill="#334155" />
              <line x1="275" y1="130" x2="330" y2="130" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-slate-900 via-slate-900/80 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
        </div>

        <div className="relative z-10 p-6 sm:p-8 max-w-2xl space-y-3.5">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-800 border border-slate-700/80 text-[11px] font-medium text-teal-300">
            <Zap className="w-3.5 h-3.5 text-teal-400" strokeWidth={2} />
            <span>Local Job Application Assistant</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white leading-tight">
            Never lose application progress again
          </h1>

          <p className="text-slate-300 text-xs sm:text-sm leading-relaxed max-w-xl">
            AutoFillBot accurately populates multi-page job applications with verified profile data and automatically protects draft answers against portal timeouts.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              onClick={() => onNavigate('resume')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-medium text-xs shadow-xs transition-colors"
            >
              <UploadCloud className="w-4 h-4 text-white" strokeWidth={1.75} />
              <span>Upload resume</span>
            </button>
            <button
              onClick={() => onNavigate('profile')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium text-xs transition-colors"
            >
              <FileText className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
              <span>View profile</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3 Core Architecture Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs transition-colors hover:border-slate-300">
          <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 mb-3">
            <FileText className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <h3 className="text-xs font-semibold text-slate-900 mb-1">Resume intelligence</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Extracts contact information, educational credentials, work chronology, and core technical skills. Stored strictly in local IndexedDB.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs transition-colors hover:border-slate-300">
          <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 mb-3">
            <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <h3 className="text-xs font-semibold text-slate-900 mb-1">Draft state preservation</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            If a career portal session times out or refreshes unexpectedly, your typed answers are preserved locally for one-click restoration.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs transition-colors hover:border-slate-300">
          <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 mb-3">
            <Shield className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <h3 className="text-xs font-semibold text-slate-900 mb-1">Guaranteed local privacy</h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            Zero cloud tracking and no remote transmission. Sensitive fields like passwords and payment data are excluded from autofill.
          </p>
        </div>
      </div>

      {/* Workflow Steps */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Recommended setup workflow</h2>
          <p className="text-xs text-slate-500 mt-0.5">Complete these five steps to prepare your candidate profile for rapid form filling.</p>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg overflow-hidden">
          {steps.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 p-4 bg-white hover:bg-slate-50/70 transition-colors"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5 ${
                    item.done
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  {item.done ? <CheckCircle2 className="w-3.5 h-3.5 text-white" strokeWidth={2} /> : item.step}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-semibold text-slate-900 truncate">
                      {item.title}
                    </h4>
                    {item.done && (
                      <span className="text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                        Complete
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed max-w-xl">{item.desc}</p>
                </div>
              </div>

              <button
                onClick={item.action}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors ${
                  item.done
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                    : 'bg-teal-600 hover:bg-teal-500 text-white shadow-xs'
                }`}
              >
                <span>{item.btnText}</span>
                {item.external ? (
                  <ExternalLink className="w-3.5 h-3.5 text-current" strokeWidth={1.75} />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5 text-current" strokeWidth={1.75} />
                )}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
