# Clouds: which computers do the work

| Computer | What it does | Cost | Status |
|---|---|---|---|
| Claude cloud | Detailed simulations while a Claude session is open | Your Claude allowance | Working |
| GitHub | About ten minutes of quick experiments the older Phase 2 simulation, and the tight tests of the real model on four computers at once | Free, because the project is public | Working. Quick experiments run every day at about midnight Sydney time. The simulation runs when asked |
| Kaggle | The big Phase 2 simulation, about eight times the ions, on a graphics card | Free, with a weekly limit | Ready, but **never tested**. Needs your token |

GitHub is the meeting point. It collects its own results and Kaggle's, and saves them on a branch called `cloud-results`. That branch is written by the GitHub computer, not by a person. The page reads one file from it, `clouds.json`.

## Turn on Kaggle
1. Make a free account at kaggle.com and confirm your phone number in Settings. Kaggle asks for that before it allows internet or graphics cards.
2. In Kaggle's Settings, find API Tokens and press **Generate New Token**. Copy it. It starts with `KGAT_` and is shown only once.
3. Open https://github.com/ninetieskid88-sys/fusion-reactor./settings/secrets/actions/new
   - Name: `KAGGLE_API_TOKEN`
   - Secret: paste the token
   - Press Add secret.
4. Tell Claude it is done. Never paste the token into a chat.

First comes a small test run, to prove the connection and measure the speed. That gives an honest estimate of the graphics hours for the big run. **Kaggle never starts by itself**, because it uses up your free weekly hours.

To start it yourself: open Actions on GitHub, then Clouds, then Run workflow, and choose test or big.

## The button
On claude.ai a page may not contact other sites, so the button starts a scheduled task called "Fusion cloud pull". It has no timer. It copies `clouds.json` into the page's own storage. Anywhere else, such as your own computer or Netlify, the page reads GitHub directly.

## The real model
`model/ions.c` is the one real model. `model/build.sh` compiles it for the test runs, and `model/build.sh web` also puts it into the page. Run that after any change to the file, or the two will differ and `web/test/real.test.ts` will say so. To run the tight tests: Actions, Clouds, Run workflow, tick the tight tests box. The big Kaggle run still uses the older simulator in `experiment/sim.py`.
