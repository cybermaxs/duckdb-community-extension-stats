"""The two sets of extensions that DuckDB publishes numbers for, and both together.

Each has its own database and its own page, made in the same way from the same models.
"""
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class Source:
    name: str
    url: str  # where DuckDB publishes the numbers
    folder: str  # inside data/ and inside the site. Empty is the top level.
    # With less than this in the current week, DuckDB's file must be incomplete.
    min_extensions: int
    min_downloads: int

    @property
    def database(self) -> Path:
        return ROOT / "data" / self.folder / "extension_stats.duckdb"


COMMUNITY = Source("community", "https://community-extensions.duckdb.org", "", 200, 100_000)
CORE = Source("core", "https://extensions.duckdb.org", "core", 25, 10_000_000)
SOURCES = [COMMUNITY, CORE]

# Made from the two others by sql/all/, so there is nothing to download, and no need to commit its database.
ALL = Source("all", "", "all", 225, 10_100_000)
PAGES = [*SOURCES, ALL]
