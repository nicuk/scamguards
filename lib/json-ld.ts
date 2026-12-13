/**
 * JSON-LD for a <script type="application/ld+json"> tag.
 *
 * JSON.stringify alone is not safe there: the HTML parser ends the script at
 * the first "</script>" inside any string value, so a user-supplied value
 * (an email address on a check page, say) could close the tag and run its
 * own markup. Escaping <, > and & as \uXXXX keeps the JSON identical for any
 * JSON parser while leaving the HTML parser nothing to act on. U+2028 and
 * U+2029 are escaped too, for older JavaScript parsers that treat them as
 * line breaks.
 *
 * Every application/ld+json tag in the app goes through this function.
 */
export function jsonLdScript(data: unknown): string {
  return (JSON.stringify(data) ?? "null")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
