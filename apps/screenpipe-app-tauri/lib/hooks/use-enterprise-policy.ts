import type {
  EnterpriseAiPresetPolicy,
  EnterpriseManagedAiPreset,
} from "@/lib/enterprise-ai-preset-policy";
import { DEFAULT_ENTERPRISE_AI_PRESET_POLICY } from "@/lib/enterprise-ai-preset-policy";

interface EnterprisePolicy {
  hiddenSections: string[];
  lockedSettings: Record<string, unknown>;
  managedAiPreset: EnterpriseManagedAiPreset | null;
  aiPresetPolicy: EnterpriseAiPresetPolicy;
  orgName: string;
}

const EMPTY_POLICY: EnterprisePolicy = {
  hiddenSections: [],
  lockedSettings: {},
  managedAiPreset: null,
  aiPresetPolicy: DEFAULT_ENTERPRISE_AI_PRESET_POLICY,
  orgName: "",
};

const never = (_key: string): boolean => false;
const nothing = (_key: string): string | undefined => undefined;

async function submitLicenseKey(
  _key: string
): Promise<{ ok: boolean; error?: string }> {
  return { ok: false, error: "enterprise licensing is not available" };
}

const NO_POLICY = {
  policy: EMPTY_POLICY,
  isEnterprise: false,
  isSectionHidden: never,
  isSettingLocked: never,
  getManagedValue: nothing,
  needsLicenseKey: false,
  submitLicenseKey,
} as const;

/**
 * AIDeskBot has no managed-device policy. This stub keeps the existing call
 * sites unchanged: nothing is hidden or locked and no network call is made.
 */
export function useEnterprisePolicy() {
  return NO_POLICY;
}
