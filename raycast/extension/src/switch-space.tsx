import { Icon } from "@raycast/api";
import { switchTo } from "./lib/actions";
import { SpaceList } from "./lib/space-list";

export default function SwitchSpace() {
  return (
    <SpaceList
      placeholder="Switch to space…"
      verb="Switch to"
      command="switch-to"
      icon={Icon.ArrowRight}
      action={(s) => switchTo(s.id)}
    />
  );
}
