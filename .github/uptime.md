# Uptime monitoring and the status branch

The production site (<https://redo-san.github.io/RedoSan-Authenticity/>) is
monitored by [Upptime](https://upptime.js.org) through
`.github/workflows/uptime.yml`. This document explains the non-standard parts of
the setup and why the default Upptime workflow set is not used.

## Data flow

- `main` is the only source branch. It holds `.upptimerc.yml`, the monitoring
  workflows, and the project code.
- `status` is an orphan branch that holds generated monitoring data only:
  `README.md` (live status), `.gitattributes`, and `history/`.
- Every uptime run checks out `status`, copies `.upptimerc.yml` from `main`,
  seeds `README.md` when the branch was recreated, creates an empty
  `.github/workflows/` directory in the runner, and then runs Upptime.
- The scheduled run happens every five minutes. A manual run can execute
  `update` (check the site now) or `readme` (refresh generated data without a
  probe) from **Actions -> Uptime CI -> Run workflow**.

## Why the default workflow set is not used

Upptime's template assumes its generated branch is the repository's default
branch and that a status website is deployed. Neither is true here.

| Template workflow     | Status           | Reason                                                                                                                                                                                                           |
| --------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `uptime.yml`          | Used, customised | Target branch, orphan-branch bootstrap, config sync, runtime summary directory, and README seed are specific to this repository.                                                                                 |
| `summary.yml`         | Not used         | The generated table links to `HEAD`, graph images, and shields.io badges that only work when the data branch is the default branch and a status site exists. The live status line is still refreshed by Upptime. |
| `graphs.yml`          | Not used         | Only feeds the status website; there is no status website.                                                                                                                                                       |
| `response-time.yml`   | Not used         | Same as `graphs.yml`.                                                                                                                                                                                            |
| `site.yml`            | Not used         | It publishes to `gh-pages`, but GitHub Pages serves the main application from the Actions artifact. Deploying it would replace the app.                                                                          |
| `updates.yml`         | Not used         | It runs `upptime/updates`, which rewrites the workflow files and would remove this repository's orphan-branch handling.                                                                                          |
| `update-template.yml` | Not used         | Same overwrite risk as `updates.yml`.                                                                                                                                                                            |
| `setup.yml`           | Not used         | One-time setup; it has already been done.                                                                                                                                                                        |

## Required metadata on `status`

- `.upptimerc.yml` is synced from `main` on every run. If it is edited on
  `main`, the next run applies it to the monitor.
- `.github/workflows/` is created in the runner before Upptime runs. The
  summary code lists that directory when it refreshes `README.md`; an orphan
  branch has no such directory, and committing a placeholder is rejected by
  GitHub because `GITHUB_TOKEN` lacks the `workflows` permission.
- `README.md` keeps the `<!--live status-->` line but intentionally has no
  `<!--start: status pages-->` table. Upptime still updates the live line,
  writes `.gitattributes`, writes `history/summary.json`, and cleans up
  short-lived incident issues.

## Incidents and configuration

- Incidents are opened as GitHub issues labelled `status`, assigned to
  `Redo-San`, and closed when the site recovers. The default Upptime cleanup
  removes issues for outages shorter than 15 minutes.
- `maxResponseTime` is 10 s and the accepted status code is `200`.
- `secrets: []` and `SECRETS_CONTEXT: "{}"` keep repository secrets out of the
  probe. The workflow uses least-privilege permissions and pinned action SHAs.
- Pull requests from `status` into `main` are rejected by
  `status-branch-guard.yml`, which is a required check on `main`. Never merge
  the generated branch into `main`.
