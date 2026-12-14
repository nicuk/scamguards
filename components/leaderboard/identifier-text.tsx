import type { CheckType } from "@/lib/utils/check-url";

/**
 * An identifier as text that wraps at a sensible place: an email may break
 * only before its "@" (seller.deals / @shopmail.example), never mid-word,
 * unless one part alone is wider than the line (the parent's
 * overflow-wrap is then the last resort). Phones and accounts are short and
 * keep the parent's wrapping.
 */
export function IdentifierText({ type, value }: { type: CheckType; value: string }) {
  if (type !== "email") return <>{value}</>;
  const at = value.lastIndexOf("@");
  if (at <= 0) return <>{value}</>;
  return (
    <>
      {value.slice(0, at)}
      <wbr />
      {value.slice(at)}
    </>
  );
}
