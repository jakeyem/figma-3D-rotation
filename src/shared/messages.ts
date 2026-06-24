// Anchor (rotation pivot) in normalized object coords; (0.5, 0.5) = exact center.
export interface Anchor { x: number; y: number }

// Per-axis rotation in degrees (source of truth; one axis at a time).
export interface EulerDeg { rx: number; ry: number; rz: number }

// UI -> main
export type UIToMain =
  | { type: "REQUEST_SELECTION" }
  | { type: "APPLY"; euler: EulerDeg; anchor: Anchor }
  | { type: "RESET" }
  | { type: "RESIZE"; width: number; height: number };

// main -> UI
export type MainToUI =
  | {
      type: "SELECTION";
      width: number;
      height: number;
      imageBytes: Uint8Array; // PNG
      euler: EulerDeg; // remembered rotation for this node (zeros if never rotated)
      anchor: Anchor; // remembered anchor (center if never moved)
    }
  | { type: "APPLIED" }
  | { type: "ERROR"; message: string };
