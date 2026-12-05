"use client";

import { useClerk, useSession, useUser } from "@clerk/nextjs";
import { Badge } from "@internium/ui/components/badge";
import { Button } from "@internium/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@internium/ui/components/dialog";
import { Field, FieldGroup, FieldLabel } from "@internium/ui/components/field";
import { Input } from "@internium/ui/components/input";
import {
  CheckIcon,
  DeviceMobileIcon,
  MonitorIcon,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  SettingsList,
  SettingsPane,
  SettingsSection,
} from "@/components/settings/settings-section";
import { SettingsSwitchField } from "@/components/settings/settings-switch-field";

type DeviceSession = {
  id: string;
  current: boolean;
  device: string;
  detail: string;
  mobile: boolean;
};

function clerkMessage(error: unknown) {
  if (error && typeof error === "object" && "errors" in error) {
    const first = (error as { errors: { longMessage?: string; message?: string }[] })
      .errors[0];
    return first?.longMessage || first?.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return "Please try again.";
}

export function SecuritySettings() {
  const { user } = useUser();
  const { session } = useSession();
  const { signOut } = useClerk();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [totpOpen, setTotpOpen] = useState(false);
  const [totpSecret, setTotpSecret] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [savingTotp, setSavingTotp] = useState(false);
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [busySession, setBusySession] = useState<string>();
  const twoFactor = Boolean(user?.totpEnabled);
  const hasPassword = Boolean(user?.passwordEnabled);

  useEffect(() => {
    if (!user) return;
    void user.getSessions().then((rows) => {
      setSessions(
        rows.map((row) => {
          const activity = row.latestActivity;
          const browser = activity?.browserName ?? "Browser";
          const device =
            activity?.deviceType ?? (activity?.isMobile ? "phone" : "computer");
          const place = [activity?.city, activity?.country]
            .filter(Boolean)
            .join(" · ");
          const current = row.id === session?.id;
          return {
            id: row.id,
            current,
            device: `${browser} on ${device}`,
            detail: current
              ? [place, "This device"].filter(Boolean).join(" · ")
              : [place, row.lastActiveAt.toLocaleString()]
                  .filter(Boolean)
                  .join(" · "),
            mobile: Boolean(activity?.isMobile),
          };
        }),
      );
    });
  }, [user, session?.id]);

  async function updatePassword() {
    if (!user || savingPassword) return;
    if (nextPassword.length < 8) {
      toast.error("Use at least 8 characters.");
      return;
    }
    if (nextPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      await user.updatePassword({
        newPassword: nextPassword,
        currentPassword: hasPassword ? currentPassword : undefined,
        signOutOfOtherSessions: false,
      });
      setPasswordOpen(false);
      setCurrentPassword("");
      setNextPassword("");
      setConfirmPassword("");
      toast.success("Password updated");
    } catch (error) {
      toast.error(clerkMessage(error));
    } finally {
      setSavingPassword(false);
    }
  }

  async function startTotp() {
    if (!user || twoFactor) return;
    setSavingTotp(true);
    try {
      const totp = await user.createTOTP();
      setTotpSecret(totp.secret ?? "");
      setTotpCode("");
      setTotpOpen(true);
    } catch (error) {
      toast.error(clerkMessage(error));
    } finally {
      setSavingTotp(false);
    }
  }

  async function confirmTotp() {
    if (!user || savingTotp) return;
    setSavingTotp(true);
    try {
      await user.verifyTOTP({ code: totpCode.trim() });
      setTotpOpen(false);
      setTotpCode("");
      setTotpSecret("");
      await user.reload();
      toast.success("Two-factor turned on");
    } catch (error) {
      toast.error(clerkMessage(error));
    } finally {
      setSavingTotp(false);
    }
  }

  async function disableTotp() {
    if (!user || savingTotp) return;
    setSavingTotp(true);
    try {
      await user.disableTOTP();
      await user.reload();
      toast.success("Two-factor turned off");
    } catch (error) {
      toast.error(clerkMessage(error));
    } finally {
      setSavingTotp(false);
    }
  }

  async function revokeSession(id: string) {
    setBusySession(id);
    try {
      await signOut({ sessionId: id });
      setSessions((current) => current.filter((row) => row.id !== id));
      toast.success("Signed out of device");
    } catch (error) {
      toast.error(clerkMessage(error));
    } finally {
      setBusySession(undefined);
    }
  }

  async function revokeOthers() {
    const others = sessions.filter((row) => !row.current);
    setBusySession("others");
    try {
      await Promise.all(others.map((row) => signOut({ sessionId: row.id })));
      setSessions((current) => current.filter((row) => row.current));
      toast.success("Signed out of other devices");
    } catch (error) {
      toast.error(clerkMessage(error));
    } finally {
      setBusySession(undefined);
    }
  }

  return (
    <SettingsPane>
      <SettingsSection title="Sign-in" flush>
        <SettingsList>
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="text-xs leading-none font-medium">Password</span>
            <Dialog open={passwordOpen} onOpenChange={setPasswordOpen}>
              <DialogTrigger
                render={<Button variant="ghost" size="sm" />}
                disabled={!user}
              >
                {hasPassword ? "Change" : "Set"}
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    {hasPassword ? "Change password" : "Set password"}
                  </DialogTitle>
                  <DialogDescription>
                    At least 8 characters. You stay signed in here.
                  </DialogDescription>
                </DialogHeader>
                <FieldGroup className="gap-3">
                  {hasPassword ? (
                    <Field>
                      <FieldLabel htmlFor="security-current">Current</FieldLabel>
                      <Input
                        id="security-current"
                        type="password"
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(event) => setCurrentPassword(event.target.value)}
                      />
                    </Field>
                  ) : null}
                  <Field>
                    <FieldLabel htmlFor="security-new">New</FieldLabel>
                    <Input
                      id="security-new"
                      type="password"
                      autoComplete="new-password"
                      value={nextPassword}
                      onChange={(event) => setNextPassword(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="security-confirm">Confirm</FieldLabel>
                    <Input
                      id="security-confirm"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                    />
                  </Field>
                </FieldGroup>
                <DialogFooter>
                  <DialogClose render={<Button variant="ghost" />}>
                    Cancel
                  </DialogClose>
                  <Button
                    type="button"
                    disabled={savingPassword}
                    onClick={() => void updatePassword()}
                  >
                    <CheckIcon weight="fill" />
                    Update password
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
          <SettingsSwitchField
            id="security-2fa"
            label="Two-factor authentication"
            description="Code from your authenticator app."
            checked={twoFactor}
            disabled={!user || savingTotp}
            onCheckedChange={(checked) => {
              if (checked) void startTotp();
              else void disableTotp();
            }}
          />
        </SettingsList>
      </SettingsSection>

      <Dialog
        open={totpOpen}
        onOpenChange={(open) => {
          setTotpOpen(open);
          if (!open) {
            setTotpSecret("");
            setTotpCode("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Turn on two-factor</DialogTitle>
            <DialogDescription>
              Add this secret in your authenticator app, then enter the 6-digit
              code.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-3">
            <Field>
              <FieldLabel htmlFor="security-totp-secret">Secret</FieldLabel>
              <Input
                id="security-totp-secret"
                readOnly
                value={totpSecret}
                onFocus={(event) => event.currentTarget.select()}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="security-totp-code">Code</FieldLabel>
              <Input
                id="security-totp-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={totpCode}
                onChange={(event) => setTotpCode(event.target.value)}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
            <Button
              type="button"
              disabled={savingTotp || totpCode.trim().length < 6}
              onClick={() => void confirmTotp()}
            >
              <CheckIcon weight="fill" />
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SettingsSection
        title="Sessions"
        caption="Devices signed in to Internium."
        flush
        footer={
          sessions.some((row) => !row.current) ? (
            <Button
              type="button"
              variant="outline"
              disabled={busySession !== undefined}
              onClick={() => void revokeOthers()}
            >
              Sign out of other devices
            </Button>
          ) : null
        }
      >
        <SettingsList>
          {sessions.map((row) => (
            <div key={row.id} className="flex items-center gap-2.5 px-3 py-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                {row.mobile ? (
                  <DeviceMobileIcon className="size-3.5" />
                ) : (
                  <MonitorIcon className="size-3.5" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs leading-none font-medium">
                  {row.device}
                </p>
                <p className="mt-0.5 truncate text-[11px] leading-snug text-muted-foreground">
                  {row.detail}
                </p>
              </div>
              {row.current ? (
                <Badge variant="secondary">This device</Badge>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busySession !== undefined}
                  onClick={() => void revokeSession(row.id)}
                >
                  Sign out
                </Button>
              )}
            </div>
          ))}
        </SettingsList>
      </SettingsSection>
    </SettingsPane>
  );
}
