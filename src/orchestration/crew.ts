import { createAgentFlow, type OmegaAgentFlow } from "@future-agi/omega-core";
import { SCOUT_AGENT_SPEC } from "../agents/scout.js";
import { GUARD_AGENT_SPEC } from "../agents/guard.js";
import { UPDATER_AGENT_SPEC } from "../agents/updater.js";
import { GATEKEEPER_AGENT_SPEC } from "../agents/gatekeeper.js";

export const CREW_AGENT_SPECS = [SCOUT_AGENT_SPEC, GUARD_AGENT_SPEC, UPDATER_AGENT_SPEC, GATEKEEPER_AGENT_SPEC] as const;

export function createDependencyNightWatchCrew(): OmegaAgentFlow {
  return createAgentFlow({
    flow: "scout -> guard -> updater -> gatekeeper",
    agents: CREW_AGENT_SPECS
  });
}
