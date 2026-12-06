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
            targets: Array<{ id: string; kind: string; name: string; position?: [number, number] }>;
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
