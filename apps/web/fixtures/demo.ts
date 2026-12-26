/** Reproducible synthetic Telegram export. It goes through the same worker as user imports. */
export function demoFile() {
  let state = 7431;
  const random = () => (state = Math.imul(state, 16807) >>> 0) / 4294967296;
  function pick<T>(list: T[]) {
    return list[Math.floor(random() * list.length)];
  }
  const people = [
    "Аня Смирнова",
    "Миша Орлов",
    "Алиса Волкова",
    "Артём Ким",
    "Лера Морозова",
    "Саша Белова",
    "Костя Миронов",
    "Илья Савин",
  ];
  const phrases = [
    "Как насчёт поездки за город?",
    "Поезд в 8:40 с Курского. Кто берёт билеты?",
    "Уже на месте, жду у входа",
    "Всем привет! Пойдём гулять в субботу?",
    "В этот раз берём палатки?",
    "Скину маршрут вечером",
    "Погода на выходные отличная ☀️",
    "Кто заберёт Сашу с вокзала?",
    "Давайте встретимся у метро",
    "А сколько ехать до озера?",
    "Кофе перед дорогой? ☕",
    "Фото с выходных уже в альбоме",
    "Я за!",
    "Спасибо ❤️",
    "Утром будет холодно, берите куртки",
    "Поехали завтра?",
    "Нам бы ещё одну машину найти",
    "Давайте на следующей неделе выберем маршрут",
    "Всем доброе утро!",
    "Скиньте фото с прошлого похода 🙏",
    "Ого, какой вид!",
    "Супер! 🔥",
    "Буду через пять минут",
    "Кто со мной за кофе?",
    "Я возьму термос и чай",
    "В субботу снова в горы?",
    "А вечером идём на концерт?",
    "Люблю наши поездки ❤️",
    "Взяли билеты на утро",
    "Классные фото!",
    "Сначала озеро, потом в город?",
    "Скиньте точку на карте",
    "Билеты на поезд уже в продаже",
    "Поехали!",
    "Маршрут вдоль реки мне больше нравится",
    "Вы где? Я у кассы",
    "Всем спасибо за выходные!",
    "Встречаемся вечером в кафе?",
    "Беру камеру, будут фото 📷",
    "Давайте в парк после работы",
    "Суббота свободна, я с вами",
    "Нашла кафе рядом с вокзалом",
    "Вышли на маршрут",
    "Я в пути",
    "Дождь закончился!",
    "Вот это выходные 😂",
    "Собираемся у входа в парк",
    "Спасибо за фото ❤️",
    "Кто идёт на каток в пятницу?",
    "Погода поменялась, какой план?",
    "А что если поехать в Карелию?",
    "Ребята, кто завтра свободен?",
    "Увидимся через час!",
  ];
  const messages: Record<string, unknown>[] = [];
  const weights = [
    0.32, 0.16, 0.09, 0.02, 0.01, 0.03, 0.09, 0.21, 0.64, 0.72, 0.62, 0.66, 1.08, 0.84, 0.6, 0.69, 0.76, 1.1,
    1.42, 1.75, 1.91, 1.32, 1.02, 0.68,
  ];
  const hours = weights.flatMap((weight, h) => Array<number>(Math.round(weight * 100)).fill(h));
  for (let i = 0; i < 91; i++) {
    const base = Date.UTC(2026, 8, 1 + i);
    const frequency = 0.75 + Math.pow(Math.sin(i / 6), 2) * 0.4 + Math.sin(i / 2.7) * 0.21;
    const weekend = [4, 5, 6].includes(new Date(base).getUTCDay()) ? 1.34 : 0.95;
    const count = Math.floor((45 + random() * 95) * frequency * weekend * (i === 65 ? 2.3 : 1));
    const moments = Array.from(
      { length: count },
      () => (pick(hours) * 3600 + Math.floor(3600 * random())) * 1000,
    ).sort((a, b) => a - b);
    for (const ms of moments) {
      const id = messages.length + 1;
      const sender = Math.floor(Math.pow(random(), 1.62) * people.length);
      const kind = random();
      const media =
        kind < 0.085
          ? { photo: "photo.jpg" }
          : kind < 0.14
            ? { media_type: "sticker", sticker_emoji: "👌" }
            : kind < 0.19
              ? { media_type: "voice_message" }
              : kind < 0.225
                ? { media_type: "video_file" }
                : kind < 0.24
                  ? { file: "map.pdf" }
                  : {};
      messages.push({
        id,
        type: "message",
        from: people[sender],
        from_id: "user" + sender,
        date: new Date(base + ms).toISOString().slice(0, 19),
        text: kind < 0.24 ? "" : pick(phrases),
        ...media,
        ...(id > 4 && random() < 0.32 ? { reply_to_message_id: id - pick([1, 1, 2, 3]) } : {}),
        ...(random() < 0.27
          ? {
              reactions: [
                {
                  type: "emoji",
                  emoji: pick(["❤️", "❤️", "🔥", "👍", "👏", "😂"]),
                  count: Math.ceil(random() ** 4 * 7),
                },
              ],
            }
          : {}),
      });
    }
  }
  return new File(
    [JSON.stringify({ name: "Планы на выходные", type: "private_group", messages })],
    "demo.json",
    { type: "application/json" },
  );
}
