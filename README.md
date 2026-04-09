# No Reddit Translations

Violentmonkey / Tampermonkey userscript that:

1. **Reddit** — Removes the `tl` query parameter so you land on the original-language URL (same idea as community scripts like [Reddit Auto Original Language Redirect](https://greasyfork.org/en/scripts/548565-reddit-auto-original-language-redirect)).
2. **Google** — Optionally adds **`-inurl:?tl=`** to your search query so results are less dominated by auto-translated Reddit URLs. This matches the approach discussed in [this r/languagelearning thread](https://www.reddit.com/r/languagelearning/comments/1n74446/can_you_turn_off_reddit_autotranslation_in_google/).

**Permissions:** `@grant none` — no special extension APIs; only normal page `location` / DOM.

## Install

1. Install [Violentmonkey](https://violentmonkey.github.io/) (or compatible manager).
2. **Install from URL:**  
   [Open the raw userscript](https://raw.githubusercontent.com/NickMarcha/NoRedditTranslations/main/no-reddit-translations.user.js) and confirm installation when prompted.

Or clone this repo and install `no-reddit-translations.user.js` from disk.

Updates: `@downloadURL` / `@updateURL` point at the same raw GitHub file so your manager can check for new versions.

## Reddit behavior

- Runs at **`document-start`** on `https://www.reddit.com/*`, `https://reddit.com/*`, and `https://old.reddit.com/*`.
- If the URL has a `tl` search parameter, the script **`location.replace`**s to the same URL without `tl`.

## Google behavior

**SERP** means *search engine results page* — the page of links Google shows after you run a search. The script sometimes inspects that page in the browser (not Google’s servers).

### Query operator

**`-inurl:?tl=`** tells Google to avoid URLs whose path/query contain that pattern. It is not perfect (Google can still show other URLs), but avoid blunt patterns like **`-site:reddit.com/*?tl=ja`**, which people have reported **removes Reddit broadly**, not only translated URLs.

### When the filter is added

| Trigger | When |
|--------|------|
| **Always filter** (toggle) | On every matched Google search page load, if `q` does not already contain `-inurl:?tl=`. |
| **Explicit Reddit in `q`** | At `document-start`, if `q` mentions `reddit` or `site:reddit.com` and the exclusion is not already present. |
| **SERP auto-refine** (toggle, on by default) | After the SERP loads in your tab: scans the main results area (`#rso` / `#search`) for links to `*.reddit.com` with a `tl=` parameter. If any are found and `q` still lacks the exclusion, the script **reloads the search once** with `-inurl:?tl=` appended. |

Generic queries (e.g. “best projector” with no “reddit” in `q`) only get the filter when **SERP auto-refine** sees translated Reddit links in the visible results.

### UX trade-offs

- **One-frame flash:** SERP-based refinement may show an unfiltered result set briefly before `location.replace` runs. That is normal; you can turn off **SERP auto-refine** in the panel if you dislike it.
- **Loop guard:** If `q` already contains `-inurl:?tl=`, the script will not redirect again. **`sessionStorage`** marks a normalized `q` after one SERP-driven refine so you do not get repeated redirects for the same query in one tab session.
- **Fragility:** Google’s HTML and locales change. Selectors are limited to the main results column; if Google’s markup changes, SERP detection may need an update. The toggles let you fall back to manual behavior.

### On-page toggles

A **corner control** on Google search pages (bottom-right): a small **“NRT”** bubble opens the full panel. The first time you hit Google with the script installed, the panel opens **expanded** once so you can see the options; after that it stays **collapsed** to the bubble until you open it again. Your open/closed choice is remembered (`localStorage`).

The panel lets you toggle:

- **Always add `-inurl:?tl=`** — applies on the **next** search or reload.
- **Auto-refine when results show translated Reddit links** — disables DOM scanning when off.

Google may occasionally treat rapid or unusual activity (for example an extra reload after scanning the SERP) like automated traffic and show a challenge. That is a limitation of client-side refinement, not something the script can guarantee to avoid.

To run the **one-time expanded intro** again, delete the `nrt_google_first_visit` key for `https://www.google.com` in your browser’s local storage (along with `nrt_google_panel_collapsed` if you want the default collapsed state afterward).

### Other Google domains / locales

`@match` currently includes:

- `https://www.google.com/search*`
- `https://google.com/search*`

To use another host (e.g. `google.co.uk`), add a line to the script header, e.g. `@match https://www.google.co.uk/search*`, and reinstall or save the script.

### Manual tip

If you disable the Google features, you can still paste **`-inurl:?tl=`** at the end of your query yourself when you want to bias away from translated Reddit URLs.

## License

MIT (see script header).
