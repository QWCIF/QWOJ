from server.languages import VERDICT_TO_STATUS


def test_all_qwoi_verdicts_map_to_frontend_status():
    assert VERDICT_TO_STATUS["AC"] == "accepted"
    assert VERDICT_TO_STATUS["WA"] == "wrong_answer"
    assert VERDICT_TO_STATUS["TLE"] == "time_limit_exceeded"
    assert VERDICT_TO_STATUS["MLE"] == "memory_limit_exceeded"
    assert VERDICT_TO_STATUS["RE"] == "runtime_error"
    assert VERDICT_TO_STATUS["CE"] == "compile_error"
    assert VERDICT_TO_STATUS["IE"] == "system_error"
