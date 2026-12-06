# QWOJ 后端回归与比赛前检查

在仓库根目录执行：

```bash
python -m pip install -r requirements.txt
pytest -q
npm ci
npm run build
```

测试覆盖题库目录解析、竞赛约束与 IOI 计分、管理员 CSV 导入/成绩导出、生产配置拒绝默认凭证、worker 开关与无 GitHub token 时的超时终态，以及通过模拟 GitHub Actions 的完整提交→结果 artifact→榜单链路。

## 真正部署前必须做的外部检查

自动化测试使用隔离 SQLite 和模拟 GitHub API，不会消耗真实 Actions 分钟数，也无法验证部署 Token 权限或现场 Windows 服务。部署后应配置服务端 `QWOJ_GITHUB_TOKEN`、评测仓库可读的 Actions 权限、题库仓库 Contents 只读权限，并在测试比赛中使用一名考生完成一次真实提交，确认 QWOJ 状态、result.json、IOI 榜单和 CSV 导出一致。SQLite 部署应备份数据库；`create_all()` 不迁移既有表结构。
