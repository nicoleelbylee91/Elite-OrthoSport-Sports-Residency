// Flags text that may contain patient identifiers (HIPAA Safe Harbor style). A warning, not a guarantee.
const PATTERNS = [
  [/\b\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4}\b/, "a date"],
  [/\b(19|20)\d{2}-\d{2}-\d{2}\b/, "a date"],
  [/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2}\b/i, "a date"],
  [/\b\d{6,}\b/, "a long number (MRN or account number?)"],
  [/\b\d{3}[-. ]\d{2}[-. ]\d{4}\b/, "an SSN-like number"],
  [/\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/, "a phone number"],
  [/[\w.+-]+@[\w-]+\.[\w.]+/, "an email address"],
  [/\b(mr|mrs|ms|miss|dr)\.? [A-Z][a-z]+/, "a name with a title"],
  [/\b(room|rm|bed)\s*#?\s*\d+/i, "a room or bed number"],
  [/\bMRN\b/i, "the word MRN"],
  [/\b(9[0-9]|1[0-9]{2})[- ]?(year|yo|y\/o)/i, "an age of 90 or over"],
];
export function phiScan(text) {
  const hits = new Set();
  for (const [re, label] of PATTERNS) if (re.test(text)) hits.add(label);
  return [...hits];
}
