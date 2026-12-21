import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  groupByTag,
  schemaTypeLabel,
  visibleEndpoints,
  type ApiEndpoint,
  type EndpointChange,
  type Scope,
  type SpecFile,
} from "./api-preview";
import { useScopedFetch } from "../scope-preview/useScopedFetch";
import { ScopeToggle } from "../scope-preview/ScopeToggle";
import { InsightAskAll, InsightAskButton, InsightThread } from "../insight-thread/InsightThread";
import { endpointGroupTarget, endpointTarget } from "../insight-thread/insight-target";
import { useInsightThread, type PrContext } from "../insight-thread/useInsightThread";

const CHANGE_LABELS: Record<Exclude<EndpointChange, "unchanged">, string> = {
  added: "追加",
  modified: "変更",
  removed: "削除",
  unknown: "差分不明",
};

// 同じ参照が何度も出るスキーマで表示が膨らまないよう、ネストはここまで
const MAX_SCHEMA_DEPTH = 6;

export function ApiPreview(pr: PrContext) {
  const { repo, prNumber } = pr;
  const current = useScopedFetch<SpecFile>("openapi", "files", repo, prNumber);
  const scope = current.scope;
  const visible = (current.data ?? [])
    .map((f) => ({ path: f.path, endpoints: visibleEndpoints(f.spec.endpoints, scope) }))
    .filter((f) => f.endpoints.length > 0);

  return (
    <div className="api-preview">
      <ScopeToggle scope={scope} onChange={current.setScope} />

      {current.loading && <div className="api-preview-empty">読み込み中…</div>}
      {current.error && <div className="error">{current.error}</div>}
      {current.data?.length === 0 && (
        <div className="api-preview-empty">
          {scope === "changed"
            ? "この PR で変更された OpenAPI ファイルはありません"
            : "OpenAPI ファイルが見つかりません"}
        </div>
      )}
      {visible.length > 0 && <InsightAskAll pr={pr} target={endpointGroupTarget(visible, scope)} />}
      {current.data?.map((f) => (
        <SpecView key={f.path} file={f} scope={scope} pr={pr} />
      ))}
    </div>
  );
}

function SpecView({ file, scope, pr }: { file: SpecFile; scope: Scope; pr: PrContext }) {
  const endpoints = visibleEndpoints(file.spec.endpoints, scope);
  const groups = groupByTag(endpoints);
  const fileTarget = endpointGroupTarget([{ path: file.path, endpoints }], scope, file.path);
  const thread = useInsightThread(pr, fileTarget);
  return (
    <section className="api-spec">
      <header className="api-spec-header">
        <span className="api-spec-path">{file.path}</span>
        {file.changed && <span className="api-badge changed">変更</span>}
        <span className="api-badge">{file.spec.version === "2.0" ? "Swagger 2.0" : "OpenAPI 3.x"}</span>
        {endpoints.length > 0 && <InsightAskButton target={fileTarget} thread={thread} />}
      </header>
      <InsightThread pr={pr} target={fileTarget} thread={thread} />
      {file.spec.title && <div className="api-spec-title">{file.spec.title}</div>}
      {file.baseParseFailed && (
        <div className="api-spec-warning">変更前のファイルを解析できなかったため、差分を判定できません</div>
      )}
      {groups.length === 0 && <div className="api-preview-empty">endpoint の変更はありません</div>}
      {groups.map((g) => (
        <div key={g.tag} className="api-tag-group">
          <div className="api-tag">{g.tag}</div>
          {g.endpoints.map((e) => (
            <EndpointView key={`${e.method} ${e.path}`} endpoint={e} specPath={file.path} pr={pr} />
          ))}
        </div>
      ))}
    </section>
  );
}

type EndpointViewProps = { endpoint: ApiEndpoint; specPath: string; pr: PrContext };

function EndpointView({ endpoint: e, specPath, pr }: EndpointViewProps) {
  const target = endpointTarget(specPath, e);
  const thread = useInsightThread(pr, target);
  const [open, setOpen] = useState(false);
  const method = e.method.toLowerCase();
  return (
    <div className={`api-endpoint method-${method} change-${e.change}`}>
      <div className="api-endpoint-row">
        <button type="button" className="api-endpoint-summary" onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className={`api-method method-${method}`}>{e.method}</span>
          <span className={`api-path${e.deprecated || e.change === "removed" ? " deprecated" : ""}`}>{e.path}</span>
          {e.change !== "unchanged" && (
            <span className={`api-badge change-${e.change}`}>{CHANGE_LABELS[e.change]}</span>
          )}
          {e.summary && <span className="api-summary">{e.summary}</span>}
        </button>
        <InsightAskButton target={target} thread={thread} />
      </div>
      <InsightThread pr={pr} target={target} thread={thread} />

      {open && (
        <div className="api-endpoint-detail">
          {e.changedParts.length > 0 && <div className="api-changed-parts">変更箇所: {e.changedParts.join(", ")}</div>}
          {e.operationId && (
            <div className="api-operation-id">
              operationId: <code>{e.operationId}</code>
            </div>
          )}
          {e.description && <p className="api-description">{e.description}</p>}

          {e.parameters.length > 0 && (
            <>
              <div className="api-section-title">Parameters</div>
              <table className="api-table">
                <tbody>
                  {e.parameters.map((p) => (
                    <tr key={`${p.in}:${p.name}`}>
                      <td>
                        <code>{p.name}</code>
                        {p.required && <span className="api-required">*</span>}
                      </td>
                      <td className="api-muted">{p.in}</td>
                      <td className="api-type">{schemaTypeLabel(p.schema)}</td>
                      <td>{p.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {e.requestBody && (
            <>
              <div className="api-section-title">
                Request body
                {e.requestBody.required && <span className="api-required">*</span>}
                {e.requestBody.contentType && <span className="api-muted"> {e.requestBody.contentType}</span>}
              </div>
              <SchemaView schema={e.requestBody.schema} depth={0} />
            </>
          )}

          {e.responses.length > 0 && (
            <>
              <div className="api-section-title">Responses</div>
              {e.responses.map((r) => (
                <div key={r.status} className="api-response">
                  <div>
                    <span className={`api-status status-${r.status[0]}`}>{r.status}</span>
                    {r.description && <span> {r.description}</span>}
                    {r.contentType && <span className="api-muted"> {r.contentType}</span>}
                  </div>
                  {r.schema !== undefined && <SchemaView schema={r.schema} depth={0} />}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function SchemaView({ schema, depth }: { schema: unknown; depth: number }) {
  if (typeof schema !== "object" || schema === null) {
    return null;
  }
  const s = schema as Record<string, unknown>;
  const target = (s.type === "array" && typeof s.items === "object" ? s.items : s) as Record<string, unknown> | null;
  const props = target?.properties;
  if (typeof props !== "object" || props === null || depth >= MAX_SCHEMA_DEPTH) {
    return depth === 0 ? <div className="api-type">{schemaTypeLabel(schema)}</div> : null;
  }
  const required = new Set<string>(Array.isArray(target?.required) ? target.required : []);
  return (
    <ul className="api-schema">
      {depth === 0 && <li className="api-type">{schemaTypeLabel(schema)}</li>}
      {Object.entries(props).map(([name, child]) => (
        <li key={name}>
          <code>{name}</code>
          {required.has(name) && <span className="api-required">*</span>}
          <span className="api-type"> {schemaTypeLabel(child)}</span>
          {(child as { description?: string } | null)?.description && (
            <span className="api-muted"> — {(child as { description?: string }).description}</span>
          )}
          <SchemaView schema={child} depth={depth + 1} />
        </li>
      ))}
    </ul>
  );
}
