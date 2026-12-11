# Dashboard data

These are aggregate exports from the BigQuery views in the [final notebook](../B08-Patterns-in-Boston-311-Service-Delays.ipynb).

| File | Level of detail |
| --- | --- |
| [monthly_service.csv](monthly_service.csv) | Opening year and month, department, request type, and reporting channel |
| [parking_by_area.csv](parking_by_area.csv) | Opening year, neighborhood, and reporting channel for Parking Enforcement |

For an on-time rate across several rows, divide the sum of `on_time` by the sum of `targeted`. For the neighborhood export, use `All` for combined results or select individual channels. Adding `All` to the channel rows would count the same requests twice.

The [analysis notes](../docs/analysis-notes.md) define the measures and show how the data connects.
