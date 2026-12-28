"use client";

import { useState, type FormEvent } from "react";
import {
  Check,
  CircleAlert,
  Feather,
  Library,
  Link2,
  LoaderCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { books } from "@/content/books";
import {
  articlePassage,
  passageWordCount,
  type ArticlePassage,
  type ExtractedArticleResponse,
  type Passage,
} from "@/lib/typing/sources";
import { IS_STATIC_EXPORT, withBasePath } from "@/lib/site-path";
import { cn } from "@/lib/utils";

type SourcePanelProps = {
  active: Passage;
  onSelectBookExcerpt: (bookId: string, excerptId: string) => void;
  onExtracted: (article: ArticlePassage) => void;
  /** Prefix for element ids so the rail and the mobile sheet never collide. */
  idPrefix: string;
  showHeading?: boolean;
  className?: string;
};

type SourceTab = "library" | "link";

export function SourcePanel({
  active,
  onSelectBookExcerpt,
  onExtracted,
  idPrefix,
  showHeading = true,
  className,
}: SourcePanelProps) {
  const [tab, setTab] = useState<SourceTab>("library");
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setError("Paste a link to an article first.");
      return;
    }
    if (loading) return;

    setLoading(true);
    setError(null);
    try {
      const response = await fetch(withBasePath("/api/extract"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (
        !response.ok ||
        !payload ||
        typeof payload !== "object" ||
        (payload as { ok?: unknown }).ok !== true
      ) {
        const message =
          payload &&
          typeof payload === "object" &&
          typeof (payload as { message?: unknown }).message === "string"
            ? (payload as { message: string }).message
            : "The page could not be read. Check the link or try another article.";
        setError(message);
        return;
      }
      const article = articlePassage(payload as ExtractedArticleResponse);
      setUrl("");
      onExtracted(article);
      toast.success("Article ready to type", { description: article.title });
    } catch {
      setError(
        "Could not reach the reader. Check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  const tabClass = (selected: boolean) =>
    cn(
      "flex h-8 items-center justify-center gap-1.5 rounded-full text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
      selected
        ? "bg-paper text-ink shadow-[0_1px_2px_rgba(43,33,25,0.12),inset_0_0_0_1px_rgba(220,208,189,0.9)]"
        : "text-ink-muted hover:text-ink",
    );

  return (
    <div className={cn("flex h-full min-h-0 flex-col", className)}>
      {showHeading && (
        <div className="flex items-baseline justify-between gap-2 px-5 pt-5">
          <h2 className="font-serif text-xl font-medium text-ink">
            Passages
          </h2>
          <span className="font-mono text-[0.66rem] uppercase tracking-[0.1em] text-ink-soft">
            10 books · 20 excerpts · full texts
          </span>
        </div>
      )}

      <div
        role="tablist"
        aria-label="Passage source"
        className="mx-4 mt-4 grid grid-cols-2 gap-1 rounded-full border border-line bg-desk/60 p-1"
      >
        <button
          type="button"
          role="tab"
          id={`${idPrefix}-tab-library`}
          aria-selected={tab === "library"}
          aria-controls={`${idPrefix}-panel-library`}
          data-testid={`${idPrefix}-tab-library`}
          onClick={() => setTab("library")}
          className={tabClass(tab === "library")}
        >
          <Library className="size-3.5" aria-hidden="true" />
          Books
        </button>
        <button
          type="button"
          role="tab"
          id={`${idPrefix}-tab-link`}
          aria-selected={tab === "link"}
          aria-controls={`${idPrefix}-panel-link`}
          data-testid={`${idPrefix}-tab-link`}
          onClick={() => setTab("link")}
          className={tabClass(tab === "link")}
        >
          <Link2 className="size-3.5" aria-hidden="true" />
          From a link
        </button>
      </div>

      <div className="rail-scroll mt-1 min-h-0 flex-1 overflow-y-auto pb-6">
        <div
          role="tabpanel"
          id={`${idPrefix}-panel-library`}
          aria-labelledby={`${idPrefix}-tab-library`}
          className={cn("px-3 pt-2", tab !== "library" && "hidden")}
        >
          <ol className="space-y-0.5">
            {books.map((book, index) => {
              const isActiveBook =
                active.kind === "book" && active.bookId === book.id;
              return (
                <li key={book.id}>
                  <button
                    type="button"
                    data-testid={`book-${book.id}`}
                    onClick={() =>
                      onSelectBookExcerpt(book.id, book.excerpts[0].id)
                    }
                    aria-current={isActiveBook ? "true" : undefined}
                    className={cn(
                      "group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                      isActiveBook
                        ? "bg-paper shadow-[inset_0_0_0_1px_rgba(220,208,189,0.95),0_1px_2px_rgba(43,33,25,0.05)]"
                        : "hover:bg-ink/[0.035]",
                    )}
                  >
                    <span
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg font-serif text-[0.8rem] font-semibold tabular-nums"
                      style={
                        isActiveBook
                          ? { backgroundColor: book.tone, color: "#fbf7f1" }
                          : {
                              backgroundColor: "rgba(43,33,25,0.05)",
                              color: book.tone,
                            }
                      }
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block truncate font-serif text-[1.05rem] leading-tight",
                          isActiveBook ? "text-ink" : "text-ink/90",
                        )}
                      >
                        {book.title}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-ink-muted">
                        {book.author}
                      </span>
                    </span>
                  </button>

                  {isActiveBook && (
                    <div className="mb-1.5 ml-[2.9rem] mt-0.5 space-y-0.5 border-l border-line pl-2.5">
                      {book.excerpts.map((excerpt) => {
                        const activeExcerpt =
                          active.excerptId === excerpt.id;
                        return (
                          <button
                            key={excerpt.id}
                            type="button"
                            data-testid={`excerpt-${excerpt.id}`}
                            aria-current={activeExcerpt ? "true" : undefined}
                            onClick={() =>
                              onSelectBookExcerpt(book.id, excerpt.id)
                            }
                            className={cn(
                              "flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[0.8rem] leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                              activeExcerpt
                                ? "bg-oxblood/[0.06] text-oxblood"
                                : "text-ink-muted hover:bg-ink/[0.035] hover:text-ink",
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "mt-[0.4rem] size-1.5 shrink-0 rounded-full",
                                activeExcerpt ? "bg-oxblood" : "bg-line-strong",
                              )}
                            />
                            <span>{excerpt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="px-2.5 pb-1 pt-4 text-[0.72rem] leading-relaxed text-ink-soft">
            Public-domain texts, sourced from Project Gutenberg. Choose{" "}
            <span className="font-medium text-ink-muted">Free</span> with a
            book selected to type every chapter of the complete work.
          </p>
        </div>

        <div
          role="tabpanel"
          id={`${idPrefix}-panel-link`}
          aria-labelledby={`${idPrefix}-tab-link`}
          className={cn("px-4 pt-3", tab !== "link" && "hidden")}
        >
          {IS_STATIC_EXPORT ? (
            <div
              data-testid={`${idPrefix}-link-unavailable`}
              className="rounded-xl border border-line bg-desk/50 p-4"
            >
              <p className="flex items-center gap-2 font-serif text-base font-medium text-ink">
                <Link2 className="size-4 text-ink-muted" aria-hidden="true" />
                Link import is unavailable here
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                This public copy of Typewright is a static site, so it cannot
                fetch articles from the web. Everything else works: choose a
                book or excerpt from the library and practise on your keyboard.
              </p>
              <Button
                type="button"
                variant="outline"
                data-testid={`${idPrefix}-browse-books`}
                onClick={() => setTab("library")}
                className="mt-4 h-9 w-full rounded-xl border-line-strong bg-paper text-ink hover:bg-desk"
              >
                <Library className="size-4" aria-hidden="true" />
                Browse the book library
              </Button>
            </div>
          ) : (
            <>
          <p className="text-sm leading-relaxed text-ink-muted">
            Paste a link to a news story, essay, or blog post. Typewright pulls
            out the main article text so you can type it.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-2.5" noValidate>
            <label
              htmlFor={`${idPrefix}-url`}
              className="block text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-ink-muted"
            >
              Article link
            </label>
            <div className="relative">
              <Link2
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
                aria-hidden="true"
              />
              <input
                id={`${idPrefix}-url`}
                data-testid={`${idPrefix}-url-input`}
                name="url"
                type="text"
                inputMode="url"
                autoComplete="url"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://example.com/article"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  if (error) setError(null);
                }}
                disabled={loading}
                aria-invalid={error ? true : undefined}
                aria-describedby={
                  error ? `${idPrefix}-url-error` : `${idPrefix}-url-hint`
                }
                className={cn(
                  "h-10 w-full rounded-xl border bg-paper pl-9 pr-3 text-sm text-ink shadow-[inset_0_1px_2px_rgba(43,33,25,0.04)] transition-colors placeholder:text-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60",
                  error
                    ? "border-danger/70 focus-visible:border-danger"
                    : "border-line-strong focus-visible:border-oxblood/60",
                )}
              />
            </div>

            {error ? (
              <p
                id={`${idPrefix}-url-error`}
                role="alert"
                data-testid={`${idPrefix}-url-error`}
                className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/[0.06] px-3 py-2 text-[0.8rem] leading-relaxed text-danger"
              >
                <CircleAlert
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </p>
            ) : (
              <p
                id={`${idPrefix}-url-hint`}
                className="text-[0.72rem] leading-relaxed text-ink-soft"
              >
                Public pages only. Links are read once in memory and never
                stored.
              </p>
            )}

            <Button
              type="submit"
              disabled={loading}
              data-testid={`${idPrefix}-extract-button`}
              className="h-10 w-full rounded-xl bg-oxblood text-primary-foreground hover:bg-oxblood-deep"
            >
              {loading ? (
                <>
                  <LoaderCircle
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                  Reading page…
                </>
              ) : (
                <>
                  <Feather className="size-4" aria-hidden="true" />
                  Turn into typing practice
                </>
              )}
            </Button>
          </form>

          {loading && (
            <div className="mt-4 space-y-2" aria-hidden="true">
              <Skeleton className="h-4 w-3/4 bg-ink/[0.06]" />
              <Skeleton className="h-4 w-full bg-ink/[0.06]" />
              <Skeleton className="h-4 w-2/3 bg-ink/[0.06]" />
            </div>
          )}

          {active.kind === "article" && !loading && (
            <div
              data-testid={`${idPrefix}-current-article`}
              className="mt-4 rounded-xl border border-moss/30 bg-moss/[0.07] p-3"
            >
              <p className="flex items-center gap-1.5 text-[0.66rem] font-semibold uppercase tracking-[0.14em] text-moss">
                <Check className="size-3.5" aria-hidden="true" />
                Now typing
              </p>
              <p className="mt-1 line-clamp-2 font-serif text-base leading-snug text-ink">
                {active.title}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {active.siteName} ·{" "}
                {passageWordCount(active).toLocaleString("en-US")} words
                {active.truncated ? " · trimmed to fit" : ""}
              </p>
            </div>
          )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
