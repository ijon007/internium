"use client";

import { Button } from "@internium/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@internium/ui/components/dropdown-menu";
import { Textarea } from "@internium/ui/components/textarea";
import {
  PaperPlaneRightIcon,
  PlusIcon,
  SmileyIcon,
} from "@phosphor-icons/react";
import { type FormEvent, type KeyboardEvent, useEffect, useState } from "react";
import { ReplyQuote } from "@/components/chat/reply-quote";
import { REACTION_EMOJIS } from "@/constants/chat";
import { ICON_WEIGHT } from "@/constants/navigation";
import { useChat } from "@/hooks/use-chat";
import { useUserPrefs } from "@/hooks/use-user-prefs";
import { cn } from "@/lib/utils";
import type { ChatReplyRef } from "@/types/chat";

type ChatComposerProps = {
  conversationId: string;
  name: string;
};

export function ChatComposer({ conversationId, name }: ChatComposerProps) {
  const { replyTarget, setReplyTarget, sendMessage } = useChat();
  const { prefs } = useUserPrefs();
  const shownReply = useExitingReply(replyTarget);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const canSend = draft.trim().length > 0 && !sending;

  const submit = () => {
    if (!canSend) return;
    setSending(true);
    void sendMessage(conversationId, {
      body: draft,
      replyTo: replyTarget ?? undefined,
    })
      .then((sent) => {
        if (sent) setDraft("");
      })
      .finally(() => setSending(false));
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submit();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || !prefs.enterToSend) return;
    event.preventDefault();
    submit();
  };

  const insertEmoji = (emoji: string) => {
    setDraft((prev) => `${prev}${emoji}`);
  };

  return (
    <form className="p-3" onSubmit={onSubmit}>
      <div className="rounded-lg border border-input bg-background transition-[box-shadow,border-color] duration-150 ease-out-strong focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
        <div
          className={cn(
            "grid transition-[grid-template-rows] duration-200 ease-out-strong motion-reduce:transition-none",
            replyTarget ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
          )}
        >
          <div className="min-h-0 overflow-hidden">
            {shownReply ? (
              <div
                className={cn(
                  "px-3 pt-2 transition-[opacity,transform] duration-200 ease-out-strong motion-reduce:transform-none motion-reduce:transition-opacity",
                  replyTarget
                    ? "translate-y-0 opacity-100"
                    : "translate-y-1 opacity-0",
                )}
              >
                <ReplyQuote
                  author={shownReply.author}
                  body={shownReply.body}
                  onDismiss={() => setReplyTarget(null)}
                  className="mb-0"
                />
              </div>
            ) : null}
          </div>
        </div>
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={`Message ${name}`}
          rows={1}
          className="max-h-40 min-h-10 rounded-lg border-0 bg-transparent px-3 py-2 text-sm shadow-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
        />
        <div className="flex items-center justify-between px-1.5 pb-1.5">
          <div className="flex items-center gap-0.5">
            <Button
              type="button"
              size="icon-lg"
              variant="ghost"
              disabled
              aria-label="File attachments are unavailable"
              title="File attachments are unavailable"
            >
              <PlusIcon weight="bold" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    size="icon-lg"
                    variant="ghost"
                    aria-label="Emoji"
                  />
                }
              >
                <SmileyIcon weight="bold" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-0 p-1.5">
                <div className="flex gap-0.5">
                  {REACTION_EMOJIS.map((emoji) => (
                    <DropdownMenuItem
                      key={emoji}
                      className="size-8 cursor-pointer justify-center p-0 text-base"
                      onClick={() => insertEmoji(emoji)}
                    >
                      {emoji}
                    </DropdownMenuItem>
                  ))}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Button
            type="submit"
            size="icon-lg"
            variant={canSend ? "default" : "ghost"}
            disabled={!canSend}
            aria-label="Send"
            className="transition-transform duration-150 ease-out-strong active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
          >
            <PaperPlaneRightIcon weight={ICON_WEIGHT} />
          </Button>
        </div>
      </div>
    </form>
  );
}

function useExitingReply(replyTarget: ChatReplyRef | null) {
  const [shown, setShown] = useState(replyTarget);

  useEffect(() => {
    if (replyTarget) {
      setShown(replyTarget);
      return;
    }
    const id = window.setTimeout(() => setShown(null), 200);
    return () => window.clearTimeout(id);
  }, [replyTarget]);

  return shown;
}
