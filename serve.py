import os

from waitress import serve

from server import create_app

app = create_app()

if __name__ == "__main__":
    host = os.environ.get("QWOJ_HOST", "0.0.0.0")
    port = int(os.environ.get("QWOJ_PORT", "5000"))
    print(f"QWOJ server listening on http://{host}:{port}")
    serve(app, host=host, port=port, threads=8)
