# Быстрый старт

[Скачать Chat-Analyzer.html](https://github.com/IWKMS99/chat_analyzer_project/releases/latest/download/Chat-Analyzer.html) · [Версии для компьютера](https://github.com/IWKMS99/chat_analyzer_project/releases/latest)

**Уже есть готовый HTML-файл Chat Analyzer?** Откройте его в браузере. На экране появится вымышленный чат с пометкой «Демо». Нажмите **Открыть чат** и выберите `result.json` из Telegram Desktop. Инструкцию по экспорту и разбор показателей вы найдёте в [руководстве пользователя](user-guide.ru.md).

**Нужна история на компьютере?** В [настольном приложении](desktop.ru.md) можно хранить несколько зашифрованных библиотек, пополнять их из выгрузок Telegram и искать по расшифровкам голосовых. Готовые сборки есть для Windows, Mac с Apple Silicon и Linux x64.

Команды ниже выполняйте из корня репозитория. Для сборки интерфейса подойдут Node.js 22.12 или новее и pnpm 10.30.3.

## Один HTML-файл для работы без интернета

```sh
pnpm install --frozen-lockfile
pnpm web:offline
```

Откройте `apps/web/dist-offline/index.html`. Его можно переименовать или скопировать на другой компьютер. Для первого скачивания зависимостей нужен интернет. Готовый файл работает без сети, Python и Docker. В нём доступны только локальные отчёты.

## Запуск для разработки

```sh
pnpm install --frozen-lockfile
pnpm web:dev
```

Откройте адрес, который выведет Vite, обычно [localhost:5173](http://localhost:5173). Уже можно открыть свой чат, искать сообщения и скачивать отчёты.

### Как подключить серверные отчёты

Оставьте Vite запущенным. Во втором терминале из корня проекта настройте пути для Python и локальной базы. Для API нужны uv и Python 3.11. Команды ниже задают пути в текущем терминале, даже если в `.env` указаны каталоги Docker.

**Windows, PowerShell**

```powershell
$env:PYTHONPATH = "apps/api/src;packages/analyzer-core/src"
$env:SQLITE_PATH = "backend_data/analyses.db"
$env:STORAGE_BASE_DIR = "backend_data"
```

**Linux и macOS**

```sh
export PYTHONPATH="apps/api/src:packages/analyzer-core/src"
export SQLITE_PATH="backend_data/analyses.db"
export STORAGE_BASE_DIR="backend_data"
```

В этом же терминале установите зависимости, подготовьте базу и запустите API.

```sh
uv sync --frozen --python 3.11
uv run alembic -c apps/api/alembic.ini upgrade head
uv run uvicorn chat_analyzer_api.main:app --host 127.0.0.1 --port 8000 --reload
```

Проверьте [состояние API](http://127.0.0.1:8000/api/healthz) и откройте **Серверные отчёты** в Chat Analyzer. Без языковых моделей spaCy сервер считает разные формы слова отдельно.

## Свой сервер в Docker Compose

Отчёты на сервере общие. Любой, у кого есть доступ к API, может открыть или удалить их. Ограничьте доступ к порту 8080, прежде чем загружать личные переписки.

В корне проекта файлы Compose могут быть символическими ссылками. На Windows Git иногда сохраняет вместо них текст с путём. Команды ниже используют файлы из `infra` напрямую.

### Сборка из текущей версии кода

```sh
docker compose --project-directory . -f infra/docker-compose.yml up --build -d
```

### Готовые образы из GitHub Container Registry

```sh
docker compose --project-directory . -f infra/docker-compose.prod.yml pull
docker compose --project-directory . -f infra/docker-compose.prod.yml up -d
```

Готовые образы выходят при публикации релиза на GitHub. Тег `latest` может ещё не включать изменения из вашей ветки.

Откройте [Chat Analyzer](http://localhost:8080) или [документацию API](http://localhost:8080/docs). Для остановки контейнеров замените `up --build -d` или `up -d` на `down` в команде запуска. Данные на томе сохранятся.

[Руководство пользователя](user-guide.ru.md) · [Настройки и лимиты](configuration.ru.md) · [Обслуживание сервера](operations.en.md)
