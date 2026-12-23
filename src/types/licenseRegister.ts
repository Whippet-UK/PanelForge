export type LicenseRegisterStatus =
  | 'commercial-permitted'
  | 'non-commercial-only'
  | 'restrictions-apply'
  | 'unverified';

export type LicenseRegisterCategory =
  | 'engine'
  | 'model-weights'
  | 'voice-pack'
  | 'lora-adapter'
  | 'font'
  | 'media-asset'
  | 'other';

export interface LicenseRegisterEntry {
  id: string;
  name: string;
  category: LicenseRegisterCategory;
  studio: string;
  status: LicenseRegisterStatus;
  licenceName: string;
  spdxId?: string;
  versionOrRevision?: string;
  sha256?: string;
  sourceUrl?: string;
  weightsTermsNote?: string;
  outputTermsNote?: string;
  attributionNote?: string;
  summary: string;
  lastCheckedAt: string;
  seedDefault: boolean;
}

export interface LicenseRegisterSummary {
  total: number;
  commercialPermitted: number;
  nonCommercialOnly: number;
  restrictionsApply: number;
  unverified: number;
}

export interface LicenseRegisterResponse {
  schemaVersion: 1;
  updatedAt: string;
  disclaimer: string;
  summary: LicenseRegisterSummary;
  entries: LicenseRegisterEntry[];
}
