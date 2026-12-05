"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@internium/ui/components/dropdown-menu";
import { Input } from "@internium/ui/components/input";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  SettingsFieldRow,
  SettingsList,
  SettingsPane,
  SettingsSection,
} from "@/components/settings/settings-section";
import { SettingsSwitchField } from "@/components/settings/settings-switch-field";

const TIMEZONES = [
  { value: "Europe/Bucharest", label: "Bucharest (EET)" },
  { value: "Europe/Athens", label: "Athens (EET)" },
  { value: "Europe/Berlin", label: "Berlin (CET)" },
  { value: "UTC", label: "UTC" },
] as const;

type Timezone = (typeof TIMEZONES)[number]["value"];

const ROW_CONTROL =
  "h-8 w-full border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0 md:text-xs";

export function SchoolSettings() {
  const school = useQuery(api.settings.school);
  const saveSchool = useMutation(api.settings.updateSchool);
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState<Timezone>("Europe/Bucharest");
  const [year, setYear] = useState("");
  const [weeklyReports, setWeeklyReports] = useState(true);
  const [lockAbsences, setLockAbsences] = useState(true);
  const [saving, setSaving] = useState(false);
  const loaded = school !== undefined && school !== null;

  useEffect(() => {
    if (!school) return;
    setName(school.name);
    setYear(school.year);
    setTimezone(
      TIMEZONES.some((item) => item.value === school.timezone)
        ? (school.timezone as Timezone)
        : "Europe/Bucharest",
    );
    setWeeklyReports(school.weeklyReports);
    setLockAbsences(school.lockAbsences);
  }, [school]);

  async function save() {
    if (!loaded || saving) return;
    setSaving(true);
    try {
      await saveSchool({
        name,
        timezone,
        year,
        weeklyReports,
        lockAbsences,
      });
      toast.success("School details saved");
    } catch {
      toast.error("Could not save school settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsPane>
      <SettingsSection
        title="School"
        caption="Shown on documents and in the directory."
        flush
        footer={
          <Button
            type="button"
            disabled={!loaded || saving || name.trim().length === 0}
            onClick={() => void save()}
          >
            <CheckIcon weight="fill" data-icon="inline-start" />
            Save
          </Button>
        }
      >
        <SettingsList>
          <SettingsFieldRow id="school-name" label="Name">
            <Input
              id="school-name"
              disabled={!loaded || saving}
              value={name}
              className={ROW_CONTROL}
              onChange={(event) => setName(event.target.value)}
            />
          </SettingsFieldRow>
          <SettingsFieldRow id="school-year" label="Year">
            <Input
              id="school-year"
              disabled={!loaded || saving}
              value={year}
              className={ROW_CONTROL}
              onChange={(event) => setYear(event.target.value)}
            />
          </SettingsFieldRow>
          <SettingsFieldRow id="school-timezone" label="Time zone">
            <DropdownMenu>
              <DropdownMenuTrigger
                id="school-timezone"
                disabled={!loaded || saving}
                className="flex h-8 w-full items-center justify-between bg-transparent px-0 text-left text-xs outline-none disabled:opacity-50"
              >
                <span className="truncate">
                  {TIMEZONES.find((item) => item.value === timezone)?.label}
                </span>
                <CaretDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                <DropdownMenuRadioGroup
                  value={timezone}
                  onValueChange={(value) => {
                    if (TIMEZONES.some((item) => item.value === value)) {
                      setTimezone(value as Timezone);
                    }
                  }}
                >
                  {TIMEZONES.map((item) => (
                    <DropdownMenuRadioItem key={item.value} value={item.value}>
                      {item.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SettingsFieldRow>
        </SettingsList>
      </SettingsSection>

      <SettingsSection
        title="Internship defaults"
        caption="Applies to every placement this year."
        flush
      >
        <SettingsList>
          <SettingsSwitchField
            id="school-weekly-reports"
            label="Weekly reports"
            description="Reminder to mentors on Thursday."
            checked={weeklyReports}
            disabled={!loaded || saving}
            onCheckedChange={setWeeklyReports}
          />
          <SettingsSwitchField
            id="school-lock-absences"
            label="Lock absences after Friday"
            description="Closes at 16:00 for the current week."
            checked={lockAbsences}
            disabled={!loaded || saving}
            onCheckedChange={setLockAbsences}
          />
        </SettingsList>
      </SettingsSection>
    </SettingsPane>
  );
}
