# Clash detection

Checks every dashboard page at 1920, 1440, 1280 and 390px wide, light and dark, for:
text over text, text under a button or link it doesn't belong to, text cut off by its frame,
clipped text without an ellipsis, text or controls running out of their card, the menu button
on top of content, the logo on the sidebar card, and sideways scrolling.

Run against a local copy of the dashboard served on :8777 (pages.json lists the pages):

    python3 scripts/clash/clash.py scripts/clash/pages.json report.json

team.html = p2.html with a team `window.__ME` (one agency `a1` with its own prices) injected after <head>; used for the appraisal agency picker.
