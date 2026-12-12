"use client";

import { Button } from "@internium/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@internium/ui/components/dropdown-menu";
import { Textarea } from "@internium/ui/components/textarea";
import {
  PaperPlaneRightIcon,
  PlusIcon,
  SmileyIcon,
} from "@phosphor-icons/react";
import {
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { AttachmentChip } from "@/components/chat/attachment-chip";
import { ReactionPicker } from "@/components/chat/reaction-picker";
import { ReplyQuote } from "@/components/chat/reply-quote";
import { CHAT_MAX_FILE_BYTES, CHAT_MAX_FILES } from "@/constants/chat";
import { ICON_WEIGHT } from "@/constants/navigation";
import { useChat } from "@/hooks/use-chat";
import { useUserPrefs } from "@/hooks/use-user-prefs";
import { cn } from "@/lib/utils";
import type { ChatReplyRef } from "@/types/chat";
import { attachmentKind, fileSizeLabel } from "@/utils/chat";

type ChatComposerProps = {
  conversationId: string;
  name: string;
};

export function ChatComposer({ conversationId, name }: ChatComposerProps) {
  const { replyTarget, setReplyTarget, sendMessage } = useChat();
  const { prefs } = useUserPrefs();
  const shownReply = useExitingReply(replyTarget);
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<{ id: string; file: File }[]>([]);
  const [sending, setSending] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const canSend = (draft.trim().length > 0 || files.length > 0) && !sending;
  const replyId = replyTarget?.id;

  useLayoutEffect(() => {
    if (!replyId) return;
    inputRef.current?.focus();
  }, [replyId]);

  const submit = () => {
    if (!canSend) return;
    setSending(true);
    void sendMessage(conversationId, {
      body: draft,
      replyTo: replyTarget ?? undefined,
      files: files.map((item) => item.file),
    })
      .then((sent) => {
        if (sent) {
          setDraft("");
          setFiles([]);
        }
      })
      .finally(() => setSending(false));
  };

  const addFiles = (incoming: File[]) => {
    if (!incoming.length) return;
    const room = CHAT_MAX_FILES - files.length;
    if (room <= 0) {
      toast.error(`You can attach up to ${CHAT_MAX_FILES} files`);
      return;
    }
    const next: { id: string; file: File }[] = [];
    for (const file of incoming.slice(0, room)) {
      if (file.size > CHAT_MAX_FILE_BYTES) {
        toast.error(`${file.name} is larger than 10 MB`);
        continue;
      }
      next.push({ id: crypto.randomUUID(), file });
    }
    if (incoming.length > room) {
      toast.error(`You can attach up to ${CHAT_MAX_FILES} files`);
    }
    if (next.length) setFiles((prev) => [...prev, ...next]);
  };

  const onFiles = (event: ChangeEvent<HTMLInputElement>) => {
    addFiles(event.target.files ? [...event.target.files] : []);
    event.target.value = "";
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
    setEmojiOpen(false);
    inputRef.current?.focus();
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
        {files.length ? (
          <ul className="flex flex-wrap gap-1.5 px-3 pt-2">
            {files.map((item) => (
              <li key={item.id}>
                <AttachmentChip
                  attachment={{
                    id: item.id,
                    name: item.file.name,
                    kind: attachmentKind(item.file.name, item.file.type),
                    sizeLabel: fileSizeLabel(item.file.size),
                  }}
                  onRemove={() =>
                    setFiles((prev) =>
                      prev.filter((file) => file.id !== item.id),
                    )
                  }
                />
              </li>
            ))}
          </ul>
        ) : null}
        <Textarea
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={`Message ${name}`}
          rows={1}
          className="max-h-40 min-h-10 rounded-lg border-0 bg-transparent px-3 py-2 text-sm shadow-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
        />
        <div className="flex items-center justify-between px-1.5 pb-1.5">
          <div className="flex items-center gap-0.5">
            <input
              ref={fileRef}
              type="file"
              multiple
              className="sr-only"
              onChange={onFiles}
            />
            <Button
              type="button"
              size="icon-lg"
              variant="ghost"
              disabled={sending || files.length >= CHAT_MAX_FILES}
              aria-label="Attach files"
              title="Attach files"
              onClick={() => fileRef.current?.click()}
            >
              <PlusIcon weight="bold" />
            </Button>
            <DropdownMenu open={emojiOpen} onOpenChange={setEmojiOpen}>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    size="icon-lg"
                    variant="ghost"
                    aria-label="Emoji"
                    className="transition-transform duration-100 ease-out-strong active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
                  />
                }
              >
                <SmileyIcon weight="bold" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                side="top"
                sideOffset={6}
                className="w-max min-w-max overflow-x-visible overflow-y-visible p-1"
              >
                <ReactionPicker onPick={insertEmoji} />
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
