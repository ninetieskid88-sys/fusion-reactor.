@echo off
cd /d "%~dp0"
title Fusion runner
where py >nul 2>nul
if errorlevel 1 (
  echo Python is not on this PC yet. Get it from python.org, then run this again.
  pause
  exit /b 1
)
if not exist python\ok.txt (
  echo First run: getting two number libraries. A few minutes.
  py -3 -m venv python || goto bad
  python\Scripts\python -m pip install -q numpy scipy || goto bad
  echo ok> python\ok.txt
)
python\Scripts\python runner.py
pause
exit /b 0
:bad
echo Something went wrong. Send Claude a photo of this window.
pause
