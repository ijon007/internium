"use client";

import { Combobox } from "@base-ui/react/combobox";
import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
import { popupMotion } from "@internium/ui/lib/popup-motion";
import { MagnifyingGlassIcon, PlusIcon } from "@phosphor-icons/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { CONVERSATION_PARAM } from "@/constants/chat";
import { ROLE_LABELS } from "@/constants/roles";
import { chatError } from "@/hooks/use-chat";
import { cn } from "@/lib/utils";

export function NewChat() {
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const { isAuthenticated } = useConvexAuth();
  const contacts = useQuery(
    api.chat.contacts,
    open && isAuthenticated ? {} : "skip",
  );
  type Contact = NonNullable<typeof contacts>[number];
  const start = useMutation(api.chat.start);
  const router = useRouter();
  const pathname = usePathname();

  const pick = (contact: Contact | null) => {
    if (!contact || opening) return;
    setOpening(true);
    void start({ recipientId: contact.id })
      .then((id) => {
        setOpen(false);
        router.push(`${pathname}?${CONVERSATION_PARAM}=${id}`);
      }, chatError)
      .finally(() => setOpening(false));
  };

  return (
    <Combobox.Root
      items={contacts ?? []}
      open={open}
      onOpenChange={setOpen}
      value={null}
      onValueChange={pick}
      itemToStringLabel={(contact) => contact.name}
      isItemEqualToValue={(a, b) => a.id === b.id}
      autoHighlight
    >
      <Combobox.Trigger
        render={
          <Button
            size="icon"
            variant="default"
            aria-label="New chat"
            title="New chat"
            className="text-primary-foreground transition-transform duration-100 ease-out-strong active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
          />
        }
      >
        <PlusIcon weight="bold" className="text-primary-foreground" />
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          className="isolate z-50 outline-none"
        >
          <Combobox.Popup
            className={cn(
              "flex w-72 flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none",
              popupMotion,
            )}
          >
            <div className="border-b px-2.5 pt-2.5 pb-2">
              <p className="mb-2 px-0.5 font-medium text-sm">New chat</p>
              <div className="flex h-8 items-center gap-1.5 rounded-md border border-input bg-input/20 px-2 transition-colors duration-100 ease-out-strong focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 dark:bg-input/30">
                <MagnifyingGlassIcon
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden
                />
                <Combobox.Input
                  aria-label="Search people"
                  placeholder="Search people…"
                  className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
              </div>
            </div>
            <Combobox.Status className="px-3 py-5 text-center text-muted-foreground text-xs empty:hidden">
              {contacts === undefined ? "Loading people…" : null}
            </Combobox.Status>
            <Combobox.Empty className="px-3 py-5 text-center text-muted-foreground text-xs">
              No people found.
            </Combobox.Empty>
            <Combobox.List className="max-h-64 overflow-y-auto overscroll-contain p-1 outline-none data-empty:hidden">
              {(contact: Contact) => (
                <Combobox.Item
                  key={contact.id}
                  value={contact}
                  disabled={opening}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none select-none data-highlighted:bg-muted data-highlighted:text-foreground disabled:opacity-50"
                >
                  <ChatAvatar
                    name={contact.name}
                    src={contact.avatar}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {contact.name}
                  </span>
                  {contact.role ? (
                    <span className="shrink-0 text-[0.625rem] text-muted-foreground">
                      {ROLE_LABELS[contact.role]}
                    </span>
                  ) : null}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
