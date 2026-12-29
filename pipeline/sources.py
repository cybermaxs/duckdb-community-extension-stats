"""The two sets of extensions that DuckDB publishes numbers for, and both together.

They share one database. Each has its own page and its own schema of tables, made in the same way from the same models.
"""
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATABASE = ROOT / "data" / "extension_stats.duckdb"


@dataclass(frozen=True)
class Source:
    name: str
    url: str  # where DuckDB publishes the numbers
    folder: str  # inside the site. Empty is the top level.
    schema: str  # inside the database
    # With less than this in the current week, DuckDB's file must be incomplete.
    min_extensions: int
    min_downloads: int


COMMUNITY = Source("community", "https://community-extensions.duckdb.org", "", "main", 200, 100_000)
CORE = Source("core", "https://extensions.duckdb.org", "core", "core", 25, 10_000_000)
SOURCES = [COMMUNITY, CORE]

# Made from the two others by sql/all/, so there is nothing to download. "all" is a reserved word in SQL.
ALL = Source("all", "", "all", "combined", 225, 10_100_000)
PAGES = [*SOURCES, ALL]
