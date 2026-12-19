import { appendFile, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const statePath = process.env.FAKE_TIRION_STATE;
const markerPath = process.env.FAKE_TIRION_MARKER;
const repositoryPath = process.env.FAKE_TIRION_REPOSITORY;
if (!statePath || !markerPath || !repositoryPath) throw new Error("fake Tirion test environment is incomplete");
const count = existsSync(statePath) ? Number(await readFile(statePath, "utf8")) : 0;
await writeFile(statePath, String(count + 1), "utf8");
await appendFile(markerPath, `invocation-${count + 1}\n`, "utf8");
if (count === 0) {
  await writeFile(markerPath, "started\n", { flag: "a" });
  await new Promise(() => { setInterval(() => {}, 1000); });
}
const prompt = process.argv.slice(2).join(" ");
const match = prompt.match(/Update (\S+) from (\S+) to (\S+)/);
if (!match) throw new Error("fake Tirion received no update prompt");
const packageJsonPath = `${repositoryPath}/package.json`;
const packageJson = JSON.parse(await readFile(packageJsonPath, "utf8"));
packageJson.dependencies[match[1]] = match[3];
await writeFile(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`, "utf8");
