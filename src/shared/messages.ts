import type { Quat } from "../math/quaternion";

// Anchor (rotation pivot) in normalized object coords; (0.5, 0.5) = exact center.
export interface Anchor { x: number; y: number }

// UI -> main
export type UIToMain =
  | { type: "REQUEST_SELECTION" }
  | { type: "APPLY"; quat: Quat; anchor: Anchor }
  | { type: "RESET" }
  | { type: "RESIZE"; width: number; height: number };

// main -> UI
export type MainToUI =
  | {
      type: "SELECTION";
      width: number;
      height: number;
      imageBytes: Uint8Array; // PNG
      quat: Quat; // remembered rotation for this node (identity if never rotated)
      anchor: Anchor; // remembered anchor (center if never moved)
    }
  | { type: "APPLIED" }
  | { type: "ERROR"; message: string };
