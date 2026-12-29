import type { Chat } from "../../shared/message";
import { excerpt } from "./shared";
import { account, findAcross, voiceNotes } from "./account";
import { duet, connections, compareChats } from "./dialogue";
import { recognition } from "./recognition";
import { calendar, book, highlight, remember, sayings } from "./memories";
import { questions } from "./questions";

import { writeDiscussion } from "./discussions/export";
import { discussions } from "./discussions/talks";
import { readDiscussion } from "./discussions/reader";
import { linkList, occurrences } from "./discussions/links";
const tasks = {
  discussions,
  readDiscussion,
  writeDiscussion,
  linkList,
  occurrences,
  excerpt,
  account,
  findAcross,
  voiceNotes,
  duet,
  connections,
  compareChats,
  recognition,
  calendar,
  book,
  highlight,
  remember,
  sayings,
  questions,
};
export type Task = keyof typeof tasks;
export type Args<K extends Task> = Parameters<(typeof tasks)[K]>[1];
export type Data<K extends Task> = ReturnType<(typeof tasks)[K]>;
export type StudyRequest = { [K in Task]: { op: K; args: Args<K> } }[Task];
export type StudyResult = Data<Task>;
export function runStudy({ op, args }: StudyRequest, chats: Chat[], index: number): StudyResult {
  return tasks[op]({ chats, index, chat: chats[index] }, args as never);
}
