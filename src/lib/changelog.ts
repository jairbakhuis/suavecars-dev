export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  changes: string[];
}

/**
 * Changelog entries — add new versions at the TOP of the array.
 * Each publish should get a new entry with plain-English descriptions.
 */
export const changelog: ChangelogEntry[] = [
  {
    version: "1.0.0",
    date: "2026-02-22",
    title: "Initial Release",
    changes: [
      "Launch of the car rental management platform",
      "Fleet management with vehicle tracking and maintenance",
      "Reservation system with calendar view",
      "Client management with document storage",
      "Invoice generation and payment tracking",
      "Damage report system with visual diagrams",
      "Multi-currency support (EUR, USD, XCG)",
      "Multi-tenant architecture with custom branding",
      "Public booking website for customers",
      "Contract generation with digital signatures",
      "Seasonal pricing and extras management",
      "Email notifications for reservations",
      "Onboarding guide for new tenants",
    ],
  },
];

export const CURRENT_VERSION = changelog[0]?.version ?? "0.0.0";
export const CHANGELOG_SEEN_KEY = "changelog_last_seen_version";

export function hasUnseenChangelog(): boolean {
  const lastSeen = localStorage.getItem(CHANGELOG_SEEN_KEY);
  return lastSeen !== CURRENT_VERSION;
}

export function markChangelogSeen(): void {
  localStorage.setItem(CHANGELOG_SEEN_KEY, CURRENT_VERSION);
}
