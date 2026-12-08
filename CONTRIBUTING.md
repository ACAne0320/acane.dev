# Contributing

Thanks for improving this terminal portfolio. Small, focused pull requests are easiest to review.

## Add a blog post

1. Copy `content/blog/ARTICLE_TEMPLATE.md` to `content/blog/<slug>.md`.
2. Fill in `title`, `date`, and `excerpt`, then write normal Markdown below the frontmatter.
3. Run `npm test` and `npm run build`.
4. Upload images to the R2 bucket `nyaashino` under `docs/imgs/<slug>/` (`npx wrangler r2 object put nyaashino/docs/imgs/<slug>/<file> --file <file> --remote`), link them as `https://r2.acane.dev/docs/imgs/<slug>/<file>`, and commit the Markdown file. Images do not go in the repository.

A flat article file is treated as Simplified Chinese. Translations are optional: add `content/blog/<slug>/en-US.md` or `content/blog/<slug>/ja-JP.md` with the same `date`.

## Change portfolio data

Edit `public/content/portfolio.json`. Keep slugs unique and run the tests before opening a pull request.

## Development

```bash
npm ci
npm run dev
```

Please do not add a graphical navigation layer: typed terminal interaction is the product's primary interface.
