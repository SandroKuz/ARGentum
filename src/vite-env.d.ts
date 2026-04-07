/// <reference types="vite/client" />

// Teach React's JSX namespace about <model-viewer> so @ts-ignore is not needed
// in files that use the custom element directly in JSX.
import type { ModelViewerElement } from "@google/model-viewer";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": React.DetailedHTMLProps<
        React.HTMLAttributes<ModelViewerElement>,
        ModelViewerElement
      > & {
        src?: string;
        ar?: boolean | string;
        "ar-modes"?: string;
        "ar-scale"?: string;
        "ar-placement"?: string;
        "camera-controls"?: boolean | string;
        "auto-rotate"?: boolean | string;
        "shadow-intensity"?: string;
        "environment-image"?: string;
        poster?: string;
        ref?: React.Ref<ModelViewerElement>;
      };
    }
  }
}
