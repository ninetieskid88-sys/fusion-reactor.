# Running fusion jobs on your own PC

1. Install Python from python.org, if the PC does not have it. Leave the box for the "py launcher" ticked.
2. Download this project as a ZIP from GitHub, right-click it, and choose Extract All.
3. Open the `pc` folder and double-click `START.bat`. The first time takes a few minutes.

**What it does.** Checks the PC gets two known answers right, then works through `jobs.json`. It only works from 9 am to 4 pm, once nobody has touched the mouse or keyboard for 10 minutes. It pauses within a few seconds of you coming back. It uses up to 4 cores, at the lowest priority. While there is work left, it stops the PC going to sleep in those hours.

**To stop,** close the window. It saves as it goes, and carries on next time.

**To change the hours, the wait or the cores,** edit `settings.json` in Notepad.

**What it sends.** Nothing. Every half hour it looks up the job list on this project's public GitHub page. A job is only numbers, and anything odd or too big is refused.

**Results** land in `pc/results`. Runs here are for looking, or for checking the cloud's answers. They are not marked results.
