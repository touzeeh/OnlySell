"""Start the local AgentX demo and open it in the default browser."""

from __future__ import annotations

import webbrowser
from http.server import ThreadingHTTPServer

from app import DemoHandler


def create_server() -> ThreadingHTTPServer:
    last_error: OSError | None = None
    for port in range(8000, 8011):
        try:
            return ThreadingHTTPServer(("127.0.0.1", port), DemoHandler)
        except OSError as error:
            last_error = error
    raise OSError("Ports 8000–8010 are busy. Close another AgentX demo and try again.") from last_error


def main() -> None:
    server = create_server()
    url = f"http://127.0.0.1:{server.server_address[1]}/"
    print(f"AgentX demo is ready: {url}", flush=True)
    print("This window runs the demo. Press Ctrl+C here when you are finished.", flush=True)
    webbrowser.open(url, new=2)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nAgentX demo stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
