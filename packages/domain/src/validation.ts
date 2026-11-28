import type { StoryInput } from "./protocol.js";

export const DISPLAY_NAME_MAX_LENGTH = 30;
export const STORY_TITLE_MAX_LENGTH = 200;
export const STORY_DESCRIPTION_MAX_LENGTH = 2000;
export const STORY_LINK_MAX_LENGTH = 2000;

export type Validation<T, E> = { ok: true; value: T } | { ok: false; error: E };

export interface ValidStory {
  title: string;
  description: string | null;
  link: string | null;
}

/** Length in Unicode code points, so an emoji counts as one character. */
function codePointLength(text: string): number {
  return Array.from(text).length;
}

/** FR-003: 1 to 30 characters after trimming. */
export function validateDisplayName(raw: string): Validation<string, "INVALID_NAME"> {
  const name = raw.trim();
  const length = codePointLength(name);
  if (length < 1 || length > DISPLAY_NAME_MAX_LENGTH) {
    return { ok: false, error: "INVALID_NAME" };
  }
  return { ok: true, value: name };
}

/** FR-004: names are unique in the room, case-insensitively. */
export function namesEqual(a: string, b: string): boolean {
  return a.toLocaleLowerCase("pt-BR") === b.toLocaleLowerCase("pt-BR");
}

/**
 * The WHATWG URL parser is a global in both Node.js and browsers. It is read from globalThis so
 * that the domain does not depend on DOM or Node.js type definitions.
 */
const UrlParser = (
  globalThis as unknown as {
    URL: new (input: string) => { protocol: string };
  }
).URL;

function isHttpUrl(link: string): boolean {
  try {
    const { protocol } = new UrlParser(link);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

function emptyToNull(text: string | null | undefined): string | null {
  const trimmed = text?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/** FR-008: required title, optional description and http(s) link. */
export function validateStoryInput(
  input: StoryInput,
): Validation<ValidStory, "INVALID_STORY" | "INVALID_LINK"> {
  const title = input.title.trim();
  const titleLength = codePointLength(title);
  if (titleLength < 1 || titleLength > STORY_TITLE_MAX_LENGTH) {
    return { ok: false, error: "INVALID_STORY" };
  }

  const description = emptyToNull(input.description);
  if (description !== null && codePointLength(description) > STORY_DESCRIPTION_MAX_LENGTH) {
    return { ok: false, error: "INVALID_STORY" };
  }

  const link = emptyToNull(input.link);
  if (link !== null && (codePointLength(link) > STORY_LINK_MAX_LENGTH || !isHttpUrl(link))) {
    return { ok: false, error: "INVALID_LINK" };
  }

  return { ok: true, value: { title, description, link } };
}
