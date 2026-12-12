"use client";

import { Combobox } from "@base-ui/react/combobox";
import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@internium/ui/components/dialog";
import {
  ArrowElbowDownLeftIcon,
  MagnifyingGlassIcon,
  PencilSimpleLineIcon,
} from "@phosphor-icons/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { CONVERSATION_PARAM } from "@/constants/chat";
import { ICON_WEIGHT } from "@/constants/navigation";
import { ROLE_LABELS } from "@/constants/roles";
import { chatError } from "@/hooks/use-chat";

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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            size="icon"
            variant="outline"
            aria-label="New chat"
            title="New chat"
            className="transition-transform duration-100 ease-out-strong active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
          />
        }
      >
        <PencilSimpleLineIcon weight={ICON_WEIGHT} />
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="top-[20%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-md"
      >
        <DialogTitle className="sr-only">New chat</DialogTitle>
        <DialogDescription className="sr-only">
          Search for a person to start a conversation with.
        </DialogDescription>
        <Combobox.Root
          inline
          open={open}
          onOpenChange={setOpen}
          items={contacts ?? []}
          value={null}
          onValueChange={pick}
          itemToStringLabel={(contact: Contact) => contact.name}
          isItemEqualToValue={(a: Contact, b: Contact) => a.id === b.id}
          autoHighlight
        >
          <div className="flex items-center gap-2.5 border-b px-4">
            <MagnifyingGlassIcon
              weight="bold"
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <Combobox.Input
              autoFocus
              aria-label="Search people"
              placeholder="Who do you want to message?"
              className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <Combobox.Status className="px-4 py-10 text-center text-muted-foreground text-xs empty:hidden">
            {contacts === undefined ? "Loading people…" : null}
          </Combobox.Status>
          {contacts !== undefined ? (
            <Combobox.Empty className="px-4 py-10 text-center text-muted-foreground text-xs empty:hidden">
              No one matches that name.
            </Combobox.Empty>
          ) : null}
          <Combobox.List className="max-h-72 scroll-py-1 overflow-y-auto overscroll-contain p-1 outline-none data-empty:hidden">
            {(contact: Contact) => (
              <Combobox.Item
                key={contact.id}
                value={contact}
                disabled={opening}
                className="group flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 outline-none transition-colors duration-100 ease-out-strong select-none data-disabled:opacity-50 data-highlighted:bg-muted motion-reduce:transition-none"
              >
                <ChatAvatar
                  name={contact.name}
                  src={contact.avatar}
                  size="sm"
                />
                <div className="grid min-w-0 flex-1 leading-tight">
                  <span className="truncate font-medium text-xs">
                    {contact.name}
                  </span>
                  {contact.role ? (
                    <span className="truncate text-[0.625rem] text-muted-foreground">
                      {ROLE_LABELS[contact.role]}
                    </span>
                  ) : null}
                </div>
                <ArrowElbowDownLeftIcon
                  weight="bold"
                  className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity duration-100 group-data-highlighted:opacity-100 motion-reduce:transition-none"
                  aria-hidden
                />
              </Combobox.Item>
            )}
          </Combobox.List>
        </Combobox.Root>
        <div className="flex items-center justify-between border-t bg-muted/40 px-4 py-2 text-[0.625rem] text-muted-foreground">
          <span>↑↓ to navigate</span>
          <span>↵ to start chat · esc to close</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
