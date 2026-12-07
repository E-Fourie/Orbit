import { LaunchProps } from "@raycast/api";
import { perform, renameSpace } from "./lib/actions";

export default function Command(props: LaunchProps<{ arguments: Arguments.RenameSpace }>) {
  return perform(renameSpace(props.arguments.name, props.arguments.emoji));
}
