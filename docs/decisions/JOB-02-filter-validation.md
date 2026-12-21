# JOB-02 public job filters

GET /jobs validates query parameters with the shared job filter schema before lookup. Invalid filters return HTTP 400 with code INVALID_JOB_FILTERS. Valid searches with no matches return HTTP 200 and an empty result. Clients should offer 1, 7 or 30 days for postedDays.
