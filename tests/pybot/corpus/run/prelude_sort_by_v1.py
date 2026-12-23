from pybot.v1 import sort_by


def size(text):
    return len(text)


def negate(item):
    return 0 - item


def main():
    return [sort_by(["bb", "a", "cc", "d"], size), sort_by([], size), sort_by([3, 1, 2], negate)]
