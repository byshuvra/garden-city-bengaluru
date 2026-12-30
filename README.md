# Garden City · Bengaluru

A seasonal, interactive design study of Bengaluru. The site is entirely static in the browser and is deployed via GitHub Pages. OpenAQ observations are fetched by a scheduled GitHub Actions workflow; the API key lives exclusively in the repository's encrypted Actions secret named OPENAQ_API_KEY. No visitor sign-in or key entry is required.

The dashboard shows a rolling device-date 12-month window if qualifying observations exist. If that window is empty, it shows the original dated archive. The server fetches measured PM2.5 monthly means from reference monitors within 25 km of Bengaluru, uses at least 15 reported days and 3 distinct stations per month, then publishes the median of those station means plus source provenance. Missing months remain missing. Current-month data can be partial. A failed refresh preserves prior observations.

Data sources and limitations are shown on the public page. OpenAQ: https://openaq.org/ ; API: https://docs.openaq.org/ . Weather: Open-Meteo. Station-specific terms apply. Illustrative maps and ward figures are not a survey or decision document.
