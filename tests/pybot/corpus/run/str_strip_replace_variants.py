def main():
    return [
        "  pad  ".strip(), "\t\n x \r\n".strip(), "xxhixx".strip("x"), "xyhiyx".strip("xy"), "hi".strip("hi"),
        "  hi".strip(None), "".strip(), "   ".strip(), "abc".strip(""), "\x1c\x1fhi\x85".strip(),
        "aaa".replace("a", "b"), "aaa".replace("a", "b", 2), "aaa".replace("a", "b", 0), "aaa".replace("a", "b", -1),
        "abc".replace("", "-"), "abc".replace("", "-", 2), "".replace("", "x"), "é😀".replace("", "|"),
        "hello".replace("l", ""), "hello".replace("ll", "LL"), "abab".replace("ab", "ba"), "x".replace("y", "z"),
        "aXa".replace("a", "bb"), "a.b.c".replace(".", "::", 1),
    ]
