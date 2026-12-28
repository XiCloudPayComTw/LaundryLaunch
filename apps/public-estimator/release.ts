import { draftConfig, type EstimateConfig } from '@laundrylaunch/estimate-core';

declare const __LAUNDRYLAUNCH_RELEASE__: EstimateConfig | null;

// Preview cannot consume any local/private file. Only the validated release mode injects JSON.
export const publicConfig: EstimateConfig = __LAUNDRYLAUNCH_RELEASE__ ?? draftConfig;
