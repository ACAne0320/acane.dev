# Release Design QA

- Source visual truth: `references/selected-portfolio-shell.png` for the terminal-only interaction concept, plus `references/user-terminal-style.png` for the user's actual Maple Mono NF CN typography and TUI palette.
- Implementation screenshots: `references/release-home-desktop-ready.png`, `references/release-home-mobile.png`, and `references/release-blog-fallback-desktop.png`.
- Full-view comparison: `references/release-qa-full-comparison.png`.
- Focused typography comparison: `references/release-qa-typography-comparison.png`.
- Desktop viewport: 1440 × 1024, dark theme, home and article states.
- Mobile viewport: 390 × 844, dark theme, home state.

## Findings

No actionable P0, P1, or P2 design differences remain.

The original concept mock used a larger type scale and a pure-black background. Those are intentionally superseded by the user's later TUI screenshot and explicit approval of the current implementation: Maple Mono NF CN at a 14px desktop baseline, a Catppuccin-like `#1e1e2e` background, and the minimal `shino@portfolio:~$` prompt without Starship segments.

## Required fidelity surfaces

- Fonts and typography: the page loads the supplied Maple Mono NF CN file, uses weight 400, restrained letter spacing, and the user's mono/CJK proportions. `font-display: swap` prevents a blank first render while keeping the exact font once loaded. Heading hierarchy remains terminal-like instead of introducing editorial display typography.
- Spacing and layout rhythm: desktop padding is 30px × 34px with a 118ch reading measure. Mobile padding reduces to 18px × 15px, prompt and input remain on one row, and measured page widths stay at 390px with no horizontal overflow.
- Colors and visual tokens: background, foreground, muted text, green prompt, blue path, cream section, and pink error tokens remain consistent with the user's TUI reference. No gradients, cards, glass, shadows, or graphical navigation were introduced.
- Image quality and asset fidelity: all images contained in the legacy repository were copied locally and verified with non-zero natural widths. Some newer legacy articles reference R2 files that were never stored in the source repository and were unreachable during migration; their original URLs are preserved and the renderer now falls back to a clean terminal link instead of a broken image box.
- Copy and content: prototype placeholders were removed. The profile, contact information, seven real GitHub projects, seven published legacy posts, dates, code blocks, links, and available screenshots now come from the user's public sources.

## Primary interactions tested

- `blog` lists the seven migrated articles in reverse chronological order.
- `cat blog/try_open_source` renders the migrated Markdown and updates the URL to `#blog/try_open_source`.
- Reloading a blog hash restores the article.
- Visiting `/post/try_open_source/` restores the same article for legacy-link compatibility.
- `cat projects/openbbq` renders the real stack, license, localized detail, and clickable GitHub repository.
- Tab completes `cat blog/try` to `cat blog/try_open_source`.
- Empty Enter creates a new prompt row.
- `lang en-US` changes the document locale and interface copy; single-language Chinese articles continue to fall back correctly.
- Local legacy images in the LLaMA-Factory article loaded successfully; seven images reported non-zero natural widths.
- Mobile home state has no horizontal overflow at 390 × 844.
- Browser console errors checked: none.

## Comparison history

1. Release comparison found that unavailable external R2 images appeared as broken browser image frames (P2).
2. The Markdown image renderer was changed to preserve the original link and show `[image unavailable: ...]` when loading fails.
3. Post-fix evidence in `references/release-blog-fallback-desktop.png` shows readable terminal-native fallbacks with no broken frames. Local repository images continue to render normally.

## Follow-up polish

- P3: if original backups of the R2-only screenshots become available, copy them into `public/blog-assets/<slug>/` and replace the external URLs. This is a content recovery task, not a code or layout blocker.

final result: passed

---

# Selected Icon Design QA

- Source visual truth: `public/icon-source.png`.
- Browser-rendered implementation screenshot: `references/icon-browser-crop.png`.
- Focused side-by-side comparison: `references/icon-qa-comparison.png`.
- Viewport and state: Dia desktop browser on macOS, `http://localhost:4173/`, home route, selected sidebar tab.
- Full-view comparison evidence: the terminal page remains visually unchanged from the passed release captures above; this change is limited to document-head metadata and static icon assets.
- Focused region comparison evidence: the selected tab preserves the warm ivory background, aubergine modular cat strokes, orange `>` / `_` expression, open silhouette, and compact proportions at browser-tab size.

## Findings

No actionable P0, P1, or P2 differences remain.

At favicon size, the separated ear, cheek, and chin strokes remain recognizable and the terminal expression is still legible. Browser antialiasing softens the narrow gaps slightly, which is expected for a raster favicon and does not alter the mark.

## Required fidelity surfaces

- Fonts and typography: not applicable to the image asset; the existing page typography is unchanged.
- Spacing and layout rhythm: the mark remains optically centered with sufficient ivory padding and does not crowd the browser-tab container.
- Colors and visual tokens: the rendered favicon retains the selected ivory, aubergine, and orange palette.
- Image quality and asset fidelity: the 1254px source is retained, with dedicated 256px ICO, 32px PNG, and 180px Apple Touch Icon outputs. All resources return HTTP 200 with the correct image content types.
- Copy and content: page title and site copy are unchanged.

## Verification

- All 15 automated tests pass.
- The production Vite build succeeds.
- Browser-visible selected-tab icon checked from the running local site.
- The served HTML includes `/favicon.ico`, `/favicon-32.png`, and `/apple-touch-icon.png`.

final result: passed
