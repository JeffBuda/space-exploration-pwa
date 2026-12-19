def main():
    return [
        "hello".startswith("he"), "hello".startswith("hello!"), "hello".startswith(""), "hello".startswith("lo"),
        "hello".endswith("lo"), "hello".endswith("he"), "hello".endswith(""), "hello".endswith("hello!"),
        "hello".startswith(("x", "he")), "hello".endswith(("x", "y")), "hello".startswith(()),
        "hello".startswith("ll", 2), "hello".startswith("ll", 3), "hello".startswith("", 5), "hello".startswith("", 6),
        "hello".startswith("he", 0, 1), "hello".startswith("he", 0, 2), "hello".startswith("", 3, 2),
        "hello".endswith("ll", 0, 4), "hello".endswith("lo", -2), "hello".endswith("el", -4, -2), "hello".endswith("", 9),
        "hello".startswith("h", None), "hello".endswith("o", None, None), "hello".startswith("e", -4), "hello".endswith("h", 0, -4),
        "😀x".startswith("😀"), "x😀".endswith("😀"), "a😀b".startswith("😀", 1),
    ]
