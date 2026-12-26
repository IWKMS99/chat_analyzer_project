import { ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "../../i18n/useI18n";

interface Props {
  page: number;
  total: number;
  size: number;
  onChange: (page: number) => void;
}

export function Pager({ page, total, size, onChange }: Props) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const first = page * size;
  const end = Math.min(first + size, total);
  if (total <= size) return null;
  return (
    <div className="srv-row srv-pager">
      <span aria-live="polite">
        {(first + 1).toLocaleString(locale)}–{end.toLocaleString(locale)} {ru ? "из" : "of"}{" "}
        {total.toLocaleString(locale)}
      </span>
      <button
        className="srv-btn srv-icon"
        type="button"
        disabled={page === 0}
        aria-label={ru ? "Предыдущая страница" : "Previous page"}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        className="srv-btn srv-icon"
        type="button"
        disabled={end >= total}
        aria-label={ru ? "Следующая страница" : "Next page"}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
