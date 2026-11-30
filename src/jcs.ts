// RFC 8785 JSON Canonicalization (JCS), for the values a description holds: objects, arrays,
// strings, booleans and integers. JCS's string and number forms are exactly ECMAScript's
// JSON.stringify; what it adds is object keys sorted by UTF-16 code units (JS's default sort)
// and no whitespace.
// ponytail: no floats; a body never holds one (formats.md: integers only). A float would need
// RFC 8785 §3.2.2.3's number form, which JSON.stringify already matches for finite doubles.
export function jcs(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(jcs).join(",")}]`;
  if (v !== null && typeof v === "object")
    return `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${jcs((v as Record<string, unknown>)[k])}`).join(",")}}`;
  if (typeof v === "number" && !Number.isSafeInteger(v)) throw new TypeError(`jcs: ${v} is not an integer`);
  return JSON.stringify(v);
}
