import React, { useId, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, ShieldAlert, ShieldCheck } from 'lucide-react';
import { assessModelLicence, type ModelLicenseStatus } from '../../utils/modelLicensing';
import { useLicenseRegisterEntries } from '../../utils/useLicenseRegisterEntries';

export interface ModelLicenseNoticeItem { name: string; role: string; }
interface ModelLicenseNoticeProps { models: ModelLicenseNoticeItem[]; compact?: boolean; defaultExpanded?: boolean; }

const statusTone: Record<ModelLicenseStatus, string> = {
  'commercial-permitted': 'border-emerald-800/80 bg-emerald-950/25 text-emerald-200',
  'non-commercial-only': 'border-red-800/80 bg-red-950/30 text-red-200',
  'restrictions-apply': 'border-amber-800/80 bg-amber-950/25 text-amber-200',
  unverified: 'border-amber-800/70 bg-amber-950/20 text-amber-200',
};

const shortStatusLabel: Record<ModelLicenseStatus, string> = {
  'commercial-permitted': 'Verified',
  'non-commercial-only': 'Non-commercial',
  'restrictions-apply': 'Restrictions',
  unverified: 'Unverified',
};

export const ModelLicenseNotice: React.FC<ModelLicenseNoticeProps> = ({
  models,
  compact = false,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const detailsId = useId();
  const registerEntries = useLicenseRegisterEntries();
  const selected = models.filter((item) => item.name.trim());
  if (!selected.length) return null;

  const assessments = selected.map((item) => ({
    ...item,
    assessment: assessModelLicence(item.name, registerEntries),
  }));
  const counts = assessments.reduce(
    (acc, item) => {
      acc[item.assessment.status] += 1;
      return acc;
    },
    { 'commercial-permitted': 0, 'non-commercial-only': 0, 'restrictions-apply': 0, unverified: 0 } as Record<ModelLicenseStatus, number>,
  );

  const hasNonCommercial = counts['non-commercial-only'] > 0;
  const hasRestrictions = counts['restrictions-apply'] > 0;
  const hasUnverified = counts.unverified > 0;
  const overallStatus: ModelLicenseStatus = hasNonCommercial
    ? 'non-commercial-only'
    : hasRestrictions
      ? 'restrictions-apply'
      : hasUnverified
        ? 'unverified'
        : 'commercial-permitted';

  const countParts: string[] = [];
  if (counts['non-commercial-only'] > 0) countParts.push(`${counts['non-commercial-only']} non-commercial`);
  if (counts['restrictions-apply'] > 0) countParts.push(`${counts['restrictions-apply']} restricted`);
  if (counts.unverified > 0) countParts.push(`${counts.unverified} unverified`);
  if (counts['commercial-permitted'] > 0) countParts.push(`${counts['commercial-permitted']} verified`);

  const summaryWarning = hasNonCommercial
    ? 'Commercial use restricted — review before use'
    : hasUnverified || hasRestrictions
      ? 'Review required — do not assume commercial permission'
      : 'Check release terms & separate asset notices';

  const uniqueSummaries = new Map<string, number>();
  for (const item of assessments) {
    uniqueSummaries.set(item.assessment.summary, (uniqueSummaries.get(item.assessment.summary) ?? 0) + 1);
  }
  const sharedSummary = uniqueSummaries.size === 1 ? assessments[0].assessment.summary : null;
  const uniqueSourceUrls = [...new Set(assessments.map((item) => item.assessment.sourceUrl))];
  const sharedSourceUrl = uniqueSourceUrls.length === 1 ? uniqueSourceUrls[0] : null;
  const Icon = hasNonCommercial ? ShieldAlert : hasUnverified || hasRestrictions ? AlertTriangle : ShieldCheck;

  return (
    <section
      className={`rounded-md border ${statusTone[overallStatus]}`}
      aria-label="Model licence status"
    >
      <div className={`flex flex-wrap items-center justify-between gap-2 ${compact ? 'px-2 py-1' : 'px-2.5 py-1.5'}`}>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className={`inline-flex shrink-0 items-center gap-1 font-semibold ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
            <Icon className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} aria-hidden="true" />
            <span>Licence</span>
          </span>
          <span className={`rounded border border-current/25 bg-black/20 px-1.5 py-0.5 font-semibold uppercase tracking-wide whitespace-nowrap ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
            {countParts.join(' · ')}
          </span>
          <span className={`min-w-0 truncate opacity-90 ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
            {summaryWarning}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={expanded}
          aria-controls={detailsId}
          className={`inline-flex shrink-0 items-center gap-1 rounded border border-current/30 bg-black/15 px-1.5 py-0.5 font-medium hover:bg-black/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-current whitespace-nowrap ${compact ? 'text-[9px]' : 'text-[10px]'}`}
        >
          {expanded ? <ChevronDown className="h-3 w-3" aria-hidden="true" /> : <ChevronRight className="h-3 w-3" aria-hidden="true" />}
          <span>{expanded ? 'Hide details' : 'Details'}</span>
        </button>
      </div>

      {expanded && (
        <div id={detailsId} className={`border-t border-current/20 space-y-2 ${compact ? 'px-2 py-2' : 'px-2.5 py-2'}`}>
          {sharedSummary && (
            <p className="text-[11px] leading-snug opacity-90">
              {sharedSummary}
            </p>
          )}

          <ul className="divide-y divide-current/15 rounded border border-current/20 bg-black/15">
            {assessments.map(({ name, role, assessment }) => (
              <li key={`${role}:${name}`} className="px-2 py-1.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <div className="min-w-0 flex-1">
                    <span className="mr-1.5 text-[10px] uppercase tracking-wide opacity-70">{role}</span>
                    <span className="break-all font-medium">{name}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-[10px]">
                    <span className="font-semibold opacity-95">
                      {shortStatusLabel[assessment.status]} · {assessment.licence}
                      {assessment.spdxId && assessment.spdxId !== assessment.licence ? ` (${assessment.spdxId})` : ''}
                    </span>
                    {!sharedSourceUrl && (
                      <a
                        className="underline underline-offset-2 hover:opacity-80"
                        href={assessment.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {assessment.status === 'unverified' ? 'Register' : 'Source'}
                      </a>
                    )}
                  </div>
                </div>
                {assessment.source === 'register' && (
                  <p className="mt-0.5 text-[10px] opacity-75">
                    Matched in local Licensing Register
                    {assessment.versionOrRevision ? ` · Rev ${assessment.versionOrRevision}` : ''}
                    {assessment.sha256 ? ` · SHA-256 ${assessment.sha256.slice(0, 12)}…` : ''}
                  </p>
                )}
                {!sharedSummary && (
                  <p className="mt-0.5 text-[10px] leading-snug opacity-85">{assessment.summary}</p>
                )}
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] opacity-80">
            <span>Informational only — code, weights, datasets, voices, LoRAs, fonts and outputs may have separate terms.</span>
            {sharedSourceUrl && (
              <a
                className="shrink-0 font-medium underline underline-offset-2 hover:opacity-100"
                href={sharedSourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                {overallStatus === 'unverified' ? 'Open project licence register' : 'Open licence source'}
              </a>
            )}
          </div>
        </div>
      )}
    </section>
  );
};