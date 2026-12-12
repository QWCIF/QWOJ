"""后台评测 worker：单独线程，按间隔推进 ``JudgeEngine.tick()``。"""


import logging
import threading

from .services.judge import JudgeEngine

logger = logging.getLogger("qwoj.judge")


class JudgeWorker(threading.Thread):
    def __init__(self, settings, database):
        super().__init__(daemon=True, name="qwoj-judge-worker")
        self.settings = settings
        self.engine = JudgeEngine(settings, database)
        self._stop_event = threading.Event()

    def run(self) -> None:  # pragma: no cover - 线程主体
        logger.info("judge worker started (mode=%s)", self.settings.judge_mode)
        while not self._stop_event.is_set():
            try:
                self.engine.tick()
            except Exception:  # 防御：tick 内部已兜底，这里只保证线程不死
                logger.exception("judge worker iteration failed")
            self._stop_event.wait(self.settings.poll_interval)
        logger.info("judge worker stopped")

    def stop(self) -> None:
        self._stop_event.set()
        self.join(timeout=5)
