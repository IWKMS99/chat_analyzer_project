export type Kind = "text" | "photo" | "video" | "voice" | "sticker" | "file" | "other";

/** Search-only normalization. Never change the original text or exported quotes. */
export function fold(value: string) {
  return value.toLowerCase().replace(/ё/g, "е");
}
