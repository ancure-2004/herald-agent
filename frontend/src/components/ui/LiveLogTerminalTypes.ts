export interface TerminalLogEntry {
  id?: number;
  seq: number;
  source?: string;
  service: string;
  level: string;
  lead_id?: number | null;
  hustle_id?: number;
  message: string;
  line?: string;
  created_at?: string;
  timestamp?: string;
}

export interface LiveLogTerminalProps {
  /** Title shown in terminal header bar */
  title?: string;
  /** Filter to a specific service or "all" */
  service?: "discovery" | "building" | "outreach" | "all" | string;
  /** When true, locks the service selector to the specified service */
  lockService?: boolean;
  /** Optional lead ID filter */
  leadId?: number | null;
  /** Initial level filter */
  initialLevel?: "ALL" | "INFO" | "WARN" | "ERROR";
  /** Custom container class */
  className?: string;
  /** Whether the terminal can be collapsed */
  collapsible?: boolean;
  /** Initial collapsed state */
  defaultCollapsed?: boolean;
  /** External action buttons slot */
  headerActions?: React.ReactNode;
  /** Whether to show the 3 window dots */
  showWindowDots?: boolean;
  /** Compact mode for tighter header and padding */
  compact?: boolean;
}

