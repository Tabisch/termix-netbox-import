import type { TermixApp } from "@termix-ssh/plugin-sdk/frontend";
import { Network } from "lucide-react";
import { createNetboxSyncTab } from "./NetboxSyncTab";

const TAB_ID = "netbox-sync";

export function activate(app: TermixApp): void {
  app.registerRailItem({
    id: TAB_ID,
    icon: Network,
    titleKey: "tab.title",
    kind: "tab",
    permission: "use",
  });
  app.registerTab(TAB_ID, createNetboxSyncTab(app), {
    icon: Network,
    titleKey: "tab.title",
    singleton: true,
    hostless: true,
  });
}
