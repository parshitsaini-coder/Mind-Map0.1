# Mobile smoothness pass — Strategy Tester + shared strategy link

All behaviour changes are gated by `LITE` (src/lib/perfMode.js) = the same
`(hover: none), (max-width: 1024px)` query the mobile CSS uses, or sit inside
that media query in index.css. Desktop with a mouse keeps the old code paths.

New: src/lib/perfMode.js, src/components/strategy-tester/TapButton.jsx
Edited: main.jsx (lazy routes), lib/strategyShare.js (prefetch), store/strategyTesterStore.js
(coalesced persist on phones), StrategyTester.jsx, StrategyTesterTable.jsx, BuySellCell,
SlTargetCell, RRRSelect, SelectCell, ImageCell, StrategySideImages, viewer/StrategyShareView.jsx,
index.css (mobile block at the end).

Measured (Chromium, 390x844 @3x, CPU 4x throttle, 75-row month):
  month switch 4.4s -> ~1.9s, longest main-thread task 1533ms -> ~400ms,
  worst frame 650ms -> ~230ms. Share link JS: ~709KB gz -> ~156KB gz.
Desktop check: all rows render at once, 0 TapButtons, 0 console errors.

## Image cell right-click "Paste image" fix
ImageCell.jsx: the context menu was rendered inside the table's scroll container
(`contain: layout paint`), so it was clipped / mispositioned and never visible.
It is now portaled into the themed overlay root (same pattern as SelectCell),
clamped to the viewport, and offers "Paste image" + "Upload from device".
Ctrl/Cmd+V while the menu is open also pastes (covers browsers without
navigator.clipboard.read, e.g. Firefox). Verified in Chromium: menu appears at
the cursor, clicking Paste image fills the cell.

## Share links: "Allow viewers to edit" (ON/OFF)
Run `supabase-strategy-share-edit.sql` once in Supabase (documented in SUPABASE_SETUP.md 3c-3b).
- Share popup: new "Allow viewers to edit" switch (all links of the strategy) + a pencil button on each
  link (that link only) + an "Editable" badge. New links follow the switch.
- Viewer (?strategyShare=): when ON the header shows "Can edit" and every cell is the owner's own cell
  (Buy/Sell, SL/Target, RRR, Select with type-to-add option, checkbox, notes, image, text…). Edits are
  instant locally, saved through the edit_strategy_share RPC (typing is sent after a 450 ms pause).
  Page refreshes itself every 15 s, so the owner turning editing OFF makes it view-only without a reload.
- Owner: viewer edits are logged on the link and merged into the Strategy Tester (poll every 8 s while open,
  also before every push / Sync now / on open). Visitors are untrusted: every edit is re-validated.
- Hidden columns can't be edited (they are not in the shared payload); the RPC rejects unknown fields.
- Tested: SQL on real Postgres (PGlite): OFF blocks, edits apply, bad field/row/size/op rejected, ended link
  blocked, log trimming, re-runnable. Browser (mocked Supabase): pick option, type text, create option,
  owner OFF -> viewer turns view-only.
