"use client";

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@internium/ui/components/tabs";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AccountSettings } from "@/components/settings/account-settings";
import { ChatSettings } from "@/components/settings/chat-settings";
import { NotificationsSettings } from "@/components/settings/notifications-settings";
import { SchoolSettings } from "@/components/settings/school-settings";
import { SecuritySettings } from "@/components/settings/security-settings";
import {
  parseSettingsTab,
  SETTINGS_TAB_PARAM,
  settingsTabsForRole,
  type SettingsCategory,
} from "@/constants/settings";
import { useAccountProfile } from "@/hooks/use-account-profile";
import { getSettingsHref } from "@/utils/navigation";

const SETTINGS_PANES = {
  account: AccountSettings,
  notifications: NotificationsSettings,
  chat: ChatSettings,
  security: SecuritySettings,
  school: SchoolSettings,
} as const;

export function SettingsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { role } = useAccountProfile();
  const tabs = settingsTabsForRole(role);
  const urlTab = parseSettingsTab(searchParams.get(SETTINGS_TAB_PARAM), role);
  const [tab, setTab] = useState<SettingsCategory>(urlTab);

  useEffect(() => {
    setTab(urlTab);
  }, [urlTab]);

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        if (typeof value !== "string") return;
        const next = parseSettingsTab(value, role);
        setTab(next);
        router.replace(getSettingsHref(next), { scroll: false });
      }}
      className="gap-4"
    >
      <TabsList>
        {tabs.map((item) => (
          <TabsTrigger key={item.slug} value={item.slug}>
            {item.title}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((item) => {
        const Pane = SETTINGS_PANES[item.slug];
        return (
          <TabsContent
            key={item.slug}
            value={item.slug}
            className="animate-settings-pane motion-reduce:animate-none"
          >
            <Pane />
          </TabsContent>
        );
      })}
    </Tabs>
  );
}
