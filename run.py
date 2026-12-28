#!/usr/bin/env python3
"""SHASHKA ARENA — Ishga tushirish skripti."""

import asyncio
import sys

from server.app import serve
from server.config import HOST, PORT


def main() -> None:
    try:
        asyncio.run(serve(HOST, PORT))
    except KeyboardInterrupt:
        print("\nServer to'xtatildi.")
        sys.exit(0)


if __name__ == "__main__":
    main()
