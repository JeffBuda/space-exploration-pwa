from pybot.v1 import max_by, min_by


def size(text):
    return len(text)


def main():
    return [max_by(["ab", "cd", "e"], size), min_by(["abc", "d", "ef", "g"], size), max_by([], size), min_by([], size)]
