def main():
    return [
        1 in [1, 2], 3 in [1, 2], "a" in ["a"], [1] in [[1], [2]], (1, 2) in [(1, 2)], None in [None], 1.0 in [1], True in [1], 0 in [False],
        1 in (1, 2), "x" in (), 2 not in [1], 2 not in [2],
        "k" in {"k": 1}, "v" in {"k": "v"}, 1 in {1: 1}, 1 in {"1": 1}, "1" in {1: 1}, 7 not in {1: 1},
        "ab" in "xaby", "" in "", "x" in "", "ab" not in "xaby",
        1 in {"a": 1}.values(), 2 in {"a": 1}.values(), "a" in {"a": 1}.keys(), ("a", 1) in {"a": 1}.items(), ("a",) in {"a": 1}.items(),
        [1, 2] in [[1, 2]], 1 in [[1]],
    ]
