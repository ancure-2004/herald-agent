import { discoveryLeadsPartA } from "./mockDiscoveryLeadsA";
import { discoveryLeadsPartB } from "./mockDiscoveryLeadsB";
import { DiscoveryLead } from "./types";

export const initialDiscoveryLeads: DiscoveryLead[] = [
  ...discoveryLeadsPartA,
  ...discoveryLeadsPartB,
];

export { initialDemoRuns } from "./mockDemoRuns";
export {
  initialQueueItems,
  initialCapacityMetrics,
  initialMailboxAccounts,
  initialDispatchSettings,
} from "./mockOutreachData";
