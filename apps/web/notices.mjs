// Vite collects JavaScript licences, but asset-only font packages need
// their OFL notices as well. The portable file must retain them on its own.
import { readFile, writeFile, appendFile } from "node:fs/promises";
import { join } from "node:path";
const dir = process.argv[2];
if (!["dist", "dist-desktop", "dist-offline"].includes(dir)) throw Error("Unexpected build directory");
const target = join(dir, "NOTICES.md");
const read = (path) => readFile(path, "utf8");
const notices = [
  "# Chat Analyzer\n\n" + (await read("../../LICENSE")),
  await read(target),
  "## Inter\n\n" + (await read("node_modules/@fontsource-variable/inter/LICENSE")),
  "## DM Sans\n\n" + (await read("node_modules/@fontsource-variable/dm-sans/LICENSE")),
].join("\n\n");
await writeFile(target, notices);
if (dir === "dist-offline") {
  await appendFile(join(dir, "index.html"), "\n<!--\n" + notices.replace(/-->/g, "--&gt;") + "\n-->\n");
}
