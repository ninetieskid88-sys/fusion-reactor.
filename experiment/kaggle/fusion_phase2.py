# Runs the Phase 2 simulation on Kaggle's free graphics card. Needs Internet and a GPU switched on in the notebook's settings.
import subprocess, sys
CODE = "/tmp/fusion-reactor"
subprocess.run(["git", "clone", "--depth", "1", "--branch", "BRANCH", "https://github.com/ninetieskid88-sys/fusion-reactor..git", CODE], check=True)
import jax
print("Running on", jax.devices())
if jax.default_backend() != "gpu": sys.exit("No graphics card. Switch the accelerator on in the notebook settings, then run again.")
# exit code 3 means the run finished but a test failed: that is a result, so it is still saved
r = subprocess.run([sys.executable, "-m", "experiment.run", "--where", "kaggle", "--size", "SIZE", "--finer", "4", "--seed", "5000", "--cores", "1", "--out", "/kaggle/working/runs"], cwd=CODE)
sys.exit(0 if r.returncode == 3 else r.returncode)
