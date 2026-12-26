# Cloud auto run

One batch of automatic experiments for the control room page. The scheduled task says which page.

1. In `web/`: `npm ci`, then `mkdir -p auto-run`.
2. Read the last state with the artifact tool `db_get`, path `campaign/now`. Save its data as `web/auto-run/now.json` and note its version. If the document does not exist, copy `now` out of `src/research/campaign.json`.
3. Run `npm run auto -- 540 auto-run` (nine minutes, all cores).
4. Write both results in one `db_write_files` call: `auto-run/now.json` to `campaign/now` (op `set`, with `ifVersion`) and `auto-run/log.json` to `log/<number in auto-run/logId.txt>` (op `set`).
5. If the write says the version changed, start again from step 2, once.

Change no code, make no commits and do not republish the page.
