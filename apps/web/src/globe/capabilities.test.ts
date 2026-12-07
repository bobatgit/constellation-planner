import { describe, expect, it } from 'vitest';
import { NO_WEBGL2_MESSAGE, detectWebgl2 } from './capabilities';

/**
 * P6-5's probe: a browser without WebGL2 is a supported case with a message, not a crash and
 * not a blank canvas.
 */

const canvasWith = (context: unknown) =>
  ({ getContext: (kind: string) => (kind === 'webgl2' ? context : null) }) as unknown as HTMLCanvasElement;

describe('WebGL2 probe', () => {
  it('reports support when a context comes back', () => {
    expect(detectWebgl2(() => canvasWith({}))).toEqual({ supported: true, detail: '' });
  });

  it('reports the message when the context is null', () => {
    const result = detectWebgl2(() => canvasWith(null));
    expect(result.supported).toBe(false);
    expect(result.detail).toBe(NO_WEBGL2_MESSAGE);
  });

  it('reports the message when there is no canvas', () => {
    expect(detectWebgl2(() => undefined).supported).toBe(false);
  });

  it('reports the message when creating the canvas throws', () => {
    const result = detectWebgl2(() => {
      throw new Error('no document');
    });
    expect(result.supported).toBe(false);
    expect(result.detail).toBe(NO_WEBGL2_MESSAGE);
  });

  it('reports the message when the context call throws', () => {
    const canvas = {
      getContext: () => {
        throw new Error('blocked');
      },
    } as unknown as HTMLCanvasElement;
    expect(detectWebgl2(() => canvas).supported).toBe(false);
  });
});
