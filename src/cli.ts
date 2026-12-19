import { loadConfig } from "./config.js";

const command = process.argv[2] ?? "status";

if (command === "status") {
  console.log("Dependency Night Watch milestone (a) is installed; workflow orchestration is coming in later milestones.");
} else {
  loadConfig();
  throw new Error(`Command '${command}' is not implemented until its milestone is complete.`);
}
