/**
 * B10 source-only controller boundaries. The fragment order and exact
 * concatenation preserve the pre-B10 runtime JavaScript byte for byte.
 * These are NOT separate browser chunks or separate lexical scopes.
 */
import { ULC_TRAINING_PLANS_CORE_SCRIPT } from "./training-plans-controller-core-script";
import { ULC_TRAINING_PLANS_WEEK_SCRIPT } from "./training-plans-controller-week-script";
import { ULC_TRAINING_PLANS_EDITOR_SCRIPT } from "./training-plans-controller-editor-script";
import { ULC_TRAINING_PLANS_SAVE_SCRIPT } from "./training-plans-controller-save-script";

export const ULC_TRAINING_PLANS_SCRIPT =
  ULC_TRAINING_PLANS_CORE_SCRIPT +
  ULC_TRAINING_PLANS_WEEK_SCRIPT +
  ULC_TRAINING_PLANS_EDITOR_SCRIPT +
  ULC_TRAINING_PLANS_SAVE_SCRIPT;
