# 前端语言标识 <-> QWOI lang_spec 名称 <-> 题库目录名
FRONTEND_TO_QWOI = {
    "cpp14": "cpp14",
    "cpp17": "cpp",
    "c": "c",
    "python3": "py",
    "java": "java",
    "rust": "rust",
    "go": "go",
    "js": "js",
    "cs": "cs",
    "php": "php",
    "ruby": "rb",
}

QWOI_TO_FRONTEND = {v: k for k, v in FRONTEND_TO_QWOI.items()}

QWOI_LABELS = {
    "cpp14": "C++14",
    "cpp17": "C++17",
    "c": "C 17",
    "python3": "Python 3",
    "java": "Java 17",
    "rust": "Rust",
    "go": "Go",
    "js": "JavaScript",
    "cs": "C# (.NET)",
    "php": "PHP",
    "ruby": "Ruby",
}

LANG_DIR_TO_FRONTEND = {
    "cpp14": "cpp14",
    "cpp": "cpp17",
    "c": "c",
    "py": "python3",
    "java": "java",
    "rust": "rust",
    "go": "go",
    "js": "js",
    "cs": "cs",
    "php": "php",
    "rb": "ruby",
}

ALL_FRONTEND_LANGUAGES = list(FRONTEND_TO_QWOI.keys())

VERDICT_TO_STATUS = {
    "AC": "accepted",
    "WA": "wrong_answer",
    "TLE": "time_limit_exceeded",
    "MLE": "memory_limit_exceeded",
    "RE": "runtime_error",
    "CE": "compile_error",
    "IE": "system_error",
}

TERMINAL_STATUSES = {
    "accepted",
    "wrong_answer",
    "time_limit_exceeded",
    "memory_limit_exceeded",
    "runtime_error",
    "compile_error",
    "system_error",
}
