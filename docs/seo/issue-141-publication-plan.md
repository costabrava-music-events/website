# Issue 141: draft publication plan

Status: editorial drafts for review. These pages are not published or listed in the public blog indexes or sitemap.

| Target release date | Article |
| --- | --- |
| 12 January 2027 | Coordinating DJ and live music in the wedding running order |
| 19 January 2027 | One team or separate wedding DJ, sound and lighting suppliers |
| 26 January 2027 | Where to find a wedding DJ and sound service in Girona |
| 2 February 2027 | DJ, sound and lighting cost for a 150-guest Costa Brava wedding |

These are proposed weekly release dates, not publication dates. If an article is released later, its visible date and `datePublished` must use the actual release date. Keep the localized versions on the same release date.

## Activation checklist

On each approved release date:

1. Remove the article group from `DRAFT_BLOG_ARTICLES` in `scripts/sync_locale_routes.py` so the Spanish route is checked as a published route.
2. Change all five pages to `index,follow`; add the actual localized visible date and matching `datePublished`/`dateModified` values to their `BlogPosting` data.
3. Add a card to each locale's `blog.html` in date order and add the five canonical routes with reciprocal hreflang entries to `sitemap.xml`.
4. Run `python3 scripts/sync_locale_routes.py` and the relevant link audit after the release edits.

The fourth article deliberately contains no price range. No current owner-approved public CBME price for this package was supplied for this work, and private client quotations are not a substitute. Keep the cost factors and request flow unless the owner supplies a price approved for public use.
