import type { Locale } from "../../i18n/model";
import type { Dataset } from "../model";

type Labels = Record<string, [ru: string, en: string]>;

const labels: Labels = {
  activity: ["Активность", "Activity"],
  anomaly: ["Отклонения", "Anomalies"],
  dialog: ["Разговоры", "Conversations"],
  message: ["Сообщения", "Messages"],
  nlp: ["Лексика", "Language"],
  social: ["Реакции и правки", "Reactions and edits"],
  temporal: ["Паузы", "Intervals"],
  user: ["Участники", "Participants"],
  activity_hourly_ds: ["Сообщения по часам", "Messages by hour"],
  activity_weekday_ds: ["Сообщения по дням недели", "Messages by weekday"],
  activity_periods_ds: ["Сообщения по времени суток", "Messages by time of day"],
  activity_monthly_ds: ["Сообщения по месяцам", "Messages by month"],
  anomaly_daily_ds: ["Дневная активность и отклонения", "Daily counts and outliers"],
  dialog_reply_edges_ds: ["Кто кому отвечает", "Who replies to whom"],
  dialog_pair_median_ds: ["Время ответа собеседнику", "Reply time by pair"],
  dialog_hour_median_ds: ["Время ответа по часам", "Reply time by hour"],
  dialog_sessions_ds: ["Сеансы переписки", "Conversations"],
  message_media_ds: ["Вложения", "Attachments"],
  message_lengths_ds: ["Длина текста в символах", "Message length in characters"],
  message_question_ratio_ds: ["Доля вопросов", "Question share"],
  message_short_long_hourly_ds: ["Короткие и длинные сообщения", "Short and long messages"],
  nlp_keywords_ds: ["Частые слова", "Frequent words"],
  nlp_vocabulary_ds: ["Словарный запас", "Vocabulary"],
  nlp_emoji_ds: ["Эмодзи в сообщениях", "Emoji in messages"],
  nlp_sentiment_user_ds: ["Тон сообщений по участникам", "Sentiment by participant"],
  nlp_sentiment_day_ds: ["Тон сообщений по дням", "Sentiment by day"],
  social_edited_ds: ["Изменённые сообщения", "Edited messages"],
  social_reactions_ds: ["Виды реакций", "Reaction types"],
  social_reactions_received_ds: ["Полученные реакции", "Reactions received"],
  temporal_interval_df_ds: ["Паузы между сообщениями", "Intervals between messages"],
  temporal_response_df_ds: ["Время до ответа", "Response times"],
  user_chains_ds: ["Серии сообщений подряд", "Consecutive messages"],
  user_daily_by_user_ds: ["Активность участников по дням", "Daily activity by participant"],
  avg_chain: ["Средняя длина", "Mean length"],
  median_chain: ["Медиана", "Median"],
  max_chain: ["Максимум", "Maximum"],
  chains: ["Серий", "Runs"],
  date_only: ["Дата", "Date"],
  hour: ["Час", "Hour"],
  month: ["Месяц", "Month"],
  day_of_week: ["День недели", "Weekday"],
  period: ["Время суток", "Period"],
  from: ["Участник", "Participant"],
  prev_from: ["Собеседник", "In reply to"],
  to: ["Кому", "To"],
  median_gap: ["Медиана, мин", "Median, min"],
  session_id: ["Номер", "ID"],
  start_time: ["Начало", "Start"],
  end_time: ["Конец", "End"],
  duration_min: ["Длительность, мин", "Duration, min"],
  initiator: ["Кто начал", "Started by"],
  message_count: ["Сообщений", "Messages"],
  messages: ["Сообщений", "Messages"],
  message_type: ["Длина", "Length"],
  media_type: ["Вложение", "Attachment"],
  mean: ["Среднее", "Mean"],
  median: ["Медиана", "Median"],
  p95: ["95-й процентиль", "95th percentile"],
  ratio: ["Доля", "Share"],
  questions: ["Вопросов", "Questions"],
  total: ["Всего", "Total"],
  count: ["Количество", "Count"],
  edited: ["Изменено", "Edited"],
  edited_ratio: ["Доля правок", "Edited share"],
  response_min: ["Ответ, мин", "Reply, min"],
  interval_sec: ["Пауза, с", "Gap, sec"],
  lexical_diversity: ["Доля разных слов", "Unique share"],
  total_words: ["Слов", "Words"],
  unique_words: ["Разных слов", "Unique words"],
  word: ["Слово", "Word"],
  emoji: ["Эмодзи", "Emoji"],
  reaction: ["Реакция", "Reaction"],
  reactions_count: ["Реакций", "Reactions"],
  sentiment_mean: ["Средняя оценка", "Mean score"],
  robust_score: ["Отклонение от медианы", "Median deviation score"],
  zscore: ["Отклонение от среднего", "Z-score"],
  temporal_avg_response_min_kpi: ["Ответ в среднем, мин", "Mean response, min"],
  anomaly_metrics_mode_kpi: ["Метод", "Method"],
  anomaly_metrics_threshold_kpi: ["Порог", "Threshold"],
  anomaly_metrics_robust_count_kpi: ["Дней по медиане", "Outliers by median"],
  anomaly_metrics_zscore_count_kpi: ["Дней по среднему", "Outliers by mean"],
};

const categories: Labels = {
  Monday: ["Пн", "Mon"],
  Tuesday: ["Вт", "Tue"],
  Wednesday: ["Ср", "Wed"],
  Thursday: ["Чт", "Thu"],
  Friday: ["Пт", "Fri"],
  Saturday: ["Сб", "Sat"],
  Sunday: ["Вс", "Sun"],
  morning: ["Утро", "Morning"],
  day: ["День", "Day"],
  evening: ["Вечер", "Evening"],
  night: ["Ночь", "Night"],
  short: ["До 50 символов", "Up to 50 characters"],
  long: ["Больше 50 символов", "Over 50 characters"],
  sticker: ["Стикер", "Sticker"],
  photo: ["Фото", "Photo"],
  file: ["Файл", "File"],
  location: ["Геопозиция", "Location"],
  contact: ["Контакт", "Contact"],
  poll: ["Опрос", "Poll"],
  audio_file: ["Аудио", "Audio"],
  voice_message: ["Голосовое", "Voice message"],
  video_file: ["Видео", "Video"],
  video_message: ["Видеосообщение", "Video message"],
  animation: ["Анимация", "Animation"],
  paid: ["Платная", "Paid"],
  custom_emoji: ["Свой эмодзи", "Custom emoji"],
};

function label(dict: Labels, key: string, locale: Locale) {
  return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key][locale === "ru" ? 0 : 1] : undefined;
}

export function title(key: string, locale: Locale) {
  return label(labels, key, locale) ?? key.replace(/_ds$/, "").replace(/_/g, " ");
}

// Pivoted activity columns are names, even when a name matches a field like "count".
export function isParticipant(dataset: Dataset, key: string) {
  return dataset.group === "activity" && key !== dataset.columns[0];
}

export function columnTitle(dataset: Dataset, key: string, locale: Locale) {
  return isParticipant(dataset, key) ? key : title(key, locale);
}

export function dateLabel(raw: unknown, locale: Locale, zone?: string) {
  if (typeof raw !== "string") return "–";
  const date = new Date(raw);
  if (!Number.isFinite(+date)) return raw;
  return date.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: zone });
}

export function isRatio(key: string) {
  return ["ratio", "edited_ratio", "lexical_diversity"].includes(key);
}

export function display(raw: unknown, key: string, locale: Locale, zone?: string) {
  if (raw == null || raw === "") return "–";
  if (typeof raw === "number") {
    if (key === "hour") return String(raw).padStart(2, "0") + ":00";
    return isRatio(key)
      ? raw.toLocaleString(locale, { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : raw.toLocaleString(locale, { maximumFractionDigits: 3 });
  }
  if (["start_time", "end_time"].includes(key)) return dateLabel(raw, locale, zone);
  const value = String(raw);
  if (key === "date_only") return value.split("T")[0];
  if (["period", "day_of_week", "message_type", "media_type", "reaction"].includes(key)) {
    return label(categories, value, locale) ?? value;
  }
  return value;
}
