"""全站排行榜。"""


from fastapi import APIRouter, Depends, Query

from ..db import get_db
from ..errors import ok
from ..services.scoring import global_rankings

router = APIRouter(prefix="/api/rankings", tags=["rankings"])


@router.get("")
def get_rankings(db=Depends(get_db), page: int = Query(1), pageSize: int = Query(20)):
    page = max(1, page)
    size = max(1, min(pageSize, 100))
    items = global_rankings(db)
    total = len(items)
    return ok(
        {
            "items": items[(page - 1) * size: (page - 1) * size + size],
            "total": total,
            "page": page,
            "pageSize": size,
        }
    )
