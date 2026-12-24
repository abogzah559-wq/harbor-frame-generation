import atexit, faulthandler, os, sys, vapoursynth  # noqa: E401

# In front of every script Harbor runs. One that hangs in a graphics driver must not
# stay behind when Harbor is closed before it can stop it.
faulthandler.dump_traceback_later(__LIMIT__, exit=True)
# One that hangs only while Windows takes the process apart must not cost the answer:
# with everything printed, the process ends itself at once. What is registered last
# runs first, and VapourSynth's own goodbye takes the plugin down: hence its import
# above.
atexit.register(lambda: (sys.stdout.flush(), sys.stderr.flush(), os.kill(os.getpid(), 15)))
