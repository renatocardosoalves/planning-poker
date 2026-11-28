/** Joins CSS class names, skipping missing ones (CSS module lookups may be undefined). */
export function classNames(...names: readonly (string | false | null | undefined)[]): string {
  return names.filter((name): name is string => typeof name === "string" && name !== "").join(" ");
}
