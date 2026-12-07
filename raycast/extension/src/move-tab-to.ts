import { LaunchProps } from "@raycast/api";
import { moveTabTo, perform } from "./lib/actions";

export default function Command(props: LaunchProps<{ arguments: Arguments.MoveTabTo }>) {
  return perform(moveTabTo(props.arguments.space));
}
