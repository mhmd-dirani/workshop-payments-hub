# Project rules

- Workshop downloads read through `src/lib/workshop-export-data.ts` before generating reports, so all sections use complete authorized datasets and failed reads cannot yield partial financial reports.
- Paginated full reads advance by the actual returned row count and stop on an empty successful page, because the service response cap can be lower than the requested page size.