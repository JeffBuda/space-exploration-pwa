BASE = 10


def compute(a, b=BASE, c=2):
    return a * 100 + b * 10 + c


def main():
    pairs = [("a", 2), ("b", 1), ("c", 2), ("d", 1)]
    by_val = sorted(pairs, key=lambda p: p[1], reverse=True)
    words = ["pear", "fig", "apple", "kiwi"]
    return [
        compute(1),
        compute(1, c=7),
        compute(c=4, a=2, b=3),
        by_val,
        min(words, key=len),
        max(words, key=len),
        max([], default="none", key=len),
    ]
