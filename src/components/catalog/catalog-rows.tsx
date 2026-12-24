import { useMemo } from "react";
import { LazyMount } from "@/components/lazy-mount";
import { PickCard } from "@/components/pick-card";
import { Row } from "@/components/row";
import { RowTitle } from "@/components/row-title";
import { RowControls } from "@/views/home/row-controls";
import type { Meta } from "@/lib/cinemeta";
import {
  applyPageRows,
  movePageRow,
  orderedRowKeys,
  renamePageRow,
  togglePageRowHidden,
  type PageRowCustomization,
} from "@/lib/page-rows";
import { rowNameNow } from "@/lib/row-names";
import { useView } from "@/lib/view";

export type CatalogRow = {
  key: string;
  title: string;
  metas: Meta[];
  fetcher?: (page: number) => Promise<Meta[]>;
  hasMore?: boolean;
};

export function CatalogRows({
  rows,
  editMode,
  custom,
  onPersist,
  scrollPrefix,
  onLoadMore,
  flagRerunKeys,
  kids = false,
  injectAfter = -1,
  injectNode,
}: {
  rows: CatalogRow[];
  editMode: boolean;
  custom: PageRowCustomization;
  onPersist: (next: PageRowCustomization) => void;
  scrollPrefix: string;
  onLoadMore: (key: string) => void;
  flagRerunKeys?: string[];
  kids?: boolean;
  injectAfter?: number;
  injectNode?: React.ReactNode;
}) {
  const { openGrid } = useView();
  const allKeys = useMemo(() => rows.map((r) => r.key), [rows]);
  const display = useMemo(() => applyPageRows(rows, custom, editMode), [rows, custom, editMode]);
  const orderKeys = useMemo(() => orderedRowKeys(allKeys, custom), [allKeys, custom]);
  return (
    <>
      {display.map((row, i) => {
        const hidden = custom.hidden.includes(row.key);
        if (hidden && !editMode) return null;
        const idx = orderKeys.indexOf(row.key);
        const eager = i < 2;
        const isRenamed = row.key in custom.renamed;
        const openAll = row.fetcher && ((name: string) => openGrid({ title: name, fetcher: row.fetcher!, initial: row.metas }));
        const rowEl = (
          <Row
            title={<RowTitle name={row.title} typed={isRenamed} onOpen={openAll} />}
            titleClassName={kids ? "text-[#0e3a43]" : "text-ink"}
            titleScale={kids ? 1.28 : 1}
            scrollKey={`${scrollPrefix}:${row.key}`}
            onEndReached={row.hasMore ? () => onLoadMore(row.key) : undefined}
            onViewAll={openAll && (() => openAll(rowNameNow(row.title, isRenamed)))}
          >
            {row.metas.map((m) => (
              <PickCard key={m.id} meta={m} flagRerun={flagRerunKeys?.includes(row.key)} kids={kids} />
            ))}
          </Row>
        );
        const node = (
          <div key={row.key} data-scroll-anchor={`row:${row.key}`}>
            {editMode && (
              <RowControls
                name={row.title}
                hidden={hidden}
                canMoveUp={idx > 0}
                canMoveDown={idx >= 0 && idx < orderKeys.length - 1}
                onMoveUp={() => onPersist(movePageRow(custom, allKeys, row.key, -1))}
                onMoveDown={() => onPersist(movePageRow(custom, allKeys, row.key, 1))}
                onToggleHidden={() => onPersist(togglePageRowHidden(custom, row.key))}
                onRename={(label) => onPersist(renamePageRow(custom, row.key, label))}
                onResetName={() => onPersist(renamePageRow(custom, row.key, ""))}
                isRenamed={row.key in custom.renamed}
                kids={kids}
              />
            )}
            {!hidden && (eager ? rowEl : <LazyMount minHeight={340}>{rowEl}</LazyMount>)}
          </div>
        );
        if (i === injectAfter && injectNode) {
          return [node, <div key={`${row.key}::inject`}>{injectNode}</div>];
        }
        return node;
      })}
    </>
  );
}
