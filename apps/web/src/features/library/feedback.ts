import type { useFormat } from "../../shared/ui";
type Lang = ReturnType<typeof useFormat>["L"];
export function feedback(code: string, L: Lang) {
  const messages: Record<string, string> = {
    locked: L("Сеанс завершён. Откройте библиотеку заново.", "Session expired. Unlock the library again."),
    weak: L("Нужно хотя бы 10 символов.", "Use at least 10 characters."),
    mismatch: L("Пароли не совпали.", "Passwords do not match."),
    password: L(
      "Проверьте пароль. Если он верный, база может быть повреждена.",
      "Check the password. If it is correct, the database may be damaged.",
    ),
    exists: L("Библиотека уже есть. Войдите по паролю.", "Library exists. Enter your password."),
    missing: L("Файл или запись недоступны.", "The file or record is unavailable."),
    invalid: L(
      "Выберите JSON из Telegram Desktop. Файл повреждён или имеет другой формат.",
      "Choose a valid Telegram Desktop JSON export.",
    ),
    empty: L("Здесь нет сообщений. Проверьте файл или период.", "No messages. Check the file or period."),
    one_chat: L("Для обновления выберите экспорт одного чата.", "Choose a single chat to update it."),
    author_conflict: L(
      "Импорт отменён. У сообщений с одним ID разные авторы. Библиотека не изменилась. Если это другой аккаунт, создайте для него отдельную библиотеку.",
      "Import cancelled. Messages with the same ID have different authors. No changes were saved. Use a separate library for another account.",
    ),
    wrong_account: L(
      "Импорт отменён. Этот чат относится к другому аккаунту. Создайте для него отдельную библиотеку.",
      "Import cancelled. This chat belongs to another account. Use a separate library for it.",
    ),
    wrong_chat: L(
      "Импорт отменён. ID в файле относится к другому чату. Выберите нужный чат в библиотеке или импортируйте файл через «Импорт JSON».",
      "Import cancelled. The file belongs to a different chat. Select the matching chat or use Import JSON.",
    ),
    range: L(
      "Для интерактивного отчёта выберите меньший период или меньше чатов. Общая статистика доступна здесь.",
      "Choose fewer dates or chats for the interactive view. Full statistics stay here.",
    ),
    model: L("Сначала загрузите модель в разделе «Модели».", "Please install the model in Models first."),
    model_load: L(
      "Не удалось открыть модель. Проверьте, что файлы доступны, и перезапустите приложение.",
      "The model could not be opened. Check the files and restart the app.",
    ),
    model_file: L("В папке нет всех нужных файлов.", "Some model files are missing from that folder."),
    network: L(
      "Не удалось скачать модель. Проверьте подключение или укажите папку с файлами.",
      "Could not download weights. Check the connection or select a local folder.",
    ),
    checksum: L(
      "Файлы отличаются от проверенной версии. Установите модель заново.",
      "Files failed verification. Reinstall the model.",
    ),
    media: L(
      "Вложения нет на прежнем месте. Повторно импортируйте JSON вместе с папками экспорта.",
      "File moved or missing. Import the JSON with its media folders again.",
    ),
    large_audio: L("Файл слишком большой для встроенного плеера.", "This file is too large for the player."),
    audio: L(
      "Не удалось прочитать звук. Проверьте, что файлы доступны.",
      "Could not decode these recordings. Check the media files.",
    ),
    storage: L(
      "Не удалось открыть файл или записать данные. Проверьте свободное место.",
      "Could not read or save the files. Check free disk space.",
    ),
    engine: L(
      "Служба библиотеки остановилась. Откройте библиотеку заново.",
      "Library engine stopped. Reopen the library.",
    ),
    resources: L(
      "Компоненты библиотеки не найдены. Переустановите приложение.",
      "Library components are missing. Reinstall the application.",
    ),
  };
  return (
    messages[code] ||
    L(
      "Не удалось выполнить действие. Проверьте файлы и повторите.",
      "Can't complete that action. Check the files and try again.",
    )
  );
}
