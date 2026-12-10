"""Entrypoint for running the pc.starsbit.space HTTP server."""

from __future__ import annotations

import logging
import signal
import threading
from types import FrameType
from typing import Optional

from .app import create_server
from .config import Config

logger = logging.getLogger(__name__)


def main() -> None:
    """Start the HTTP server and shut down cleanly on SIGTERM/SIGINT."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    config = Config.from_env()
    server, store = create_server(config)
    shutdown_started = threading.Event()

    def _request_shutdown(signum: int, _frame: Optional[FrameType]) -> None:
        if shutdown_started.is_set():
            return
        shutdown_started.set()
        logger.info("Received signal %s; shutting down server", signum)
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _request_shutdown)
    signal.signal(signal.SIGINT, _request_shutdown)

    bound_host, bound_port = server.server_address[:2]
    logger.info(
        "Serving static=%s on %s:%s (storage_mode=%s)",
        config.static_dir,
        bound_host,
        bound_port,
        store.storage_mode,
    )

    try:
        server.serve_forever()
    finally:
        server.server_close()
        store.close()
        logger.info("Server stopped")


if __name__ == "__main__":
    main()
