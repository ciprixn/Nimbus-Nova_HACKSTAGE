export const localPreview =
  process.env.NODE_ENV === "development" &&
  process.env.NEXT_PUBLIC_STUDIO_PREVIEW === "1" &&
  process.env.NEXT_PUBLIC_API === "http://127.0.0.1:8186/api/v1";
