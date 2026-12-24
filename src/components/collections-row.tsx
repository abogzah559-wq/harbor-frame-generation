import { CollectionCard } from "@/components/collection-card";
import { COLLECTIONS_CATALOG } from "@/lib/collections-catalog";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";
import { Row } from "./row";

export function CollectionsRow() {
  const { openCollections } = useView();
  const t = useT();
  return (
    <Row
      title={t("Film series")}
      min={320}
      shape="wide"
      arrowsAlways
      scrollKey="home:collections"
      onViewAll={openCollections}
    >
      {COLLECTIONS_CATALOG.slice(0, 30).map((c) => (
        <CollectionCard key={c.id} id={c.id} name={c.name} />
      ))}
    </Row>
  );
}
