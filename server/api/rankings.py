from flask import Blueprint

from ..services.scoring import global_ranking
from ..utils import ok, page_args

bp = Blueprint("rankings", __name__, url_prefix="/api/rankings")


@bp.get("")
def rankings():
    page, size = page_args(20)
    items = global_ranking()
    total = len(items)
    start = (page - 1) * size
    return ok({"items": items[start:start + size], "total": total, "page": page, "pageSize": size})
