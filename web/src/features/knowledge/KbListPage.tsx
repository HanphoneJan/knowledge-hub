/**
 * 知识库列表：卡片网格 + 本地搜索 + 工作区筛选。
 *
 * ⚠️ 卡片上不显示文档数 / 片段数：`GET /kb` 的 `KbOut` 没有这些字段；
 * 不为观感编造数字，真实统计在详情页。
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, BookText, Clock, FileText, Layers, Plus, Scissors, Search } from "lucide-react";
import * as React from "react";
import { Link, useNavigate } from "react-router-dom";

import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { useConfirm } from "../../components/ui/confirm";
import { EmptyState } from "../../components/ui/empty-state";
import { SearchInput } from "../../components/ui/input";
import { Menu } from "../../components/ui/menu";
import { Page, PageHeader } from "../../components/ui/page";
import { Select } from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { RefreshingContent } from "../../components/ui/refreshing";
import { useToast } from "../../components/ui/toast";
import { api, errText } from "../../lib/api";
import { plainText } from "../../components/ui/rich-text";
import { Keys } from "../../app/queryKeys";
import { useScope } from "../../app/scope";
import type { Kb } from "../../types/api";
import { CreateKbDialog } from "./CreateKbDialog";
import { SourceKindBadge, VisibilityBadge } from "./badges";

export function KbListPage() {
  const navigate = useNavigate();
  const { kbsInWs, kbs, kbsLoading, kbsFetching, wsId, setWsId } = useScope();
  const [creating, setCreating] = React.useState(false);
  const [q, setQ] = React.useState("");
  const wsIds = React.useMemo(() => [...new Set(kbs.map((k) => k.workspace_id))], [kbs]);

  const filtered = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return kbsInWs;
    return kbsInWs.filter((k) => {
      const hay = `${k.name} ${k.description ?? ""}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [kbsInWs, q]);

  return (
    <Page>
      <PageHeader
        title="知识库"
        meta={<span>{kbsInWs.length} 个知识库 · 只显示你有权限查看的内容</span>}
        actions={
          <>
            {!kbsLoading && kbsInWs.length > 0 && (
              <SearchInput
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setQ("");
                }}
                aria-label="搜索知识库"
                placeholder="搜索知识库…"
                rootClassName="w-full sm:w-52"
                className="h-9 rounded-xl ps-7"
              />
            )}
            {wsIds.length > 1 && (
              <Select
                ariaLabel="工作区"
                value={wsId === null ? "all" : String(wsId)}
                onChange={(v) => setWsId(v === "all" ? null : Number(v))}
                options={[
                  { value: "all", label: "全部工作区" },
                  ...wsIds.map((id) => ({ value: String(id), label: `工作区 #${id}` })),
                ]}
              />
            )}
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" className="size-4" />
              新建知识库
            </Button>
          </>
        }
      />

      {kbsLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-2xl" />
          ))}
        </div>
      ) : kbsInWs.length === 0 ? (
        <EmptyState
          size="lg"
          icon={BookText}
          title="还没有知识库"
          description="知识库用来整理文档、聊天记录和照片。新建一个，然后把文件拖进去。"
          actions={<Button onClick={() => setCreating(true)}>新建知识库</Button>}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="没有找到匹配的知识库"
          description={`没有名称或描述包含「${q.trim()}」的知识库。`}
          actions={
            <Button variant="outline" onClick={() => setQ("")}>
              清空搜索
            </Button>
          }
        />
      ) : (
        <RefreshingContent active={kbsFetching && !kbsLoading} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((k) => (
            <KbCard key={k.id} kb={k} />
          ))}
        </RefreshingContent>
      )}

      <CreateKbDialog
        open={creating}
        onOpenChange={setCreating}
        defaultWorkspaceId={wsId}
        onCreated={(id) => navigate(`/kb/${id}`)}
      />
    </Page>
  );
}

function KbCard({ kb }: { kb: Kb }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const open = React.useCallback(() => navigate(`/kb/${kb.id}`), [navigate, kb.id]);
  const removeM = useMutation({
    mutationFn: () => api.deleteKb(kb.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: Keys.kbs() });
      void qc.invalidateQueries({ queryKey: Keys.kbTrash() });
    },
    onError: (e) => toast.error(plainText(errText(e))),
  });

  return (
    <Card className="group relative flex cursor-pointer flex-col gap-3 p-4 transition-all duration-200 hover:border-accent-primary/35 hover:shadow-[var(--shadow-card-hover)]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-primary/10 text-accent-primary transition-colors group-hover:bg-accent-primary group-hover:text-white">
            <BookText aria-hidden="true" className="size-[18px]" />
          </span>
          {/* 拉伸链接：整张卡可点，同时保留真实链接语义；菜单浮在它上面。 */}
          <Link
            to={`/kb/${kb.id}`}
            className="min-w-0 truncate text-[15px] font-semibold text-text-primary after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent-primary"
          >
            {kb.name}
          </Link>
        </div>
        <span className="relative z-10 shrink-0">
          <Menu
            items={[
              { key: "open", label: "打开", onSelect: open },
              {
                key: "delete",
                label: "删除知识库",
                danger: true,
                onSelect: () => {
                  void confirm({
                    title: `删除知识库「${kb.name}」？`,
                    description: plainText("库连同它的文档一起移入回收站，30 天内可以恢复。"),
                    confirmLabel: "删除",
                    danger: true,
                  }).then((ok) => {
                    if (ok) removeM.mutate();
                  });
                },
              },
            ]}
          />
        </span>
      </div>

      <p className="line-clamp-2 min-h-[2.5rem] text-13 leading-relaxed text-text-secondary">
        {kb.description?.trim() || "暂无描述"}
      </p>

      {kb.doc_count != null && kb.chunk_count != null && (
        <div className="flex items-center gap-4 text-13 text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <FileText aria-hidden="true" className="size-4 text-text-disabled" />
            <strong className="font-semibold text-text-primary">{kb.doc_count}</strong> 份文档
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Layers aria-hidden="true" className="size-4 text-text-disabled" />
            <strong className="font-semibold text-text-primary">{kb.chunk_count}</strong> 个片段
          </span>
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-1.5">
        <VisibilityBadge v={kb.visibility} size="sm" />
        <SourceKindBadge kind={kb.source_kind} />
      </div>

      <div className="flex items-center gap-2 border-t border-border-button/70 pt-3 text-2xs text-text-secondary">
        <span className="inline-flex items-center gap-1">
          <Scissors aria-hidden="true" className="size-3.5" />
          {kb.chunk_size}/{kb.chunk_overlap}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden="true" className="size-3.5" />
          {new Date(kb.created_at).toLocaleDateString()}
        </span>
        <ArrowUpRight
          aria-hidden="true"
          className="ms-auto size-4 text-text-disabled transition-colors group-hover:text-accent-primary"
        />
      </div>
    </Card>
  );
}
