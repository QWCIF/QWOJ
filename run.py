#!/usr/bin/env python3
"""QWOJ 启动脚本。

开发：``python run.py``（默认 127.0.0.1:5000，前端 dev server 代理到这里）
现场：``QWOJ_HOST=0.0.0.0 python run.py``
"""

from __future__ import annotations

import os

import uvicorn

from backend.app import create_app

app = create_app()


if __name__ == "__main__":
    uvicorn.run(
        app,
        host=os.environ.get("QWOJ_HOST", "127.0.0.1"),
        port=int(os.environ.get("QWOJ_PORT", "5000")),
        log_level=os.environ.get("QWOJ_LOG_LEVEL", "info"),
    )
