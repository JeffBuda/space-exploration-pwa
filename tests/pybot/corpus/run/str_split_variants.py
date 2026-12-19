def main():
    return [
        "a b  c".split(), "  lead and trail  ".split(), "".split(), "   ".split(), "a\tb\nc\rd\x0be\x0cf".split(),
        "a b c d".split(None, 2), "  a  b c ".split(None, 1), "a b c".split(None, 0), "  a b ".split(None, 0),
        "a,b,,c".split(","), ",a,".split(","), "".split(","), "abc".split(","), "a--b--c".split("--"),
        "a,b,c,d".split(",", 2), "a,b,c".split(",", 0), "a,b,c".split(",", -1), "a,b,c".split(",", 10),
        "a b".split(None), "a  b".split(" "), "1 2".split(" ", 1),
        "x\x1cy\x85z\xa0w　v".split(),
    ]
