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
    version: "0.1.0",
    date: "2026-02-22",
    title: "Bug Fixes & Improvements",
    changes: [
      "Fixed currency conversion calculations — amounts now display correctly when converting between EUR, USD, and XCG",
      "Updated exchange rates to reflect current market values",
      "Added version changelog — you can now see what's new after each update",
      "Various stability improvements and bug fixes",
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
