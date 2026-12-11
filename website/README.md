# Project website

[Visit the live site](https://b08-boston-311-delays.vercel.app/)

The site includes interactive charts, the audit planner, both Tableau dashboards, and an HTML view of the report.

| File or folder | Contents |
| --- | --- |
| [index.html](index.html) | Main project page |
| [notebook.html](notebook.html) | Report in a browser-friendly format |
| [assets](assets/) | Styles, chart data, SQL examples, and images |
| [dashboards](dashboards/) | Tableau screenshots |
| [PROMPTS.md](PROMPTS.md) | Front-end prompts and AI-use notes |

To preview the site, run `python -m http.server 8000 --directory website` from the repository root and open [localhost:8000](http://localhost:8000). Tableau embeds load over the internet.
