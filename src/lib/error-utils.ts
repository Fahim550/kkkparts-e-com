interface SupabaseLikeError {
  code?: string;
  message?: string;
  error_description?: string;
  details?: string;
}

/**
 * Extracts the human-readable referencing child table from a PostgreSQL 23503 error.
 */
export function extractReferencedTableName(
  message?: string,
  details?: string,
): string | null {
  const combined = `${details || ""} ${message || ""}`;
  const referencedMatch = combined.match(/referenced from table "([^"]+)"/i);
  if (referencedMatch?.[1]) {
    return referencedMatch[1].replace(/_/g, " ");
  }
  const detailsTableMatch = (details || "").match(/table "([^"]+)"/i);
  return detailsTableMatch?.[1] ? detailsTableMatch[1].replace(/_/g, " ") : null;
}

/**
 * Formats Supabase/PostgreSQL errors into concise, user-friendly toast messages.
 */
export function getFriendlyErrorMessage(
  error: unknown,
  fallback = "An unexpected error occurred. Please try again.",
): string {
  const errObj =
    typeof error === "object" && error !== null
      ? (error as SupabaseLikeError)
      : null;

  const code = String(errObj?.code || "");
  const message =
    errObj?.message ||
    errObj?.error_description ||
    (typeof error === "string" ? error : "");

  if (code === "23503") {
    const refTable = extractReferencedTableName(message, errObj?.details);
    return refTable
      ? `Cannot delete because it is still used in ${refTable}.`
      : "Cannot delete because this item is still linked to existing products, orders, stock, or invoices.";
  }

  if (code === "23505") {
    return "A record with the same name, code, or slug already exists.";
  }

  if (code === "42501") {
    return "Permission denied: your account does not have permission for this action.";
  }

  return message.trim() || fallback;
}
