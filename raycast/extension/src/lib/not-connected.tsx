import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { frontBrowser } from "./orbit";

export function NotConnected({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <List.EmptyView
      icon={Icon.Plug}
      title="Can't reach Orbit"
      description={`${message}\n\nFirst time? Run raycast/install.sh from the Orbit folder.`}
      actions={
        <ActionPanel>
          {retry && <Action title="Try Again" icon={Icon.ArrowClockwise} onAction={retry} />}
          <Action title="Open Brave Extensions" icon={Icon.Globe} onAction={() => frontBrowser("brave://extensions")} />
        </ActionPanel>
      }
    />
  );
}
