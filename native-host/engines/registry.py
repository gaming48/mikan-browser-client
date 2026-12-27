"""Fixed registry of supported engine adapters."""
import shutil
from .mihomo import MihomoAdapter
from .sing_box import SingBoxAdapter


ADAPTERS = (SingBoxAdapter(), MihomoAdapter())


def detect_engines(which=shutil.which):
    """Return deterministic discovery results without executing candidates."""
    return [adapter.detect(which) for adapter in ADAPTERS]
