"use client";

import { Button } from "@internium/ui/components/button";
import {
  FileIcon,
  FilePdfIcon,
  ImageIcon,
  MicrosoftExcelLogoIcon,
  XIcon,
} from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import type { ChatAttachment } from "@/types/chat";

const ICONS = {
  pdf: FilePdfIcon,
  sheet: MicrosoftExcelLogoIcon,
  image: ImageIcon,
  file: FileIcon,
} as const;

type AttachmentChipProps = {
  attachment: ChatAttachment;
  onRemove?: () => void;
};

export function AttachmentChip({ attachment, onRemove }: AttachmentChipProps) {
  const Icon = ICONS[attachment.kind];
  const inner = (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-background text-muted-foreground">
        <Icon className="size-4" weight="fill" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-xs leading-tight">
          {attachment.name}
        </span>
        <span className="block text-muted-foreground text-[0.65rem] leading-tight">
          {attachment.sizeLabel}
        </span>
      </span>
    </>
  );

  return (
    <div className="inline-flex max-w-xs items-center gap-2 rounded-md border border-border/80 bg-muted/40 py-1.5 pr-1.5 pl-2">
      {attachment.url ? (
        <a
          href={attachment.url}
          target="_blank"
          rel="noreferrer"
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2",
            onRemove && "pr-0",
          )}
        >
          {inner}
        </a>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2">{inner}</div>
      )}
      {onRemove ? (
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={`Remove ${attachment.name}`}
          onClick={onRemove}
        >
          <XIcon weight="bold" />
        </Button>
      ) : null}
    </div>
  );
}
