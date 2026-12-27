import { LockKeyhole } from "lucide-react";
import { useFormat } from "../../shared/ui";
import { request, type Status } from "./bridge";
import type { Session } from "./useLibrarySession";
import { JobStatus } from "./JobStatus";
export function LibraryAccess({ session, status }: { session: Session; status: Status }) {
  const { L } = useFormat();
  const { busy, run } = session;
  return (
    <section className="panel unlock">
      <LockKeyhole size={32} />
      <h1>
        {status.exists
          ? L("Открыть библиотеку", "Unlock library")
          : L("Личная библиотека", "Personal library")}
      </h1>
      <p>
        {status.exists
          ? L(
              "Введите пароль. Библиотека блокируется через 15 минут бездействия.",
              "Enter your password. The library locks after 15 minutes of inactivity.",
            )
          : L(
              "Здесь можно хранить большие чаты, искать по смыслу и расшифровывать голосовые. База и поисковый индекс зашифрованы на этом устройстве.",
              "Store large archives, search by meaning and transcribe voice notes. Messages and search indexes live in an encrypted database on this device.",
            )}
      </p>
      {status.libraries.length > 0 && (
        <select
          className="field"
          aria-label={L("Выбор библиотеки", "Choose library")}
          value={status.number}
          disabled={busy}
          onChange={(e) => {
            const number = Number(e.target.value);
            run(async ({ setStatus }) => setStatus(await request({ op: "select", number })));
          }}
        >
          {status.libraries.map((n) => (
            <option key={n} value={n}>
              {L("Библиотека ", "Library ") + n}
            </option>
          ))}
          <option value={Math.max(...status.libraries) + 1}>{L("Новая библиотека", "New library")}</option>
        </select>
      )}
      <form
        key={status.number}
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const password = String(form.get("password") || "");
          const mismatch = !status.exists && form.get("repeat") !== password;
          if (!mismatch) e.currentTarget.reset();
          run(async ({ setStatus }) => {
            if (mismatch) throw new Error("mismatch");
            setStatus(await request({ op: "unlock", password, create: !status.exists }));
          });
        }}
      >
        <input
          type="hidden"
          name="username"
          value={"Chat Analyzer " + status.number}
          autoComplete="username"
        />
        <label className="form-label">
          {L("Пароль", "Password")}
          <input
            className="field"
            required
            name="password"
            autoComplete={status.exists ? "current-password" : "new-password"}
            type="password"
            maxLength={1024}
            minLength={status.exists ? 1 : 10}
          />
        </label>
        {!status.exists && (
          <>
            <label className="form-label">
              {L("Повторите пароль", "Repeat password")}
              <input
                required
                minLength={10}
                maxLength={1024}
                className="field"
                autoComplete="new-password"
                type="password"
                name="repeat"
              />
            </label>
            <p className="note">
              {L(
                "Минимум 10 символов. Без пароля доступ не восстановить. Храните исходную выгрузку отдельно.",
                "At least 10 characters. No password recovery. Keep your original export separately.",
              )}
            </p>
          </>
        )}
        <button className="btn primary" disabled={busy}>
          {status.exists ? L("Войти", "Unlock") : L("Создать библиотеку", "Create library")}
        </button>
      </form>
      <JobStatus session={session} />
    </section>
  );
}
