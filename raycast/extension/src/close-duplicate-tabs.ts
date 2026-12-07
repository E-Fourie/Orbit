import { ACTIONS, perform } from "./lib/actions";

export default function Command() {
  return perform(ACTIONS.closeDuplicateTabs);
}
