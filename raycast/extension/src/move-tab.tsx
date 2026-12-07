import { Icon } from "@raycast/api";
import { moveTabTo } from "./lib/actions";
import { SpaceList } from "./lib/space-list";

export default function MoveTab() {
  return (
    <SpaceList
      placeholder="Move current tab to space…"
      verb="Move Tab to"
      command="move-tab-to"
      icon={Icon.ArrowNe}
      skipCurrent
      action={(s) => moveTabTo(s.id)}
    />
  );
}
