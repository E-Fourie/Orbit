import path from "node:path";
import { Action, ActionPanel, Icon, List, popToRoot, closeMainWindow } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { run } from "./lib/convert";
import { convertAll, env, selection } from "./lib/finder";
import { Format, FORMATS, kindOf, targets } from "./lib/targets";

const ICON: Partial<Record<Format, Icon>> = { pdf: Icon.Document };

export default function Convert() {
  const { data, isLoading, error, revalidate } = usePromise(
    async () => {
      const files = await selection();
      const can = new Set((await run(env().helper, ["formats"])).split(" ").concat("webp", "pdf"));
      return { files, options: targets(files).filter((t) => can.has(t.format)) };
    },
    [],
    { onError: () => {} },
  );
  const files = data?.files ?? [];
  const what = files.length === 1 ? path.basename(files[0]) : `${files.length} files`;
  const images = files.filter((f) => kindOf(f) === "image");
  const go = async (list: string[], format: Format | "combined") => {
    await closeMainWindow();
    await convertAll(list, format);
    await popToRoot();
  };
  return (
    <List isLoading={isLoading} searchBarPlaceholder={data ? `Convert ${what} to…` : "Convert to…"}>
      {error ? (
        <List.EmptyView
          icon={Icon.Finder}
          title="Nothing to convert"
          description={error.message}
          actions={
            <ActionPanel>
              <Action title="Try Again" icon={Icon.ArrowClockwise} onAction={revalidate} />
            </ActionPanel>
          }
        />
      ) : (
        <List.Section title={what} subtitle="Saved next to the original">
          {data?.options.map((o) => {
            const f = FORMATS.find((x) => x.id === o.format)!;
            const pages = o.files.every((x) => kindOf(x) === "pdf");
            return (
              <List.Item
                key={f.id}
                title={f.name}
                subtitle={pages ? "One image per page" : f.note}
                keywords={f.id === "jpg" ? ["jpeg"] : undefined}
                icon={ICON[f.id] ?? Icon.Image}
                accessories={o.files.length < files.length ? [{ text: `${o.files.length} of ${files.length} files` }] : []}
                actions={
                  <ActionPanel>
                    <Action title={`Convert to ${f.name}`} icon={Icon.ArrowRight} onAction={() => go(o.files, f.id)} />
                  </ActionPanel>
                }
              />
            );
          })}
          {images.length > 1 && (
            <List.Item
              title="One PDF"
              subtitle={`All ${images.length} images, one per page, in name order`}
              keywords={["combine", "merge", "pdf"]}
              icon={Icon.PlusTopRightSquare}
              actions={
                <ActionPanel>
                  <Action title="Combine into One PDF" icon={Icon.ArrowRight} onAction={() => go(images, "combined")} />
                </ActionPanel>
              }
            />
          )}
        </List.Section>
      )}
    </List>
  );
}
