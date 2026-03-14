export const IMAGE_ASSET_SKIP_REASONS = {
  NO_PENDING_ASSET: "no_pending_asset",
  PROVIDER_OR_STORAGE_FAILURE: "provider_or_storage_failure",
  PLAN_DISABLED: "plan_disabled",
  LIMIT_PER_LESSON_NODE_REACHED: "lesson_node_limit_reached",
  LIMIT_PER_COURSE_REACHED: "course_limit_reached"
} as const;

export type ImageAssetSkipReason = (typeof IMAGE_ASSET_SKIP_REASONS)[keyof typeof IMAGE_ASSET_SKIP_REASONS];

export const IMAGE_ASSET_STATUSES_COUNTED_FOR_LIMIT = ["pending", "processing", "succeeded"] as const;
