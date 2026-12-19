def main():
    t = (1, "two", 3.0, None)
    a, b, c, d = t
    x, y = [10, 20]
    i, j = "hi"
    return [
        t[0], t[-1], t[1], len(t), len(()), 1 in t, "two" in t, 9 in t, 9 not in t, t + (5,), t * 2,
        a, b, c, d, x, y, i, j, tuple([1, 2]), tuple("ab"), tuple({"k": 1}), tuple(), tuple({"a": 1}.items()),
        list(t), list("ab"), list({"k": 1}), list({"k": 1}.values()), list(), list(()), list({"a": 1, "b": 2}.items()),
        (1, 2) == (1, 2), (1, [2]) == (1, [2]), bool(()), bool((0,)),
    ]
