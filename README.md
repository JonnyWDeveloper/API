# API

A web API project for tournaments and games, with a Postman-oriented workflow. The solution is organized into `Lms.Api`, `Lms.Core`, and `Lms.Data` projects, with supporting documentation in `docs/`.

The [Tournament Manager](https://jonnywdeveloper.github.io/API/) is a separate browser app. Create a tournament, add up to 32 teams, generate a single round-robin schedule, and enter scores to update the standings. Adding or removing teams rebuilds the schedule while retaining results between remaining teams; rounds may change. Resetting the schedule deletes all fixtures and scores. Data is saved locally, not in the API or shared between browsers; clearing browser storage removes it. Earlier tournaments and games are imported for reference.

The [API reference](https://jonnywdeveloper.github.io/API/reference.html) documents the separate server.
