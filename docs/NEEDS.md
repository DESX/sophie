# What Sophie needs from Bittle

Found by running Sophie with a real browser on 2026-12-19, against Bittle `c12fe4a` with its uncommitted changes of 22:42. Sophie does not work around any of these.

## Open

1. **The timing strip shows "auditing" where nothing was audited.** Repro: send `@repeat 1000`, look at the strip at its first zoom (10 minutes). The whole run is teal, the legend's colour of auditing. `api/timeline?session=sN&from=&to=&px=1000` returns only `bash`, `generating`, `waiting` and `idle`. Cause, from reading `timing.js`: spans narrower than a pixel are drawn at fractional places, so blue and green blend into teal. One colour for each pixel column, such as the state with the largest share, would avoid it.
2. **In the past, the status bar's "For" counts up to the real now.** Repro: during or after a long run, set `client.v` to a version in the middle and wait a second. At v 3000 the bar showed `generating 2 m 08 s`; `api/view/status?v=3000` has `since` 1797738288573 and `api/version?v=3000` has the same `time`, so it should be 0 ms. Likely cause: `client.now()` uses `pastTime`, which `<bittle-warp>` sets only after its own request, and by then the status has been drawn.
3. **Text cannot be selected in the newest rows while the chat follows.** Repro: send `@repeat 150` and drag across a row's summary while the chat is at the bottom. The rows move under the pointer and the selection covers other rows. Scrolled up, selecting and copying work. Holding the follow while a button is down in the rows, or while a selection is in them, would do.
4. **The chat's left column changes width.** Repro: `@repeat 200`. When the first `compact` row comes into the window, every row's text moves right by 25 px (block at x 377, then 402). Watchdog rows do the same. A fixed width that fits the longest kind would do.

## Look at, not urgent

* In the past, `used` in view `status` is 0 for a turn that still waits for its reply (v 3000 above), although the turns before it had used 71k and more.

## Met earlier

Text that begins with dashes, or is exactly `--json`, arrives as text; the access token is sent as a bearer token; the session tree is a widget; widgets gather updates and keep only a window of rows in the page; the `live` event carries the end of the text.
