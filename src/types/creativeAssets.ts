export type CreativeAssetMediaFamily =
  | 'text'
  | 'image'
  | 'animation'
  | 'audio'
  | 'music'
  | 'video'
  | 'document'
  | 'other';

export type CreativeAssetOrigin = 'generated' | 'imported' | 'derived' | 'user-file';

export type CreativeAssetAvailability = 'available' | 'missing' | 'integrity-error';

export interface CreativeAssetSource {
  studio: string;
  projectId?: string;
  jobId?: string;
  takeId?: string;
  operation?: string;
}

export interface CreativeAssetReference {
  assetId: string;
  version: number;
}

export interface CreativeAssetTechnicalMetadata {
  durationMs?: number;
  sampleRateHz?: number;
  channels?: number;
  bitDepth?: number;
  codec?: string;
  width?: number;
  height?: number;
  frameRate?: number;
  [key: string]: string | number | boolean | null | undefined;
}

/** Server-side registry record. storagePath must never be returned to a renderer. */
export interface CreativeAssetLicensing {
  status: 'unverified' | 'non-commercial-only' | 'reviewed';
  engineId?: string;
  warning?: string;
  checkedAt?: string;
}

export interface CreativeAssetRecord {
  assetId: string;
  version: number;
  schemaVersion: 1;
  name: string;
  originalFileName: string;
  mediaFamily: CreativeAssetMediaFamily;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
  registeredAt: string;
  modifiedAt: string;
  source: CreativeAssetSource;
  origin: CreativeAssetOrigin;
  parent?: CreativeAssetReference;
  availability: CreativeAssetAvailability;
  technical?: CreativeAssetTechnicalMetadata;
  licensing?: CreativeAssetLicensing;
  storagePath: string;
}

export type CreativeAssetPublicRecord = Omit<CreativeAssetRecord, 'storagePath'>;

export interface CreativeStudioCapabilities {
  studioId: string;
  label?: string;
  accepts: Array<{
    mediaFamily: CreativeAssetMediaFamily;
    formats: string[];
    import: boolean;
    reference: boolean;
    preview: boolean;
    edit: boolean;
    export: boolean;
  }>;
}

export interface CreativeAssetLineageNode {
  assetId: string;
  version: number;
  name: string;
  mediaFamily: CreativeAssetMediaFamily;
  studio: string;
  origin: CreativeAssetOrigin;
  availability: CreativeAssetAvailability;
  depth: number;
  parent?: CreativeAssetReference;
}

export interface CreativeAssetLineageGraph {
  root: CreativeAssetLineageNode;
  ancestors: CreativeAssetLineageNode[];
  descendants: CreativeAssetLineageNode[];
  totalNodes: number;
}

export interface CreativeAssetBatchVerifySummary {
  checkedAt: string;
  total: number;
  available: number;
  missing: number;
  integrityError: number;
  results: Array<{
    assetId: string;
    version: number;
    name: string;
    availability: CreativeAssetAvailability;
    error?: string;
  }>;
}

export interface CreativeAssetRecoveryResult {
  mode: 'restored-exact' | 'new-version';
  asset: CreativeAssetPublicRecord;
  message: string;
}

