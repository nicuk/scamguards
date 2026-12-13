/**
 * "This happened to me too": the check page links to /submit with the
 * identifier in the query string, and the report form starts with it filled
 * in. The report still goes through /api/submit like any other; this only
 * saves typing.
 *
 * Only an exact canonical identifier is accepted (what buildCheckPath puts
 * in a check page URL). Anything else is ignored, silently.
 */

import type { DataPointType } from "@/lib/constants";
import {
  buildCheckPath,
  canonicalizeIdentifier,
  checkTypeToDataType,
  formatIdentifierDisplay,
  isCheckType,
  isValidCanonicalIdentifier,
  type CheckType,
} from "@/lib/utils/check-url";

/** Longest raw value looked at (an email is at most 254). */
const MAX_RAW_LENGTH = 254;

export interface ReportPrefill {
  checkType: CheckType;
  dataType: DataPointType;
  canonical: string;
  display: string;
  checkPath: string;
}

export function buildReportPrefillPath(type: CheckType, canonical: string): string {
  const params = new URLSearchParams({ type, value: canonical });
  return `/submit?${params.toString()}`;
}

export function parseReportPrefill(
  search: URLSearchParams | string | null | undefined
): ReportPrefill | null {
  if (search === null || search === undefined) return null;
  let params: URLSearchParams;
  try {
    params = typeof search === "string" ? new URLSearchParams(search) : search;
  } catch {
    return null;
  }

  const types = params.getAll("type");
  const values = params.getAll("value");
  if (types.length !== 1 || values.length !== 1) return null;
  const [type] = types;
  const [raw] = values;

  if (!isCheckType(type)) return null;
  if (!raw || raw.length > MAX_RAW_LENGTH) return null;

  const canonical = canonicalizeIdentifier(type, raw);
  if (canonical !== raw) return null;
  if (!isValidCanonicalIdentifier(type, canonical)) return null;

  return {
    checkType: type,
    dataType: checkTypeToDataType(type) as DataPointType,
    canonical,
    display: formatIdentifierDisplay(type, canonical),
    checkPath: buildCheckPath(type, canonical),
  };
}
