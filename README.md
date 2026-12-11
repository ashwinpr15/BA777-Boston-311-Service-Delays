# Boston 311 Service Delays

BA777 final project, Boston University. Team B08 analyzed 614,546 Boston 311 requests opened in 2023 and 2024, using the September 18, 2026 snapshot.

[Live website](https://b08-boston-311-delays.vercel.app/) · [Tableau Public](https://public.tableau.com/app/profile/ashwin.pillanda.ravindra/viz/B08-Boston-311-Final/Page1-Backlog) · [Final notebook](B08-Patterns-in-Boston-311-Service-Delays.ipynb) · [Slides](presentation/BA777-Team8-Boston-311.pptx)

Transportation had 14,700 more overdue open requests in the 2024 opening cohort. Parking Enforcement accounted for the increase, which began with June openings. We recommend checking a sample against work orders before adjusting staffing.

The notebook includes the BigQuery SQL, saved results, and source notes. The repo also includes the [Tableau workbook](tableau/B08-Boston-311-Final.twbx), [summary data](data/), and the [website files](website/). To preview the site locally, run `python -m http.server 8000 --directory website` and open `http://localhost:8000`. Tableau embeds require an internet connection.

Sources: [Analyze Boston 311 Service Requests](https://data.boston.gov/dataset/311-service-requests) and [NOAA daily summaries for Boston Logan Airport](https://www.ncei.noaa.gov/access/search/data-search/daily-summaries?stations=USW00014739).

Team B08: Almira Lazim, Ashwin Pillanda Ravindra, Eldo Bonadio Placido, Ting-Hui Chu (Judy), and Zoya Salman.
