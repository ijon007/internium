"use client";

import {
  SettingsList,
  SettingsPane,
  SettingsSection,
} from "@/components/settings/settings-section";
import { SettingsSwitchField } from "@/components/settings/settings-switch-field";
import {
  canNotifyAbsences,
  canNotifyDocuments,
} from "@/constants/settings";
import { useUserPrefs } from "@/hooks/use-user-prefs";

export function NotificationsSettings() {
  const { prefs, ready, role, patch } = useUserPrefs();
  const documents = canNotifyDocuments(role);
  const absences = canNotifyAbsences(role);

  return (
    <SettingsPane>
      <SettingsSection
        title="In the app"
        caption="Banners while you are signed in."
        flush
      >
        <SettingsList>
          {documents ? (
            <SettingsSwitchField
              id="notify-app-documents"
              label="Documents"
              description="Signature, review, or upload."
              checked={prefs.inAppDocuments}
              disabled={!ready}
              onCheckedChange={(checked) => patch({ inAppDocuments: checked })}
            />
          ) : null}
          {absences ? (
            <SettingsSwitchField
              id="notify-app-absences"
              label="Absences"
              description="Submitted, approved, or declined."
              checked={prefs.inAppAbsences}
              disabled={!ready}
              onCheckedChange={(checked) => patch({ inAppAbsences: checked })}
            />
          ) : null}
          <SettingsSwitchField
            id="notify-app-chat"
            label="Chat"
            description="New message in a thread you follow."
            checked={prefs.inAppChat}
            disabled={!ready}
            onCheckedChange={(checked) => patch({ inAppChat: checked })}
          />
        </SettingsList>
      </SettingsSection>

      <SettingsSection
        title="Email"
        caption="Sent to the address on your account."
        flush
      >
        <SettingsList>
          {documents ? (
            <SettingsSwitchField
              id="notify-email-documents"
              label="Documents"
              description="Daily digest of what is waiting."
              checked={prefs.emailDocuments}
              disabled={!ready}
              onCheckedChange={(checked) => patch({ emailDocuments: checked })}
            />
          ) : null}
          {absences ? (
            <SettingsSwitchField
              id="notify-email-absences"
              label="Absences"
              description="Only when status changes."
              checked={prefs.emailAbsences}
              disabled={!ready}
              onCheckedChange={(checked) => patch({ emailAbsences: checked })}
            />
          ) : null}
          <SettingsSwitchField
            id="notify-email-chat"
            label="Chat"
            description="Overnight summary if you missed messages."
            checked={prefs.emailChat}
            disabled={!ready}
            onCheckedChange={(checked) => patch({ emailChat: checked })}
          />
        </SettingsList>
      </SettingsSection>
    </SettingsPane>
  );
}
