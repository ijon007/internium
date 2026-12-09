"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@internium/ui/components/dialog";
import { Input } from "@internium/ui/components/input";
import { PlusIcon } from "@phosphor-icons/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { CONVERSATION_PARAM } from "@/constants/chat";
import { ROLE_LABELS } from "@/constants/roles";
import { chatError } from "@/hooks/use-chat";

export function NewChat() {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [opening, setOpening] = useState(false);
  const { isAuthenticated } = useConvexAuth();
  const contacts = useQuery(
    api.chat.contacts,
    open && isAuthenticated ? {} : "skip",
  );
  const start = useMutation(api.chat.start);
  const router = useRouter();
  const pathname = usePathname();
  const visible = (contacts ?? []).filter((contact) =>
    contact.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) setSearch("");
      }}
    >
      <DialogTrigger
        render={
          <Button
            size="icon"
            variant="ghost"
            aria-label="New chat"
            title="New chat"
          />
        }
      >
        <PlusIcon weight="bold" />
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>New chat</DialogTitle>
        </DialogHeader>
        <Input
          aria-label="Search people"
          placeholder="Search people…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <ul className="max-h-72 overflow-y-auto">
          {visible.length === 0 && (
            <li className="p-2 text-sm text-muted-foreground">
              {contacts === undefined
                ? "Loading contacts…"
                : "No eligible contacts found."}
            </li>
          )}
          {visible.map((contact) => (
            <li key={contact.id}>
              <Button
                variant="ghost"
                className="w-full justify-between"
                disabled={opening}
                onClick={() => {
                  setOpening(true);
                  void start({ recipientId: contact.id })
                    .then((id) => {
                      setOpen(false);
                      setSearch("");
                      router.push(`${pathname}?${CONVERSATION_PARAM}=${id}`);
                    }, chatError)
                    .finally(() => setOpening(false));
                }}
              >
                <span className="truncate">{contact.name}</span>
                {contact.role && (
                  <span className="text-muted-foreground">
                    {ROLE_LABELS[contact.role]}
                  </span>
                )}
              </Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
