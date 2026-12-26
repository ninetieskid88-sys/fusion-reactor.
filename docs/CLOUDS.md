# Clouds: which computers do the work

| Computer | What it does | Cost | Status |
|---|---|---|---|
| Claude cloud | Detailed simulations while a Claude session is open | Your Claude allowance | Working |
| GitHub | About ten minutes of quick experiments and the full Phase 2 simulation | Free, because the project is public | Working. Runs when simulation code changes. The daily timer needs the step below |
| Kaggle | The big Phase 2 simulation, about eight times the ions, on a graphics card | Free, with a weekly limit | Written but **never tested**. Needs your key |

GitHub is the meeting point. It collects its own results and Kaggle's, and saves them on a branch called `cloud-results`. That branch is written by the GitHub computer, not by a person. The page reads one file from it, `clouds.json`.

## Turn on GitHub's daily run
GitHub only offers its timer and its "Run workflow" button for files on the `main` branch. Tell Claude it may put this work on `main`. It then runs quick experiments every day at about midnight Sydney time.

## Turn on Kaggle
1. Do the step above first. Kaggle is started from the "Run workflow" button.
2. Make a free account at kaggle.com and confirm your phone number. Kaggle needs that before it allows internet or graphics cards.
3. On Kaggle open Settings, then API, and create a legacy API key. You get a small file holding a username and a key.
4. On GitHub open the project, then Settings, Secrets and variables, Actions. Add two secrets: `KAGGLE_USERNAME` and `KAGGLE_KEY`. Do not paste them into a chat.
5. On GitHub open Actions, Clouds, Run workflow, and tick the Kaggle box.

Kaggle never starts by itself, because it uses up your weekly graphics hours. We do not know yet how many hours the big run takes. The first run will tell us.

## The button
On claude.ai a page may not contact other sites, so the button starts a scheduled task called "Fusion cloud pull". It has no timer. It copies `clouds.json` into the page's own storage. Anywhere else, such as your own computer or Netlify, the page reads GitHub directly.
