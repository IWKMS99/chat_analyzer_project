export type Kind = "text" | "photo" | "video" | "voice" | "sticker" | "file" | "other";

/** Search-only normalization. Never change the original text or exported quotes. */
export function fold(value: string) {
  return value.toLowerCase().replace(/ё/g, "е");
}

export interface Row {
  id: string;
  person: string;
  time: number;
  text: string;
  kind: Kind;
  reactions: number;
  reply?: string;
  answers?: number;
  seconds?: number;
  transcript?: string;
}

export interface Message extends Omit<Row, "reply"> {
  replyId?: string;
  breakdown?: { label: string; count: number }[];
  starts: boolean;
  links?: string[];
  path?: string;
  generatedId?: boolean;
}

export interface Chat {
  name: string;
  names: Map<string, string>;
  messages: Message[];
  skipped: number;
  owner?: string;
  identity?: string;
  mode?: string;
}
