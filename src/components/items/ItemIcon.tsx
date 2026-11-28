import { iconFor } from "@/domain/item-catalog";

/** The icon of an item, when the catalog knows it; nothing otherwise, so a name is never given the wrong picture. */
export function ItemIcon({ description }: { description: string }) {
  const icon = iconFor(description);
  return icon ? (
    <span aria-hidden className="mr-2">
      {icon}
    </span>
  ) : null;
}
