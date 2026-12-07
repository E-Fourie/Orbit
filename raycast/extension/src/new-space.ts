import { LaunchProps } from "@raycast/api";
import { newSpace, perform } from "./lib/actions";

export default function Command(props: LaunchProps<{ arguments: Arguments.NewSpace }>) {
  return perform(newSpace(props.arguments.name, props.arguments.emoji));
}
