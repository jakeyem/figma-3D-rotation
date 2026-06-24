import type { Quat } from "../math/quaternion";

// UI -> main
export type UIToMain =
  | { type: "REQUEST_SELECTION" }
  | { type: "APPLY"; quat: Quat }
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
    }
  | { type: "APPLIED" }
  | { type: "ERROR"; message: string };
