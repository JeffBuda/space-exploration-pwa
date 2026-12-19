def main():
    return [
        str([1, 2.5, "a", None, True]),
        str((1,)), str(()), str((1, 2)), str([]), str({}),
        str({"a": 1, 2: [3, (4,)]}),
        str(["it's", 'say "hi"', "both ' and \"", "tab\there", "nl\nx", "back\\slash"]),
        str(["é", "😀", "\x00", "\x7f", "​", "\xa0", "\x85"]),
        str([1e16, 1.0, -0.0, 1.5e-7, 123456789.125]),
        str([[1, [2, [3]]], ([], {})]),
        str({"k": "it's"}.keys()), str({"a": 1}.values()), str({"a": 1}.items()),
        str({1: "x", "y": 2}.items()),
        str("plain"), str(["a"]) + "!",
    ]
