from server.services.problem_repo import parse_statement


def test_parse_statement_sections_and_samples():
    md = """# 题目

## 题目描述
求两个数之和。

## 输入格式
两个整数。

## 输出格式
一个整数。

## 样例
```
1 2
```
```
3
```
"""
    description, input_format, output_format, samples = parse_statement(md)
    assert description.startswith("# 题目")
    assert input_format == "两个整数。"
    assert output_format == "一个整数。"
    assert samples == [{"input": "1 2", "output": "3"}]
