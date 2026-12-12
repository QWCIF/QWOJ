"""运维命令行：``python -m backend.cli <command>``。

命令：
  reset-admin  --password NEW [--username admin]   重置/创建管理员密码
  sync                                             立即同步一次题库
  info                                             打印当前配置（不含密钥）
"""

from __future__ import annotations

import argparse
import sys

from .config import Settings
from .db import Database
from .models import User
from .security import hash_password
from .services.github import GitHubClient, GitHubError
from .services.problems_sync import sync_problems


def _database(settings: Settings) -> Database:
    database = Database(settings.database_url)
    database.create_all()
    return database


def cmd_reset_admin(settings: Settings, args) -> int:
    database = _database(settings)
    with database.session() as session:
        user = session.query(User).filter_by(username=args.username).one_or_none()
        if user is None:
            user = User(
                username=args.username,
                password_hash=hash_password(args.password),
                nickname="系统管理员",
                role="admin",
            )
            session.add(user)
            print(f"已创建管理员 {args.username}")
        else:
            user.password_hash = hash_password(args.password)
            print(f"已重置 {args.username} 的密码")
        session.commit()
    return 0


def cmd_sync(settings: Settings, _args) -> int:
    client = (
        GitHubClient(settings.github_token, settings.github_api)
        if settings.github_token
        else None
    )
    database = _database(settings)
    with database.session() as session:
        try:
            result = sync_problems(session, settings, client=client)
        except (GitHubError, ValueError) as exc:
            print(f"同步失败: {exc}", file=sys.stderr)
            return 1
    print(
        "同步完成：新建 {created}，更新 {updated}，删除 {removed}，共 {total} 题".format(
            **result
        )
    )
    print("题目: " + ", ".join(result["tasks"]))
    return 0


def cmd_info(settings: Settings, _args) -> int:
    print(f"环境        : {settings.environment}")
    print(f"数据库      : {settings.database_url}")
    print(f"评测模式    : {settings.judge_mode}")
    print(f"评测开关    : {'开' if settings.judge_enabled else '关'}")
    print(f"worker      : {'开' if settings.worker_enabled else '关'}")
    print(f"题库来源    : {settings.problems_dir or settings.problems_repo + '@' + settings.problems_ref}")
    print(f"qwoi 目录   : {settings.qwoi_dir or '(未配置)'}")
    print(f"GitHub token: {'已配置' if settings.github_token else '未配置'}")
    print(f"前端 dist   : {settings.dist_dir}")
    return 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="QWOJ 运维命令")
    sub = parser.add_subparsers(dest="command", required=True)

    reset = sub.add_parser("reset-admin", help="重置管理员密码")
    reset.add_argument("--username", default=None)
    reset.add_argument("--password", required=True)
    reset.set_defaults(func=cmd_reset_admin)

    sync = sub.add_parser("sync", help="同步题库")
    sync.set_defaults(func=cmd_sync)

    info = sub.add_parser("info", help="打印配置")
    info.set_defaults(func=cmd_info)

    args = parser.parse_args(argv)
    settings = Settings.from_env()
    if args.command == "reset-admin" and not args.username:
        args.username = settings.admin_username
    return args.func(settings, args)


if __name__ == "__main__":
    raise SystemExit(main())
