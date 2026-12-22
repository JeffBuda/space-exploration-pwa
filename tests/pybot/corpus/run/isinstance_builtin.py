def main():
    return [
        isinstance(42, int),
        isinstance(3.5, float),
        isinstance("Fe", str),
        isinstance(True, bool),
        isinstance(True, int),
        isinstance(1, bool),
        isinstance([1, 2], list),
        isinstance({"a": 1}, dict),
        isinstance((1, 2), tuple),
        isinstance(None, (int, float, str)),
        isinstance(3.5, (int, (float, str))),
        isinstance(1, ()),
    ]
