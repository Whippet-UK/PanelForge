import { useEffect, useState } from 'react';
import type { LicenseRegisterEntry, LicenseRegisterResponse } from '../types/licenseRegister';
import { LICENSE_REGISTER_UPDATED_EVENT } from './modelLicensing';

let cachedEntries: LicenseRegisterEntry[] | null = null;
let inFlightFetch: Promise<LicenseRegisterEntry[]> | null = null;

async function fetchRegisterEntries(force = false): Promise<LicenseRegisterEntry[]> {
  if (!force && cachedEntries !== null) return cachedEntries;
  if (!force && inFlightFetch) return inFlightFetch;

  inFlightFetch = (async () => {
    try {
      const res = await fetch('/api/license-register', { cache: 'no-store' });
      if (!res.ok) return cachedEntries ?? [];
      const payload = (await res.json()) as Partial<LicenseRegisterResponse>;
      const entries = Array.isArray(payload.entries) ? payload.entries : [];
      cachedEntries = entries;
      return entries;
    } catch {
      return cachedEntries ?? [];
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}

/**
 * Shared client hook loading live Licensing Register entries once and refreshing
 * automatically when the user adds, updates, or removes an entry in System Hub.
 * Falls back gracefully to an empty array so static conservative checks still apply.
 */
export function useLicenseRegisterEntries(): readonly LicenseRegisterEntry[] {
  const [entries, setEntries] = useState<readonly LicenseRegisterEntry[]>(() => cachedEntries ?? []);

  useEffect(() => {
    let active = true;

    const sync = (force = false) => {
      void fetchRegisterEntries(force).then((next) => {
        if (active) setEntries(next);
      });
    };

    sync(false);

    const handleUpdated = () => {
      cachedEntries = null;
      sync(true);
    };

    window.addEventListener(LICENSE_REGISTER_UPDATED_EVENT, handleUpdated);
    return () => {
      active = false;
      window.removeEventListener(LICENSE_REGISTER_UPDATED_EVENT, handleUpdated);
    };
  }, []);

  return entries;
}
