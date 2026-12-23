import type { CreativeAssetMediaFamily, CreativeAssetReference } from '../../src/types/creativeAssets.ts';

export const WEBSITE_ASSET_ROLES = ['hero', 'illustration', 'animation', 'background-video', 'audio'] as const;
export type WebsiteAssetRole = typeof WEBSITE_ASSET_ROLES[number];
export type WebsiteAssetPlan = Partial<Record<WebsiteAssetRole, CreativeAssetReference>>;

export const WEBSITE_ROLE_FAMILIES: Record<WebsiteAssetRole, readonly CreativeAssetMediaFamily[]> = {
  hero: ['image'],
  illustration: ['image'],
  animation: ['animation'],
  'background-video': ['video'],
  audio: ['audio', 'music'],
};

export function isWebsiteAssetRole(value: string): value is WebsiteAssetRole {
  return (WEBSITE_ASSET_ROLES as readonly string[]).includes(value);
}

export function acceptsWebsiteAsset(role: WebsiteAssetRole, family: CreativeAssetMediaFamily): boolean {
  return WEBSITE_ROLE_FAMILIES[role].includes(family);
}

export function readWebsiteAssetPlan(value: unknown): WebsiteAssetPlan {
  const plan: WebsiteAssetPlan = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return plan;
  for (const role of WEBSITE_ASSET_ROLES) {
    const ref = (value as Record<string, unknown>)[role];
    if (!ref || typeof ref !== 'object') continue;
    const { assetId, version } = ref as Record<string, unknown>;
    if (typeof assetId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId) &&
        typeof version === 'number' && Number.isSafeInteger(version) && version > 0) {
      plan[role] = { assetId, version };
    }
  }
  return plan;
}
