/**
 * Globals the end-to-end tests reach through. Declared once so two specs
 * cannot disagree about their shape.
 */
declare global {
  interface Window {
    __cpMap?: {
      loaded: () => boolean;
      setZoom: (zoom: number) => void;
      getZoom: () => number;
      once: (event: string, listener: () => void) => void;
    };
    __cpFields?: readonly string[];
    __cpStore?: {
      getState: () => {
        project: {
          assumed: string[];
          inputs: {
            comms?: unknown;
            targets: Array<{
              id: string;
              kind: string;
              name: string;
              position?: [number, number];
              radiusKm?: number;
              widthKm?: number;
              regionCode?: string;
            }>;
          };
        };
        canUndo: boolean;
        canRedo: boolean;
        undo: () => void;
        redo: () => void;
      };
    };
  }
}

export {};
