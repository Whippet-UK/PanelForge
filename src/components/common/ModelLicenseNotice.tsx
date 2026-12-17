import React from 'react';
import { assessModelLicence } from '../../utils/modelLicensing';

export interface ModelLicenseNoticeItem { name: string; role: string; }
interface ModelLicenseNoticeProps { models: ModelLicenseNoticeItem[]; compact?: boolean; }

const statusTone: Record<string, string> = {
  'commercial-permitted': 'border-emerald-800 bg-emerald-950/30 text-emerald-200',
  'non-commercial-only': 'border-red-800 bg-red-950/35 text-red-200',
  'restrictions-apply': 'border-amber-800 bg-amber-950/30 text-amber-200',
  unverified: 'border-amber-800 bg-amber-950/30 text-amber-200',
};

export const ModelLicenseNotice: React.FC<ModelLicenseNoticeProps> = ({ models, compact = false }) => {
  const selected = models.filter((item) => item.name.trim());
  if (!selected.length) return null;
  const assessments = selected.map((item) => ({ ...item, assessment: assessModelLicence(item.name) }));
  const hasUnverified = assessments.some((item) => item.assessment.status === 'unverified');
  const hasNonCommercial = assessments.some((item) => item.assessment.status === 'non-commercial-only');
  return (
    <section className={`rounded-lg border p-3 space-y-2 ${hasNonCommercial ? statusTone['non-commercial-only'] : statusTone.unverified}`} aria-label="Model licence status">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-xs">Model &amp; third-party asset licence check</strong>
        <span className="text-[10px] font-semibold uppercase tracking-wide">{hasNonCommercial ? 'Non-commercial restriction found' : hasUnverified ? 'Review required' : 'Licence record'}</span>
      </div>
      <p className="text-xs leading-relaxed">{hasNonCommercial ? 'At least one selected artefact is marked non-commercial only. Do not use it for commercial work unless you have separate written permission.' : 'Do not assume commercial permission from a model family or filename. Check each exact model, adapter, encoder, VAE and asset before commercial use or redistribution.'}</p>
      <div className={compact ? 'space-y-1' : 'grid gap-2 sm:grid-cols-2'}>
        {assessments.map(({ name, role, assessment }) => (
          <div key={`${role}:${name}`} className="rounded border border-current/20 bg-black/10 p-2">
            <div className="flex flex-wrap items-center justify-between gap-1"><span className="text-[10px] uppercase tracking-wide opacity-75">{role}</span><span className="text-[10px] font-semibold">{assessment.label}</span></div>
            <p className="mt-1 break-all text-xs font-medium">{name}</p>
            <p className="mt-1 text-[11px] leading-relaxed opacity-90">{assessment.summary}</p>
            <p className="mt-1 text-[10px] opacity-75">Licence: {assessment.licence} · {assessment.assessedArtefact}</p>
            <a className="mt-1 inline-block text-[10px] underline underline-offset-2" href={assessment.sourceUrl} target="_blank" rel="noreferrer">{assessment.status === 'unverified' ? 'Open project licence register' : 'Open licence source'}</a>
          </div>
        ))}
      </div>
      <p className="text-[10px] opacity-80">A status is informational, not a licence grant. Code, weights, datasets, voices, LoRAs, fonts and generated outputs may have separate terms.</p>
    </section>
  );
};