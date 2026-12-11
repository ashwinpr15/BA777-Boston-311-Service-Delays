# Boston 311 Service Delays

BA777 final project, Boston University. Team B08 analyzed 614,546 Boston 311 requests opened in 2023 and 2024, using the September 18, 2026 snapshot.

**[Live website](https://b08-boston-311-delays.vercel.app/) · [Final report](B08-Patterns-in-Boston-311-Service-Delays.ipynb) · [Tableau Public](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page1-Backlog)**

[![Boston 311 website with the Boston skyline and the Transportation backlog finding](docs/images/website-home.png)](https://b08-boston-311-delays.vercel.app/)

Transportation had **14,700 more overdue open requests** among cases opened in 2024. Parking Enforcement drove the increase, which began with June openings. We recommend checking a sample against work orders before adjusting staffing.

## Tableau dashboards

| [Backlog growth](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page1-Backlog) | [Neighborhoods](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page2-Neighborhoods) |
| --- | --- |
| [![Backlog dashboard with changes by opening month and request type](website/dashboards/page-1.png)](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page1-Backlog) | [![Neighborhood dashboard comparing overdue shares and closure times](website/dashboards/page-2.png)](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page2-Neighborhoods) |

## Project files

| File | What’s inside |
| --- | --- |
| [Final report](B08-Patterns-in-Boston-311-Service-Delays.ipynb) · [Read online](https://b08-boston-311-delays.vercel.app/notebook.html) | BigQuery SQL, charts, saved results, and sources |
| [Analysis notes](docs/analysis-notes.md) | Metric definitions, the data model, and a preview of the website’s audit planner |
| [Presentation](presentation/BA777-Team8-Boston-311.pptx) · [Tableau workbook](tableau/B08-Boston-311-Final.twbx) | Final slides and packaged dashboard |
| [Website files](website/) · [Summary data](data/) · [Front-end prompts](website/PROMPTS.md) | Static site, aggregate CSVs, and AI-use notes |

To preview the site locally, run `python -m http.server 8000 --directory website` and open `http://localhost:8000`. Tableau embeds require an internet connection.

The analysis uses [Analyze Boston 311 Service Requests](https://data.boston.gov/dataset/311-service-requests) and [NOAA daily summaries for Boston Logan Airport](https://www.ncei.noaa.gov/access/search/data-search/daily-summaries?stations=USW00014739).

**Team B08** · Almira Lazim, Ashwin Pillanda Ravindra, Eldo Bonadio Placido, Ting-Hui Chu (Judy), and Zoya Salman.
