import type { Role } from "@/constants/roles";

export const SETTINGS_TABS = [
  { slug: "account", title: "Account" },
  { slug: "notifications", title: "Notifications" },
  { slug: "chat", title: "Chat" },
  { slug: "security", title: "Security" },
  { slug: "school", title: "School" },
] as const;

export type SettingsCategory = (typeof SETTINGS_TABS)[number]["slug"];

export const DEFAULT_SETTINGS_CATEGORY: SettingsCategory = "account";

export const SETTINGS_TAB_PARAM = "tab";

export type MessagePolicy = "school" | "placement" | "nobody";

export type UserPrefs = {
  inAppDocuments: boolean;
  inAppAbsences: boolean;
  inAppChat: boolean;
  emailDocuments: boolean;
  emailAbsences: boolean;
  emailChat: boolean;
  chatSound: boolean;
  enterToSend: boolean;
  readReceipts: boolean;
  messagePolicy: MessagePolicy;
};

export const DEFAULT_USER_PREFS: UserPrefs = {
  inAppDocuments: true,
  inAppAbsences: true,
  inAppChat: true,
  emailDocuments: true,
  emailAbsences: true,
  emailChat: false,
  chatSound: true,
  enterToSend: true,
  readReceipts: true,
  messagePolicy: "placement",
};

export function canAccessSchoolSettings(role: Role | undefined) {
  return role === "admin" || role === "coordinator";
}

export function canNotifyDocuments(role: Role | undefined) {
  return (
    role === "student" ||
    role === "teacher" ||
    role === "coordinator" ||
    role === "admin"
  );
}

export function canNotifyAbsences(role: Role | undefined) {
  return role === "student" || role === "teacher" || role === "coordinator";
}

export function canSetMessagePolicy(role: Role | undefined) {
  return (
    role === "student" || role === "teacher" || role === "business-mentor"
  );
}

export function settingsTabsForRole(role: Role | undefined) {
  return SETTINGS_TABS.filter(
    (tab) => tab.slug !== "school" || canAccessSchoolSettings(role),
  );
}

export function parseSettingsTab(
  value: string | null,
  role?: Role,
): SettingsCategory {
  const tabs = settingsTabsForRole(role);
  return tabs.some((tab) => tab.slug === value)
    ? (value as SettingsCategory)
    : DEFAULT_SETTINGS_CATEGORY;
}
