import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  createKnowledgeItem,
  deleteKnowledgeItem,
  fetchKnowledgeItems,
  updateKnowledgeItem,
  uploadKnowledgeDocument,
  type KnowledgeItem,
} from "../../api/knowledge";
import { usePermissions } from "../../auth/usePermissions";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorBanner } from "../../components/ui/ErrorBanner";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";

interface FactDraft {
  id: string | null;
  title: string;
  content: string;
}

function titleFromFilename(name: string): string {
  const base = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  return base || name;
}

export function KnowledgeBasePage() {
  const { canManageKnowledge, canDeleteKnowledge } = usePermissions();
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<FactDraft | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadItems = useCallback(async () => {
    setError("");
    try {
      setItems(await fetchKnowledgeItems());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load facts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  function startCreate() {
    setNotice("");
    setDraft({ id: null, title: "", content: "" });
  }

  function startEdit(item: KnowledgeItem) {
    setNotice("");
    setDraft({ id: item.id, title: item.title, content: item.content });
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!draft || !canManageKnowledge) return;
    const title = draft.title.trim();
    const content = draft.content.trim();
    if (!title || !content) {
      setError("A fact needs a title and the text the assistant can say.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      if (draft.id) {
        await updateKnowledgeItem(draft.id, { title, content });
      } else {
        await createKnowledgeItem({
          section: "company",
          type: "faq",
          title,
          content,
        });
      }
      setDraft(null);
      setNotice(draft.id ? "Fact updated." : "Fact added.");
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save fact");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: KnowledgeItem) {
    if (!canDeleteKnowledge) return;
    const confirmed = window.confirm(`Delete “${item.title}”? The assistant will stop using it.`);
    if (!confirmed) return;

    setBusy(true);
    setError("");
    try {
      await deleteKnowledgeItem(item.id);
      if (draft?.id === item.id) setDraft(null);
      setNotice("Fact deleted.");
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete fact");
    } finally {
      setBusy(false);
    }
  }

  async function handleUpload(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file || !canManageKnowledge) return;

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { item } = await uploadKnowledgeDocument(file, {
        title: titleFromFilename(file.name),
        type: "document",
        tags: "",
      });
      setNotice(`Added “${item.title}”.`);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that document");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="What the assistant knows"
        description="Facts the assistant is allowed to say."
        actions={
          canManageKnowledge ? (
            <div className="kb-header-actions">
              <button type="button" className="btn-pill" onClick={startCreate} disabled={busy}>
                Add a fact
              </button>
              <button
                type="button"
                className="btn-pill btn-pill--outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
              >
                {busy ? "Working…" : "Add a document"}
              </button>
            </div>
          ) : null
        }
      />

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
        hidden
        onChange={(event) => void handleUpload(event.target.files)}
      />

      {error ? <ErrorBanner message={error} onRetry={() => void loadItems()} /> : null}
      {notice ? <p className="auth-form__success">{notice}</p> : null}

      {draft ? (
        <form className="card setup-form" onSubmit={(event) => void handleSave(event)}>
          <label className="kb-field">
            Title
            <input
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              required
              maxLength={500}
              disabled={busy}
              autoFocus
            />
          </label>
          <label className="kb-field">
            Fact
            <textarea
              value={draft.content}
              onChange={(event) => setDraft({ ...draft, content: event.target.value })}
              required
              maxLength={10000}
              rows={4}
              disabled={busy}
            />
          </label>
          <div className="setup-form__actions">
            <button className="btn-pill" type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
            <button
              className="btn-pill btn-pill--outline"
              type="button"
              onClick={() => setDraft(null)}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <LoadingState label="Loading facts…" />
      ) : items.length === 0 ? (
        <EmptyState
          title="No facts yet"
          description="Add a fact, or upload a PDF or text file."
          action={
            canManageKnowledge ? (
              <button type="button" className="btn-pill" onClick={startCreate}>
                Add a fact
              </button>
            ) : undefined
          }
        />
      ) : (
        <section className="kb-list" aria-label="Facts">
          {items.map((item) => (
            <article key={item.id} className="kb-item card">
              <header className="kb-item__header">
                <h2 className="kb-item__title">{item.title}</h2>
                {canManageKnowledge || canDeleteKnowledge ? (
                  <div className="kb-item__actions">
                    {canManageKnowledge ? (
                      <button
                        type="button"
                        className="btn-pill btn-pill--ghost"
                        onClick={() => startEdit(item)}
                        disabled={busy}
                      >
                        Edit
                      </button>
                    ) : null}
                    {canDeleteKnowledge ? (
                      <button
                        type="button"
                        className="btn-pill btn-pill--ghost"
                        onClick={() => void handleDelete(item)}
                        disabled={busy}
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </header>
              <p className="kb-item__preview">{item.content}</p>
              {item.document ? (
                <footer className="kb-item__footer">
                  <span className="kb-item__file">{item.document.filename}</span>
                </footer>
              ) : null}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
