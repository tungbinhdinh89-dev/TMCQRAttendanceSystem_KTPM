# TMC-111 browser evidence

The screenshots and `browser-qa-results.json` were captured from the isolated ticket worktree using installed Google Chrome headless and the real frontend on local port 5178. API calls in these browser checks were mocked with synthetic fixtures, allowing deterministic empty, loading, last-page, shrinking-total, 403 and network-failure states. They do not establish database or hardware integration. The separate `live-api-page-sizes.json` records coordinator checks against the real local backend.

Verified: canonical `/login`, legacy query/hash preservation, unauthenticated scanner returnTo, landing skip-link keyboard behavior, password masking and independent toggles, native Enter/Space activation, mandatory-change validation, and all five list surfaces requesting page sizes 10/15/20 with page reset and retained filters. Landing layouts were checked at 390, 768, 1280 and 1920 pixels in light and dark modes without horizontal overflow.

Suggested review screenshots:

- `home-390-light.png`: phone-width home.
- `home-1280-dark.png`: desktop dark home.
- `home-768-light.png`: tablet home.
- `home-1920-light.png`: kiosk-width home.
- `login-mobile.png`: masked password visibility control on phone width.
- `password-change-mobile.png`: independent mandatory-change password fields.
- `employees-pagination-390.png`: compact mobile footer and row selector.
- `attendance-pagination-1280.png`: desktop history pagination footer.
- `audit-pagination-390.png`: mobile audit footer.

Viewport emulation is not a real Safari/iPhone test. No QR camera or physical gate behavior was exercised by this UI-only ticket.

## Final home attribution follow-up

After the footer-only change requested in review, the home was rechecked at 390/768/1280/1920px in both light and dark modes. All eight checks passed: `Nguyễn Thanh Tùng` appears, `Minh Anh` is absent, and there is no horizontal overflow. The eight home screenshots were refreshed; `home-footer-390-light.png` and `home-footer-1280-light.png` (plus dark variants) show the final footer attribution. The unchanged login/list checks were not repeated.
