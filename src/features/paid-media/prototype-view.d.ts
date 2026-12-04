import type { MediaReport, Stage } from "./model";
export function mountReport(
  root: HTMLElement,
  options: {
    report: MediaReport;reach?:Record<string,number|null>;
    previous?: MediaReport;
    range: { from: string; to: string };
    currency: string;
    goalData?: {
      daily_budget: number;
      leads: number;
      bookings: number;
      series: Record<string, { leads: number; bookings: number }>;
    };
    clientId: string;
    tab: string;
    comparison: boolean;
    portal: boolean;
    onCampaigns: (stage: Stage) => void;
  },
): () => void;
