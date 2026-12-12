"""统一错误类型与 FastAPI 异常处理。"""


from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiError(Exception):
    """业务错误：HTTP 状态码 + 统一信封里的 code/message。"""

    def __init__(self, message: str, status_code: int = 400, code: int = 1):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


def payload(message: str, code: int = 1, data=None) -> dict:
    return {"code": code, "message": message, "data": data}


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_request: Request, exc: ApiError):
        return JSONResponse(
            status_code=exc.status_code,
            content=payload(exc.message, exc.code),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_request: Request, exc: RequestValidationError):
        first = exc.errors()[0] if exc.errors() else {}
        field = ".".join(str(part) for part in first.get("loc", []) if part != "body")
        message = first.get("msg") or "请求参数无效"
        if field:
            message = f"{field}: {message}"
        return JSONResponse(status_code=422, content=payload(message))

    @app.exception_handler(Exception)
    async def _unhandled(_request: Request, exc: Exception):  # pragma: no cover
        import logging

        logging.getLogger("qwoj").exception("unhandled error")
        return JSONResponse(status_code=500, content=payload("服务器内部错误", 500))


def ok(data=None, message: str = "ok") -> dict:
    return payload(message, 0, data)
