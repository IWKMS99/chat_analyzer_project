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
              ? { media_type: "voice_message", duration_seconds: 5 + ((id * 67) % 106) }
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
  // Distinctive lines and a recurring in-joke make the stories, phrase histories and
  // quiz playable. This pass leaves delivery times, participants and activity unchanged.
  const voices = [
    ["Ребята, сверим маршрут", "Я накидаю список", "Главное не забыть кружки"],
    ["Зарядил камеру", "Поймаем закат", "Снимаю на плёнку"],
    ["Нашла короткую тропу", "Проверю по карте", "Идём вдоль берега"],
    ["Я отвечаю за бутерброды", "Беру домашний хлеб", "Пеку пирог с яблоками"],
    ["Сложила аптечку", "Заберу плед", "Термос у меня"],
    ["Привезу настолки", "Макет готов", "Нарисовала афишу"],
    ["Багажник свободен", "Могу заехать", "В машине есть места"],
    ["Посмотрю расписание", "Проверю электрички", "Записал время"],
  ];
  const running = [
    "Привал по расписанию",
    "Термос решает всё",
    "Снова за туманом",
    "Утро начинается с рюкзака",
  ];
  const stops = [
    "у моста",
    "у станции",
    "на площади",
    "у памятника",
    "на парковке",
    "у фонтана",
    "на пристани",
    "у входа в парк",
  ];
  for (const m of messages) {
    if (!m.text) continue;
    const id = Number(m.id),
      who = Number(String(m.from_id).slice(4)),
      date = new Date(String(m.date) + "Z");
    const hour = date.getUTCHours(),
      day = date.getUTCDate();
    if (String(m.text).includes("доброе утро")) {
      m.text =
        hour >= 5 && hour <= 11
          ? ["Доброе утро! Кто уже в пути?", "Всем доброе утро!", "С добрым утром! У нас солнце"][
              (day + who) % 3
            ]
          : hour > 20 || hour < 4
            ? [
                "Спокойной ночи! Увидимся утром",
                "Сладких снов!",
                "Спокойной ночи, я ставлю будильник на семь",
              ][(day + who) % 3]
            : "Как вы там? Уже выбрались?";
    } else if (id % 11 === 0) m.text = voices[who][(id + day) % 3];
    else if (id % 17 === 0)
      m.text =
        "Встречаемся " +
        stops[(id + day) % stops.length] +
        " в " +
        (7 + ((id + who * 5) % 15)) +
        ":" +
        ["0", "1", "2", "3", "4", "5"][(day + id) % 6] +
        "0";
    else if (id % 6 === 0) m.text = voices[who][(day + who) % 3] + ". " + String(m.text);
    else if (id % 8 === 0) m.text = running[hour > 11 ? (day + who) % 3 : (day + who) % 4];
    else if ((hour < 3 || hour === 23) && id % 3 === 0) m.text = "Спокойной ночи! Завтра на связи";
    else if (day < 5 && id % 7 === 0) m.text = "Утро на пристани";
    else if (date.getUTCMonth() === 8 && id % 13 === 0) m.text = "За грибами в субботу?";
  }
  const recordings = [
    "Я на станции. Давайте встретимся у выхода к парку.",
    "На тропе мокро после дождя. Захватите сменную обувь.",
    "Из электрички видно озеро, а на берегу уже ставят палатки.",
    "Билеты есть на всю компанию, осталось выбрать маршрут.",
    "В этот раз всё-таки берём с собой термос и чай.",
    "До маяка около трёх километров вдоль берега.",
    "На станции есть пекарня, там можно взять завтрак.",
    "Маршрут через лес лучше оставить на воскресенье.",
    "Камеру тоже возьму. После поездки соберу общий альбом.",
    "Помните наш первый поход? Сегодня опять туман над рекой.",
  ];
  const audio = messages.filter((m) => m.media_type === "voice_message").slice(-recordings.length);
  audio.forEach((m, i) => {
    m.transcription = recordings[i];
  });
  // A complete exchange at the end of the archive, with two overlapping reply
  // threads, an unanswered question and a map shared more than once.
  const trip: [number, string | { type: string; text: string; href: string }[], number?, number?][] = [
    [0, "Кто идёт к маяку в субботу?", 0, 7],
    [1, "Я и Лера. С нами ещё Олег", 1],
    [4, "Во сколько встречаемся?", 2],
    [6, "Пока не забыл, вот фотографии с острова https://example.org/album", 0, 4],
    [0, "В 9:15 у северного выхода. Электричка в 9:40", 3],
    [3, "А где начинается тропа?", 1],
    [2, "От станции сразу к берегу. Маршрут https://example.org/trail", 6, 5],
    [1, "Подожди, разве мост не закрыли?", 7],
    [5, "Спасибо за снимки! Дай нам тоже добавить свои?", 4],
    [2, "Его открыли в пятницу. Сама переходила", 8],
    [5, "На обратном пути можно зайти за пирогами", 1, 2],
    [6, "Да, уже можно загрузить в общий альбом https://example.org/album", 9],
    [0, "Кто возьмёт второй термос?", 1],
    [7, "Я захвачу чай и кружки", 13],
    [4, "Забронировала стол на шесть", 11, 3],
    [3, [{ type: "text_link", text: "Меню пекарни", href: "https://cafe.example.org/menu" }], 15],
    [1, "Отправьте мне ещё раз карту, пожалуйста", 7],
    [2, "Держи https://example.org/trail", 17],
    [0, "Сохранила тропу в телефон. На берегу связи нет", 18, 3],
    [4, "А на обратную электричку кто-нибудь уже взял билеты?"],
  ];
  const baseId = messages.length - trip.length + 1;
  trip.forEach(([who, text, parent, likes], i) => {
    messages[baseId + i - 1] = {
      id: baseId + i,
      type: "message",
      from_id: "user" + who,
      from: people[who],
      text,
      date: new Date(Date.UTC(2026, 10, 30, 22, 35, i * 26)).toISOString().slice(0, 19),
      ...(parent ? { reply_to_message_id: baseId + parent - 1 } : {}),
      ...(likes ? { reactions: [{ type: "emoji", emoji: "❤️", count: likes }] } : {}),
    };
  });
  // A few conversations from the same fictional account for cross-chat navigation.
  // The small chats have their own participants, dates and message IDs.
  const other = people.slice(1, 6).map((name, i) => {
    const pool = [
      [
        "Сфотографируешь место у окна?",
        "Сняла на плёнку. Проявлю в среду",
        "Давай в кафе у метро. Там есть столик с видом на реку",
        "Жду в кофейне на углу",
        "У меня плёночный фотоаппарат, захвачу его",
        "Доброе утро! Как прошла выставка?",
        "Посмотри афишу https://example.org/gallery",
        "Спокойной ночи!",
      ],
      [
        "Надо бы собрать всех на премьеру",
        "Захвачу билеты в кино",
        "Слышала про фестиваль документального кино?",
        "Да, посмотрим фильм в субботу",
        "Беру последний ряд",
        "Я возле кинотеатра",
        "Начало в семь",
      ],
      [
        "Попробуем на выходных испечь хлеб?",
        "Зайду за мукой",
        "Принесу закваску",
        "Передашь рецепт?",
        "Готовлю завтрак, заходи",
        "Рецепт есть тут https://example.org/bread",
      ],
      [
        "Новая книга уже в продаже?",
        "Да, я взяла в библиотеке",
        "Прочла первую главу",
        "Давай обменяемся на выходных",
        "Книжный клуб завтра в шесть",
      ],
      [
        "Билеты до Сортавалы куплены",
        "Смотри, нашёл интересный маршрут",
        "Пойдём к водопаду?",
        "Будем в Карелии через час",
        "Встречаемся у озера",
        "Надо взять рюкзак",
      ],
    ][i];
    const records: Record<string, unknown>[] = [];
    for (let d = 0; d < 1096; d++) {
      if (
        d < i * 140 ||
        (i === 1 && d > 780) ||
        (i === 0 && d > 440 && d < 650) ||
        random() > 0.18 + 0.16 * Math.sin(d / 60 + i)
      )
        continue;
      const start = Date.UTC(2023, 11, 1 + d, 7 + Math.floor(random() * 15));
      for (let n = 0, amount = 2 + Math.floor(random() * 9); n < amount; n++) {
        const id = records.length + 1,
          who = (n + d) % 2 ? i + 1 : 0;
        records.push({
          id,
          from_id: "user" + who,
          from: people[who],
          date: new Date(start + n * 110000).toISOString().slice(0, 19),
          text: pick(pool),
          ...(n % 3 === 1 ? { reply_to_message_id: id - 1 } : {}),
        });
      }
    }
    return { id: 200 + i, name, type: "personal_chat", messages: records };
  });
  return new File(
    [
      JSON.stringify({
        personal_information: { user_id: 0 },
        chats: { list: [{ id: 100, name: "Планы на выходные", type: "private_group", messages }, ...other] },
      }),
    ],
    "demo.json",
    { type: "application/json" },
  );
}
