"""Use the archived feedback tracker with the archived 0.54–0.55 browser."""
from pathlib import Path
import runpy

if __name__ == '__main__':
    import refe
    from tracking import LEGACY
    original = refe.finish

    def archived(*args, **kwargs):
        kwargs['tracker'] = LEGACY
        return original(*args, **kwargs)

    refe.finish = archived
    runpy.run_path(str(Path(__file__).with_name('bridge.py')), run_name='__main__')
