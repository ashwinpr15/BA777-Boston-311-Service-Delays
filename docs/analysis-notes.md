# Analysis notes

[Final report](../B08-Patterns-in-Boston-311-Service-Delays.ipynb) · [Live website](https://b08-boston-311-delays.vercel.app/)

## How we measured delays

| Measure | Definition |
| --- | --- |
| Overdue and open | The request was still open past its City target date on September 18, 2026. |
| On-time rate | The share of requests with a target date that closed by that date. |
| Closed within 30 days | Among requests whose full 30-day window had passed, the share with a recorded closure within 30 days of opening. This gives both years the same follow-up window. |
| Median time to close | The median elapsed time among requests with a valid recorded closure. |

## What we would check first

Start with Parking Enforcement requests opened from June through December 2024. Hyde Park and West Roxbury both rank near the top for overdue share and closure time. South Boston adds a different priority because it had the largest count among the eligible neighborhoods, with 2,212 overdue requests.

The website’s planner sizes a sample across the seven opening months and generates the BigQuery query that retrieves the case IDs. A City supervisor can compare those cases with dispatch logs and work orders to distinguish pending jobs from completed work still marked open.

[![Audit planner showing a sample of 150 overdue Parking Enforcement records across June to December 2024](images/website-audit-planner.png)](https://b08-boston-311-delays.vercel.app/#planner)

## How the data connects

The notebook joins the cleaned Boston 311 requests to their outcomes by case ID and to Boston Logan weather by opening date. The Tableau workbook uses the [monthly and neighborhood summaries](../data/).

![Entity relationship diagram for the cleaned request, outcome, weather, and reporting views](../website/assets/img/er-diagram.png)
