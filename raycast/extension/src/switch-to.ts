import { LaunchProps } from "@raycast/api";
import { perform, switchTo } from "./lib/actions";

export default function Command(props: LaunchProps<{ arguments: Arguments.SwitchTo }>) {
  return perform(switchTo(props.arguments.space));
}
