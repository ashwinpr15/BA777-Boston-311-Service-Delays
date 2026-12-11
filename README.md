# 🏙️ Boston 311 Service Delays

**Where did Boston’s 311 requests get stuck?** We looked at two years of requests to find when delays started, which services drove them, and where the city could look first.

**[Explore the website](https://b08-boston-311-delays.vercel.app/) · [Read the report](B08-Patterns-in-Boston-311-Service-Delays.ipynb) · [Open Tableau](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page1-Backlog)**

[![Boston 311 website with the Boston skyline and the Transportation backlog finding](docs/images/website-home.png)](https://b08-boston-311-delays.vercel.app/)

## What we found

| 614,546 | 1,170 → 15,870 | 96.0% → 76.0% |
| :---: | :---: | :---: |
| 311 requests analyzed | Overdue open Transportation requests | Parking Enforcement requests closed within 30 days |

The increase began with **June 2024 openings** and came mainly from Parking Enforcement. We’d start by comparing a sample of those requests with dispatch logs and work orders.

Figures compare requests opened in 2023 and 2024. Open status comes from the September 18, 2026 snapshot.

## Explore the dashboards

| [See when the backlog grew](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page1-Backlog) | [Compare Boston neighborhoods](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page2-Neighborhoods) |
| --- | --- |
| [![Backlog dashboard with changes by opening month and request type](website/dashboards/page-1.png)](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page1-Backlog) | [![Neighborhood dashboard comparing overdue shares and closure times](website/dashboards/page-2.png)](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page2-Neighborhoods) |
| Filter to Parking Enforcement to see how much it contributed to the increase. | Compare overdue shares and closure times, then use case counts to put the rates in context. |

## Try the audit planner

Pick a sample size to see how many June–December records to review from each opening month. The planner also generates a BigQuery query for pulling those records. [Open the planner](https://b08-boston-311-delays.vercel.app/#planner).

## Project files

| File | What’s inside |
| --- | --- |
| [Final notebook](B08-Patterns-in-Boston-311-Service-Delays.ipynb) · [Read online](https://b08-boston-311-delays.vercel.app/notebook.html) | BigQuery SQL, charts, saved results, and sources |
| [Analysis notes](docs/analysis-notes.md) | Metric definitions, an audit planner preview, and the ER diagram |
| [Presentation](presentation/) · [Tableau workbook](tableau/) | Final slides and the packaged dashboard |
| [Website source](website/) · [Summary data](data/) · [Front-end prompts](website/PROMPTS.md) | Site files, chart data, and AI-use notes |

## Data and team

The analysis uses [Analyze Boston 311 Service Requests](https://data.boston.gov/dataset/311-service-requests) and [NOAA daily summaries for Boston Logan Airport](https://www.ncei.noaa.gov/access/search/data-search/daily-summaries?stations=USW00014739).

**Team B08 · BA777, Boston University Questrom School of Business**

Almira Lazim, Ashwin Pillanda Ravindra, Eldo Bonadio Placido, Ting-Hui Chu (Judy), and Zoya Salman.
