import type { Page } from "../app/hooks/useUrlState";
import { Duet, Network } from "./PeopleViews";
import { CalendarView, PhraseView } from "./MemoryViews";
import { Recap } from "./Recap";
import { Book } from "./Book";
import { Games } from "./Games";
import { Account, Across, Rooms, Voice } from "./ArchiveViews";
import { groupFor, useSections, Subnav } from "./navigation";
import { useStudio } from "./session";

export function StudioPage({ page }: { page: Page }) {
  const { labels } = useSections(),
    { go } = useStudio();
  return (
    <>
      <div className="heading">
        <h1>{labels[groupFor(page)]}</h1>
      </div>
      <Subnav page={page} go={go} />
      {page === "duet" && <Duet />}
      {page === "network" && <Network />}
      {page === "memories" && <CalendarView />}
      {page === "phrases" && <PhraseView />}
      {page === "book" && <Book />}
      {(page === "recap" || page === "awards") && <Recap key={page} awards={page === "awards"} />}
      {page === "quiz" && <Games />}
      {page === "account" && <Account />}
      {page === "across" && <Across />}
      {page === "rooms" && <Rooms />}
      {page === "voice" && <Voice />}
    </>
  );
}
