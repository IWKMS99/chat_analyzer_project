import { useEffect, useState } from "react";
import { Search } from "lucide-react";

export function ExplorerSearch({
  label,
  value,
  update,
}: {
  label: string;
  value: string;
  update: (text: string) => void;
}) {
  const [text, set] = useState(value);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => update(text), 170);
    return () => clearTimeout(timer);
  }, [text, update, value]);
  return (
    <label className="explorer-search">
      <Search aria-hidden="true" />
      <input
        type="search"
        id="discussion-search"
        aria-label={label}
        placeholder={label}
        value={text}
        onChange={(e) => set(e.target.value)}
        maxLength={320}
      />
    </label>
  );
}
