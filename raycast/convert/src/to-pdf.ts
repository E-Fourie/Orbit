import type { LaunchProps } from "@raycast/api";
import { Job, quick } from "./lib/finder";

export default (props: LaunchProps<{ launchContext?: Job }>) => quick("pdf", props.launchContext);
