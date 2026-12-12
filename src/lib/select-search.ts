import * as React from "react";

/**
 * Recursively extracts readable plain text from any ReactNode so SelectItem children
 * (strings, numbers, arrays, or nested JSX) can be filtered by search text.
 */
export function extractNodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join(" ");
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodeText(node.props?.children);
  }
  return "";
}

export function matchesSelectSearch(
  node: React.ReactNode,
  query: string,
): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  const text = extractNodeText(node).replace(/\s+/g, " ").trim().toLowerCase();
  return text.includes(normalized);
}
