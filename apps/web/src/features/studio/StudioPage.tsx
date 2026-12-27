import type { Page } from "../app/hooks/useUrlState";
import { Duet, Network } from "./PeopleViews";
import { CalendarView, PhraseView } from "./MemoryViews";
import { Recap } from "./Recap";
import { Book } from "./Book";
import { Games } from "./Games";
import { Account, Rooms } from "./ArchiveViews";
import { Across } from "./ArchiveSearch";
import { Voice } from "./VoiceNotes";
import { StudioHeading } from "./session";

export function StudioPage({ page }: { page: Page }) {
  if (page === "book") return <Book />;
  if (page === "recap" || page === "awards") return <Recap key={page} awards={page === "awards"} />;
  return (
    <>
      <StudioHeading page={page} />
      {page === "duet" && <Duet />}
      {page === "network" && <Network />}
      {page === "memories" && <CalendarView />}
      {page === "phrases" && <PhraseView />}
      {page === "quiz" && <Games />}
      {page === "account" && <Account />}
      {page === "across" && <Across />}
      {page === "rooms" && <Rooms />}
      {page === "voice" && <Voice />}
    </>
  );
}
