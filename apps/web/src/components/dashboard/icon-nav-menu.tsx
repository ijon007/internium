"use client";

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@internium/ui/components/sidebar";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ICON_WEIGHT } from "@/constants/navigation";
import { useChatUnread } from "@/hooks/use-chat";
import { useCurrentRole } from "@/hooks/use-current-role";
import type { NavItem } from "@/types/navigation";
import { getRoleHref, isActivePath } from "@/utils/navigation";

type IconNavMenuProps = {
  items: NavItem[];
};

export function IconNavMenu({ items }: IconNavMenuProps) {
  const pathname = usePathname();
  const role = useCurrentRole();
  const unread = useChatUnread()?.conversations ?? 0;

  return (
    <SidebarMenu>
      {items.map(({ title, path, icon: Icon }) => {
        const href = getRoleHref(role, path);
        return (
          <SidebarMenuItem key={title}>
            <SidebarMenuButton
              tooltip={title}
              isActive={isActivePath(pathname, href)}
              render={<Link href={href} />}
            >
              <Icon weight={ICON_WEIGHT} />
              <span>{title}</span>
              {path === "chat" && unread > 0 && (
                <span className="ml-auto text-xs tabular-nums">
                  {unread}
                  <span className="sr-only"> unread conversations</span>
                </span>
              )}
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}
