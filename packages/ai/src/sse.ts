/**
 * Server-sent event parsing, work package W7.1.
 *
 * Every streaming provider speaks a dialect of this, so the frame splitter lives in one place
 * and the adapters only translate fields. It is a pure function over text, which is what makes
 * a malformed frame testable without a network.
 */

/** One frame: its optional event name and its data lines joined. */
export interface SseFrame {
  /** Event name, when the provider sends one. */
  event?: string;
  /** Data, with the `data:` prefixes removed and lines joined by newlines. */
  data: string;
}

/**
 * Split a chunk of text into complete frames.
 *
 * The remainder is returned so a caller streaming byte chunks can carry it to the next read; a
 * frame is only complete at a blank line, so half a JSON object is never parsed.
 * @param buffer text received so far
 * @returns complete frames and the unfinished remainder
 */
export function splitSse(buffer: string): { frames: SseFrame[]; rest: string } {
  const frames: SseFrame[] = [];
  // The grammar allows CRLF separators, and some servers send them by default; a buffer that only
  // splits on LF would hold the whole stream and report a clean stop with no text.
  let rest = buffer.split('\r\n').join('\n');
  for (;;) {
    const boundary = rest.indexOf('\n\n');
    if (boundary < 0) {
      break;
    }
    const block = rest.slice(0, boundary);
    rest = rest.slice(boundary + 2);
    const frame = frameOf(block);
    if (frame !== undefined) {
      frames.push(frame);
    }
  }
  return { frames, rest };
}

/**
 * Turn one block into a frame.
 * @param block the lines between blank lines
 * @returns the frame, or undefined when the block carries no data
 */
function frameOf(block: string): SseFrame | undefined {
  let event: string | undefined;
  const data: string[] = [];
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) {
      event = line.slice('event:'.length).trim();
      continue;
    }
    if (line.startsWith('data:')) {
      data.push(line.slice('data:'.length).replace(/^ /, ''));
    }
  }
  if (data.length === 0 && event === undefined) {
    return undefined;
  }
  return event === undefined ? { data: data.join('\n') } : { event, data: data.join('\n') };
}

export function isDoneFrame(frame: SseFrame): boolean {
  return frame.data.trim() === '[DONE]';
}

/**
 * Parse a frame's JSON, reporting rather than throwing.
 * @param frame the frame
 * @returns the parsed value, or undefined when it is not JSON
 */
export function parseFrameJson(frame: SseFrame): unknown {
  try {
    return JSON.parse(frame.data) as unknown;
  } catch {
    return undefined;
  }
}
