"""题面解析：把 qwoi-problems 里的 Markdown 拆成前端需要的字段。

题面结构（见 qwoi-problems）：

    ## C1 星穹铁道选座
    ### 题目背景 ...
    ### 输入格式 ...
    ### 输出格式 ...
    ### 样例输入 1
    ```text
    ...
    ```
    ### 样例输出 1
    ...
"""


import re

_HEADING_RE = re.compile(r"^(#{1,6})[ \t]+(.+?)[ \t]*$")
_FENCE_RE = re.compile(r"^\s*(```|~~~)")
_FENCE_BLOCK_RE = re.compile(r"```[^\n]*\n(.*?)```", re.DOTALL)

_INPUT_NAMES = ("输入格式", "输入")
_OUTPUT_NAMES = ("输出格式", "输出")
_HINT_NAMES = ("提示", "说明")
_SAMPLE_IN_RE = re.compile(r"样例\s*输入\s*(\d*)")
_SAMPLE_OUT_RE = re.compile(r"样例\s*输出\s*(\d*)")

_LEVEL_RANK = {"entry": 0, "popularize": 1, "improve": 2, "provincial": 3, "noi": 4}


def _headings(lines: list[str]) -> list[tuple[int, int, str]]:
    """返回 (行号, 级别, 标题)；跳过 fenced code block 内的行。"""
    result: list[tuple[int, int, str]] = []
    in_fence = False
    for index, line in enumerate(lines):
        if _FENCE_RE.match(line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        match = _HEADING_RE.match(line)
        if match:
            result.append((index, len(match.group(1)), match.group(2).strip()))
    return result


def _sections(lines: list[str]) -> list[dict]:
    headings = _headings(lines)
    sections: list[dict] = []
    for position, (line_no, level, title) in enumerate(headings):
        end = headings[position + 1][0] if position + 1 < len(headings) else len(lines)
        body = "\n".join(lines[line_no + 1:end]).strip()
        sections.append(
            {
                "line": line_no,
                "end": end,
                "level": level,
                "title": title,
                "body": body,
            }
        )
    return sections


def _first_fence(text: str) -> str:
    match = _FENCE_BLOCK_RE.search(text)
    return match.group(1).strip() if match else ""


def _match_names(title: str, names: tuple[str, ...]) -> bool:
    return any(title == name or title.startswith(name) for name in names)


def _guess_difficulty(meta: dict) -> str:
    raw = str(meta.get("difficulty") or "").strip().lower()
    if raw in _LEVEL_RANK:
        return raw
    # 兼容中文/常见写法
    alias = {
        "入门": "entry",
        "普及": "popularize",
        "提高": "improve",
        "省选": "provincial",
        "noi": "noi",
        "ctsc": "noi",
    }
    return alias.get(raw, "entry")


def parse_statement(markdown: str, meta: dict | None = None) -> dict:
    """解析题面。

    返回 ``title / description / inputFormat / outputFormat / samples / hint``。
    description 会去掉输入、输出、样例、提示这些单独渲染的章节，避免前端重复展示。
    """
    meta = meta or {}
    markdown = (markdown or "").strip()
    if not markdown:
        return {
            "title": "",
            "description": "",
            "input_format": "",
            "output_format": "",
            "samples": [],
            "hint": "",
        }

    lines = markdown.splitlines()
    sections = _sections(lines)

    title = ""
    if sections:
        title = sections[0]["title"]

    input_format = ""
    output_format = ""
    hint = ""
    sample_inputs: dict[str, str] = {}
    sample_outputs: dict[str, str] = {}
    remove: list[tuple[int, int]] = []

    # 第一个标题就是题名：从正文里去掉标题行本身，页面上单独渲染 h1
    if sections:
        remove.append((sections[0]["line"], sections[0]["line"] + 1))

    for section in sections:
        name = section["title"]
        if not input_format and _match_names(name, _INPUT_NAMES):
            input_format = section["body"]
            remove.append((section["line"], section["end"]))
            continue
        if not output_format and _match_names(name, _OUTPUT_NAMES):
            output_format = section["body"]
            remove.append((section["line"], section["end"]))
            continue
        if not hint and _match_names(name, _HINT_NAMES):
            hint = section["body"]
            remove.append((section["line"], section["end"]))
            continue
        sample_in = _SAMPLE_IN_RE.match(name)
        if sample_in:
            sample_inputs[sample_in.group(1) or str(len(sample_inputs) + 1)] = _first_fence(
                section["body"]
            )
            remove.append((section["line"], section["end"]))
            continue
        sample_out = _SAMPLE_OUT_RE.match(name)
        if sample_out:
            sample_outputs[sample_out.group(1) or str(len(sample_outputs) + 1)] = _first_fence(
                section["body"]
            )
            remove.append((section["line"], section["end"]))
            continue

    samples: list[dict] = []
    if sample_inputs or sample_outputs:
        keys = list(sample_inputs.keys()) or list(sample_outputs.keys())
        for index, key in enumerate(keys):
            outputs = sample_outputs.get(key)
            if outputs is None:
                outputs = list(sample_outputs.values())[index] if index < len(sample_outputs) else ""
            samples.append({"input": sample_inputs.get(key, ""), "output": outputs or ""})
    else:
        # 兜底：题面里按顺序成对的 fenced block
        blocks = [block.strip() for block in _FENCE_BLOCK_RE.findall(markdown)]
        for index in range(0, len(blocks) - 1, 2):
            samples.append({"input": blocks[index], "output": blocks[index + 1]})

    keep = [True] * len(lines)
    for start, end in remove:
        for index in range(max(0, start), min(len(lines), end)):
            keep[index] = False
    description = "\n".join(line for line, flag in zip(lines, keep, strict=True) if flag).strip()
    # 折叠被删章节留下的连续空行
    description = re.sub(r"\n{3,}", "\n\n", description)

    return {
        "title": title,
        "description": description,
        "input_format": input_format,
        "output_format": output_format,
        "samples": samples,
        "hint": hint,
    }
