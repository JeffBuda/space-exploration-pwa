from pybot.v1 import sort_by, max_by
import pybot.v1 as v1


def negate(item):
    return 0 - item


def main():
    return [max_by([4, 9, 2], negate), v1.min_by([4, 9, 2], negate), sort_by([5, 3], negate)]
