export type GuideItem =
  | { t: 'section'; text: string }
  | { t: 'row'; text: string; hl?: boolean; sub?: string; icon?: 'circle' | 'bookmark' | 'archive' | 'activity' }
  | { t: 'check'; text: string; on: boolean; tag?: 'required' | 'optional'; hl?: boolean }
  | { t: 'field'; label: string; value: string; hl?: boolean }
  | { t: 'button'; text: string; hl?: boolean }
  | { t: 'profile'; labels: [string, string, string] }
  | { t: 'notify'; text: string };

export interface GuideStep {
  title: string;
  body: string;
  screen: { title: string; back?: boolean; menu?: boolean; items: GuideItem[] };
}
